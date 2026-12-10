import { calcularConta, ErroTarifa, type LinhaTarifa, type TabelaPrecos } from '@gestor/motor-tarifas'

export interface LinhaDisponivel {
  linha: LinhaTarifa
  fimPrevisto: string
}

/**
 * Linhas da categoria que aceitam entrada agora. Quem decide e o motor: calcula com `agora = entrada` e
 * `LINHA_INDISPONIVEL` (janela de entrada fechada) tira a linha da lista. Pessoas = 1: so o fim previsto importa.
 */
export function linhasDisponiveis(tabela: TabelaPrecos, categoriaId: string, agoraIso: string): LinhaDisponivel[] {
  const saida: LinhaDisponivel[] = []
  for (const linha of tabela.linhas.filter((l) => l.categoriaId === categoriaId)) {
    try {
      const { fimPrevisto } = calcularConta({
        tabela,
        categoriaId,
        linhaId: linha.id,
        entrada: agoraIso,
        agora: agoraIso,
        pessoas: 1,
      })
      saida.push({ linha, fimPrevisto })
    } catch (e) {
      if (!(e instanceof ErroTarifa && e.codigo === 'LINHA_INDISPONIVEL')) throw e
    }
  }
  return saida
}

/** Opcao "Automatico": a linha que o motor escolheria pela janela de entrada, ou o codigo do erro (SEM_TARIFA, TARIFA_AMBIGUA). */
export function linhaAutomatica(
  tabela: TabelaPrecos,
  categoriaId: string,
  agoraIso: string,
): LinhaDisponivel | { erro: string } {
  try {
    const r = calcularConta({ tabela, categoriaId, linhaId: null, entrada: agoraIso, agora: agoraIso, pessoas: 1 })
    const linha = tabela.linhas.find((l) => l.id === r.linhaInicialId)!
    return { linha, fimPrevisto: r.fimPrevisto }
  } catch (e) {
    if (e instanceof ErroTarifa) return { erro: e.codigo }
    throw e
  }
}
