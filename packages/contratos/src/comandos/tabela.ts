import { z } from 'zod'
import { uuid } from '../primitivos.js'
import { EsquemaConteudoTabela } from '../tabela-precos.js'

export const DadosTabelaSalvarRascunho = z.strictObject({ id: uuid.optional(), conteudo: EsquemaConteudoTabela })
export const DadosTabelaPublicar = z.strictObject({ id: uuid })
