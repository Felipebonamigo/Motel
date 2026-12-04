import type { Papel } from './papeis.js'

// docs/especificacao/04-comandos-e-api.md §3. Nesta fase so motel.configurar; o catalogo completo entra na Fase 1A.
// Usado tambem pelo navegador para esconder botoes; a regra que vale e a do servidor.
export const PERMISSOES = {
  'motel.configurar': { direto: ['dono'], comAprovacao: [] },
} as const satisfies Record<string, { direto: readonly Papel[]; comAprovacao: readonly Papel[] }>

export type TipoComando = keyof typeof PERMISSOES

export const TIPOS_COMANDO = Object.keys(PERMISSOES) as [TipoComando, ...TipoComando[]]

export type DecisaoPermissao = 'direto' | 'aprovacao' | 'negado'

/**
 * Decide se o papel executa o comando direto, so com aprovacao, ou nunca (§3.1).
 * O pipeline usa esta funcao, nunca PERMISSOES direto. As excecoes por `dados` entram na Fase 1A.
 */
export function resolverPermissao(tipo: TipoComando, papel: Papel, _dados: unknown): DecisaoPermissao {
  const regra: { direto: readonly Papel[]; comAprovacao: readonly Papel[] } = PERMISSOES[tipo]
  if (regra.direto.includes(papel)) return 'direto'
  if (regra.comAprovacao.includes(papel)) return 'aprovacao'
  return 'negado'
}
