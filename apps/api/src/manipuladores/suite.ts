import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import type { Manipulador } from './contexto.js'
import { mudarStatusSuite } from './suite-status.js'

// 04-comandos-e-api.md §5 suite.iniciar_limpeza. A limpeza liga-se a estadia mais recente
// (encerrada/cancelada) da suite que ainda nao tem limpeza; sem estadia (ex.: suite.liberar), nulo.
export const iniciarLimpeza: Manipulador<DadosDe<'suite.iniciar_limpeza'>> = async (ctx, dados) => {
  const { tx } = ctx
  const [s] = await tx`select status from suites where id = ${dados.suiteId} and motel_id = ${ctx.motelId} for update`
  if (!s) throw new ErroNegocio('NAO_ENCONTRADO')
  if (s.status !== 'suja') throw new ErroNegocio('SUITE_NAO_SUJA')
  await mudarStatusSuite(ctx, dados.suiteId, ['suja'], 'em_limpeza')
  const [e] = await tx`select e.id from estadias e
    where e.motel_id = ${ctx.motelId} and e.suite_id = ${dados.suiteId} and e.status in ('encerrada', 'cancelada')
      and not exists (select 1 from limpezas l where l.motel_id = e.motel_id and l.estadia_id = e.id)
    order by e.saida_em desc, e.criado_em desc limit 1`
  await tx`insert into limpezas (id, motel_id, suite_id, estadia_id, camareira_id, iniciada_em, criado_em)
    values (${dados.id}, ${ctx.motelId}, ${dados.suiteId}, ${(e?.id as string | undefined) ?? null}, ${ctx.usuarioId}, ${ctx.agora.toISOString()}, ${ctx.agora.toISOString()})`
  await ctx.registrarEvento({
    tipo: 'suite.limpeza_iniciada',
    entidadeTipo: 'limpeza',
    entidadeId: dados.id,
    suiteId: dados.suiteId,
    payload: { estadiaId: e?.id ?? null },
  })
  return { limpezaId: dados.id }
}

// suite.concluir_limpeza: em_limpeza -> livre; fecha a limpeza aberta.
export const concluirLimpeza: Manipulador<DadosDe<'suite.concluir_limpeza'>> = async (ctx, dados) => {
  const { tx } = ctx
  await mudarStatusSuite(ctx, dados.suiteId, ['em_limpeza'], 'livre')
  const [l] = await tx`update limpezas set concluida_em = ${ctx.agora.toISOString()}
    where motel_id = ${ctx.motelId} and suite_id = ${dados.suiteId} and concluida_em is null returning id`
  if (!l) throw new ErroNegocio('NAO_ENCONTRADO')
  await ctx.registrarEvento({
    tipo: 'suite.limpeza_concluida',
    entidadeTipo: 'limpeza',
    entidadeId: l.id as string,
    suiteId: dados.suiteId,
  })
  return { limpezaId: l.id as string }
}

// suite.bloquear: livre ou suja -> manutencao. A observacao vai no evento (nao ha coluna para ela).
export const bloquearSuite: Manipulador<DadosDe<'suite.bloquear'>> = async (ctx, dados) => {
  const { statusAnterior } = await mudarStatusSuite(ctx, dados.suiteId, ['livre', 'suja'], 'manutencao')
  await ctx.registrarEvento({
    tipo: 'suite.bloqueada',
    entidadeTipo: 'suite',
    entidadeId: dados.suiteId,
    suiteId: dados.suiteId,
    payload: { de: statusAnterior, observacao: dados.observacao },
  })
  return { suiteId: dados.suiteId }
}

// suite.liberar: manutencao -> suja (passa por limpeza antes de vender).
export const liberarSuite: Manipulador<DadosDe<'suite.liberar'>> = async (ctx, dados) => {
  await mudarStatusSuite(ctx, dados.suiteId, ['manutencao'], 'suja')
  await ctx.registrarEvento({
    tipo: 'suite.liberada',
    entidadeTipo: 'suite',
    entidadeId: dados.suiteId,
    suiteId: dados.suiteId,
  })
  return { suiteId: dados.suiteId }
}
