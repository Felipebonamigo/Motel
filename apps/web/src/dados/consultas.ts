import type { SupabaseClient } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { ErroLeitura } from './conexao.js'
import { obterSupabase } from '../sessao/supabase.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import {
  deLinha,
  type Ajuste,
  type Categoria,
  type Consumo,
  type Estadia,
  type Evento,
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
type Resposta = { data: Linha[] | null; error: { message: string } | null; status: number }

/**
 * Base de toda lista: a RLS devolve as linhas de TODOS os moteis do usuario, entao o motel atual
 * e filtrado aqui, no cliente da consulta. As consultas por estadia/turno partem desta mesma base.
 */
export function lerDoMotel(cliente: Pick<SupabaseClient, 'from'>, tabela: string, motelId: string) {
  return cliente.from(tabela).select('*').eq('motel_id', motelId)
}
type Base = ReturnType<typeof lerDoMotel>

/** Turno aberto do operador logado (caixa.* exige "turno aberto do ator"; ha um por operador). */
export function turnoAbertoDoOperador(base: Base, usuarioId: string) {
  return base.eq('operador_id', usuarioId).eq('status', 'aberto').limit(1)
}

function lancar(erro: { message: string } | null, status: number): void {
  if (erro) throw new ErroLeitura(erro.message, status)
}

function useLista<T>(
  tabela: string,
  resto: unknown[],
  ler: (base: Base) => PromiseLike<Resposta>,
  opcoes: { habilitada?: boolean; staleTime?: number; releitura?: number | false } = {},
) {
  const motelId = useSessao().motel?.id ?? null
  return useQuery({
    queryKey: motelId ? chave(motelId, tabela, ...resto) : ['motel', null, tabela, ...resto],
    queryFn: async (): Promise<T[]> => {
      const { data, error, status } = await ler(lerDoMotel(obterSupabase(), tabela, motelId!))
      lancar(error, status)
      return (data ?? []).map((l) => deLinha<T>(l))
    },
    enabled: !!motelId && (opcoes.habilitada ?? true),
    refetchInterval: opcoes.releitura ?? RELEITURA_MS,
    ...(opcoes.staleTime !== undefined ? { staleTime: opcoes.staleTime } : {}),
  })
}

const db = () => obterSupabase()

export function useMotel() {
  const motelId = useSessao().motel?.id ?? null
  return useQuery({
    queryKey: motelId ? chave(motelId, 'moteis') : ['motel', null, 'moteis'],
    queryFn: async (): Promise<Motel> => {
      const { data, error, status } = await db()
        .from('moteis')
        .select('id, nome, slug, fuso, modo_cobranca, congelamento_min, exigir_maioridade, fechamento_cego')
        .eq('id', motelId!)
        .single()
      lancar(error, status)
      if (!data) throw new ErroLeitura('moteis sem linha', status)
      return deLinha<Motel>(data)
    },
    enabled: !!motelId,
    refetchInterval: RELEITURA_MS,
  })
}

export const useSuites = () => useLista<Suite>('suites', [], (q) => q.order('ordem').order('nome'))

export const useCategorias = () => useLista<Categoria>('categorias', [], (q) => q.order('ordem'))

export const useEstadiasAbertas = () =>
  useLista<Estadia>('estadias', ['abertas'], (q) => q.eq('status', 'aberta').order('entrada_em'))

export const useConsumos = (estadiaId: string | null) =>
  useLista<Consumo>('consumos', [estadiaId], (q) => q.eq('estadia_id', estadiaId!).order('lancado_em'), {
    habilitada: !!estadiaId,
  })

export const useAjustes = (estadiaId: string | null) =>
  useLista<Ajuste>('ajustes', [estadiaId], (q) => q.eq('estadia_id', estadiaId!).order('criado_em'), {
    habilitada: !!estadiaId,
  })

export const useTabelaPublicada = () =>
  useLista<TabelaPreco>('tabelas_preco', ['publicada'], (q) => q.eq('status', 'publicada').limit(1))

/** Rascunho mais recente (versao maior); a tela de tarifas edita este. */
export const useTabelaRascunho = () =>
  useLista<TabelaPreco>('tabelas_preco', ['rascunho'], (q) =>
    q.eq('status', 'rascunho').order('versao', { ascending: false }).limit(1),
  )

/**
 * Tabela publicada nao muda: sem releitura periodica e sempre fresca. So o tempo real
 * (invalidacao de `tabelas_preco`) a relê.
 */
export const useTabelaDaEstadia = (tabelaPrecoId: string | null) =>
  useLista<TabelaPreco>('tabelas_preco', [tabelaPrecoId], (q) => q.eq('id', tabelaPrecoId!), {
    habilitada: !!tabelaPrecoId,
    staleTime: Infinity,
    releitura: false,
  })

export const useProdutos = () => useLista<Produto>('produtos', [], (q) => q.order('nome'))

export const useMotivos = (tipo?: TipoMotivo) =>
  useLista<Motivo>('motivos', [tipo ?? 'todos'], (q) => (tipo ? q.eq('tipo', tipo) : q).order('descricao'))

/** Turno aberto de quem esta logado (o de outro operador nao serve para caixa.*). */
export function useTurnoAberto() {
  const usuarioId = useSessao().usuario?.id ?? null
  return useLista<Turno>('turnos', ['aberto', usuarioId], (q) => turnoAbertoDoOperador(q, usuarioId!), {
    habilitada: !!usuarioId,
  })
}

