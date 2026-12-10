import { describe, expect, it } from 'vitest'
import {
  diaNoFuso,
  formasDoTurno,
  limitesDoDia,
  resumoDoDia,
  somaDasFormas,
} from '../../src/telas/relatorios/calculos.js'

const enc = (totalCentavos: number, consumo = 0) => ({
  status: 'encerrada' as const,
  totalCentavos,
  totalConsumoCentavos: consumo,
  totalHospedagemCentavos: totalCentavos - consumo,
})

describe('limitesDoDia', () => {
  it('Sao Paulo: dia comeca as 03:00Z', () => {
    expect(limitesDoDia('2026-12-01', 'America/Sao_Paulo')).toEqual({
      inicio: '2026-12-01T03:00:00.000Z',
      fim: '2026-12-02T03:00:00.000Z',
    })
  })
  it('Manaus: dia comeca as 04:00Z', () => {
    expect(limitesDoDia('2026-12-01', 'America/Manaus').inicio).toBe('2026-12-01T04:00:00.000Z')
  })
  it('virada de mes e de ano', () => {
    expect(limitesDoDia('2026-12-31', 'America/Sao_Paulo').fim).toBe('2027-01-01T03:00:00.000Z')
  })
  it('data invalida lanca', () => {
    expect(() => limitesDoDia('banana', 'America/Sao_Paulo')).toThrow()
  })
})

describe('diaNoFuso', () => {
  it('01:00Z ainda e o dia anterior em Sao Paulo', () => {
    expect(diaNoFuso(new Date('2026-12-02T01:00:00Z'), 'America/Sao_Paulo')).toBe('2026-12-01')
  })
})

describe('resumoDoDia', () => {
  const pagamentos = [
    { forma: 'pix' as const, valorCentavos: 16000 },
    { forma: 'dinheiro' as const, valorCentavos: 6000 },
    { forma: 'credito' as const, valorCentavos: 8200 },
  ]
  const estadias = [enc(16000, 1000), enc(6000), enc(8200, 200), { status: 'cancelada' as const, totalCentavos: null, totalConsumoCentavos: null, totalHospedagemCentavos: null }]

  it('3 encerradas, 1 cancelada, 6 suites', () => {
    const r = resumoDoDia(estadias, pagamentos, 6)
    expect(r.estadias).toBe(3)
    expect(r.canceladas).toBe(1)
    expect(r.faturamentoCentavos).toBe(30200)
    expect(r.ticketMedioCentavos).toBe(10067) // 30200/3 = 10066,67
    expect(r.giro).toBe('0,5')
    expect(r.hospedagemCentavos).toBe(29000)
    expect(r.consumoCentavos).toBe(1200)
    expect(r.porForma).toEqual({ dinheiro: 6000, pix: 16000, debito: 0, credito: 8200 })
  })
  it('ajustes = faturamento - hospedagem - consumo (desconto negativo, acrescimo positivo)', () => {
    // hospedagem 15000 + consumo 1000 - desconto 2000 = 14000
    const comDesconto = { ...enc(14000, 1000), totalHospedagemCentavos: 15000 }
    expect(resumoDoDia([comDesconto], [], 1).ajustesCentavos).toBe(-2000)
    expect(resumoDoDia(estadias, pagamentos, 6).ajustesCentavos).toBe(0)
  })
  it('dia vazio: zeros, sem dividir por zero', () => {
    const r = resumoDoDia([], [], 0)
    expect(r.ticketMedioCentavos).toBe(0)
    expect(r.giro).toBe('0,0')
    expect(r.faturamentoCentavos).toBe(0)
  })
  it('giro passa de 1', () => {
    expect(resumoDoDia([enc(1), enc(1), enc(1)], [], 2).giro).toBe('1,5')
  })
})

describe('formasDoTurno', () => {
  it('le o jsonb por forma e ignora lixo', () => {
    expect(formasDoTurno({ dinheiro: 9000, pix: 100, credito: 'x' })).toEqual({ dinheiro: 9000, pix: 100, debito: 0, credito: 0 })
    expect(formasDoTurno(null)).toEqual({ dinheiro: 0, pix: 0, debito: 0, credito: 0 })
    expect(somaDasFormas(formasDoTurno({ dinheiro: 9000, pix: 100 }))).toBe(9100)
  })
})
