// Todos os codigos de erro que a API devolve (04-comandos-e-api.md §1, §2, §5) e os do motor de tarifas.
// A tela traduz por codigo (apps/web/src/comandos/mensagens.ts); codigo novo entra aqui antes.
export const CODIGOS_ERRO = [
  // transporte e pipeline (§1, §2)
  'ENTRADA_INVALIDA',
  'NAO_AUTENTICADO',
  'SEM_PERMISSAO',
  'APROVACAO_NECESSARIA',
  'PIN_INVALIDO',
  'PIN_BLOQUEADO',
  'ID_REUTILIZADO',
  'MUITAS_TENTATIVAS',
  'ERRO_INTERNO',
  // regras gerais e por comando (§5)
  'NAO_ENCONTRADO',
  'MOTIVO_INVALIDO',
  'NOME_DUPLICADO',
  'SUITE_OCUPADA',
  'LOGIN_DUPLICADO',
  'ULTIMO_DONO',
  'TABELA_NAO_EDITAVEL',
  'CONSUMO_JA_ESTORNADO',
  'ESTADIA_NAO_ABERTA',
  'TABELA_INVALIDA',
  'TURNO_JA_ABERTO',
  'SEM_TURNO_ABERTO',
  'SALDO_INSUFICIENTE',
  'SUITE_INDISPONIVEL',
  'SEM_TABELA_PUBLICADA',
  'MAIORIDADE_NAO_CONFERIDA',
  'MODO_COBRANCA_INVALIDO',
  'PRODUTO_INATIVO',
  'CONTA_JA_SOLICITADA',
  'CONTA_NAO_SOLICITADA',
  'DESCONTO_EXCESSIVO',
  'TROCA_EXIGE_MANTER_TARIFA',
  'HORARIO_INVALIDO',
  'TOTAL_DIVERGENTE',
  'PAGAMENTO_DIVERGENTE',
  'CANCELAMENTO_COM_CONSUMO',
  'SUITE_NAO_SUJA',
  // motor de tarifas (03-motor-de-tarifas.md §3), devolvidos com o mesmo codigo
  'INTERVALO_INVALIDO',
  'CATEGORIA_DESCONHECIDA',
  'LINHA_INDISPONIVEL',
  'SEM_TARIFA',
  'TARIFA_AMBIGUA',
  'CONVERSAO_CICLICA',
] as const

export type CodigoErro = (typeof CODIGOS_ERRO)[number]

/** Regra de negocio violada. O pipeline devolve 409 com `codigo`. */
export class ErroNegocio extends Error {
  readonly codigo: string
  readonly detalhes?: unknown
  constructor(codigo: string, detalhes?: unknown) {
    super(codigo)
    this.name = 'ErroNegocio'
    this.codigo = codigo
    this.detalhes = detalhes
  }
}

export type CodigoPermissao = 'SEM_PERMISSAO' | 'APROVACAO_NECESSARIA' | 'PIN_INVALIDO' | 'PIN_BLOQUEADO'

/** Papel ou aprovacao insuficiente. O pipeline devolve 403 com `codigo`. */
export class ErroPermissao extends Error {
  readonly codigo: CodigoPermissao
  constructor(codigo: CodigoPermissao) {
    super(codigo)
    this.name = 'ErroPermissao'
    this.codigo = codigo
  }
}
