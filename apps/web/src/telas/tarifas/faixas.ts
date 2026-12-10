import type { JanelaSemanal } from '@gestor/motor-tarifas'

// Faixa = janela semanal na linguagem do dono: dia (0 = domingo) e hora "HH:MM".
export interface Faixa {
  deDia: number
  deHora: string
  ateDia: number
  ateHora: string
}

const MIN_DIA = 1440
const MIN_SEMANA = 7 * MIN_DIA
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const
export const NOMES_DOS_DIAS: readonly string[] = DIAS

function minutosDaHora(hora: string): number {
  const [h = '0', m = '0'] = hora.split(':')
  return Number(h) * 60 + Number(m)
}

function horaDosMinutos(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}`
}

export function janelaDeFaixa(f: Faixa): JanelaSemanal {
  return {
    inicio: f.deDia * MIN_DIA + minutosDaHora(f.deHora),
    fim: f.ateDia * MIN_DIA + minutosDaHora(f.ateHora),
  }
}

/** Início igual ao fim é a semana inteira (convenção do motor). */
export function faixaDeJanela(j: JanelaSemanal): Faixa | 'semana_inteira' {
  if (j.inicio === j.fim) return 'semana_inteira'
  return {
    deDia: Math.floor(j.inicio / MIN_DIA),
    deHora: horaDosMinutos(j.inicio % MIN_DIA),
    ateDia: Math.floor(j.fim / MIN_DIA),
    ateHora: horaDosMinutos(j.fim % MIN_DIA),
  }
}

/** Uma faixa por dia marcado; se `ateHora <= deHora`, ela termina no dia seguinte. */
export function repetirFaixa(dias: number[], deHora: string, ateHora: string): JanelaSemanal[] {
  const de = minutosDaHora(deHora)
  const ate = minutosDaHora(ateHora)
  const viraODia = ate <= de
  return dias.map((dia) => ({
    inicio: dia * MIN_DIA + de,
    fim: (dia * MIN_DIA + (viraODia ? MIN_DIA : 0) + ate) % MIN_SEMANA,
  }))
}

export function textoDaFaixa(f: Faixa): string {
  return `${DIAS[f.deDia]} ${f.deHora} até ${DIAS[f.ateDia]} ${f.ateHora}`
}

/** Texto de uma janela: "a semana inteira" ou "segunda 22:00 até terça 04:00". */
export function textoDaJanela(j: JanelaSemanal): string {
  const f = faixaDeJanela(j)
  return f === 'semana_inteira' ? 'a semana inteira' : textoDaFaixa(f)
}
