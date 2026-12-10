import { meiaParaCima } from '@gestor/motor-tarifas'
import type { Estadia, FormaPagamento, Pagamento } from '../../dados/tipos.js'
import { instanteLocal } from '../tarifas/datas.js'

const FORMAS: readonly FormaPagamento[] = ['dinheiro', 'pix', 'debito', 'credito']
export type PorForma = Record<FormaPagamento, number>

const doisDigitos = (n: number) => (n < 10 ? `0${n}` : String(n))

/** Dia civil `AAAA-MM-DD` que `agora` marca no fuso do motel (sem ler relogio: `agora` vem de quem chama). */
export function diaNoFuso(agora: Date, fuso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(agora)
      .map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}`
}

function diaSeguinte(data: string): string {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number]
  const s = new Date(Date.UTC(a, m - 1, d + 1))
  return `${s.getUTCFullYear()}-${doisDigitos(s.getUTCMonth() + 1)}-${doisDigitos(s.getUTCDate())}`
}

/** [inicio, fim) do dia `AAAA-MM-DD` no fuso do motel, como instantes UTC. */
export function limitesDoDia(data: string, fuso: string): { inicio: string; fim: string } {
  const inicio = instanteLocal(`${data}T00:00`, fuso)
  const fim = instanteLocal(`${diaSeguinte(data)}T00:00`, fuso)
  if (!inicio || !fim) throw new Error(`data invalida: ${data}`)
  return { inicio, fim }
}

export interface ResumoDoDia {
  estadias: number
  canceladas: number
  faturamentoCentavos: number
  porForma: PorForma
  ticketMedioCentavos: number
  /** Estadias encerradas por suite ativa, com uma casa ("0,5"). */
  giro: string
  hospedagemCentavos: number
  consumoCentavos: number
  /** Descontos (negativo) e acréscimos (positivo): faturamento − hospedagem − consumo. */
  ajustesCentavos: number
}

type EstadiaDoDia = Pick<
  Estadia,
  'status' | 'totalCentavos' | 'totalHospedagemCentavos' | 'totalConsumoCentavos'
>

/**
 * Faturamento = soma do total das estadias encerradas no dia (o que o servidor congelou ao encerrar);
 * `porForma` vem dos pagamentos recebidos no dia. Aritmetica inteira: media e giro com `meiaParaCima`.
 */
// atalho: agregacao no navegador; trocar por view no banco acima de ~2.000 estadias por consulta
export function resumoDoDia(
  estadias: readonly EstadiaDoDia[],
  pagamentos: ReadonlyArray<Pick<Pagamento, 'forma' | 'valorCentavos'>>,
  totalSuites: number,
): ResumoDoDia {
  let encerradas = 0
  let canceladas = 0
  let faturamentoCentavos = 0
  let hospedagemCentavos = 0
  let consumoCentavos = 0
  for (const e of estadias) {
    if (e.status === 'cancelada') canceladas++
    if (e.status !== 'encerrada') continue
    encerradas++
    faturamentoCentavos += e.totalCentavos ?? 0
    hospedagemCentavos += e.totalHospedagemCentavos ?? 0
    consumoCentavos += e.totalConsumoCentavos ?? 0
  }
  const porForma: PorForma = { dinheiro: 0, pix: 0, debito: 0, credito: 0 }
  for (const p of pagamentos) porForma[p.forma] += p.valorCentavos
  const decimos = totalSuites > 0 ? meiaParaCima(encerradas * 10, totalSuites) : 0
  return {
    estadias: encerradas,
    canceladas,
    faturamentoCentavos,
    porForma,
    ticketMedioCentavos: encerradas > 0 ? meiaParaCima(faturamentoCentavos, encerradas) : 0,
    giro: `${Math.floor(decimos / 10)},${decimos % 10}`,
    hospedagemCentavos,
    consumoCentavos,
    ajustesCentavos: faturamentoCentavos - hospedagemCentavos - consumoCentavos,
  }
}

/** `esperado`/`declarado` do turno sao jsonb por forma (migration 0004); qualquer outra coisa vira zeros. */
export function formasDoTurno(valor: unknown): PorForma {
  const saida: PorForma = { dinheiro: 0, pix: 0, debito: 0, credito: 0 }
  if (typeof valor !== 'object' || valor === null) return saida
  for (const f of FORMAS) {
    const v = (valor as Record<string, unknown>)[f]
    if (typeof v === 'number' && Number.isInteger(v)) saida[f] = v
  }
  return saida
}

export const somaDasFormas = (v: PorForma): number => FORMAS.reduce((s, f) => s + v[f], 0)
