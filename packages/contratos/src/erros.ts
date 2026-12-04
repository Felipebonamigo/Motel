/** Regra de negocio violada. O pipeline devolve 409 com `codigo`. */
export class ErroNegocio extends Error {
  constructor(
    readonly codigo: string,
    readonly detalhes?: unknown,
  ) {
    super(codigo)
    this.name = 'ErroNegocio'
  }
}

export type CodigoPermissao = 'SEM_PERMISSAO' | 'APROVACAO_NECESSARIA' | 'PIN_INVALIDO' | 'PIN_BLOQUEADO'

/** Papel ou aprovacao insuficiente. O pipeline devolve 403 com `codigo`. */
export class ErroPermissao extends Error {
  constructor(readonly codigo: CodigoPermissao) {
    super(codigo)
    this.name = 'ErroPermissao'
  }
}
