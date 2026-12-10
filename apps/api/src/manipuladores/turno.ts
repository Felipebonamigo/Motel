import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import type { Contexto, Manipulador } from './contexto.js'
import { esperadoPorForma, type EsperadoPorForma } from './caixa-saldo.js'

/**
 * Turno aberto do ator, com a linha travada (`for update`): e a ultima trava da ordem
 * estadia -> suite(s) -> turno. Lanca SEM_TURNO_ABERTO.
 */
export async function turnoAbertoDoAtor(ctx: Contexto): Promise<{ id: string; fundoTrocoCentavos: number }> {
  const [t] = await ctx.tx`select id, fundo_troco_centavos from turnos
    where motel_id = ${ctx.motelId} and operador_id = ${ctx.usuarioId} and status = 'aberto' for update`
  if (!t) throw new ErroNegocio('SEM_TURNO_ABERTO')
  return { id: t.id as string, fundoTrocoCentavos: t.fundo_troco_centavos as number }
}

export const abrirTurno: Manipulador<DadosDe<'turno.abrir'>> = async (ctx, dados) => {
  // a unicidade (um aberto por operador) e do indice parcial; o pipeline o traduz em TURNO_JA_ABERTO
  const [t] = await ctx.tx`insert into turnos (motel_id, operador_id, fundo_troco_centavos, aberto_em, criado_em)
    values (${ctx.motelId}, ${ctx.usuarioId}, ${dados.fundoTrocoCentavos}, ${ctx.agora.toISOString()}, ${ctx.agora.toISOString()})
    returning id`
  const turnoId = t!.id as string
  await ctx.registrarEvento({
    tipo: 'turno.aberto',
    entidadeTipo: 'turno',
    entidadeId: turnoId,
    payload: { fundoTrocoCentavos: dados.fundoTrocoCentavos },
  })
  return { turnoId }
}

export const movimentarCaixa: Manipulador<DadosDe<'caixa.movimentar'>> = async (ctx, dados) => {
  const { tx } = ctx
  const [motivo] = dados.motivoId
    ? await tx`select tipo from motivos where id = ${dados.motivoId} and motel_id = ${ctx.motelId} and ativo`
    : []
  if (dados.tipo !== 'suprimento') {
    if (!motivo || motivo.tipo !== dados.tipo) throw new ErroNegocio('MOTIVO_INVALIDO')
  } else if (dados.motivoId && !motivo) {
    // TIPOS_MOTIVO nao tem tipo para suprimento: motivo opcional, mas se vier tem de ser ativo e do motel
    throw new ErroNegocio('MOTIVO_INVALIDO')
  }
  const turno = await turnoAbertoDoAtor(ctx)
  if (dados.tipo !== 'suprimento') {
    const { dinheiro } = await esperadoPorForma(tx, turno.id)
    if (dados.valorCentavos > dinheiro) throw new ErroNegocio('SALDO_INSUFICIENTE')
  }
  await tx`insert into movimentos_caixa
    (id, motel_id, turno_id, tipo, valor_centavos, motivo_id, observacao, criado_por, aprovado_por, criado_em)
    values (${dados.id}, ${ctx.motelId}, ${turno.id}, ${dados.tipo}, ${dados.valorCentavos}, ${dados.motivoId ?? null},
            ${dados.observacao ?? null}, ${ctx.usuarioId}, ${ctx.aprovadorId}, ${ctx.agora.toISOString()})`
  await ctx.registrarEvento({
    tipo: 'caixa.movimentado',
    entidadeTipo: 'movimento_caixa',
    entidadeId: dados.id,
    payload: { tipo: dados.tipo, valorCentavos: dados.valorCentavos, motivoId: dados.motivoId ?? null, turnoId: turno.id },
  })
  const [motel] = await tx`select fechamento_cego from moteis where id = ${ctx.motelId}`
  if (motel?.fechamento_cego) return { movimentoId: dados.id }
  const { dinheiro } = await esperadoPorForma(tx, turno.id)
  return { movimentoId: dados.id, dinheiroEsperadoCentavos: dinheiro }
}

export const fecharTurno: Manipulador<DadosDe<'turno.fechar'>> = async (ctx, dados) => {
  const turno = await turnoAbertoDoAtor(ctx)
  const esperado = await esperadoPorForma(ctx.tx, turno.id)
  const soma = (v: EsperadoPorForma) => v.dinheiro + v.pix + v.debito + v.credito
  const diferencaCentavos = soma(dados.declarado) - soma(esperado)
  await ctx.tx`update turnos set status = 'fechado', fechado_em = ${ctx.agora.toISOString()},
    declarado = ${ctx.tx.json(dados.declarado)}, esperado = ${ctx.tx.json({ ...esperado })}, diferenca_centavos = ${diferencaCentavos}
    where id = ${turno.id}`
  await ctx.registrarEvento({
    tipo: 'turno.fechado',
    entidadeTipo: 'turno',
    entidadeId: turno.id,
    payload: { declarado: dados.declarado, esperado, diferencaCentavos },
  })
  return { turnoId: turno.id, esperado, diferencaCentavos }
}
