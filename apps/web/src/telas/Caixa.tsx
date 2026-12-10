import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { BotaoComando } from '../comandos/BotaoComando.js'
import { mensagemDeErro } from '../comandos/mensagens.js'
import { useComando } from '../comandos/useComando.js'
import { CampoDinheiro } from '../componentes/CampoDinheiro.js'
import { Carregando, ErroDeLeitura, Vazio } from '../componentes/EstadosDeTela.js'
import {
  useMotel,
  useMotivos,
  useMovimentos,
  usePagamentosDoTurno,
  useTurnoAberto,
} from '../dados/consultas.js'
import type { Motel, Turno } from '../dados/tipos.js'
import { agoraSincronizado } from '../dados/relogio.js'
import { formatarCentavos } from '../formato/dinheiro.js'
import { montarFechamento } from '../impressao/documentos.js'
import { imprimir } from '../impressao/imprimir.js'
import { formatarDataHora, formatarHora } from '../formato/tempo.js'
import {
  Fechamento,
  ROTULO_FORMA,
  somaFormas,
  type ResultadoFechamento,
} from './caixa/Fechamento.js'
import { Movimento, ROTULO_MOVIMENTO, type TipoMovimento } from './caixa/Movimento.js'
import { FORMAS, resumoDoTurno } from './caixa/resumo.js'

/** Caixa do operador logado: abrir turno, movimentos e fechamento (05-telas-e-fluxos.md §5, `/caixa`). */
export function Caixa() {
  const turnos = useTurnoAberto()
  const motel = useMotel()
  const [resultado, setResultado] = useState<ResultadoFechamento | null>(null)

  if (turnos.isPending || motel.isPending) return <Carregando />
  if (turnos.isError || motel.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler o caixa."
        aoTentar={() => {
          void turnos.refetch()
          void motel.refetch()
        }}
      />
    )
  }
  // O turno fechado some da consulta de "aberto": o resultado vive aqui ate o operador dispensa-lo.
  if (resultado) return <Resultado r={resultado} motel={motel.data} aoConcluir={() => setResultado(null)} />
  const turno = turnos.data[0]
  if (!turno) return <AbrirTurno />
  return <TurnoAberto turno={turno} motel={motel.data} aoFechado={setResultado} />
}

function AbrirTurno() {
  const [fundo, setFundo] = useState(0)
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('turno.abrir')

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    const r = ESQUEMAS_DADOS['turno.abrir'].safeParse({ fundoTrocoCentavos: fundo })
    if (!r.success) return setAviso('Confira o fundo de troco.')
    setAviso(null)
    await enviar(r.data)
  }

  return (
    <section className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Caixa</h1>
      <p className="text-muted-foreground">
        Nenhum turno aberto. Informe o fundo de troco para abrir o caixa.
      </p>
      <form noValidate className="flex flex-col gap-4" onSubmit={(e) => void aoEnviar(e)}>
        <CampoDinheiro
          rotulo="Fundo de troco"
          valor={fundo}
          aoMudar={(n) => {
            limpar()
            setAviso(null)
            setFundo(n)
          }}
        />
        {(aviso ?? erro) && (
          <p role="alert" className="text-sm text-vermelho">
            {aviso ?? mensagemDeErro(erro!.codigo)}
          </p>
        )}
        <BotaoComando type="submit" enviando={enviando} className="min-h-11">
          Abrir turno
        </BotaoComando>
      </form>
    </section>
  )
}

const TIPOS: readonly TipoMovimento[] = ['sangria', 'suprimento', 'despesa']

