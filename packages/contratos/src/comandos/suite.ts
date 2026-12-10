import { z } from 'zod'
import { texto, uuid } from '../primitivos.js'

export const DadosSuiteIniciarLimpeza = z.strictObject({ id: uuid, suiteId: uuid })
export const DadosSuiteConcluirLimpeza = z.strictObject({ suiteId: uuid })
export const DadosSuiteBloquear = z.strictObject({ suiteId: uuid, observacao: texto(200) })
export const DadosSuiteLiberar = z.strictObject({ suiteId: uuid })
