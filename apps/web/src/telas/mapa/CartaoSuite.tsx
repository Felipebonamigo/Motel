import { corDoCartao, StatusSuite } from '../../componentes/StatusSuite.js'
import { usePrevia } from '../../dados/previa.js'
import type { Estadia, Motel, Suite } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { formatarDuracao, formatarHora } from '../../formato/tempo.js'
import { derivadosDaEstadia, minutosDesde, textoHaTempo } from './derivados.js'

const EMITE_TEMPO = new Set(['suja', 'em_limpeza', 'manutencao'])

function Marca({ texto, perigo }: { texto: string; perigo?: boolean }) {
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${perigo ? 'bg-vermelho/15 text-vermelho' : 'bg-ambar/15 text-ambar'}`}>
      {texto}
    </span>
  )
}

function DadosDaEstadia({ estadia, motel, agora }: { estadia: Estadia; motel: Motel; agora: Date }) {
  const previa = usePrevia(estadia, agora)
  if (!previa) return <span className="text-sm text-muted-foreground">Calculando…</span>
  if ('erro' in previa) return <span className="text-sm text-vermelho">{previa.erro}</span>
  const d = derivadosDaEstadia(estadia, previa.calculo, agora, motel.congelamentoMin)
  return (
    <>
      <span className="text-sm tabular-nums">
        {formatarDuracao(d.decorridoMin)} · entrada {formatarHora(estadia.entradaEm, motel.fuso)}
      </span>
      <span className="text-lg font-semibold tabular-nums">{formatarCentavos(previa.totais.totalCentavos)}</span>
      <span className="flex flex-wrap gap-1">
        {d.excedida && <Marca texto="Excedida" perigo />}
        {d.contaHaMin !== null && <Marca texto={`Conta há ${d.contaHaMin} min`} />}
        {d.congelamentoEstourado && <Marca texto="Congelamento estourado" perigo />}
      </span>
    </>
  )
}

/** Cartão de uma suíte (05 §3): status com rótulo e ícone, e o que importa para o status. */
export function CartaoSuite({
  suite,
  categoria,
  estadia,
  motel,
  agora,
  aoAbrir,
}: {
  suite: Suite
  categoria: string
  estadia: Estadia | undefined
  motel: Motel
  agora: Date
  aoAbrir: () => void
}) {
  return (
    <li data-suite-id={suite.id} className="list-none">
      <button
        type="button"
        data-cartao
        onClick={aoAbrir}
        className={`flex h-full min-h-28 w-full flex-col items-start gap-1 rounded-lg border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 ${corDoCartao(suite.status)}`}
      >
        <span className="flex w-full items-baseline justify-between gap-2">
          <span className="text-lg font-semibold">{suite.nome}</span>
          <span className="text-xs text-foreground/80">{categoria}</span>
        </span>
        <StatusSuite status={suite.status} />
        {estadia && (suite.status === 'ocupada' || suite.status === 'conta_solicitada') && (
          <DadosDaEstadia estadia={estadia} motel={motel} agora={agora} />
        )}
        {EMITE_TEMPO.has(suite.status) && (
          <span className="text-sm text-foreground/80">{textoHaTempo(minutosDesde(suite.statusDesde, agora))}</span>
        )}
      </button>
    </li>
  )
}
