import type { FormaPagamento, MovimentoCaixa, Pagamento, Turno } from '../../dados/tipos.js'

export const FORMAS: readonly FormaPagamento[] = ['dinheiro', 'pix', 'debito', 'credito']

export interface ResumoDoTurno {
  porForma: Record<FormaPagamento, number>
  dinheiroEsperado: number
}

/**
 * Mesma regra de `turno.fechar` (04-comandos-e-api.md §5; `esperadoPorForma` na API): pagamento conta por
 * `valorCentavos` (ja sem troco); dinheiro soma ainda fundo + suprimentos - sangrias - despesas.
 * So para exibicao quando o motel nao usa fechamento cego.
 */
export function resumoDoTurno(
  turno: Pick<Turno, 'fundoTrocoCentavos'>,
  pagamentos: ReadonlyArray<Pick<Pagamento, 'forma' | 'valorCentavos'>>,
  movimentos: ReadonlyArray<Pick<MovimentoCaixa, 'tipo' | 'valorCentavos'>>,
): ResumoDoTurno {
  const porForma: Record<FormaPagamento, number> = { dinheiro: 0, pix: 0, debito: 0, credito: 0 }
  for (const p of pagamentos) porForma[p.forma] += p.valorCentavos
  let dinheiroEsperado = turno.fundoTrocoCentavos + porForma.dinheiro
  for (const m of movimentos)
    dinheiroEsperado += m.tipo === 'suprimento' ? m.valorCentavos : -m.valorCentavos
  return { porForma, dinheiroEsperado }
}