function TurnoAberto({
  turno,
  motel,
  aoFechado,
}: {
  turno: Turno
  motel: Motel
  aoFechado: (r: ResultadoFechamento) => void
}) {
  const movimentos = useMovimentos(turno.id)
  const pagamentos = usePagamentosDoTurno(turno.id)
  const motivos = useMotivos()
  const [movendo, setMovendo] = useState<{ tipo: TipoMovimento; chave: string } | null>(null)
  const [fechando, setFechando] = useState(false)

  if (movimentos.isPending || pagamentos.isPending) return <Carregando />
  if (movimentos.isError || pagamentos.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler os movimentos do caixa."
        aoTentar={() => {
          void movimentos.refetch()
          void pagamentos.refetch()
        }}
      />
    )
  }

  const nomeDoMotivo = new Map((motivos.data ?? []).map((m) => [m.id, m.descricao]))
  const resumo = motel.fechamentoCego
    ? null
    : resumoDoTurno(turno, pagamentos.data, movimentos.data)

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">Caixa</h1>

      <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
        <h2 className="text-lg font-medium">Turno aberto</h2>
        <p>Aberto desde {formatarDataHora(turno.abertoEm, motel.fuso)}</p>
        <p>Fundo de troco: {formatarCentavos(turno.fundoTrocoCentavos)}</p>
        {resumo && (
          <>
            {FORMAS.filter((f) => f !== 'dinheiro').map((f) => (
              <p key={f}>
                Recebido em {ROTULO_FORMA[f]}: {formatarCentavos(resumo.porForma[f])}
              </p>
            ))}
            <p>Recebido em dinheiro: {formatarCentavos(resumo.porForma.dinheiro)}</p>
            <p className="font-medium">
              Dinheiro esperado: {formatarCentavos(resumo.dinheiroEsperado)}
            </p>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {TIPOS.map((t) => (
          <Button
            key={t}
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setMovendo({ tipo: t, chave: crypto.randomUUID() })}
          >
            {ROTULO_MOVIMENTO[t]}
          </Button>
        ))}
        <Button type="button" className="min-h-11" onClick={() => setFechando(true)}>
          Fechar turno
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Movimentos</h2>
        {movimentos.data.length === 0 ? (
          <Vazio texto="Nenhum movimento neste turno." />
        ) : (
          <ul aria-label="Movimentos do turno" className="flex flex-col gap-2">
            {movimentos.data.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
              >
                <span>
                  {ROTULO_MOVIMENTO[m.tipo]}
                  {m.motivoId && nomeDoMotivo.get(m.motivoId)
                    ? ` — ${nomeDoMotivo.get(m.motivoId)}`
                    : ''}
                  <span className="ml-2 text-sm text-muted-foreground">
                    {formatarHora(m.criadoEm, motel.fuso)}
                  </span>
                </span>
                <span>{formatarCentavos(m.valorCentavos)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {movendo && (
        <Movimento key={movendo.chave} tipo={movendo.tipo} aoFechar={() => setMovendo(null)} />
      )}
      {fechando && (
        <Fechamento
          aoFechar={() => setFechando(false)}
          aoConcluir={(r) => {
            setFechando(false)
            aoFechado(r)
          }}
        />
      )}
    </section>
  )
}

function Resultado({ r, motel, aoConcluir }: { r: ResultadoFechamento; motel: Motel; aoConcluir: () => void }) {
  return (
    <section className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Turno fechado</h1>
      <ul className="flex flex-col gap-1">
        {FORMAS.map((f) => (
          <li key={f}>
            {ROTULO_FORMA[f]}: esperado {formatarCentavos(r.esperado[f])}, declarado{' '}
            {formatarCentavos(r.declarado[f])}
          </li>
        ))}
      </ul>
      <p className="font-medium">Esperado: {formatarCentavos(somaFormas(r.esperado))}</p>
      <p className="font-medium">Declarado: {formatarCentavos(somaFormas(r.declarado))}</p>
      <p className="font-medium">Diferença: {formatarCentavos(r.diferencaCentavos)}</p>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() =>
          imprimir(
            montarFechamento({
              motel,
              agora: agoraSincronizado(),
              esperado: r.esperado,
              declarado: r.declarado,
              diferencaCentavos: r.diferencaCentavos,
            }),
          )
        }
      >
        Imprimir fechamento
      </Button>
      <Button type="button" className="min-h-11" onClick={aoConcluir}>
        Concluir
      </Button>
    </section>
  )
}
