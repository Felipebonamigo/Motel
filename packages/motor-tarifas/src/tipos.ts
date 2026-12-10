// Contrato publico do motor (docs/especificacao/03-motor-de-tarifas.md §3). Nao renomear campo.
export type Centavos = number
export type CodigoErroTarifa =
  | 'INTERVALO_INVALIDO'
  | 'CATEGORIA_DESCONHECIDA'
  | 'LINHA_INDISPONIVEL'
  | 'SEM_TARIFA'
  | 'TARIFA_AMBIGUA'
  | 'CONVERSAO_CICLICA'

export class ErroTarifa extends Error {
  readonly codigo: CodigoErroTarifa
  constructor(codigo: CodigoErroTarifa, mensagem?: string) {
    super(mensagem ?? codigo)
    this.name = 'ErroTarifa'
    this.codigo = codigo
  }
}

export interface JanelaSemanal {
  inicio: number
  fim: number
} // [inicio, fim) em minutos da semana
export interface DataEspecial {
  nome: string
  inicio: string
  fim: string
  tratarComoDiaSemana: 0 | 1 | 2 | 3 | 4 | 5 | 6
}

export interface Categoria {
  id: string
  nome: string
  pessoasIncluidas: number
  pessoaExtra: { tipo: 'fixo'; valorCentavos: Centavos } | { tipo: 'percentual'; percentual: number }
}

export interface LinhaTarifa {
  id: string
  categoriaId: string
  modalidade: 'periodo' | 'pernoite' | 'diaria'
  janelasEntrada: JanelaSemanal[]
  precoCentavos: Centavos
  termino: { tipo: 'duracao'; minutos: number } | { tipo: 'hora_limite'; minutoDoDia: number }
  excedente: { tipo: 'fixo'; valorCentavos: Centavos } | { tipo: 'percentual'; percentual: number }
  fracaoMin: number // tamanho da fracao do excedente (15, 30, 60...)
  toleranciaMin: number // minutos perdoados apos o termino
  conversao?: { aposMin: number; paraLinhaId: string; teto: boolean }
  baseAutomatica: boolean // candidata quando ninguem escolhe a linha (modo automatico)
}

export interface TabelaPrecos {
  fuso: string // IANA, ex.: 'America/Sao_Paulo'
  congelamentoMin: number // minutos de congelamento apos "conta solicitada"
  datasEspeciais: DataEspecial[]
  categorias: Categoria[]
  linhas: LinhaTarifa[]
}

export interface EntradaCalculo {
  tabela: TabelaPrecos
  categoriaId: string
  linhaId?: string | null // preenchido = modo contratado; vazio = modo automatico
  entrada: string // ISO UTC
  agora: string // ISO UTC
  contaSolicitadaEm?: string | null
  pessoas: number
}

export interface ItemConta {
  tipo: 'base' | 'excedente' | 'pessoa_extra'
  linhaTarifaId: string
  quantidade: number
  valorCentavos: Centavos // total do item (ja multiplicado pela quantidade)
}

export interface ResultadoCalculo {
  linhaInicialId: string // linha escolhida na entrada
  linhaFinalId: string // linha efetivamente cobrada (difere se houve conversao ou teto)
  regra: 'normal' | 'conversao' | 'teto'
  itens: ItemConta[]
  totalCentavos: Centavos
  fimPrevisto: string // ISO UTC: quando acaba o tempo incluido da linha final
  minutosDecorridos: number
}
