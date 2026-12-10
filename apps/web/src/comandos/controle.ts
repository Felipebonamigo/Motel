import type { TipoComando } from '@gestor/contratos'
import type { EstadoConexao } from '../dados/conexao.js'
import { ErroComando, type Aprovacao } from './enviar.js'
import { mensagemDeErro } from './mensagens.js'

/** O dialogo de aprovacao visto pelo controle: `pedir` resolve com o par escolhido ou null se cancelou. */
export interface SolicitacaoAprovacao {
  resposta: Promise<Aprovacao | null>
  /** Fecha o dialogo SO se esta solicitacao ainda e a dona dele (o ponto e compartilhado entre comandos). */
  fechar(): void
}

export interface PontoDeAprovacao {
  /** `erro` e a mensagem da tentativa anterior (PIN errado/bloqueado) ou null na primeira vez. */
  pedir(erro: string | null): SolicitacaoAprovacao
}

export interface DependenciasControle<T> {
  enviar(tipo: TipoComando, dados: unknown, aprovacao?: Aprovacao, id?: string): Promise<T>
  aprovacao: PontoDeAprovacao
  conexao(): EstadoConexao
  aoSucesso(): void
  /** FALHA_DE_REDE: o servidor pode ter gravado; a tela rele para mostrar o que de fato entrou. */
  aoIncerto?(): void
}

export interface EstadoControle {
  enviando: boolean
  erro: ErroComando | null
}

/** Logica de `useComando` sem React: trava de envio duplo, reenvio com aprovacao, erro de conexao. */
export function criarControleComando<T>(tipo: TipoComando, deps: DependenciasControle<T>) {
  let estado: EstadoControle = { enviando: false, erro: null }
  const ouvintes = new Set<() => void>()
  // A trava e uma variavel sincrona: `estado` so chega ao React depois do proximo render.
  let emCurso = false
  let solicitacao: SolicitacaoAprovacao | null = null
  // Envelope que terminou em FALHA_DE_REDE: a retentativa com os mesmos dados reusa o id (a API e idempotente por id).
  let falhaDeRede: { dados: string; id: string } | null = null

  function mudar(proximo: EstadoControle) {
    estado = proximo
    ouvintes.forEach((o) => o())
  }

  const paraErro = (e: unknown) => (e instanceof ErroComando ? e : new ErroComando('ERRO_INTERNO'))

  async function tentar(dados: unknown): Promise<T | undefined> {
    const json = JSON.stringify(dados)
    let aprovacao: Aprovacao | undefined
    let id = falhaDeRede?.dados === json ? falhaDeRede.id : crypto.randomUUID()
    falhaDeRede = null
    solicitacao = null
    for (;;) {
      try {
        return await deps.enviar(tipo, dados, aprovacao, id)
      } catch (e) {
        const erro = paraErro(e)
        if (erro.codigo === 'FALHA_DE_REDE') falhaDeRede = { dados: json, id }
        const precisaAprovar = erro.codigo === 'APROVACAO_NECESSARIA'
        const pinRecusado = erro.codigo === 'PIN_INVALIDO' || erro.codigo === 'PIN_BLOQUEADO'
        if (!(precisaAprovar || (pinRecusado && aprovacao))) throw erro
        solicitacao = deps.aprovacao.pedir(pinRecusado ? mensagemDeErro(erro.codigo) : null)
        const escolhida = await solicitacao.resposta
        if (!escolhida) throw new ErroComando('APROVACAO_NECESSARIA')
        aprovacao = escolhida
        id = crypto.randomUUID() // reenvio apos aprovacao e um comando novo
      }
    }
  }

  return {
    estado: () => estado,
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte)
      return () => void ouvintes.delete(ouvinte)
    },
    limpar() {
      if (estado.erro) mudar({ ...estado, erro: null })
    },
    async enviar(dados: unknown): Promise<T | undefined> {
      if (emCurso) return undefined
      if (deps.conexao() === 'sem_conexao') {
        mudar({ enviando: false, erro: new ErroComando('SEM_CONEXAO') })
        return undefined
      }
      emCurso = true
      mudar({ enviando: true, erro: null })
      try {
        const resultado = await tentar(dados)
        deps.aoSucesso()
        mudar({ enviando: false, erro: null })
        return resultado
      } catch (e) {
        const erro = paraErro(e)
        if (erro.codigo === 'FALHA_DE_REDE') deps.aoIncerto?.()
        mudar({ enviando: false, erro })
        return undefined
      } finally {
        emCurso = false
        solicitacao?.fechar()
      }
    },
  }
}
