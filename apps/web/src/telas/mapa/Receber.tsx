import type { ItemConta } from '@gestor/motor-tarifas'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { CampoDinheiro } from '../../componentes/CampoDinheiro.js'
import type { FormaPagamento } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import {
  diferenca,
  paraComando,
  podeEncerrar,
  recebidoEfetivo,
  restante,
  trocoTotal,
  type LinhaPagamento,
} from './pagamentos.js'

const FORMAS: ReadonlyArray<readonly [FormaPagamento, string]> = [
  ['pix', 'Pix'],
  ['dinheiro', 'Dinheiro'],
  ['debito', 'Débito'],
  ['credito', 'Crédito'],
]
const ROTULO_DA_FORMA = new Map(FORMAS)
const MAXIMO_DE_LINHAS = 10 // `estadia.encerrar` aceita até 10 pagamentos

/** Resposta de `estadia.encerrar` que a tela usa. */
export interface Encerramento {
  totalCentavos: number
  trocoCentavos: number
  /** Itens da hospedagem como o servidor calculou ao encerrar (`calculo.itens` da resposta). */
  itens: ItemConta[]
  /** O que foi enviado (valor por forma e quanto o cliente entregou): o recibo impresso lista isto. */
  pagamentos: ReadonlyArray<{ forma: FormaPagamento; valorCentavos: number; recebidoCentavos: number }>
}

/** Resposta de `estadia.encerrar` (`apps/api/src/manipuladores/estadia-encerrar.ts`); o contrato não tipa o resultado. */
interface RespostaEncerrar {
  totalCentavos: number
  trocoCentavos: number
  calculo: { itens: ItemConta[] }
}

/** Linha em edição: `recebidoDigitado` 0 em dinheiro quer dizer "valor exato" (ver `recebidoEfetivo`). */
interface LinhaEditavel {
  id: string
  forma: FormaPagamento
  valorCentavos: number
  recebidoDigitado: number
}

function totalDivergente(erro: { codigo: string; detalhes?: unknown } | null): number | null {
  if (erro?.codigo !== 'TOTAL_DIVERGENTE') return null
  const total = (erro.detalhes as { totalCentavos?: unknown } | undefined)?.totalCentavos
  return typeof total === 'number' && Number.isSafeInteger(total) && total >= 0 ? total : null
}

/**
 * "Receber e encerrar" (05 §3.1). O total esperado enviado é o que o operador viu ao abrir (`totalVistoCentavos`);
 * se o servidor responder `TOTAL_DIVERGENTE`, a tela adota o novo total, avisa e zera a confirmação.
 */
