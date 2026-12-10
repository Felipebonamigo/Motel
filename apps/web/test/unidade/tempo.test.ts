import { describe, expect, it } from 'vitest'
import { formatarDataHora, formatarDuracao, formatarHora } from '../../src/formato/tempo.js'

describe('formatarDuracao', () => {
  it.each([
    [0, '0:00'],
    [59, '0:59'],
    [125, '2:05'],
    [1500, '25:00'],
  ])('formata %i minutos como %s', (minutos, saida) => {
    expect(formatarDuracao(minutos)).toBe(saida)
  })
})

describe('formatarHora', () => {
  it('converte ISO para o fuso do motel em HH:MM', () => {
    expect(formatarHora('2026-12-01T17:00:00.000Z', 'America/Sao_Paulo')).toBe('14:00')
  })
})

describe('formatarDataHora', () => {
  it('formata DD/MM HH:MM no fuso do motel', () => {
    expect(formatarDataHora('2026-12-01T17:00:00.000Z', 'America/Sao_Paulo')).toBe('01/12 14:00')
  })
})
