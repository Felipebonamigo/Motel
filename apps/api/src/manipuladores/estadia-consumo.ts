import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import type { Manipulador } from './contexto.js'
import { travarEstadiaAberta } from './estadia-comum.js'

export const lancarConsumo: Manipulador<DadosDe<'estadia.lancar_consumo'>> = async (ctx, dados) => {
  const { tx } = ctx
  await travarEstadiaAberta(ctx, dados.estadiaId)
  const [p] = await tx`select nome, preco_centavos, ativo from produtos where id = ${dados.produtoId} and motel_id = ${ctx.motelId}`
  if (!p) throw new ErroNegocio('NAO_ENCONTRADO')
  if (!p.ativo) throw new ErroNegocio('PRODUTO_INATIVO')
  const preco = p.preco_centavos as number
  const origem = ctx.papel === 'camareira' ? 'camareira' : 'recepcao'
  const instante = ctx.agora.toISOString()
  await tx`insert into consumos (id, motel_id, estadia_id, produto_id, descricao, quantidade, preco_unit_centavos,
      origem, lancado_por, lancado_em, criado_em)
    values (${dados.id}, ${ctx.motelId}, ${dados.estadiaId}, ${dados.produtoId}, ${p.nome as string}, ${dados.quantidade},
      ${preco}, ${origem}, ${ctx.usuarioId}, ${instante}, ${instante})`
  const totalCentavos = preco * dados.quantidade
  await ctx.registrarEvento({
    tipo: 'estadia.consumo_lancado',
    entidadeTipo: 'consumo',
    entidadeId: dados.id,
    payload: { estadiaId: dados.estadiaId, produtoId: dados.produtoId, quantidade: dados.quantidade, totalCentavos },
  })
  return { consumoId: dados.id, totalCentavos }
}

export const estornarConsumo: Manipulador<DadosDe<'estadia.estornar_consumo'>> = async (ctx, dados) => {
  const { tx } = ctx
  const [c0] = await tx`select estadia_id from consumos where id = ${dados.consumoId} and motel_id = ${ctx.motelId}`
  if (!c0) throw new ErroNegocio('NAO_ENCONTRADO')
  // estadia primeiro, depois o consumo
  await travarEstadiaAberta(ctx, c0.estadia_id as string)
  const [c] = await tx`select estornado_em, total_centavos from consumos where id = ${dados.consumoId} for update`
  if (c!.estornado_em) throw new ErroNegocio('CONSUMO_JA_ESTORNADO')
  const [m] = await tx`select tipo, ativo from motivos where id = ${dados.motivoId} and motel_id = ${ctx.motelId}`
  if (!m || m.tipo !== 'estorno' || !m.ativo) throw new ErroNegocio('MOTIVO_INVALIDO')
  await tx`update consumos set estornado_em = ${ctx.agora.toISOString()}, estornado_por = ${ctx.usuarioId},
    motivo_estorno_id = ${dados.motivoId} where id = ${dados.consumoId}`
  await ctx.registrarEvento({
    tipo: 'estadia.consumo_estornado',
    entidadeTipo: 'consumo',
    entidadeId: dados.consumoId,
    payload: { estadiaId: c0.estadia_id as string, motivoId: dados.motivoId, totalCentavos: c!.total_centavos as number },
  })
  return { consumoId: dados.consumoId }
}

export const alterarPessoas: Manipulador<DadosDe<'estadia.alterar_pessoas'>> = async (ctx, dados) => {
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  await ctx.tx`update estadias set pessoas = ${dados.pessoas} where id = ${dados.estadiaId}`
  await ctx.registrarEvento({
    tipo: 'estadia.pessoas_alteradas',
    entidadeTipo: 'estadia',
    entidadeId: dados.estadiaId,
    suiteId: e.suite_id,
    payload: { anterior: e.pessoas, novo: dados.pessoas },
  })
  return { estadiaId: dados.estadiaId, pessoas: dados.pessoas }
}
