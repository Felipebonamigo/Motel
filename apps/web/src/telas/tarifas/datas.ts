// Data/hora local do motel <-> instante ISO (datasEspeciais guardam instantes). Sem relogio: so converte.

const FORMATO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

function partes(ms: number, fuso: string): Record<string, string> {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  return Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]))
}

/** Instante ISO -> `YYYY-MM-DDTHH:MM` na hora do fuso (valor de <input type="datetime-local">). */
export function valorLocal(iso: string, fuso: string): string {
  const p = partes(new Date(iso).getTime(), fuso)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** `YYYY-MM-DDTHH:MM` na hora do fuso -> instante ISO; null se o texto nao for uma data/hora. */
export function instanteLocal(valor: string, fuso: string): string | null {
  const m = FORMATO.exec(valor)
  if (!m) return null
  const [a, mes, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number]
  const comoUtc = Date.UTC(a, mes - 1, d, h, mi)
  // o deslocamento do fuso depende do proprio instante: dois passos cobrem a virada de horario de verao
  let chute = comoUtc
  for (let i = 0; i < 2; i++) {
    const p = partes(chute, fuso)
    const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute))
    chute += comoUtc - local
  }
  return new Date(chute).toISOString()
}
