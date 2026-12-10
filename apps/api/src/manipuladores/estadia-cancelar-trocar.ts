import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import type { Contexto, Manipulador } from './contexto.js'
import { travarEstadiaAberta } from './estadia-comum.js'
import { mudarStatusSuite, type StatusSuite } from './suite-status.js'

async function exigirMotivo(ctx: Contexto, motivoId: string, tipo: 'cancelamento' | 'troca_suite') {
  const [m] = await ctx.tx`select tipo, ativo from motivos where id = ${motivoId} and motel_id = ${ctx.motelId}`
  if (!m) throw new ErroNegocio('NAO_ENCONTRADO')
  if (m.tipo !== tipo || !m.ativo) throw new ErroNegocio('MOTIVO_INVALIDO')
}

// 04-comandos-e-api.md §5 estadia.cancelar. Nenhum pagamento; consumo nao estornado impede.
export const cancelarEstadia: Manipulador<DadosDe<'estadia.cancelar'>> = async (ctx, dados) => {
  const { tx } = ctx
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  await exigirMotivo(ctx, dados.motivoId, 'cancelamento')
  const [c] = await tx`select 1 as x from consumos where estadia_id = ${e.id} and estornado_em is null limit 1`
  if (c) throw new ErroNegocio('CANCELAMENTO_COM_CONSUMO')
  await mudarStatusSuite(ctx, e.suite_id, ['ocupada', 'conta_solicitada'], 'suja')
  await tx`update estadias set status = 'cancelada', saida_em = ${ctx.agora.toISOString()}, motivo_cancelamento_id = ${dados.motivoId}
    where id = ${e.id}`
  await ctx.registrarEvento({
    tipo: 'estadia.cancelada',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: e.suite_id,
    payload: { motivoId: dados.motivoId },
  })
  return { estadiaId: e.id }
}

// 04-comandos-e-api.md §5 estadia.trocar_suite. Travas: estadia -> as duas suites em ordem crescente de id.
export const trocarSuite: Manipulador<DadosDe<'estadia.trocar_suite'>> = async (ctx, dados) => {
  const { tx } = ctx
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  await exigirMotivo(ctx, dados.motivoId, 'troca_suite')
  const antigaId = e.suite_id
  const novaId = dados.novaSuiteId

  // trava as duas em ordem de id antes de mudar qualquer status (mudarStatusSuite re-trava sem custo)
  const suites = await tx`select id, status, categoria_id from suites
    where motel_id = ${ctx.motelId} and id in ${tx([antigaId, novaId])} order by id for update`
  const antiga = suites.find((s) => s.id === antigaId)
  const nova = suites.find((s) => s.id === novaId)
  if (!antiga || !nova) throw new ErroNegocio('NAO_ENCONTRADO')
  if (antigaId === novaId) throw new ErroNegocio('SUITE_INDISPONIVEL')

  const outraCategoria = nova.categoria_id !== antiga.categoria_id
  if (outraCategoria) ctx.exigirAprovacao()

  if (outraCategoria && !dados.manterTarifa) {
    const [motel] = await tx`select modo_cobranca from moteis where id = ${ctx.motelId}`
    if (motel!.modo_cobranca === 'contratado') throw new ErroNegocio('TROCA_EXIGE_MANTER_TARIFA')
  }

  const statusDaEstadia = antiga.status as StatusSuite
  await mudarStatusSuite(ctx, novaId, ['livre'], statusDaEstadia)
  await mudarStatusSuite(ctx, antigaId, ['ocupada', 'conta_solicitada'], 'suja')

  if (outraCategoria && !dados.manterTarifa) {
    await tx`update estadias set suite_id = ${novaId}, categoria_id = ${nova.categoria_id as string}, linha_id = null where id = ${e.id}`
  } else {
    await tx`update estadias set suite_id = ${novaId} where id = ${e.id}`
  }
  await ctx.registrarEvento({
    tipo: 'estadia.suite_trocada',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: novaId,
    payload: { de: antigaId, para: novaId },
  })
  return { estadiaId: e.id, suiteId: novaId }
}
