import type { DadosDe } from '@gestor/contratos'
import type { FormaPagamento } from '../../dados/tipos.js'

// Soma, troco e habilitação do "Receber e encerrar" (05 §3.1). Tudo em centavos inteiros; troco só em dinheiro.

export interface LinhaPagamento {
  id: string
  forma: FormaPagamento
  valorCentavos: number
  recebidoCentavos: number
}

const somaDosValores = (linhas: readonly LinhaPagamento[]) =>
  linhas.reduce((s, l) => s + l.valorCentavos, 0)

/** Quanto falta (positivo), sobra (negativo) ou zero quando os valores fecham com o total. */
export function diferenca(totalCentavos: number, linhas: readonly LinhaPagamento[]): number {
  return totalCentavos - somaDosValores(linhas)
}

/** O que ainda falta receber; nunca negativo. */
export function restante(totalCentavos: number, linhas: readonly LinhaPagamento[]): number {
  return Math.max(0, diferenca(totalCentavos, linhas))
}

/** Troco a devolver: só linhas em dinheiro têm troco. */
export function trocoTotal(linhas: readonly LinhaPagamento[]): number {
  return linhas.reduce(
    (s, l) => s + (l.forma === 'dinheiro' ? Math.max(0, l.recebidoCentavos - l.valorCentavos) : 0),
    0,
  )
}

/** Mesmas regras do contrato `estadia.encerrar`: soma = total, valores > 0, recebido >= valor, e = valor fora de dinheiro. */
export function podeEncerrar(totalCentavos: number, linhas: readonly LinhaPagamento[]): boolean {
  if (diferenca(totalCentavos, linhas) !== 0) return false
  return linhas.every(
    (l) =>
      l.valorCentavos > 0 &&
      l.recebidoCentavos >= l.valorCentavos &&
      (l.forma === 'dinheiro' || l.recebidoCentavos === l.valorCentavos),
  )
}

/** Recebido que vale: fora de dinheiro é o valor; em dinheiro, 0 digitado quer dizer "valor exato". */
export function recebidoEfetivo(
  forma: FormaPagamento,
  valorCentavos: number,
  digitadoCentavos: number,
): number {
  if (forma !== 'dinheiro') return valorCentavos
  return digitadoCentavos === 0 ? valorCentavos : digitadoCentavos
}

export function paraComando(
  linhas: readonly LinhaPagamento[],
): DadosDe<'estadia.encerrar'>['pagamentos'] {
  return linhas.map((l) => ({
    id: l.id,
    forma: l.forma,
    valorCentavos: l.valorCentavos,
    recebidoCentavos: l.recebidoCentavos,
  }))
}
