import { z } from 'zod'
import { TIPOS_COMANDO } from './permissoes.js'

// docs/especificacao/04-comandos-e-api.md §1. `dados` e validado depois, pelo schema do tipo.
export const EnvelopeComando = z.strictObject({
  id: z.uuid(),
  tipo: z.enum(TIPOS_COMANDO),
  motelId: z.uuid(),
  dispositivoId: z.uuid(),
  ocorridoEm: z.iso.datetime().optional(),
  dados: z.unknown(),
  aprovacao: z.strictObject({ aprovadorId: z.uuid(), pin: z.string().regex(/^\d{4,8}$/) }).optional(),
})

export type Envelope = z.infer<typeof EnvelopeComando>
