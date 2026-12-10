import { Navigate } from 'react-router'
import { rotaInicial } from '../casca/navegacao.js'
import { useSessao } from '../sessao/SessaoProvider.js'

/** `/` redireciona pelo papel (05-telas-e-fluxos.md §1). */
export function Inicio() {
  const { papel } = useSessao()
  return <Navigate to={papel ? rotaInicial(papel) : '/entrar'} replace />
}
