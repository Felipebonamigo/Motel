import type { Suite } from '../../dados/tipos.js'

export interface OpcaoDeTroca {
  suite: Suite
  /** Outra categoria: a API exige aprovação e a tela pergunta se mantém a tarifa. */
  outraCategoria: boolean
}

/** Destinos possíveis da troca (`estadia.trocar_suite`): suítes livres e ativas, menos a atual. */
export function suitesParaTroca(suites: readonly Suite[], atual: Pick<Suite, 'id' | 'categoriaId'>): OpcaoDeTroca[] {
  return suites
    .filter((s) => s.id !== atual.id && s.ativa && s.status === 'livre')
    .map((suite) => ({ suite, outraCategoria: suite.categoriaId !== atual.categoriaId }))
}
