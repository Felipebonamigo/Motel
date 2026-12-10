// Duração e horário. "Agora" nunca sai daqui: quem chama passa o ISO e o fuso do motel.

export function formatarDuracao(minutos: number): string {
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  return `${horas}:${resto < 10 ? `0${resto}` : resto}`
}

// atalho: Intl.DateTimeFormat com timeZone, sem @date-fns/tz (uma dependência a menos para dois formatos).
function partes(iso: string, fuso: string, opcoes: Intl.DateTimeFormatOptions): Record<string, string> {
  const formato = new Intl.DateTimeFormat('pt-BR', { ...opcoes, timeZone: fuso, hourCycle: 'h23' })
  const saida: Record<string, string> = {}
  for (const parte of formato.formatToParts(new Date(iso))) {
    saida[parte.type] = parte.value
  }
  return saida
}

export function formatarHora(iso: string, fuso: string): string {
  const p = partes(iso, fuso, { hour: '2-digit', minute: '2-digit' })
  return `${p.hour}:${p.minute}`
}

export function formatarDataHora(iso: string, fuso: string): string {
  const p = partes(iso, fuso, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`
}
