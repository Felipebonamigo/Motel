import type { TipoComando } from '@gestor/contratos'
import type { EstadoConexao } from '../dados/conexao.js'
import { ErroComando, type Aprovacao } from './enviar.js'
import { mensagemDeErro } from './mensagens.js'

/** O dialogo de aprovacao visto pelo controle: `pedir` resolve com o par escolhido ou null se cancelou. */
export interface PontoDeAprovacao {
  /** `erro` e a mensagem da tentativa anterior (PIN errado/bloqueado) ou null na primeira vez. */
  pedir(erro: string | null): Promise<Aprovacao | null>
  fechar(): void
}

export interface DependenciasControle<T> {
  enviar(tipo: TipoComando, dados: unknown, aprovacao?: Aprovacao): Promise<T>
  aprovacao: PontoDeAprovacao
  conexao(): EstadoConexao
  aoSucesso(): void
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

  function mudar(proximo: EstadoControle) {
    estado = proximo
    ouvintes.forEach((o) => o())
  }

  const paraErro = (e: unknown) => (e instanceof ErroComando ? e : new ErroComando('ERRO_INTERNO'))

  async function tentar(dados: unknown): Promise<T | undefined> {
    let aprovacao: Aprovacao | undefined
    let mensagemAnterior: string | null = null
    for (;;) {
      try {
        return await deps.enviar(tipo, dados, aprovacao)
      } catch (e) {
        const erro = paraErro(e)
        const precisaAprovar = erro.codigo === 'APROVACAO_NECESSARIA'
        const pinRecusado = erro.codigo === 'PIN_INVALIDO' || erro.codigo === 'PIN_BLOQUEADO'
        if (!(precisaAprovar || (pinRecusado && aprovacao))) throw erro
        mensagemAnterior = pinRecusado ? mensagemDeErro(erro.codigo) : null
        const escolhida = await deps.aprovacao.pedir(mensagemAnterior)
        if (!escolhida) throw new ErroComando('APROVACAO_NECESSARIA')
        // novo envio = novo `id` de comando (enviarComando o gera a cada chamada)
        aprovacao = escolhida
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
        mudar({ enviando: false, erro: paraErro(e) })
        return undefined
      } finally {
        emCurso = false
        deps.aprovacao.fechar()
      }
    },
  }
}
