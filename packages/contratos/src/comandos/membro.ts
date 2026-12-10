import { z } from 'zod'
import { PAPEIS } from '../papeis.js'
import { texto, uuid } from '../primitivos.js'

const LOGIN = /^[a-z0-9._-]{3,30}$/

export const DadosMembroCriar = z.strictObject({
  nome: texto(80),
  login: z.union([z.string().regex(LOGIN), z.email()]),
  senhaInicial: z.string().min(8).max(72),
  papel: z.enum(PAPEIS),
})

export const DadosMembroAlterar = z
  .strictObject({ membroId: uuid, papel: z.enum(PAPEIS).optional(), ativo: z.boolean().optional() })
  .refine((d) => d.papel !== undefined || d.ativo !== undefined, { message: 'informe papel ou ativo' })

export const DadosMembroDefinirPin = z.strictObject({ pin: z.string().regex(/^\d{4,8}$/) })
