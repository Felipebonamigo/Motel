import type { ZodType } from 'zod'
import type { TipoComando } from '../permissoes.js'
import { DadosMotelConfigurar } from './motel.js'

export { DadosMotelConfigurar } from './motel.js'

/** Schema de `dados` de cada comando. */
// Partial ate a Fase 1B (Task 17) devolver a exigencia de completude: tipo sem schema vira 400.
export const ESQUEMAS_DADOS: Partial<Record<TipoComando, ZodType>> = {
  'motel.configurar': DadosMotelConfigurar,
}
