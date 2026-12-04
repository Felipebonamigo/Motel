import type { ZodType } from 'zod'
import type { TipoComando } from '../permissoes.js'
import { DadosMotelConfigurar } from './motel.js'

export { DadosMotelConfigurar } from './motel.js'

/** Schema de `dados` de cada comando. */
export const ESQUEMAS_DADOS: Record<TipoComando, ZodType> = {
  'motel.configurar': DadosMotelConfigurar,
}
