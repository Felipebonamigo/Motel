import type { ConteudoTabela, Papel, TipoEvento } from '@gestor/contratos'

export type StatusSuite = 'livre' | 'ocupada' | 'conta_solicitada' | 'suja' | 'em_limpeza' | 'manutencao'
export type ModoCobranca = 'contratado' | 'automatico' | 'ambos'
export type TipoMotivo =
  | 'desconto'
  | 'acrescimo'
  | 'cancelamento'
  | 'estorno'
  | 'sangria'
  | 'despesa'
  | 'troca_suite'
  | 'correcao_horario'
export type FormaPagamento = 'dinheiro' | 'pix' | 'debito' | 'credito'

// Instantes chegam como texto ISO (timestamptz); dinheiro, sempre em centavos inteiros.
export interface Motel {
  id: string
  nome: string
  slug: string
  fuso: string
  modoCobranca: ModoCobranca
  congelamentoMin: number
  exigirMaioridade: boolean
  fechamentoCego: boolean
}

export interface Categoria {
  id: string
  motelId: string
  nome: string
  ordem: number
  ativa: boolean
}

export interface Suite {
  id: string
  motelId: string
  categoriaId: string
  nome: string
  ordem: number
  ativa: boolean
  status: StatusSuite
  statusDesde: string
}

export interface Estadia {
  id: string
  motelId: string
  suiteId: string
  categoriaId: string
  tabelaPrecoId: string
  linhaId: string | null
  turnoEntradaId: string
  status: 'aberta' | 'encerrada' | 'cancelada'
  entradaEm: string
  contaSolicitadaEm: string | null
  saidaEm: string | null
  pessoas: number
  tipoChegada: 'carro' | 'moto' | 'pedestre' | 'app'
  maioridadeConferida: boolean
  abertaPor: string
  encerradaPor: string | null
  // preenchidos so ao encerrar (centavos inteiros)
  totalHospedagemCentavos: number | null
  totalConsumoCentavos: number | null
  totalAjustesCentavos: number | null
  totalCentavos: number | null
}

export interface Consumo {
  id: string
  motelId: string
  estadiaId: string
  produtoId: string
  descricao: string
  quantidade: number
  precoUnitCentavos: number
  totalCentavos: number
  origem: 'recepcao' | 'camareira'
  lancadoPor: string
  lancadoEm: string
  estornadoEm: string | null
}

export interface Ajuste {
  id: string
  motelId: string
  estadiaId: string
  tipo: 'desconto' | 'acrescimo'
  valorCentavos: number
  motivoId: string
  observacao: string | null
  criadoPor: string
  aprovadoPor: string | null
  criadoEm: string
}

export interface TabelaPreco {
  id: string
  motelId: string
  versao: number
  status: 'rascunho' | 'publicada' | 'arquivada'
  conteudo: ConteudoTabela
  publicadaEm: string | null
}

export interface Produto {
  id: string
  motelId: string
  nome: string
  grupo: string
  precoCentavos: number
  tipoFiscal: 'mercadoria' | 'servico'
  ativo: boolean
}

export interface Motivo {
  id: string
  motelId: string
  tipo: TipoMotivo
  descricao: string
  ativo: boolean
}

export interface Turno {
  id: string
  motelId: string
  operadorId: string
  status: 'aberto' | 'fechado'
  abertoEm: string
  fechadoEm: string | null
  fundoTrocoCentavos: number
  declarado: unknown
  esperado: unknown
  diferencaCentavos: number | null
}

export interface MovimentoCaixa {
  id: string
  motelId: string
  turnoId: string
  tipo: 'sangria' | 'suprimento' | 'despesa'
  valorCentavos: number
  motivoId: string | null
  observacao: string | null
  criadoPor: string
  aprovadoPor: string | null
  criadoEm: string
}

export interface Pagamento {
  id: string
  motelId: string
  estadiaId: string
  turnoId: string
  forma: FormaPagamento
  valorCentavos: number
  recebidoCentavos: number
  trocoCentavos: number
  recebidoPor: string
  recebidoEm: string
}

export interface Limpeza {
  id: string
  motelId: string
  suiteId: string
  estadiaId: string | null
  camareiraId: string
  iniciadaEm: string
  concluidaEm: string | null
}

/** Linha de `eventos` (somente acrescimo). `payload` nunca guarda dado de hospede (migration 0002). */
export interface Evento {
  id: number
  motelId: string
  tipo: TipoEvento
  entidadeTipo: string
  entidadeId: string
  suiteId: string | null
  atorId: string
  aprovadorId: string | null
  origem: 'manual' | 'automatico' | 'hardware'
  payload: Record<string, unknown>
  ocorridoEm: string
  registradoEm: string
}

export interface Membro {
  id: string
  usuarioId: string
  nome: string
  papel: Papel
  ativo: boolean
  temPin: boolean
}

const paraCamel = (chave: string) => chave.replace(/_([a-z])/g, (_, letra: string) => letra.toUpperCase())

/**
 * Unico ponto de conversao snake_case -> camelCase das linhas lidas do banco.
 * So as chaves da linha: o conteudo de colunas jsonb (tabela de precos, turno) segue como veio.
 */
export function deLinha<T>(linha: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(linha).map(([k, v]) => [paraCamel(k), v])) as T
}