export const useMovimentos = (turnoId: string | null) =>
  useLista<MovimentoCaixa>('movimentos_caixa', [turnoId], (q) => q.eq('turno_id', turnoId!).order('criado_em'), {
    habilitada: !!turnoId,
  })

export const usePagamentosDoTurno = (turnoId: string | null) =>
  useLista<Pagamento>('pagamentos', [turnoId], (q) => q.eq('turno_id', turnoId!).order('recebido_em'), {
    habilitada: !!turnoId,
  })

export const useLimpezasAbertas = () =>
  useLista<Limpeza>('limpezas', ['abertas'], (q) => q.is('concluida_em', null).order('iniciada_em'))

/**
 * Duas leituras unidas aqui por `usuarioId`. `membros` com colunas nomeadas: o grant e por coluna
 * e `pin_hash` nao e legivel (`select('*')` falharia). Nome vem de `perfis`.
 */
export function useMembros() {
  const motelId = useSessao().motel?.id ?? null
  return useQuery({
    queryKey: motelId ? chave(motelId, 'membros') : ['motel', null, 'membros'],
    queryFn: async (): Promise<Membro[]> => {
      const { data: linhas, error, status } = await db()
        .from('membros')
        .select('id, motel_id, usuario_id, papel, ativo, tem_pin')
        .eq('motel_id', motelId!)
        .order('criado_em')
      lancar(error, status)
      const membros = linhas ?? []
      const ids = membros.map((m) => m.usuario_id as string)
      const { data: perfis, error: erroPerfis, status: statusPerfis } = ids.length
        ? await db().from('perfis').select('usuario_id, nome').in('usuario_id', ids)
        : { data: [], error: null, status: 200 }
      lancar(erroPerfis, statusPerfis)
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

/**
 * Consumos e ajustes de uma estadia, lidos agora e sem cache (o recibo precisa do que valeu ao encerrar; encerrada,
 * essas tabelas não mudam mais). `null` se a leitura falhar: quem chama imprime o agregado.
 */
export async function lerContaDaEstadia(
  motelId: string,
  estadiaId: string,
): Promise<{ consumos: Consumo[]; ajustes: Ajuste[] } | null> {
  try {
    const [c, a] = await Promise.all([
      lerDoMotel(obterSupabase(), 'consumos', motelId).eq('estadia_id', estadiaId),
      lerDoMotel(obterSupabase(), 'ajustes', motelId).eq('estadia_id', estadiaId),
    ])
    if (c.error || a.error) return null
    return {
      consumos: (c.data ?? []).map((l) => deLinha<Consumo>(l)),
      ajustes: (a.data ?? []).map((l) => deLinha<Ajuste>(l)),
    }
  } catch {
    return null
  }
}

/** Teto de linhas por consulta de relatorio: o PostgREST corta em 1000 sem avisar, entao pedimos 1000 e avisamos. */
export const LIMITE_RELATORIO = 1000

// atalho: relatorio le ate 1000 linhas e avisa se estourar; acima disso, agregar no banco (view)
export const useTurnosFechados = () =>
  useLista<Turno>('turnos', ['fechados'], (q) => q.eq('status', 'fechado').order('fechado_em', { ascending: false }).limit(50))

/** Estadias encerradas ou canceladas com saida em [inicio, fim) (instantes ISO). */
export const useEstadiasDoPeriodo = (inicio: string, fim: string) =>
  useLista<Estadia>('estadias', ['periodo', inicio, fim], (q) =>
    q.neq('status', 'aberta').gte('saida_em', inicio).lt('saida_em', fim).order('saida_em').limit(LIMITE_RELATORIO),
  )

export const usePagamentosDoPeriodo = (inicio: string, fim: string) =>
  useLista<Pagamento>('pagamentos', ['periodo', inicio, fim], (q) =>
    q.gte('recebido_em', inicio).lt('recebido_em', fim).order('recebido_em').limit(LIMITE_RELATORIO),
  )

export const TAMANHO_PAGINA_AUDITORIA = 50

export interface FiltroDeEventos {
  /** instantes ISO: [de, ate) */
  de: string | null
  ate: string | null
  tipo: string
  atorId: string
  suiteId: string
}

/**
 * Pagina `pagina` (0, 1...) de eventos, do mais novo ao mais antigo. Le uma linha a mais que a pagina
 * para saber se existe a proxima (quem chama corta).
 */
export const useEventos = (filtro: FiltroDeEventos, pagina: number) =>
  useLista<Evento>(
    'eventos',
    [filtro, pagina],
    (q) => {
      let c = q
      if (filtro.de) c = c.gte('ocorrido_em', filtro.de)
      if (filtro.ate) c = c.lt('ocorrido_em', filtro.ate)
      if (filtro.tipo) c = c.eq('tipo', filtro.tipo)
      if (filtro.atorId) c = c.eq('ator_id', filtro.atorId)
      if (filtro.suiteId) c = c.eq('suite_id', filtro.suiteId)
      const inicio = pagina * TAMANHO_PAGINA_AUDITORIA
      return c.order('id', { ascending: false }).range(inicio, inicio + TAMANHO_PAGINA_AUDITORIA)
    },
    { releitura: false },
  )
