import { useMemo, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Carregando, ErroDeLeitura, Vazio } from '../componentes/EstadosDeTela.js'
import { useCategorias, useEstadiasAbertas, useMotel, useSuites, useTurnoAberto } from '../dados/consultas.js'
import { useAgora } from '../dados/relogio.js'
import type { StatusSuite } from '../dados/tipos.js'
import { CartaoSuite } from './mapa/CartaoSuite.js'
import { Contadores } from './mapa/Contadores.js'
import { contarPorStatus } from './mapa/derivados.js'
import { PainelDaSuite } from './mapa/PainelDaSuite.js'

// atalho: setas andam em ordem de leitura (direita/baixo = próximo, esquerda/cima = anterior), sem
// calcular linhas e colunas da grade; trocar por navegação 2D se a recepção sentir falta.
function andarComSetas(e: KeyboardEvent<HTMLElement>) {
  const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!passo) return
  const cartoes = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-cartao]')]
  const atual = cartoes.indexOf(document.activeElement as HTMLElement)
  if (atual < 0) return
  e.preventDefault()
  cartoes[Math.min(cartoes.length - 1, Math.max(0, atual + passo))]?.focus()
}

/** Mapa de suítes (05 §3): a tela da recepção. */
export function Mapa() {
  const suites = useSuites()
  const categorias = useCategorias()
  const estadias = useEstadiasAbertas()
  const motel = useMotel()
  const turnos = useTurnoAberto()
  const agora = useAgora()
  const [filtro, setFiltro] = useState<StatusSuite | null>(null)
  const [agrupar, setAgrupar] = useState(true)
  const [aberta, setAberta] = useState<string | null>(null)

  const ativas = useMemo(() => suites.data?.filter((s) => s.ativa) ?? [], [suites.data])
  const contagem = useMemo(() => contarPorStatus(ativas), [ativas])
  const nomeDaCategoria = useMemo(() => new Map(categorias.data?.map((c) => [c.id, c.nome])), [categorias.data])
  const estadiaDaSuite = useMemo(() => new Map(estadias.data?.map((e) => [e.suiteId, e])), [estadias.data])

  const consultas = [suites, categorias, estadias, motel, turnos]
  let corpo
  if (consultas.some((c) => c.isError)) {
    corpo = (
      <ErroDeLeitura
        texto="Não foi possível ler o mapa."
        aoTentar={() => consultas.forEach((c) => void c.refetch())}
      />
    )
  } else if (consultas.some((c) => c.isPending)) {
    corpo = <Carregando />
  } else if (ativas.length === 0) {
    corpo = <Vazio texto="Nenhuma suíte cadastrada." />
  } else {
    const visiveis = filtro ? ativas.filter((s) => s.status === filtro) : ativas
    const grupos = agrupar
      ? [...new Set(visiveis.map((s) => s.categoriaId))]
          .map((id) => ({ titulo: nomeDaCategoria.get(id) ?? 'Sem categoria', suites: visiveis.filter((s) => s.categoriaId === id) }))
          .sort((a, b) => a.suites[0]!.ordem - b.suites[0]!.ordem)
      : [{ titulo: null, suites: visiveis }]
    const painel = ativas.find((s) => s.id === aberta)
    corpo = (
      <>
        <Contadores contagem={contagem} filtro={filtro} aoFiltrar={setFiltro} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={agrupar} onChange={(e) => setAgrupar(e.target.checked)} />
          Agrupar por categoria
        </label>
        {visiveis.length === 0 && <Vazio texto="Nenhuma suíte com esse status." />}
        <div onKeyDown={andarComSetas} className="flex flex-col gap-6">
          {grupos.map((g) => (
            <section key={g.titulo ?? 'todas'} className="flex flex-col gap-2">
              {g.titulo && <h2 className="text-lg font-semibold">{g.titulo}</h2>}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 p-0">
                {g.suites.map((s) => (
                  <CartaoSuite
                    key={s.id}
                    suite={s}
                    categoria={nomeDaCategoria.get(s.categoriaId) ?? ''}
                    estadia={estadiaDaSuite.get(s.id)}
                    motel={motel.data!}
                    agora={agora}
                    aoAbrir={() => setAberta(s.id)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
        {painel && (
          <PainelDaSuite
            suite={painel}
            categoria={nomeDaCategoria.get(painel.categoriaId) ?? ''}
            estadia={estadiaDaSuite.get(painel.id)}
            motel={motel.data!}
            agora={agora}
            turnoAberto={turnos.data!.length > 0}
            aoFechar={() => setAberta(null)}
          />
        )}
      </>
    )
  }

  const semTurno = turnos.data?.length === 0
  return (
    <section className="flex flex-col gap-4 p-4">
      <h1 className="text-2xl font-semibold">Mapa</h1>
      {semTurno && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-ambar bg-ambar/15 p-3">
          <span className="font-medium">Abra o caixa para registrar entradas</span>
          <Button asChild variant="outline" className="min-h-11 px-4">
            <Link to="/caixa">Abrir caixa</Link>
          </Button>
        </div>
      )}
      {corpo}
    </section>
  )
}
