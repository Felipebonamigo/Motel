import type { ConteudoTabela } from '@gestor/contratos'
import type { Previa } from '../../dados/previa.js'
import type { Ajuste, Consumo } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { rotulosDasLinhas } from '../tarifas/rotulo.js'
import { linhasDaConta } from './linhas-da-conta.js'

/**
 * Conta item a item de uma estadia (05 §3): hospedagem do motor, consumos, ajustes e total. Reutilizada no
 * painel, no recebimento e no recibo. Os valores vêm de `calcularPrevia` (motor + `somarConta`); aqui só se nomeia.
 */
export function ContaDetalhada({
  previa,
  tabela,
  consumos,
  ajustes,
}: {
  previa: Previa
  /** Tabela da estadia: dá o rótulo da linha cobrada. */
  tabela: Pick<ConteudoTabela, 'linhas' | 'categorias'>
  consumos: readonly Consumo[]
  ajustes: readonly Ajuste[]
}) {
  const linhas = linhasDaConta({
    itens: previa.calculo.itens,
    rotulos: rotulosDasLinhas(tabela.linhas, tabela.categorias),
    consumos,
    ajustes,
  })
  return (
    <ul aria-label="Itens da conta" className="flex flex-col gap-1 border-t border-border pt-3">
      {linhas.map((l) => (
        <li key={l.chave} className="flex justify-between gap-4">
          {l.estornado ? (
            <>
              <span>
                <del>{l.rotulo}</del> <span className="text-sm text-muted-foreground">estornado</span>
              </span>
              <del className="tabular-nums text-muted-foreground">{formatarCentavos(l.valorCentavos)}</del>
            </>
          ) : (
            <>
              <span>{l.rotulo}</span>
              <span className="tabular-nums">{formatarCentavos(l.valorCentavos)}</span>
            </>
          )}
        </li>
      ))}
      <li className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{formatarCentavos(previa.totais.totalCentavos)}</span>
      </li>
    </ul>
  )
}
