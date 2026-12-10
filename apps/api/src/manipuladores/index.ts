import type { TipoComando } from '@gestor/contratos'
import type { Manipulador } from './contexto.js'
import { configurarMotel } from './motel.js'

export type { Contexto, Manipulador } from './contexto.js'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada manipulador recebe os dados ja validados pelo schema do tipo
// Partial ate a Fase 1B (Task 17): tipo sem manipulador vira 400 no pipeline.
export const manipuladores: Partial<Record<TipoComando, Manipulador<any>>> = {
  'motel.configurar': configurarMotel,
}
