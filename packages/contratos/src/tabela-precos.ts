import type { TabelaPrecos } from '@gestor/motor-tarifas'
import { z } from 'zod'
import { instanteIso } from './primitivos.js'

// Forma da tabela de precos (03-motor-de-tarifas.md §3) sem `fuso` e `congelamentoMin`, que vem do motel.
// Valida so a forma (tipos, inteiros); regra de negocio e `validarTabela` do motor.
const inteiro = z.number().int()
const id = z.string().min(1).max(80)

const Janela = z.strictObject({ inicio: inteiro, fim: inteiro })
const ValorOuPercentual = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('fixo'), valorCentavos: inteiro }),
  z.strictObject({ tipo: z.literal('percentual'), percentual: inteiro }),
])

const Categoria = z.strictObject({
  id,
  nome: z.string().min(1).max(60),
  pessoasIncluidas: inteiro,
  pessoaExtra: ValorOuPercentual,
})

const Linha = z.strictObject({
  id,
  categoriaId: id,
  modalidade: z.enum(['periodo', 'pernoite', 'diaria']),
  janelasEntrada: z.array(Janela).max(50),
  precoCentavos: inteiro,
  termino: z.discriminatedUnion('tipo', [
    z.strictObject({ tipo: z.literal('duracao'), minutos: inteiro }),
    z.strictObject({ tipo: z.literal('hora_limite'), minutoDoDia: inteiro }),
  ]),
  excedente: ValorOuPercentual,
  fracaoMin: inteiro,
  toleranciaMin: inteiro,
  conversao: z.strictObject({ aposMin: inteiro, paraLinhaId: id, teto: z.boolean() }).optional(),
  baseAutomatica: z.boolean(),
})

const DataEspecial = z.strictObject({
  nome: z.string().min(1).max(60),
  inicio: instanteIso,
  fim: instanteIso,
  tratarComoDiaSemana: z.literal([0, 1, 2, 3, 4, 5, 6]),
})

export const EsquemaConteudoTabela = z.strictObject({
  datasEspeciais: z.array(DataEspecial).max(100),
  categorias: z.array(Categoria).max(50),
  linhas: z.array(Linha).max(200),
})

export type ConteudoTabela = z.infer<typeof EsquemaConteudoTabela>

/** Tabela completa para o motor: conteudo da versao + fuso e congelamento do motel. */
export function montarTabela(conteudo: ConteudoTabela, motel: { fuso: string; congelamentoMin: number }): TabelaPrecos {
  return { fuso: motel.fuso, congelamentoMin: motel.congelamentoMin, ...conteudo }
}
