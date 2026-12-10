import type { TipoComando } from '@gestor/contratos'
import { obterDispositivoId } from '../sessao/dispositivo.js'
import { lerMotelAtual } from '../sessao/motel-atual.js'

/** Erro de comando com o codigo da API (ou de cliente: SEM_CONEXAO, FALHA_DE_REDE). */
export class ErroComando extends Error {
  readonly codigo: string
  readonly detalhes?: unknown
  constructor(codigo: string, detalhes?: unknown) {
    super(codigo)
    this.name = 'ErroComando'
    this.codigo = codigo
    this.detalhes = detalhes
  }
}

export interface DependenciasEnvio {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  obterToken: () => Promise<string | null>
  obterMotelId: () => string | null
  obterDispositivoId: () => string
}

export type Aprovacao = { aprovadorId: string; pin: string }

export function criarEnviarComando(deps: DependenciasEnvio) {
  return async function enviarComando<T = unknown>(
    tipo: TipoComando,
    dados: unknown,
    aprovacao?: Aprovacao,
    /** Retentativa de um envio que terminou em FALHA_DE_REDE reusa o id; sem ele, um novo e gerado. */
    id: string = crypto.randomUUID(),
  ): Promise<T> {
    const token = await deps.obterToken()
    if (!token) throw new ErroComando('NAO_AUTENTICADO')
    const envelope = {
      id,
      tipo,
      motelId: deps.obterMotelId(),
      dispositivoId: deps.obterDispositivoId(),
      dados,
      ...(aprovacao ? { aprovacao } : {}),
    }
    let resposta: Response
    try {
      resposta = await deps.fetch('/api/comandos', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(envelope),
      })
    } catch {
      throw new ErroComando('FALHA_DE_REDE')
    }
    let corpo: { ok?: boolean; resultado?: T; erro?: { codigo?: string; detalhes?: unknown } }
    try {
      corpo = await resposta.json()
    } catch {
      throw new ErroComando('FALHA_DE_REDE')
    }
    if (resposta.ok && corpo.ok) return corpo.resultado as T
    throw new ErroComando(corpo.erro?.codigo ?? 'ERRO_INTERNO', corpo.erro?.detalhes)
  }
}

/** `enviarComando` ligado ao navegador: token da sessao, motel escolhido e este dispositivo. */
export const enviarComando = criarEnviarComando({
  fetch: (url, init) => fetch(url, init),
  obterToken: async () => {
    const { obterSupabase } = await import('../sessao/supabase.js')
    const { data } = await obterSupabase().auth.getSession()
    return data.session?.access_token ?? null
  },
  obterMotelId: lerMotelAtual,
  obterDispositivoId,
})
