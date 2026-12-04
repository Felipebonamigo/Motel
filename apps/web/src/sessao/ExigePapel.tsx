import type { Papel } from '@gestor/contratos'
import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useSessao } from './SessaoProvider.js'

/** Sem sessao ou sem motel: /entrar. Papel fora da lista: /. */
export function ExigePapel({ papeis, children }: { papeis: Papel[]; children: ReactNode }) {
  const { usuario, motel, papel, carregando } = useSessao()
  if (carregando) return <p className="p-6 text-slate-400">Carregando…</p>
  // sem motel escolhido (ou sem acesso a ele): volta ao login, que escolhe pelo codigo
  if (!usuario || !motel) return <Navigate to="/entrar" replace />
  if (!papel || !papeis.includes(papel)) return <Navigate to="/" replace />
  return <>{children}</>
}
