import { PAPEIS } from '@gestor/contratos'
import type { MotelDaSessao } from './SessaoProvider.js'

const CHAVE = 'sessaoCache'

/**
 * Ultima lista de moteis lida (id, nome, slug, papel), so para a interface abrir sem rede (05-telas-e-fluxos.md §8).
 * Nunca autoriza nada: quem autoriza e a API/RLS. Sem token, sem dado de hospede.
 */
export function serializarCacheSessao(usuarioId: string, moteis: MotelDaSessao[]): string {
  return JSON.stringify({
    usuarioId,
    moteis: moteis.map(({ id, nome, slug, papel }) => ({ id, nome, slug, papel })),
  })
}

function ehMotel(v: unknown): v is MotelDaSessao {
  if (typeof v !== 'object' || v === null) return false
  const m = v as Record<string, unknown>
  return (
    typeof m.id === 'string' &&
    typeof m.nome === 'string' &&
    typeof m.slug === 'string' &&
    (PAPEIS as readonly unknown[]).includes(m.papel)
  )
}

/** Lista guardada para este usuario; dado corrompido, de outro usuario ou fora do formato vira null. */
export function interpretarCacheSessao(bruto: string | null, usuarioId: string): MotelDaSessao[] | null {
  if (!bruto) return null
  try {
    const v: unknown = JSON.parse(bruto)
    if (typeof v !== 'object' || v === null) return null
    const { usuarioId: dono, moteis } = v as { usuarioId?: unknown; moteis?: unknown }
    if (dono !== usuarioId || !Array.isArray(moteis) || !moteis.every(ehMotel)) return null
    return moteis.map(({ id, nome, slug, papel }) => ({ id, nome, slug, papel }))
  } catch {
    return null
  }
}

export function lerCacheSessao(usuarioId: string): MotelDaSessao[] | null {
  return interpretarCacheSessao(localStorage.getItem(CHAVE), usuarioId)
}

export function gravarCacheSessao(usuarioId: string, moteis: MotelDaSessao[]): void {
  localStorage.setItem(CHAVE, serializarCacheSessao(usuarioId, moteis))
}

export function limparCacheSessao(): void {
  localStorage.removeItem(CHAVE)
}
