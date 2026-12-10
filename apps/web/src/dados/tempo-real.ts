import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useEffect } from 'react'
import { obterSupabase } from '../sessao/supabase.js'
import { definirCanalConectado, definirUltimaLeituraFalhou, falhaDeRede } from './conexao.js'

/**
 * Tabelas cujas consultas devem ser relidas para uma mensagem `mudou` ({ payload: { tabela } }).
 * Estadia muda o status da suite, que o banco nao avisa por conta propria. Mensagem malformada: [].
 */
export function tabelasAfetadas(mensagem: unknown): string[] {
  const payload = (mensagem as { payload?: unknown } | null | undefined)?.payload
  const tabela = (payload as { tabela?: unknown } | null | undefined)?.tabela
  if (typeof tabela !== 'string' || tabela === '') return []
  return tabela === 'estadias' ? ['estadias', 'suites'] : [tabela]
}

function invalidar(consultas: QueryClient, motelId: string, tabela?: string) {
  const queryKey = tabela ? ['motel', motelId, tabela] : ['motel', motelId]
  void consultas.invalidateQueries({ queryKey })
}

/**
 * Assina o canal privado `motel:<id>` e invalida as consultas das tabelas que mudaram.
 * Tambem alimenta o estado da conexao (canal e ultima leitura). Monte uma vez, dentro do QueryClientProvider.
 */
export function useTempoReal(motelId: string | null): void {
  const consultas = useQueryClient()

  // ultima leitura: falha final de qualquer consulta do motel = sem conexao, ate a proxima leitura ok
  useEffect(() => {
    return consultas.getQueryCache().subscribe((evento) => {
      if (evento.type !== 'updated' || evento.query.queryKey[0] !== 'motel') return
      if (evento.action.type === 'error') {
        if (falhaDeRede(evento.action.error)) definirUltimaLeituraFalhou(true)
      } else if (evento.action.type === 'success') definirUltimaLeituraFalhou(false)
    })
  }, [consultas])

  useEffect(() => {
    definirUltimaLeituraFalhou(false) // outro motel: a falha do anterior nao vale
    if (!motelId) return
    const supabase = obterSupabase()
    let ativo = true
    let canal: RealtimeChannel | undefined
    let jaConectou = false

    void (async () => {
      const { data } = await supabase.auth.getSession()
      if (!ativo || !data.session) return
      // canal privado: o Realtime autoriza (RLS de realtime.messages) com o token da sessao
      await supabase.realtime.setAuth(data.session.access_token)
      if (!ativo) return
      canal = supabase
        .channel(`motel:${motelId}`, { config: { private: true } })
        .on('broadcast', { event: 'mudou' }, (mensagem) => {
          for (const tabela of tabelasAfetadas(mensagem)) invalidar(consultas, motelId, tabela)
        })
        .subscribe((status) => {
          const conectado = status === 'SUBSCRIBED'
          definirCanalConectado(conectado)
          // voltou depois de uma queda: avisos perdidos no intervalo, entao rele tudo do motel
          if (conectado && jaConectou) invalidar(consultas, motelId)
          if (conectado) jaConectou = true
        })
    })()

    return () => {
      ativo = false
      definirCanalConectado(false)
      if (canal) void supabase.removeChannel(canal)
    }
  }, [motelId, consultas])
}
