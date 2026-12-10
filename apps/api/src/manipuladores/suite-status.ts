import { ErroNegocio } from '@gestor/contratos'
import type { Contexto } from './contexto.js'

export type StatusSuite = 'livre' | 'ocupada' | 'conta_solicitada' | 'suja' | 'em_limpeza' | 'manutencao'

/**
 * Unico lugar autorizado a mudar `suites.status` (01-glossario-e-estados.md §2).
 * Trava a suite (`for update`), confere que esta ativa e num dos estados `de`, e grava `para` com `status_desde = ctx.agora`.
 */
export async function mudarStatusSuite(
  ctx: Contexto,
  suiteId: string,
  de: StatusSuite[],
  para: StatusSuite,
): Promise<{ statusAnterior: StatusSuite }> {
  const [s] = await ctx.tx`select status, ativa from suites where id = ${suiteId} and motel_id = ${ctx.motelId} for update`
  if (!s) throw new ErroNegocio('NAO_ENCONTRADO')
  const statusAnterior = s.status as StatusSuite
  if (!s.ativa || !de.includes(statusAnterior)) throw new ErroNegocio('SUITE_INDISPONIVEL')
  await ctx.tx`update suites set status = ${para}, status_desde = ${ctx.agora.toISOString()} where id = ${suiteId}`
  return { statusAnterior }
}
