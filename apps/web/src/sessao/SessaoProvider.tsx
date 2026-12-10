import type { Papel } from '@gestor/contratos'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { gravarCacheSessao, lerCacheSessao, lerUsuarioDoCache, limparCacheSessao } from './cache-sessao.js'
import { gravarMotelAtual, lerMotelAtual } from './motel-atual.js'
import { existeSessaoGuardada, obterSupabase } from './supabase.js'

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
    // ultimo usuario, so para a interface; sem sessao valida a API/RLS nega tudo e os comandos ficam desabilitados.
    // O cache de moteis so some em sair() e em SIGNED_OUT.
    const ultimo = lerUsuarioDoCache()
    let saiu = false
    if (!navigator.onLine && ultimo && existeSessaoGuardada()) setUsuarioId(ultimo)
    supabase.auth.getSession().then(({ data, error }) => {
      if (saiu) return
      if (data.session) setUsuarioId(data.session.user.id)
      else setUsuarioId(isAuthRetryableFetchError(error) && ultimo ? ultimo : null)
    })
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'SIGNED_OUT') {
        saiu = true
        limparCacheSessao()
        setUsuarioId(null)
      } else if (sessao) {
        setUsuarioId(sessao.user.id)
        // token renovado ou login: a leitura anterior pode ter saido sem sessao
        if (evento === 'TOKEN_REFRESHED' || evento === 'SIGNED_IN') setRede((n) => n + 1)
      }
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
    // Leitura falhou (sem rede ou sem sessao): a interface fica com o ultimo estado; a API/RLS continua mandando.
    const usarUltimaLeitura = (id: string) => setMoteis((atual) => lerCacheSessao(id) ?? atual)
    // Sem rede o supabase-js ainda tenta e espera varios segundos: com cache, a tela abre na hora.
    if (!navigator.onLine) {
      const guardado = lerCacheSessao(usuarioId)
      if (guardado) {
        setMoteis(guardado)
        setCarregadoPara(usuarioId)
        return
      }
    }
    async function ler() {
      // sem sessao a leitura sairia como anon e poderia voltar vazia: isso e falha, nao "sem motel"
      if (!(await supabase.auth.getSession()).data.session) return null
      const [perfil, membros] = await Promise.all([
        supabase.from('perfis').select('nome').eq('usuario_id', usuarioId!).maybeSingle(),
        supabase.from('membros').select('papel, moteis(id, nome, slug)').eq('usuario_id', usuarioId!).eq('ativo', true),
      ])
      if (membros.error) return null
      const linhas = (membros.data ?? []) as unknown as LinhaMembro[]
      return {
        nome: (perfil.data as { nome: string } | null)?.nome ?? '',
        lidos: linhas.flatMap((l) => (l.moteis ? [{ ...l.moteis, papel: l.papel }] : [])),
      }
    }
    ler()
      .catch(() => null)
      .then((lido) => {
        if (!ativo) return
        if (!lido) return usarUltimaLeitura(usuarioId)
        setNome(lido.nome)
        gravarCacheSessao(usuarioId, lido.lidos)
        setMoteis(lido.lidos)
      })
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
    try {
      // local: remove a sessao do aparelho antes de falar com a rede (global sem rede deixaria o token no storage)
      await obterSupabase().auth.signOut({ scope: 'local' })
    } finally {
      gravarMotelAtual(null)
      limparCacheSessao()
      setMotelId(null)
      setUsuarioId(null)
      setMoteis([])
      setNome('')
    }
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
