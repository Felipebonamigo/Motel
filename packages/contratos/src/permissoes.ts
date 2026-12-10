import type { Papel } from './papeis.js'

// docs/especificacao/04-comandos-e-api.md §3, na ordem da tabela, com os ajustes do §3.1.
// Usado tambem pelo navegador para esconder botoes; a regra que vale e a do servidor.
const DG = ['dono', 'gerente'] as const
const DGR = ['dono', 'gerente', 'recepcao'] as const
const TODOS = ['dono', 'gerente', 'recepcao', 'camareira'] as const
const NINGUEM = [] as const
const REC = ['recepcao'] as const

export const PERMISSOES = {
  'motel.configurar': { direto: ['dono'], comAprovacao: NINGUEM, evento: 'motel.configurado' },
  'membro.criar': { direto: DG, comAprovacao: NINGUEM, evento: 'membro.criado' },
  'membro.alterar': { direto: DG, comAprovacao: NINGUEM, evento: 'membro.alterado' },
  'membro.definir_pin': { direto: DG, comAprovacao: NINGUEM, evento: 'membro.pin_definido' },
  'categoria.salvar': { direto: DG, comAprovacao: NINGUEM, evento: 'categoria.salva' },
  'suite.salvar': { direto: DG, comAprovacao: NINGUEM, evento: 'suite.salva' },
  'produto.salvar': { direto: DG, comAprovacao: NINGUEM, evento: 'produto.salvo' },
  'motivo.salvar': { direto: DG, comAprovacao: NINGUEM, evento: 'motivo.salvo' },
  'tabela.salvar_rascunho': { direto: DG, comAprovacao: NINGUEM, evento: 'tabela.rascunho_salvo' },
  'tabela.publicar': { direto: ['dono'], comAprovacao: NINGUEM, evento: 'tabela.publicada' },
  'turno.abrir': { direto: DGR, comAprovacao: NINGUEM, evento: 'turno.aberto' },
  'turno.fechar': { direto: DGR, comAprovacao: NINGUEM, evento: 'turno.fechado' },
  'caixa.movimentar': { direto: DG, comAprovacao: REC, evento: 'caixa.movimentado' },
  'estadia.abrir': { direto: DGR, comAprovacao: NINGUEM, evento: 'estadia.aberta' },
  'estadia.lancar_consumo': { direto: TODOS, comAprovacao: NINGUEM, evento: 'estadia.consumo_lancado' },
  'estadia.estornar_consumo': { direto: DG, comAprovacao: REC, evento: 'estadia.consumo_estornado' },
  'estadia.alterar_pessoas': { direto: DGR, comAprovacao: NINGUEM, evento: 'estadia.pessoas_alteradas' },
  'estadia.solicitar_conta': { direto: DGR, comAprovacao: NINGUEM, evento: 'estadia.conta_solicitada' },
  'estadia.prorrogar': { direto: DGR, comAprovacao: NINGUEM, evento: 'estadia.prorrogada' },
  'estadia.ajustar': { direto: DG, comAprovacao: REC, evento: 'estadia.ajustada' },
  'estadia.trocar_suite': { direto: DGR, comAprovacao: NINGUEM, evento: 'estadia.suite_trocada' },
  'estadia.corrigir_entrada': { direto: DG, comAprovacao: REC, evento: 'estadia.entrada_corrigida' },
  'estadia.encerrar': { direto: DGR, comAprovacao: NINGUEM, evento: 'estadia.encerrada' },
  'estadia.cancelar': { direto: DG, comAprovacao: REC, evento: 'estadia.cancelada' },
  'suite.iniciar_limpeza': { direto: TODOS, comAprovacao: NINGUEM, evento: 'suite.limpeza_iniciada' },
  'suite.concluir_limpeza': { direto: TODOS, comAprovacao: NINGUEM, evento: 'suite.limpeza_concluida' },
  'suite.bloquear': { direto: DGR, comAprovacao: NINGUEM, evento: 'suite.bloqueada' },
  'suite.liberar': { direto: DGR, comAprovacao: NINGUEM, evento: 'suite.liberada' },
} as const satisfies Record<string, { direto: readonly Papel[]; comAprovacao: readonly Papel[]; evento: string }>

export type TipoComando = keyof typeof PERMISSOES

export const TIPOS_COMANDO = Object.keys(PERMISSOES) as [TipoComando, ...TipoComando[]]

export type DecisaoPermissao = 'direto' | 'aprovacao' | 'negado'

/**
 * Decide se o papel executa o comando direto, so com aprovacao, ou nunca (§3.1).
 * O pipeline usa esta funcao, nunca PERMISSOES direto. Condicoes que dependem do banco
 * (troca de suite para outra categoria, membro.alterar sobre dono/gerente) ficam nos manipuladores.
 */
export function resolverPermissao(tipo: TipoComando, papel: Papel, dados: unknown): DecisaoPermissao {
  const d = (dados ?? {}) as { tipo?: unknown; papel?: unknown }
  if (tipo === 'caixa.movimentar' && papel === 'recepcao' && d.tipo === 'suprimento') return 'direto'
  if (tipo === 'membro.criar' && papel === 'gerente' && (d.papel === 'dono' || d.papel === 'gerente')) return 'negado'
  const regra: { direto: readonly Papel[]; comAprovacao: readonly Papel[] } = PERMISSOES[tipo]
  if (regra.direto.includes(papel)) return 'direto'
  if (regra.comAprovacao.includes(papel)) return 'aprovacao'
  return 'negado'
}
