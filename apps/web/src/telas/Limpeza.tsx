import { useMemo, useState, type ReactNode } from 'react'
import { BotaoComando } from '../comandos/BotaoComando.js'
import { mensagemDeErro } from '../comandos/mensagens.js'
import { useComando } from '../comandos/useComando.js'
import { Carregando, ErroDeLeitura, Vazio } from '../componentes/EstadosDeTela.js'
import { StatusSuite } from '../componentes/StatusSuite.js'
import {
  useCategorias,
  useEstadiasAbertas,
  useLimpezasAbertas,
  useSuites,
} from '../dados/consultas.js'
import { useAgora } from '../dados/relogio.js'
import type { Suite } from '../dados/tipos.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import { ConferirFrigobar } from './limpeza/ConferirFrigobar.js'
import { montarFila } from './limpeza/fila.js'
import { minutosDesde, textoHaTempo } from './mapa/derivados.js'

function Iniciar({ suiteId }: { suiteId: string }) {
  // id do comando nasce uma vez por cartão (idempotência na retentativa)
  const [id] = useState(() => crypto.randomUUID())
  const { enviar, enviando, erro } = useComando('suite.iniciar_limpeza')
  return (
    <>
      <BotaoComando
        className="min-h-11 px-6"
        enviando={enviando}
        onClick={() => void enviar({ id, suiteId })}
      >
        Iniciar
      </BotaoComando>
      {erro && <Erro codigo={erro.codigo} />}
    </>
  )
}

function Concluir({ suiteId }: { suiteId: string }) {
  const { enviar, enviando, erro } = useComando('suite.concluir_limpeza')
  return (
    <>
      <BotaoComando
        className="min-h-11 px-6"
        enviando={enviando}
        onClick={() => void enviar({ suiteId })}
      >
        Concluir
      </BotaoComando>
      {erro && <Erro codigo={erro.codigo} />}
    </>
  )
}

function Erro({ codigo }: { codigo: string }) {
  return (
    <p role="alert" className="w-full text-sm text-vermelho">
      {mensagemDeErro(codigo)}
    </p>
  )
}

function Item({
  suite,
  categoria,
  agora,
  acao,
}: {
  suite: Suite
  categoria: string
  agora: Date
  acao: ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-xl font-semibold">Suíte {suite.nome}</span>
        <span className="text-sm text-muted-foreground">{categoria}</span>
        <span className="flex items-center gap-2 text-sm">
          <StatusSuite status={suite.status} />
          <span className="tabular-nums text-muted-foreground">
            {textoHaTempo(minutosDesde(suite.statusDesde, agora))}
          </span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">{acao}</div>
    </li>
  )
}

/** Fila de limpeza (05 §4): a tela da camareira. Sem nenhum valor em dinheiro. */
export function Limpeza() {
  const suites = useSuites()
  const limpezas = useLimpezasAbertas()
  const estadias = useEstadiasAbertas()
  const categorias = useCategorias()
  const agora = useAgora()
  const usuarioId = useSessao().usuario?.id ?? ''

  const fila = useMemo(
    () => montarFila(suites.data ?? [], limpezas.data ?? [], usuarioId),
    [suites.data, limpezas.data, usuarioId],
  )
  const nomeDaCategoria = useMemo(
    () => new Map(categorias.data?.map((c) => [c.id, c.nome])),
    [categorias.data],
  )
  const estadiaDaSuite = useMemo(
    () => new Map(estadias.data?.map((e) => [e.suiteId, e])),
    [estadias.data],
  )

  const consultas = [suites, limpezas, estadias, categorias]
  let corpo
  if (consultas.some((c) => c.isError)) {
    corpo = (
      <ErroDeLeitura
        texto="Não foi possível ler a fila de limpeza."
        aoTentar={() => consultas.forEach((c) => void c.refetch())}
      />
    )
  } else if (consultas.some((c) => c.isPending)) {
    corpo = <Carregando />
  } else {
    corpo = (
      <>
        <section aria-label="Conferir frigobar" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Conferir frigobar</h2>
          {fila.conferir.length === 0 ? (
            <Vazio texto="Nenhuma suíte esperando conferência." />
          ) : (
            <ul className="flex flex-col gap-3 p-0">
              {fila.conferir.map((s) => {
                const estadia = estadiaDaSuite.get(s.id)
                return (
                  <Item
                    key={s.id}
                    suite={s}
                    categoria={nomeDaCategoria.get(s.categoriaId) ?? ''}
                    agora={agora}
                    acao={estadia && <ConferirFrigobar suiteNome={s.nome} estadiaId={estadia.id} />}
                  />
                )
              })}
            </ul>
          )}
        </section>
        <section aria-label="Limpar" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Limpar</h2>
          {fila.limpar.length === 0 ? (
            <Vazio texto="Nenhuma suíte para limpar." />
          ) : (
            <ul className="flex flex-col gap-3 p-0">
              {fila.limpar.map((s) => (
                <Item
                  key={s.id}
                  suite={s}
                  categoria={nomeDaCategoria.get(s.categoriaId) ?? ''}
                  agora={agora}
                  acao={
                    s.status === 'suja' ? <Iniciar suiteId={s.id} /> : <Concluir suiteId={s.id} />
                  }
                />
              ))}
            </ul>
          )}
        </section>
      </>
    )
  }

  return (
    <section className="flex flex-col gap-6 p-4">
      <h1 className="text-2xl font-semibold">Limpeza</h1>
      {corpo}
    </section>
  )
}
