import { z } from 'zod'
import { centavos, centavosPositivos, instanteIso, texto, uuid } from '../primitivos.js'

const pessoas = z.number().int().min(1).max(20)

export const DadosEstadiaAbrir = z.strictObject({
  id: uuid,
  suiteId: uuid,
  // id da linha dentro do documento da tabela de precos, nao uuid
  linhaId: z.string().min(1).max(80).nullable().optional(),
  pessoas,
  tipoChegada: z.enum(['carro', 'moto', 'pedestre', 'app']),
  maioridadeConferida: z.boolean(),
})
export const DadosEstadiaLancarConsumo = z.strictObject({
  id: uuid,
  estadiaId: uuid,
  produtoId: uuid,
  quantidade: z.number().int().min(1).max(99),
})
export const DadosEstadiaEstornarConsumo = z.strictObject({ consumoId: uuid, motivoId: uuid })
export const DadosEstadiaAlterarPessoas = z.strictObject({ estadiaId: uuid, pessoas })
export const DadosEstadiaSolicitarConta = z.strictObject({ estadiaId: uuid })
export const DadosEstadiaProrrogar = z.strictObject({ estadiaId: uuid })
export const DadosEstadiaAjustar = z.strictObject({
  id: uuid,
  estadiaId: uuid,
  tipo: z.enum(['desconto', 'acrescimo']),
  valorCentavos: centavosPositivos,
  motivoId: uuid,
  observacao: texto(200).optional(),
})
export const DadosEstadiaTrocarSuite = z.strictObject({
  estadiaId: uuid,
  novaSuiteId: uuid,
  manterTarifa: z.boolean(),
  motivoId: uuid,
})
export const DadosEstadiaCorrigirEntrada = z.strictObject({ estadiaId: uuid, novaEntradaEm: instanteIso, motivoId: uuid })

const Pagamento = z
  .strictObject({
    id: uuid,
    forma: z.enum(['dinheiro', 'pix', 'debito', 'credito']),
    valorCentavos: centavosPositivos,
    recebidoCentavos: centavosPositivos,
  })
  .refine((p) => p.recebidoCentavos >= p.valorCentavos, { message: 'recebido menor que o valor' })
  .refine((p) => p.forma === 'dinheiro' || p.recebidoCentavos === p.valorCentavos, {
    message: 'troco so em dinheiro',
  })

export const DadosEstadiaEncerrar = z.strictObject({
  estadiaId: uuid,
  totalEsperadoCentavos: centavos,
  pagamentos: z
    .array(Pagamento)
    .max(10)
    .refine((ps) => new Set(ps.map((p) => p.id)).size === ps.length, { message: 'id de pagamento repetido' }),
})
export const DadosEstadiaCancelar = z.strictObject({ estadiaId: uuid, motivoId: uuid })
