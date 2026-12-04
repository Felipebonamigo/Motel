import { useNavigate } from 'react-router'
import { useSessao } from '../sessao/SessaoProvider.js'

export function Inicio() {
  const { usuario, motel, papel, sair } = useSessao()
  const navegar = useNavigate()
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Olá, {usuario?.nome}</h1>
      <p className="text-lg">{motel?.nome}</p>
      <p className="text-slate-400">{papel}</p>
      <button
        type="button"
        onClick={async () => {
          await sair()
          navegar('/entrar', { replace: true })
        }}
        className="min-h-11 self-start rounded-lg border border-slate-600 px-4"
      >
        Sair
      </button>
    </main>
  )
}
