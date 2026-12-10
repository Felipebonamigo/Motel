import { useEffect, useState } from 'react'

// Unico lugar do web que le o relogio local (junto de sessao/dispositivo.ts): o resto usa useAgora().
// O servidor manda no tempo (a recepcao pode estar com o relogio do aparelho errado).

/** Diferenca (ms) entre o relogio do servidor e o local, medida no ponto medio da requisicao. */
export function calcularDesvio(agoraServidorIso: string, t0: number, t1: number): number {
  const servidor = Date.parse(agoraServidorIso)
  if (Number.isNaN(servidor)) throw new Error('instante do servidor invalido')
  return servidor - (t0 + t1) / 2
}

let desvioMs = 0

/** "Agora" no relogio do servidor. */
export function agoraSincronizado(): Date {
  return new Date(Date.now() + desvioMs)
}

async function medirDesvio(): Promise<void> {
  try {
    const t0 = Date.now()
    const resposta = await fetch('/api/saude')
    const t1 = Date.now()
    if (!resposta.ok) return
    const corpo = (await resposta.json()) as { agora?: unknown }
    if (typeof corpo.agora !== 'string') return
    desvioMs = calcularDesvio(corpo.agora, t0, t1)
  } catch {
    // falha na medicao: fica o desvio anterior
  }
}

const A_CADA_MS = 10 * 60_000
let usuarios = 0
let temporizador: ReturnType<typeof setInterval> | undefined

/** Mede ao abrir e a cada 10 min. Chamadas aninhadas compartilham a mesma medicao; devolve o cancelamento. */
export function iniciarRelogio(): () => void {
  if (usuarios++ === 0) {
    void medirDesvio()
    temporizador = setInterval(() => void medirDesvio(), A_CADA_MS)
  }
  return () => {
    if (--usuarios === 0) clearInterval(temporizador)
  }
}

/** "Agora" sincronizado, renovado a cada `intervaloMs`. */
export function useAgora(intervaloMs = 15_000): Date {
  const [agora, setAgora] = useState(agoraSincronizado)
  useEffect(() => {
    const id = setInterval(() => setAgora(agoraSincronizado()), intervaloMs)
    return () => clearInterval(id)
  }, [intervaloMs])
  return agora
}
