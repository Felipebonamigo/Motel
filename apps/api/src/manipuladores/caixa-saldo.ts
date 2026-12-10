import type { Sql } from '../banco.js'

export interface EsperadoPorForma {
  dinheiro: number
  pix: number
  debito: number
  credito: number
}

/**
 * Esperado do turno por forma de pagamento (04-comandos-e-api.md §5, turno.fechar).
 * Pagamento conta pelo `valor_centavos` (ja sem troco). Dinheiro soma ainda fundo + suprimentos - sangrias - despesas.
 * Usado por caixa.movimentar, turno.fechar e pelo relatorio de caixa.
 */
export async function esperadoPorForma(tx: Sql, turnoId: string): Promise<EsperadoPorForma> {
  const [t] = await tx`select fundo_troco_centavos from turnos where id = ${turnoId}`
  const pagamentos = await tx`select forma, coalesce(sum(valor_centavos), 0)::int as total
    from pagamentos where turno_id = ${turnoId} group by forma`
  const movimentos = await tx`select tipo, coalesce(sum(valor_centavos), 0)::int as total
    from movimentos_caixa where turno_id = ${turnoId} group by tipo`
  const pag = (forma: string) => (pagamentos.find((p) => p.forma === forma)?.total as number | undefined) ?? 0
  const mov = (tipo: string) => (movimentos.find((m) => m.tipo === tipo)?.total as number | undefined) ?? 0
  return {
    dinheiro:
      ((t?.fundo_troco_centavos as number | undefined) ?? 0) +
      pag('dinheiro') +
      mov('suprimento') -
      mov('sangria') -
      mov('despesa'),
    pix: pag('pix'),
    debito: pag('debito'),
    credito: pag('credito'),
  }
}
