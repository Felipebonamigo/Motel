import { ErroNegocio } from '@gestor/contratos'
import type { Contexto } from './contexto.js'

export interface EstadiaLinha {
  id: string
  suite_id: string
  categoria_id: string
  tabela_preco_id: string
  linha_id: string | null
  turno_entrada_id: string
  entrada_em: Date
  conta_solicitada_em: Date | null
  pessoas: number
  [coluna: string]: unknown
}

/**
 * Trava a estadia (`for update`, filtrada por motel) e exige status `aberta`.
 * Ordem de travas: estadia -> suite(s) -> turno; chame isto primeiro.
 */
export async function travarEstadiaAberta(ctx: Contexto, estadiaId: string): Promise<EstadiaLinha> {
  const [e] = await ctx.tx`select * from estadias where id = ${estadiaId} and motel_id = ${ctx.motelId} for update`
  if (!e) throw new ErroNegocio('NAO_ENCONTRADO')
  if (e.status !== 'aberta') throw new ErroNegocio('ESTADIA_NAO_ABERTA')
  return e as unknown as EstadiaLinha
}
