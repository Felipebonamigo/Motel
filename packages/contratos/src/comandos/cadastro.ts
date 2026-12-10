import { z } from 'zod'
import { centavos, texto, uuid } from '../primitivos.js'

const ordem = z.number().int().min(0).max(9999)
export const TIPOS_MOTIVO = [
  'desconto',
  'acrescimo',
  'cancelamento',
  'estorno',
  'sangria',
  'despesa',
  'troca_suite',
  'correcao_horario',
] as const

export const DadosCategoriaSalvar = z.strictObject({ id: uuid.optional(), nome: texto(60), ordem, ativa: z.boolean() })
export const DadosSuiteSalvar = z.strictObject({
  id: uuid.optional(),
  nome: texto(60),
  categoriaId: uuid,
  ordem,
  ativa: z.boolean(),
})
export const DadosProdutoSalvar = z.strictObject({
  id: uuid.optional(),
  nome: texto(60),
  grupo: texto(60),
  precoCentavos: centavos,
  tipoFiscal: z.enum(['mercadoria', 'servico']),
  ativo: z.boolean(),
})
export const DadosMotivoSalvar = z.strictObject({
  id: uuid.optional(),
  tipo: z.enum(TIPOS_MOTIVO),
  descricao: texto(60),
  ativo: z.boolean(),
})
