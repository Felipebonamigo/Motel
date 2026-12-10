import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import { calcularConta } from '@gestor/motor-tarifas'
import type { Contexto, Manipulador } from './contexto.js'
import { calcularContaDaEstadia } from './conta-estadia.js'
import { travarEstadiaAberta } from './estadia-comum.js'
import { mudarStatusSuite } from './suite-status.js'
import { carregarTabela } from './tabela.js'

const LIMITE_CORRECAO_MS = 24 * 60 * 60 * 1000

async function exigirMotivo(ctx: Contexto, motivoId: string, tipo: string) {
  const [m] = await ctx.tx`select tipo, ativo from motivos where id = ${motivoId} and motel_id = ${ctx.motelId}`
  if (!m || m.tipo !== tipo || !m.ativo) throw new ErroNegocio('MOTIVO_INVALIDO')
}

// Ordem de travas: estadia -> suite.
export const solicitarConta: Manipulador<DadosDe<'estadia.solicitar_conta'>> = async (ctx, dados) => {
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  if (e.conta_solicitada_em) throw new ErroNegocio('CONTA_JA_SOLICITADA')
  await mudarStatusSuite(ctx, e.suite_id, ['ocupada'], 'conta_solicitada')
  const instante = ctx.agora.toISOString()
  await ctx.tx`update estadias set conta_solicitada_em = ${instante} where id = ${e.id}`
  const { totais } = await calcularContaDaEstadia(ctx, { ...e, conta_solicitada_em: ctx.agora })
  await ctx.registrarEvento({
    tipo: 'estadia.conta_solicitada',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: e.suite_id,
    payload: { totalCentavos: totais.totalCentavos },
  })
  return { contaSolicitadaEm: instante, totais }
}

export const prorrogar: Manipulador<DadosDe<'estadia.prorrogar'>> = async (ctx, dados) => {
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  if (!e.conta_solicitada_em) throw new ErroNegocio('CONTA_NAO_SOLICITADA')
  await mudarStatusSuite(ctx, e.suite_id, ['conta_solicitada'], 'ocupada')
  await ctx.tx`update estadias set conta_solicitada_em = null where id = ${e.id}`
  await ctx.registrarEvento({
    tipo: 'estadia.prorrogada',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: e.suite_id,
    payload: { contaSolicitadaEm: e.conta_solicitada_em.toISOString() },
  })
  return { estadiaId: e.id }
}

export const ajustar: Manipulador<DadosDe<'estadia.ajustar'>> = async (ctx, dados) => {
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  await exigirMotivo(ctx, dados.motivoId, dados.tipo)
  if (dados.tipo === 'desconto') {
    // total parcial = hospedagem agora + consumo + ajustes ja gravados; o desconto novo nao pode passar dele
    const { totais } = await calcularContaDaEstadia(ctx, e)
    if (dados.valorCentavos > totais.totalCentavos) throw new ErroNegocio('DESCONTO_EXCESSIVO')
  }
  const instante = ctx.agora.toISOString()
  await ctx.tx`insert into ajustes (id, motel_id, estadia_id, tipo, valor_centavos, motivo_id, observacao, criado_por, aprovado_por, criado_em)
    values (${dados.id}, ${ctx.motelId}, ${e.id}, ${dados.tipo}, ${dados.valorCentavos}, ${dados.motivoId},
      ${dados.observacao ?? null}, ${ctx.usuarioId}, ${ctx.aprovadorId}, ${instante})`
  await ctx.registrarEvento({
    tipo: 'estadia.ajustada',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: e.suite_id,
    payload: { ajusteId: dados.id, tipo: dados.tipo, valorCentavos: dados.valorCentavos, motivoId: dados.motivoId },
  })
  return { ajusteId: dados.id }
}

export const corrigirEntrada: Manipulador<DadosDe<'estadia.corrigir_entrada'>> = async (ctx, dados) => {
  const { tx } = ctx
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  const nova = new Date(dados.novaEntradaEm)
  if (nova.getTime() > ctx.agora.getTime() || nova.getTime() < e.entrada_em.getTime() - LIMITE_CORRECAO_MS)
    throw new ErroNegocio('HORARIO_INVALIDO')
  await exigirMotivo(ctx, dados.motivoId, 'correcao_horario')

  // a linha contratada precisa valer no horario novo; ErroTarifa vira 409 no pipeline e nada e gravado
  const [motel] = await tx`select fuso, congelamento_min from moteis where id = ${ctx.motelId}`
  const tabela = await carregarTabela(tx, e.tabela_preco_id, {
    id: ctx.motelId,
    fuso: motel!.fuso as string,
    congelamentoMin: motel!.congelamento_min as number,
  })
  const novaIso = nova.toISOString()
  calcularConta({ tabela, categoriaId: e.categoria_id, linhaId: e.linha_id, entrada: novaIso, agora: novaIso, pessoas: e.pessoas })

  await tx`update estadias set entrada_em = ${novaIso} where id = ${e.id}`
  await ctx.registrarEvento({
    tipo: 'estadia.entrada_corrigida',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: e.suite_id,
    payload: { anterior: e.entrada_em.toISOString(), novo: novaIso, motivoId: dados.motivoId },
  })
  return { estadiaId: e.id, entradaEm: novaIso }
}
