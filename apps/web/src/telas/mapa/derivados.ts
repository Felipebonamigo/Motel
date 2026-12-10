import type { StatusSuite } from '../../dados/tipos.js'

const MIN_MS = 60_000
const minutosEntre = (de: string, ate: Date) => Math.floor((ate.getTime() - Date.parse(de)) / MIN_MS)

export interface DerivadosDaEstadia {
  decorridoMin: number
  /** `agora` passou do fim previsto da linha cobrada. */
  excedida: boolean
  /** Minutos desde "conta solicitada"; null se a conta nao foi pedida. */
  contaHaMin: number | null
  /** Passou do congelamento do motel: a conta nao esta mais congelada (05 §3). */
  congelamentoEstourado: boolean
}

/** Tempo da estadia a partir de instantes ISO e do `agora` sincronizado; nunca le o relogio. */
export function derivadosDaEstadia(
  estadia: { entradaEm: string; contaSolicitadaEm: string | null },
  calculo: { fimPrevisto: string },
  agora: Date,
  congelamentoMin: number,
): DerivadosDaEstadia {
  const contaHaMin = estadia.contaSolicitadaEm ? Math.max(0, minutosEntre(estadia.contaSolicitadaEm, agora)) : null
  return {
    decorridoMin: Math.max(0, minutosEntre(estadia.entradaEm, agora)),
    excedida: agora.getTime() > Date.parse(calculo.fimPrevisto),
    contaHaMin,
    congelamentoEstourado: contaHaMin !== null && contaHaMin > congelamentoMin,
  }
}

const STATUS: readonly StatusSuite[] = ['livre', 'ocupada', 'conta_solicitada', 'suja', 'em_limpeza', 'manutencao']

export function contarPorStatus(suites: ReadonlyArray<{ status: StatusSuite }>): Record<StatusSuite, number> {
  const contagem = Object.fromEntries(STATUS.map((s) => [s, 0])) as Record<StatusSuite, number>
  for (const s of suites) contagem[s.status] += 1
  return contagem
}

/** "há 5 min", "há 2 h 5 min": há quanto tempo a suíte está no status (suja, limpando, manutenção). */
export function textoHaTempo(minutos: number): string {
  if (minutos < 60) return `há ${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return m === 0 ? `há ${h} h` : `há ${h} h ${m} min`
}

export function minutosDesde(instanteIso: string, agora: Date): number {
  return Math.max(0, minutosEntre(instanteIso, agora))
}
