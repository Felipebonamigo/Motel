import type { Limpeza, Suite } from '../../dados/tipos.js'

export interface FilaDeLimpeza {
  /** Suítes com a conta pedida e estadia aberta: a camareira confere o frigobar. */
  conferir: Suite[]
  /** Limpando primeiro (as minhas no topo), depois sujas da mais antiga para a mais nova. */
  limpar: Suite[]
}

const porDesde = (a: Suite, b: Suite) => Date.parse(a.statusDesde) - Date.parse(b.statusDesde)

/** Fila da camareira (05 §4), só com suítes ativas. Função pura: ordena por `statusDesde`, nunca lê o relógio. */
export function montarFila(
  suites: readonly Suite[],
  limpezasAbertas: readonly Pick<Limpeza, 'suiteId' | 'camareiraId'>[],
  usuarioId: string,
): FilaDeLimpeza {
  const ativas = suites.filter((s) => s.ativa)
  const minhas = new Set(
    limpezasAbertas.filter((l) => l.camareiraId === usuarioId).map((l) => l.suiteId),
  )
  const limpando = ativas.filter((s) => s.status === 'em_limpeza').sort(porDesde)
  return {
    conferir: ativas.filter((s) => s.status === 'conta_solicitada').sort(porDesde),
    limpar: [
      ...limpando.filter((s) => minhas.has(s.id)),
      ...limpando.filter((s) => !minhas.has(s.id)),
      ...ativas.filter((s) => s.status === 'suja').sort(porDesde),
    ],
  }
}
