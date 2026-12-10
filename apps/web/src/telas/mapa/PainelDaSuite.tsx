import { resolverPermissao } from '@gestor/contratos'
import { rotulosDasLinhas } from '../tarifas/rotulo.js'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { StatusSuite } from '../../componentes/StatusSuite.js'
import { useConsumos, useTabelaDaEstadia } from '../../dados/consultas.js'
import { usePrevia } from '../../dados/previa.js'
import type { Estadia, Motel, Suite } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { formatarDuracao, formatarHora } from '../../formato/tempo.js'
import { useSessao } from '../../sessao/SessaoProvider.js'
import { derivadosDaEstadia } from './derivados.js'
import { PainelFora } from './PainelFora.js'
import { PainelLivre } from './PainelLivre.js'

function ContaDaEstadia({ estadia, motel, agora }: { estadia: Estadia; motel: Motel; agora: Date }) {
  const previa = usePrevia(estadia, agora)
  const tabela = useTabelaDaEstadia(estadia.tabelaPrecoId).data?.[0]?.conteudo
  const consumos = useConsumos(estadia.id).data?.filter((c) => c.estornadoEm === null) ?? []
  if (!previa || !tabela) return <p className="text-muted-foreground">Calculando…</p>
  if ('erro' in previa) return <p role="alert">{previa.erro}</p>
  const rotulos = rotulosDasLinhas(tabela.linhas, tabela.categorias)
  const d = derivadosDaEstadia(estadia, previa.calculo, agora, motel.congelamentoMin)
  const nomeDoItem = (tipo: string, linhaId: string, quantidade: number) =>
    tipo === 'base' ? (rotulos.get(linhaId) ?? 'Hospedagem') : tipo === 'excedente' ? `Excedente (${quantidade})` : 'Pessoa extra'
  const { totais } = previa
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Entrada</dt>
        <dd>{formatarHora(estadia.entradaEm, motel.fuso)}</dd>
        <dt className="text-muted-foreground">Decorrido</dt>
        <dd>{formatarDuracao(d.decorridoMin)}</dd>
        <dt className="text-muted-foreground">Linha</dt>
        <dd>{rotulos.get(previa.calculo.linhaFinalId) ?? 'Hospedagem'}</dd>
        {d.contaHaMin !== null && (
          <>
            <dt className="text-muted-foreground">Conta pedida</dt>
            <dd>
              há {d.contaHaMin} min{d.congelamentoEstourado ? ' (congelamento estourado)' : ''}
            </dd>
          </>
        )}
      </dl>
      <ul aria-label="Itens da conta" className="flex flex-col gap-1 border-t border-border pt-3">
        {previa.calculo.itens.map((i, n) => (
          <li key={n} className="flex justify-between gap-4">
            <span>{nomeDoItem(i.tipo, i.linhaTarifaId, i.quantidade)}</span>
            <span className="tabular-nums">{formatarCentavos(i.valorCentavos)}</span>
          </li>
        ))}
        {consumos.map((c) => (
          <li key={c.id} className="flex justify-between gap-4">
            <span>
              {c.descricao} × {c.quantidade}
            </span>
            <span className="tabular-nums">{formatarCentavos(c.totalCentavos)}</span>
          </li>
        ))}
        {totais.totalAjustesCentavos !== 0 && (
          <li className="flex justify-between gap-4">
            <span>Ajustes</span>
            <span className="tabular-nums">{formatarCentavos(totais.totalAjustesCentavos)}</span>
          </li>
        )}
        <li className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatarCentavos(totais.totalCentavos)}</span>
        </li>
      </ul>
    </div>
  )
}

/** Painel da suíte (05 §3). Livre, suja, em limpeza e manutenção têm ações; as de estadia chegam nas tarefas 14 a 16. */
export function PainelDaSuite({
  suite,
  categoria,
  estadia,
  motel,
  agora,
  turnoAberto,
  aoFechar,
}: {
  suite: Suite
  categoria: string
  estadia: Estadia | undefined
  motel: Motel
  agora: Date
  turnoAberto: boolean
  aoFechar: () => void
}) {
  const papel = useSessao().papel
  const podeBloquear = papel !== null && resolverPermissao('suite.bloquear', papel, {}) === 'direto'
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Suíte {suite.nome}</DialogTitle>
          <DialogDescription className="flex items-center gap-3">
            {categoria}
            <StatusSuite status={suite.status} />
          </DialogDescription>
        </DialogHeader>
        {estadia && <ContaDaEstadia estadia={estadia} motel={motel} agora={agora} />}
        {suite.status === 'livre' && (
          <PainelLivre
            suite={suite}
            motel={motel}
            agora={agora}
            turnoAberto={turnoAberto}
            podeAbrir={podeBloquear}
            aoRegistrar={aoFechar}
          />
        )}
        {(suite.status === 'suja' || suite.status === 'em_limpeza' || suite.status === 'manutencao') && (
          <PainelFora status={suite.status} suiteId={suite.id} podeBloquear={podeBloquear} />
        )}
        {estadia && <p className="text-muted-foreground">Ações da estadia: em construção.</p>}
      </DialogContent>
    </Dialog>
  )
}
