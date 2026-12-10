import { describe, expect, it } from 'vitest'
import { instanteLocal, valorLocal } from '../../src/telas/tarifas/datas.js'

const SP = 'America/Sao_Paulo'

describe('instanteLocal / valorLocal', () => {
  it('meia-noite de São Paulo é 03:00Z', () => expect(instanteLocal('2026-12-08T00:00', SP)).toBe('2026-12-08T03:00:00.000Z'))
  it('ida e volta', () => {
    expect(valorLocal('2026-12-09T03:00:00.000Z', SP)).toBe('2026-12-09T00:00')
    expect(valorLocal(instanteLocal('2026-07-01T14:30', SP)!, SP)).toBe('2026-07-01T14:30')
  })
  it('texto inválido devolve null', () => expect(instanteLocal('', SP)).toBeNull())
})