export function Receber({
  estadiaId,
  totalVistoCentavos,
  aoVoltar,
  aoEncerrar,
}: {
  estadiaId: string
  totalVistoCentavos: number
  aoVoltar: () => void
  aoEncerrar: (r: Encerramento) => void
}) {
  const [total, setTotal] = useState(totalVistoCentavos)
  const [linhas, setLinhas] = useState<LinhaEditavel[]>([])
  const [confirmado, setConfirmado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erroTratado, setErroTratado] = useState<unknown>(null)
  const { enviar, enviando, erro, limpar } = useComando<RespostaEncerrar>('estadia.encerrar')

  // TOTAL_DIVERGENTE: adota o valor do servidor e exige reconferir (ajuste de estado na renderização, sem efeito)
  const novoTotal = erro !== erroTratado ? totalDivergente(erro) : null
  if (erro && erro !== erroTratado && novoTotal !== null) {
    setErroTratado(erro)
    setTotal(novoTotal)
    setConfirmado(false)
    setAviso(
      `O valor mudou para ${formatarCentavos(novoTotal)} (o tempo avançou). Confira e confirme de novo.`,
    )
  }

  const efetivas: LinhaPagamento[] = linhas.map((l) => ({
    id: l.id,
    forma: l.forma,
    valorCentavos: l.valorCentavos,
    recebidoCentavos: recebidoEfetivo(l.forma, l.valorCentavos, l.recebidoDigitado),
  }))
  const falta = restante(total, efetivas)
  const sobra = Math.max(0, -diferenca(total, efetivas))
  const troco = trocoTotal(efetivas)
  const fecha = podeEncerrar(total, efetivas)
  const erroVisivel = erro && erro !== erroTratado ? erro : null

  /** Toda mudança nos pagamentos desfaz a confirmação: quem confirma, confirma o que está na tela. */
  function mudar(proximas: LinhaEditavel[]) {
    setLinhas(proximas)
    setConfirmado(false)
    limpar()
  }
  const alterar = (id: string, parte: Partial<LinhaEditavel>) =>
    mudar(linhas.map((l) => (l.id === id ? { ...l, ...parte } : l)))

  async function encerrar() {
    if (!confirmado || !fecha) return
    const r = await enviar({
      estadiaId,
      totalEsperadoCentavos: total,
      pagamentos: paraComando(efetivas),
    })
    if (r !== undefined)
      aoEncerrar({
        totalCentavos: r.totalCentavos,
        trocoCentavos: r.trocoCentavos,
        itens: r.calculo.itens,
        pagamentos: efetivas.map(({ forma, valorCentavos, recebidoCentavos }) => ({ forma, valorCentavos, recebidoCentavos })),
      })
  }

  return (
    <section
      aria-label="Receber pagamento"
      className="flex flex-col gap-3 rounded-lg border border-border p-3"
    >
      <h3 className="text-lg font-semibold">Receber pagamento</h3>
      <p className="flex items-baseline justify-between gap-4">
        <span>Total a receber</span>
        <strong data-testid="total-a-receber" className="text-2xl tabular-nums">
          {formatarCentavos(total)}
        </strong>
      </p>
      {aviso && (
        <p
          role="alert"
          className="rounded-lg border border-ambar bg-ambar/15 p-2 text-sm font-medium"
        >
          {aviso}
        </p>
      )}

      {linhas.map((l, i) => {
        const nome = `Pagamento ${i + 1} (${ROTULO_DA_FORMA.get(l.forma)})`
        const efetiva = efetivas[i]!
        return (
          <div
            key={l.id}
            role="group"
            aria-label={nome}
            className="grid gap-2 rounded-lg border border-border p-3"
          >
            <p className="font-medium">{nome}</p>
            <CampoDinheiro
              rotulo="Valor"
              valor={l.valorCentavos}
              aoMudar={(v) => alterar(l.id, { valorCentavos: v })}
            />
            {l.forma === 'dinheiro' && (
              <>
                <CampoDinheiro
                  rotulo="Recebido"
                  valor={l.recebidoDigitado}
                  aoMudar={(v) => alterar(l.id, { recebidoDigitado: v })}
                />
                <p className="text-sm text-muted-foreground">
                  Deixe R$ 0,00 se o cliente deu o valor exato.
                </p>
                {efetiva.recebidoCentavos < efetiva.valorCentavos ? (
                  <p role="alert" className="text-sm text-vermelho">
                    O recebido é menor que o valor.
                  </p>
                ) : (
                  <p className="font-medium tabular-nums">
                    Troco {formatarCentavos(efetiva.recebidoCentavos - efetiva.valorCentavos)}
                  </p>
                )}
              </>
            )}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() =>
                  alterar(l.id, {
                    valorCentavos: restante(
                      total,
                      efetivas.filter((o) => o.id !== l.id),
                    ),
                  })
                }
              >
                Restante
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                aria-label={`Remover pagamento ${i + 1}`}
                onClick={() => mudar(linhas.filter((o) => o.id !== l.id))}
              >
                Remover
              </Button>
            </div>
          </div>
        )
      })}

      {linhas.length < MAXIMO_DE_LINHAS && (
        <div className="flex flex-wrap gap-2">
          {FORMAS.map(([forma, rotulo]) => (
            <Button
              key={forma}
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() =>
                mudar([
                  ...linhas,
                  { id: crypto.randomUUID(), forma, valorCentavos: 0, recebidoDigitado: 0 },
                ])
              }
            >
              Adicionar {rotulo}
            </Button>
          ))}
        </div>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt>Falta</dt>
        <dd data-testid="restante" className="text-right tabular-nums">
          {formatarCentavos(falta)}
        </dd>
        {sobra > 0 && (
          <>
            <dt>Sobra</dt>
            <dd className="text-right tabular-nums text-vermelho">{formatarCentavos(sobra)}</dd>
          </>
        )}
        {troco > 0 && (
          <>
            <dt>Troco total</dt>
            <dd data-testid="troco-total" className="text-right text-lg font-semibold tabular-nums">
              {formatarCentavos(troco)}
            </dd>
          </>
        )}
      </dl>

      {/* Sempre à vista, mesmo com o painel rolado: confirmar e encerrar terminam o atendimento.
          -bottom-4 desconta o padding do painel. */}
      <div
        data-testid="barra-encerrar"
        className="sticky -bottom-4 -mx-3 -mb-3 flex flex-col gap-3 rounded-b-lg border-t border-border bg-popover p-3"
      >
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1 size-5"
            checked={confirmado}
            disabled={!fecha}
            onChange={(e) => {
              setConfirmado(e.target.checked)
              if (e.target.checked) setAviso(null)
            }}
          />
          <span>Conferi: o cliente pagou {formatarCentavos(total)} no total.</span>
        </label>
        {erroVisivel && (
          <p role="alert" className="text-sm text-vermelho">
            {mensagemDeErro(erroVisivel.codigo)}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={enviando}
            onClick={aoVoltar}
          >
            Voltar
          </Button>
          <BotaoComando
            type="button"
            className="min-h-11 flex-1"
            enviando={enviando}
            disabled={!confirmado || !fecha}
            onClick={() => void encerrar()}
          >
            Encerrar estadia
          </BotaoComando>
        </div>
      </div>
    </section>
  )
}
