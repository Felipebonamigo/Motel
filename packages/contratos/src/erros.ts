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
