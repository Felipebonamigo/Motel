import { z } from 'zod'
import { centavos, centavosPositivos, texto, uuid } from '../primitivos.js'

export const DadosTurnoAbrir = z.strictObject({ fundoTrocoCentavos: centavos })
export const DadosTurnoFechar = z.strictObject({
  declarado: z.strictObject({ dinheiro: centavos, pix: centavos, debito: centavos, credito: centavos }),
})
export const DadosCaixaMovimentar = z.strictObject({
  id: uuid,
  tipo: z.enum(['sangria', 'suprimento', 'despesa']),
  valorCentavos: centavosPositivos,
  motivoId: uuid.optional(),
  observacao: texto(200).optional(),
})
