import { TIPOS_EVENTO } from '@gestor/contratos'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Carregando, ErroDeLeitura, Vazio } from '../componentes/EstadosDeTela.js'
import {
  TAMANHO_PAGINA_AUDITORIA,
  useEventos,
  useMembros,
  useMotel,
  useSuites,
  type FiltroDeEventos,
} from '../dados/consultas.js'
import { formatarDataHora } from '../formato/tempo.js'
import { descreverEvento } from './auditoria/descrever.js'
import { limitesDoDia } from './relatorios/calculos.js'

interface Campos {
  de: string
  ate: string
  tipo: string
  atorId: string
  suiteId: string
}
const SEM_FILTRO: Campos = { de: '', ate: '', tipo: '', atorId: '', suiteId: '' }

const classeCampo = 'min-h-11 rounded-md border border-border bg-background px-3'

/** Linha do tempo de eventos com filtros, 50 por página (05-telas-e-fluxos.md §1, `/auditoria`). Só leitura. */
export function Auditoria() {
  const motel = useMotel()
  const membros = useMembros()
  const suites = useSuites()
  const [campos, setCampos] = useState<Campos>(SEM_FILTRO)
  const [pagina, setPagina] = useState(0)

  const fuso = motel.data?.fuso
  const filtro: FiltroDeEventos = {
    de: fuso && campos.de ? limitesDoDia(campos.de, fuso).inicio : null,
    ate: fuso && campos.ate ? limitesDoDia(campos.ate, fuso).fim : null,
    tipo: campos.tipo,
    atorId: campos.atorId,
    suiteId: campos.suiteId,
  }
  const eventos = useEventos(filtro, pagina)

  if (motel.isPending || membros.isPending || suites.isPending) return <Carregando />
  if (motel.isError || membros.isError || suites.isError) {
    return (
      <ErroDeLeitura
        aoTentar={() => {
          void motel.refetch()
          void membros.refetch()
          void suites.refetch()
        }}
      />
    )
  }

  const mudar = (parcial: Partial<Campos>) => {
    setCampos({ ...campos, ...parcial })
    setPagina(0)
  }
  const nomes = new Map(membros.data.map((m) => [m.usuarioId, m.nome]))
  const nomeSuite = new Map(suites.data.map((s) => [s.id, s.nome]))
  const nomeDe = (id: string) => nomes.get(id) ?? 'Membro desativado'
  const haProxima = (eventos.data?.length ?? 0) > TAMANHO_PAGINA_AUDITORIA
  const pagina50 = (eventos.data ?? []).slice(0, TAMANHO_PAGINA_AUDITORIA)

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Auditoria</h1>
      <form
        aria-label="Filtros da auditoria"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="flex flex-col gap-1 text-sm">
          De
          <input type="date" className={classeCampo} value={campos.de} onChange={(e) => mudar({ de: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Até
          <input type="date" className={classeCampo} value={campos.ate} onChange={(e) => mudar({ ate: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Tipo
          <select className={classeCampo} value={campos.tipo} onChange={(e) => mudar({ tipo: e.target.value })}>
            <option value="">Todos</option>
            {TIPOS_EVENTO.map((t) => (
              <option key={t} value={t}>
                {descreverEvento({ tipo: t, payload: {} })}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Ator
          <select className={classeCampo} value={campos.atorId} onChange={(e) => mudar({ atorId: e.target.value })}>
            <option value="">Todos</option>
            {membros.data.map((m) => (
              <option key={m.id} value={m.usuarioId}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Suíte
          <select className={classeCampo} value={campos.suiteId} onChange={(e) => mudar({ suiteId: e.target.value })}>
            <option value="">Todas</option>
            {suites.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <Button type="button" variant="outline" className="min-h-11 px-4" onClick={() => mudar(SEM_FILTRO)}>
            Limpar filtros
          </Button>
        </div>
      </form>

      {eventos.isPending ? (
        <Carregando />
      ) : eventos.isError ? (
        <ErroDeLeitura aoTentar={() => void eventos.refetch()} />
      ) : pagina50.length === 0 ? (
        <Vazio texto="Nenhum evento para estes filtros." />
      ) : (
        <ul aria-label="Eventos" className="flex flex-col gap-2">
          {pagina50.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 rounded-lg border border-border p-3">
              <p className="font-medium">{descreverEvento(e)}</p>
              <p className="text-sm text-muted-foreground">
                {formatarDataHora(e.ocorridoEm, motel.data.fuso)} · {nomeDe(e.atorId)}
                {e.aprovadorId ? ` · aprovado por ${nomeDe(e.aprovadorId)}` : ''}
                {e.suiteId && nomeSuite.get(e.suiteId) ? ` · suíte ${nomeSuite.get(e.suiteId)}` : ''}
              </p>
              <details className="text-sm">
                <summary className="min-h-11 cursor-pointer py-2">Detalhes</summary>
                <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(e.payload, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ul>
      )}

      <nav aria-label="Páginas" className="flex items-center gap-3">
        <Button type="button" variant="outline" className="min-h-11 px-4" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>
          Anterior
        </Button>
        <span>Página {pagina + 1}</span>
        <Button type="button" variant="outline" className="min-h-11 px-4" disabled={!haProxima} onClick={() => setPagina(pagina + 1)}>
          Próxima
        </Button>
      </nav>
    </section>
  )
}
