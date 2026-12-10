import type { JanelaSemanal } from './tipos.js'

export const MINUTOS_SEMANA = 7 * 1440

/** Regra do §4 passo 5: [inicio, fim); inicio == fim e a semana inteira; inicio > fim cruza a virada. */
export function janelaContem(j: JanelaSemanal, minutoDaSemana: number): boolean {
  if (j.inicio === j.fim) return true
  if (j.inicio < j.fim) return j.inicio <= minutoDaSemana && minutoDaSemana < j.fim
  return minutoDaSemana >= j.inicio || minutoDaSemana < j.fim
}
