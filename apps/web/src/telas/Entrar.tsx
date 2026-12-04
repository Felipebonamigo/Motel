import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { normalizarLogin } from '../sessao/login.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import { obterSupabase } from '../sessao/supabase.js'

const DOMINIO = import.meta.env.VITE_DOMINIO_APP ?? 'exemplo.test'

export function Entrar() {
  const { usuario, motel, carregando, escolherMotel } = useSessao()
  const navegar = useNavigate()
  const [codigo, setCodigo] = useState('')
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (!carregando && usuario && motel) return <Navigate to="/" replace />

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    const supabase = obterSupabase()
    const slug = codigo.trim().toLowerCase()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizarLogin(login, slug, DOMINIO),
      password: senha,
    })
    if (error || !data.user) {
      setEnviando(false)
      setErro('Usuário ou senha incorretos')
      return
    }
    // o codigo digitado escolhe o motel; quem nao e membro dele nao entra
    const { data: alvo } = await supabase.from('moteis').select('id').eq('slug', slug).maybeSingle()
    if (!alvo) {
      await supabase.auth.signOut()
      setEnviando(false)
      setErro('Você não tem acesso a este motel')
      return
    }
    escolherMotel((alvo as { id: string }).id)
    setEnviando(false)
    navegar('/', { replace: true })
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Gestor de Motel</h1>
      <form onSubmit={entrar} className="flex flex-col gap-4">
        <Campo rotulo="Código do motel" valor={codigo} mudar={setCodigo} autoComplete="organization" />
        <Campo rotulo="Usuário ou e-mail" valor={login} mudar={setLogin} autoComplete="username" />
        <Campo rotulo="Senha" valor={senha} mudar={setSenha} tipo="password" autoComplete="current-password" />
        {erro && (
          <p role="alert" className="text-red-400">
            {erro}
          </p>
        )}
        <button
          type="submit"
          disabled={enviando}
          className="min-h-11 rounded-lg bg-amber-400 px-4 font-semibold text-slate-950 disabled:opacity-60"
        >
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}

function Campo(p: { rotulo: string; valor: string; mudar(v: string): void; tipo?: string; autoComplete: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm text-slate-300">{p.rotulo}</span>
      <input
        required
        type={p.tipo ?? 'text'}
        value={p.valor}
        autoComplete={p.autoComplete}
        autoCapitalize="none"
        onChange={(e) => p.mudar(e.target.value)}
        className="min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3 outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      />
    </label>
  )
}
