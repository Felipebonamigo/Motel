import { useQuery } from '@tanstack/react-query'
import { obterSupabase } from '../sessao/supabase.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import {
  deLinha,
  type Ajuste,
  type Categoria,
  type Consumo,
  type Estadia,
  type Limpeza,
  type Membro,
  type Motel,
  type Motivo,
  type MovimentoCaixa,
  type Pagamento,
  type Produto,
  type Suite,
  type TabelaPreco,
  type TipoMotivo,
  type Turno,
} from './tipos.js'

/** Chave de TODA consulta: a invalidacao do tempo real e do envio de comando casa por prefixo (`['motel', id, tabela]`). */
export function chave(motelId: string, tabela: string, ...resto: unknown[]): unknown[] {
  return ['motel', motelId, tabela, ...resto]
}

const RELEITURA_MS = 30_000

type Linha = Record<string, unknown>
type Resposta = { data: Linha[] | null; error: Error | null }

/** Lista sob RLS: o filtro por motel e do banco; a chave so isola o cache. */
function useLista<T>(
  tabela: string,
  resto: unknown[],
  ler: (motelId: string) => PromiseLike<Resposta>,
  opcoes: { habilitada?: boolean; staleTime?: number } = {},
) {
  const motelId = useSessao().motel?.id ?? null
  return useQuery({
    queryKey: motelId ? chave(motelId, tabela, ...resto) : ['motel', null, tabela, ...resto],
    queryFn: async (): Promise<T[]> => {
      const { data, error } = await ler(motelId!)
      if (error) throw error
      return (data ?? []).map((l) => deLinha<T>(l))
    },
    enabled: !!motelId && (opcoes.habilitada ?? true),
    refetchInterval: RELEITURA_MS,
    ...(opcoes.staleTime !== undefined ? { staleTime: opcoes.staleTime } : {}),
  })
}

const db = () => obterSupabase()

export function useMotel() {
  const motelId = useSessao().motel?.id ?? null
  return useQuery({
    queryKey: motelId ? chave(motelId, 'moteis') : ['motel', null, 'moteis'],
    queryFn: async (): Promise<Motel> => {
      const { data, error } = await db()
        .from('moteis')
        .select('id, nome, slug, fuso, modo_cobranca, congelamento_min, exigir_maioridade, fechamento_cego')
        .eq('id', motelId!)
        .single()
      if (error) throw error
      return deLinha<Motel>(data)
    },
    enabled: !!motelId,
    refetchInterval: RELEITURA_MS,
  })
}

export const useSuites = () =>
  useLista<Suite>('suites', [], () => db().from('suites').select('*').order('ordem').order('nome'))

export const useCategorias = () =>
  useLista<Categoria>('categorias', [], () => db().from('categorias').select('*').order('ordem'))

export const useEstadiasAbertas = () =>
  useLista<Estadia>('estadias', ['abertas'], () =>
    db().from('estadias').select('*').eq('status', 'aberta').order('entrada_em'),
  )

export const useConsumos = (estadiaId: string | null) =>
  useLista<Consumo>(
    'consumos',
    [estadiaId],
    () => db().from('consumos').select('*').eq('estadia_id', estadiaId!).order('lancado_em'),
    { habilitada: !!estadiaId },
  )

export const useAjustes = (estadiaId: string | null) =>
  useLista<Ajuste>(
    'ajustes',
    [estadiaId],
    () => db().from('ajustes').select('*').eq('estadia_id', estadiaId!).order('criado_em'),
    { habilitada: !!estadiaId },
  )

export const useTabelaPublicada = () =>
  useLista<TabelaPreco>('tabelas_preco', ['publicada'], () =>
    db().from('tabelas_preco').select('*').eq('status', 'publicada').limit(1),
  )

/** A tabela de uma estadia nao muda depois de publicada: lida uma vez (o tempo real ainda a invalida). */
export const useTabelaDaEstadia = (tabelaPrecoId: string | null) =>
  useLista<TabelaPreco>(
    'tabelas_preco',
    [tabelaPrecoId],
    () => db().from('tabelas_preco').select('*').eq('id', tabelaPrecoId!),
    { habilitada: !!tabelaPrecoId, staleTime: Infinity },
  )

export const useProdutos = () =>
  useLista<Produto>('produtos', [], () => db().from('produtos').select('*').order('nome'))

export const useMotivos = (tipo?: TipoMotivo) =>
  useLista<Motivo>('motivos', [tipo ?? 'todos'], () => {
    const consulta = db().from('motivos').select('*').order('descricao')
    return tipo ? consulta.eq('tipo', tipo) : consulta
  })

export const useTurnoAberto = () =>
  useLista<Turno>('turnos', ['aberto'], () => db().from('turnos').select('*').eq('status', 'aberto').limit(1))

export const useMovimentos = (turnoId: string | null) =>
  useLista<MovimentoCaixa>(
    'movimentos_caixa',
    [turnoId],
    () => db().from('movimentos_caixa').select('*').eq('turno_id', turnoId!).order('criado_em'),
    { habilitada: !!turnoId },
  )

export const usePagamentosDoTurno = (turnoId: string | null) =>
  useLista<Pagamento>(
    'pagamentos',
    [turnoId],
    () => db().from('pagamentos').select('*').eq('turno_id', turnoId!).order('recebido_em'),
    { habilitada: !!turnoId },
  )

export const useLimpezasAbertas = () =>
  useLista<Limpeza>('limpezas', ['abertas'], () =>
    db().from('limpezas').select('*').is('concluida_em', null).order('iniciada_em'),
  )

/**
 * Duas leituras unidas aqui por `usuarioId`. `membros` com colunas nomeadas: o grant e por coluna
 * e `pin_hash` nao e legivel (`select('*')` falharia). Nome vem de `perfis`.
 */
export function useMembros() {
  const motelId = useSessao().motel?.id ?? null
  return useQuery({
    queryKey: motelId ? chave(motelId, 'membros') : ['motel', null, 'membros'],
    queryFn: async (): Promise<Membro[]> => {
      const { data: linhas, error } = await db()
        .from('membros')
        .select('id, motel_id, usuario_id, papel, ativo, tem_pin')
        .eq('motel_id', motelId!)
        .order('criado_em')
      if (error) throw error
      const membros = linhas ?? []
      const ids = membros.map((m) => m.usuario_id as string)
      const { data: perfis, error: erroPerfis } = ids.length
        ? await db().from('perfis').select('usuario_id, nome').in('usuario_id', ids)
        : { data: [], error: null }
      if (erroPerfis) throw erroPerfis
      const nomes = new Map((perfis ?? []).map((p) => [p.usuario_id as string, p.nome as string]))
      return membros.map((m) => ({
        id: m.id as string,
        usuarioId: m.usuario_id as string,
        nome: nomes.get(m.usuario_id as string) ?? '',
        papel: m.papel as Membro['papel'],
        ativo: m.ativo as boolean,
        temPin: m.tem_pin as boolean,
      }))
    },
    enabled: !!motelId,
    refetchInterval: RELEITURA_MS,
  })
}
