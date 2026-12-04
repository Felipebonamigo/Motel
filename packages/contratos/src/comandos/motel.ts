import { z } from 'zod'

const FUSOS = new Set(Intl.supportedValuesOf('timeZone'))

// motel.configurar — todos os campos opcionais, pelo menos um presente (04-comandos-e-api.md §3).
export const DadosMotelConfigurar = z
  .strictObject({
    nome: z.string().trim().min(1).max(80).optional(),
    fuso: z
      .string()
      .refine((f) => FUSOS.has(f), { message: 'fuso desconhecido' })
      .optional(),
    modoCobranca: z.enum(['contratado', 'automatico', 'ambos']).optional(),
    congelamentoMin: z.number().int().min(0).max(120).optional(),
    exigirMaioridade: z.boolean().optional(),
    fechamentoCego: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'informe pelo menos um campo' })

export type DadosMotelConfigurar = z.infer<typeof DadosMotelConfigurar>
