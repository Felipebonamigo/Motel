import type { PontoDeAprovacao } from './controle.js'
import type { Aprovacao } from './enviar.js'

export interface PedidoAprovacao {
  /** Muda a cada rodada; o dialogo remonta (limpa o PIN digitado). */
  rodada: number
  /** Mensagem da tentativa anterior (PIN errado/bloqueado) ou null. */
  erro: string | null
  /** O PIN ja foi entregue e o envio esta em curso. */
  enviado: boolean
  /** Aprovador escolhido na rodada anterior da mesma cadeia: o dialogo o mantem apos PIN errado. */
  aprovadorInicial: string | null
}

/**
 * Estado do dialogo de aprovacao, sem React. Compartilhado por todos os comandos da tela, entao cada `pedir`
 * devolve um handle: so quem abriu o dialogo (e ainda e o dono dele) consegue fecha-lo.
 */
export function criarPontoDeAprovacao(aoMudar: (pedido: PedidoAprovacao | null) => void): PontoDeAprovacao & {
  /** Resposta do dialogo: o par escolhido, ou null se cancelou. */
  responder(aprovacao: Aprovacao | null): void
} {
  let rodada = 0
  let aberta: PedidoAprovacao | null = null
  let pendente: ((a: Aprovacao | null) => void) | null = null
  let ultimoAprovador: string | null = null

  function encerrar() {
    pendente?.(null)
    pendente = null
    aberta = null
    ultimoAprovador = null
    aoMudar(null)
  }

  return {
    pedir(erro) {
      pendente?.(null) // outro comando perde o dialogo: a promessa dele resolve com null, nunca fica presa
      const minha = ++rodada
      const resposta = new Promise<Aprovacao | null>((resolve) => (pendente = resolve))
      aberta = { rodada: minha, erro, enviado: false, aprovadorInicial: ultimoAprovador }
      aoMudar(aberta)
      return {
        resposta,
        fechar() {
          if (aberta?.rodada === minha) encerrar()
        },
      }
    },
    responder(aprovacao) {
      const r = pendente
      pendente = null
      if (aprovacao && aberta) {
        ultimoAprovador = aprovacao.aprovadorId
        aberta = { ...aberta, enviado: true }
        aoMudar(aberta)
      } else {
        aberta = null
        ultimoAprovador = null
        aoMudar(null)
      }
      r?.(aprovacao)
    },
  }
}
