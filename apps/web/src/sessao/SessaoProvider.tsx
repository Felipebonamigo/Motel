import type { Papel } from '@gestor/contratos'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { gravarCacheSessao, lerCacheSessao, lerUsuarioDoCache, limparCacheSessao } from './cache-sessao.js'
import { gravarMotelAtual, lerMotelAtual } from './motel-atual.js'
import { obterSupabase } from './supabase.js'

export interface MotelDaSessao {
  id: string
  nome: string
  slug: string
  papel: Papel
}

export interface Sessao {
  usuario: { id: string; nome: string } | null
  motel: { id: string; nome: string; slug: string } | null
  papel: Papel | null
  moteis: MotelDaSessao[]
  escolherMotel(id: string): void
  sair(): Promise<void>
  carregando: boolean
}

const Contexto = createContext<Sessao | null>(null)

type LinhaMembro = { papel: Papel; moteis: { id: string; nome: string; slug: string } | null }

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [usuarioId, setUsuarioId] = useState<string | null | undefined>(undefined)
  const [nome, setNome] = useState('')
  const [moteis, setMoteis] = useState<MotelDaSessao[]>([])
  const [motelId, setMotelId] = useState<string | null>(lerMotelAtual())
  // usuario cujos dados (perfil, moteis) ja chegaram; diferente de usuarioId = carregando
  const [carregadoPara, setCarregadoPara] = useState<string | null>(null)
  // a rede voltou: refaz a leitura que o cache cobriu
  const [rede, setRede] = useState(0)
  useEffect(() => {
    const voltou = () => setRede((n) => n + 1)
    addEventListener('online', voltou)
    return () => removeEventListener('online', voltou)
  }, [])

  // So guarda o id aqui: chamar o Supabase dentro de onAuthStateChange pode travar o cliente.
  useEffect(() => {
    const supabase = obterSupabase()
    // Sessao nula por falha de rede (token vencido e refresh impossivel) nao e logout: a casca abre com o
    // ultimo usuario, so para a interface; sem sessao valida nenhum comando e aceito (API/RLS) e a conexao esta caida.
    const ultimo = lerUsuarioDoCache()
    if (!navigator.onLine && ultimo) setUsuarioId(ultimo)
    supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) setUsuarioId(data.session.user.id)
      else setUsuarioId(error && ultimo ? ultimo : null)
    })
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'SIGNED_OUT') {
        limparCacheSessao()
        setUsuarioId(null)
      } else if (sessao) setUsuarioId(sessao.user.id)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!usuarioId) {
      setNome('')
      setMoteis([])
      setCarregadoPara(null)
      return
    }
    let ativo = true
    const supabase = obterSupabase()
    // Leitura falhou (sem rede): so a interface usa a ultima lista deste usuario; a API/RLS continua mandando.
    const usarUltimaLeitura = (id: string) => setMoteis(lerCacheSessao(id) ?? [])
    // Sem rede o supabase-js ainda tenta e espera varios segundos: com cache, a tela abre na hora.
    if (!navigator.onLine) {
      const guardado = lerCacheSessao(usuarioId)
      if (guardado) {
        setMoteis(guardado)
        setCarregadoPara(usuarioId)
        return
      }
    }
    Promise.all([
      supabase.from('perfis').select('nome').eq('usuario_id', usuarioId).maybeSingle(),
      supabase.from('membros').select('papel, moteis(id, nome, slug)').eq('usuario_id', usuarioId).eq('ativo', true),
    ])
      .then(
        ([perfil, membros]) => {
          if (!ativo) return
          setNome((perfil.data as { nome: string } | null)?.nome ?? '')
          if (membros.error) return usarUltimaLeitura(usuarioId)
          const linhas = (membros.data ?? []) as unknown as LinhaMembro[]
          const lidos = linhas.flatMap((l) => (l.moteis ? [{ ...l.moteis, papel: l.papel }] : []))
          gravarCacheSessao(usuarioId, lidos)
          setMoteis(lidos)
        },
        () => ativo && usarUltimaLeitura(usuarioId),
      )
      .finally(() => ativo && setCarregadoPara(usuarioId))
    return () => {
      ativo = false
    }
  }, [usuarioId, rede])

  const escolherMotel = useCallback((id: string) => {
    gravarMotelAtual(id)
    setMotelId(id)
  }, [])

  const sair = useCallback(async () => {
    await obterSupabase().auth.signOut()
    gravarMotelAtual(null)
    limparCacheSessao()
    setMotelId(null)
  }, [])

  const valor = useMemo<Sessao>(() => {
    // motel escolhido; com um motel so, ele e o atual
    const atual = moteis.find((m) => m.id === motelId) ?? (moteis.length === 1 ? moteis[0] : undefined)
    return {
      usuario: usuarioId ? { id: usuarioId, nome } : null,
      motel: atual ? { id: atual.id, nome: atual.nome, slug: atual.slug } : null,
      papel: atual?.papel ?? null,
      moteis,
      escolherMotel,
      sair,
      carregando: usuarioId === undefined || (usuarioId !== null && carregadoPara !== usuarioId),
    }
  }, [usuarioId, nome, moteis, motelId, carregadoPara, escolherMotel, sair])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): Sessao {
  const s = useContext(Contexto)
  if (!s) throw new Error('useSessao fora de <SessaoProvider>')
  return s
}
