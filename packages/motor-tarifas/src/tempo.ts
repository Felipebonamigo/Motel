const DIAS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const formatadores = new Map<string, Intl.DateTimeFormat>()

function formatador(fuso: string): Intl.DateTimeFormat {
  let f = formatadores.get(fuso)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: fuso,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    formatadores.set(fuso, f)
  }
  return f
}

/** Dia da semana (domingo = 0) e minuto do dia de um instante, no fuso dado. */
export function minutoLocal(instanteMs: number, fuso: string): { diaSemana: number; minutoDoDia: number } {
  let dia = -1
  let hora = 0
  let minuto = 0
  for (const p of formatador(fuso).formatToParts(instanteMs)) {
    if (p.type === 'weekday') dia = DIAS[p.value] ?? -1
    else if (p.type === 'hour') hora = Number(p.value)
    else if (p.type === 'minute') minuto = Number(p.value)
  }
  if (dia < 0) throw new Error(`dia da semana nao reconhecido para o fuso ${fuso}`)
  return { diaSemana: dia, minutoDoDia: hora * 60 + minuto }
}
