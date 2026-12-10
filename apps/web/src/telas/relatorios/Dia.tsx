import { useState } from 'react'
import { Carregando, ErroDeLeitura } from '../../componentes/EstadosDeTela.js'
import {
  LIMITE_RELATORIO,
  useEstadiasDoPeriodo,
  useMotel,
  usePagamentosDoPeriodo,
  useSuites,
} from '../../dados/consultas.js'
import { useAgora } from '../../dados/relogio.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { ROTULO_FORMA } from '../caixa/Fechamento.js'
import { FORMAS } from '../caixa/resumo.js'
import { diaNoFuso, limitesDoDia, resumoDoDia } from './calculos.js'

function Indicador({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
      <dt className="text-sm text-muted-foreground">{rotulo}</dt>
      <dd className="text-xl font-semibold">{valor}</dd>
    </div>
  )
}

/** Faturamento e ocupação do dia no fuso do motel (05-telas-e-fluxos.md §1, `/relatorios/dia`). Só leitura. */
export function Dia() {
  const agora = useAgora(60_000)
  const motel = useMotel()
  const [escolhido, setEscolhido] = useState<string | null>(null)
  if (motel.isPending) return <Carregando />
  if (motel.isError) return <ErroDeLeitura aoTentar={() => void motel.refetch()} />
  const data = escolhido ?? diaNoFuso(agora, motel.data.fuso)
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Dia</h1>
      <label className="flex max-w-xs flex-col gap-1 text-sm">
        Data
        <input
          type="date"
          value={data}
          onChange={(e) => e.target.value && setEscolhido(e.target.value)}
          className="min-h-11 rounded-md border border-border bg-background px-3"
        />
      </label>
      <ResumoDaData data={data} fuso={motel.data.fuso} />
    </section>
  )
}

function ResumoDaData({ data, fuso }: { data: string; fuso: string }) {
  const { inicio, fim } = limitesDoDia(data, fuso)
  const estadias = useEstadiasDoPeriodo(inicio, fim)
  const pagamentos = usePagamentosDoPeriodo(inicio, fim)
  const suites = useSuites()

  if (estadias.isPending || pagamentos.isPending || suites.isPending) return <Carregando />
  if (estadias.isError || pagamentos.isError || suites.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler o dia."
        aoTentar={() => {
          void estadias.refetch()
          void pagamentos.refetch()
          void suites.refetch()
        }}
      />
    )
  }
  const r = resumoDoDia(estadias.data, pagamentos.data, suites.data.filter((s) => s.ativa).length)
  const truncado = estadias.data.length >= LIMITE_RELATORIO || pagamentos.data.length >= LIMITE_RELATORIO

  return (
    <>
      {truncado && (
        <p role="alert" className="text-sm text-vermelho">
          Há mais de {LIMITE_RELATORIO} registros neste dia: os totais abaixo estão incompletos.
        </p>
      )}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Indicador rotulo="Faturamento" valor={formatarCentavos(r.faturamentoCentavos)} />
        <Indicador rotulo="Estadias encerradas" valor={String(r.estadias)} />
        <Indicador rotulo="Estadias canceladas" valor={String(r.canceladas)} />
        <Indicador rotulo="Ticket médio" valor={formatarCentavos(r.ticketMedioCentavos)} />
        <Indicador rotulo="Giro (estadias por suíte)" valor={r.giro} />
        <Indicador rotulo="Hospedagem" valor={formatarCentavos(r.hospedagemCentavos)} />
        <Indicador rotulo="Consumo" valor={formatarCentavos(r.consumoCentavos)} />
        <Indicador rotulo="Ajustes" valor={formatarCentavos(r.ajustesCentavos)} />
      </dl>
      <h2 className="text-lg font-medium">Recebido por forma</h2>
      <ul aria-label="Recebido por forma" className="flex flex-col gap-1">
        {FORMAS.map((f) => (
          <li key={f}>
            {ROTULO_FORMA[f]}: {formatarCentavos(r.porForma[f])}
          </li>
        ))}
      </ul>
    </>
  )
}
