import { describe, expect, it } from 'vitest'
import { contarPorStatus, derivadosDaEstadia, textoHaTempo } from '../../src/telas/mapa/derivados.js'

const estadia = { entradaEm: '2026-12-10T14:00:00.000Z', contaSolicitadaEm: null as string | null }
const calculo = { fimPrevisto: '2026-12-10T16:00:00.000Z' }
const as = (hhmm: string) => new Date(`2026-12-10T${hhmm}:00.000Z`)

describe('derivadosDaEstadia (entrada 14:00, fim previsto 16:00, congelamento 15)', () => {
  it('15:00: decorrido 60 min, nao excedida, sem conta', () => {
    expect(derivadosDaEstadia(estadia, calculo, as('15:00'), 15)).toEqual({
      decorridoMin: 60,
      excedida: false,
      contaHaMin: null,
      congelamentoEstourado: false,
    })
  })

  it('16:00 ainda nao e excedida; 16:01 e', () => {
    expect(derivadosDaEstadia(estadia, calculo, as('16:00'), 15).excedida).toBe(false)
    expect(derivadosDaEstadia(estadia, calculo, as('16:01'), 15).excedida).toBe(true)
  })

  it('conta pedida 15:50, agora 16:00: ha 10 min, congelamento nao estourou', () => {
    const r = derivadosDaEstadia({ ...estadia, contaSolicitadaEm: '2026-12-10T15:50:00.000Z' }, calculo, as('16:00'), 15)
    expect(r.contaHaMin).toBe(10)
    expect(r.congelamentoEstourado).toBe(false)
  })

  it('conta pedida 15:50, agora 16:06: ha 16 min, estourou; 15 min ainda nao', () => {
    const e = { ...estadia, contaSolicitadaEm: '2026-12-10T15:50:00.000Z' }
    const r = derivadosDaEstadia(e, calculo, as('16:06'), 15)
    expect(r.contaHaMin).toBe(16)
    expect(r.congelamentoEstourado).toBe(true)
    expect(derivadosDaEstadia(e, calculo, as('16:05'), 15).congelamentoEstourado).toBe(false)
  })

  it('relogio atrasado em relacao a entrada nao gera tempo negativo', () => {
    expect(derivadosDaEstadia(estadia, calculo, as('13:59'), 15).decorridoMin).toBe(0)
  })
})

describe('contarPorStatus', () => {
  it('conta cada status e devolve zero para os ausentes', () => {
    const s = (status: 'livre' | 'ocupada' | 'suja') => ({ status })
    expect(contarPorStatus([s('livre'), s('livre'), s('ocupada'), s('suja')])).toEqual({
      livre: 2,
      ocupada: 1,
      conta_solicitada: 0,
      suja: 1,
      em_limpeza: 0,
      manutencao: 0,
    })
  })

  it('lista vazia: tudo zero', () => {
    expect(Object.values(contarPorStatus([])).every((n) => n === 0)).toBe(true)
  })
})

describe('textoHaTempo', () => {
  it('minutos, depois horas e minutos', () => {
    expect(textoHaTempo(0)).toBe('há 0 min')
    expect(textoHaTempo(59)).toBe('há 59 min')
    expect(textoHaTempo(60)).toBe('há 1 h')
    expect(textoHaTempo(125)).toBe('há 2 h 5 min')
  })
})
