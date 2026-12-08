import { describe, expect, test } from 'vitest'
import { criarLimiteFalhas } from '../../src/limite-falhas.js'

const t0 = new Date('2026-12-01T12:00:00.000Z')
const depois = (ms: number) => new Date(t0.getTime() + ms)

describe('criarLimiteFalhas', () => {
  test('bloqueia o IP so depois de atingir o maximo de falhas na janela', () => {
    const limite = criarLimiteFalhas({ maximo: 2, janelaMs: 60_000 })
    expect(limite.bloqueado('10.0.0.1', t0)).toBe(false)
    limite.registrarFalha('10.0.0.1', t0)
    expect(limite.bloqueado('10.0.0.1', t0)).toBe(false)
    limite.registrarFalha('10.0.0.1', depois(1000))
    expect(limite.bloqueado('10.0.0.1', depois(1000))).toBe(true)
  })

  test('outro IP nao e afetado', () => {
    const limite = criarLimiteFalhas({ maximo: 1, janelaMs: 60_000 })
    limite.registrarFalha('10.0.0.1', t0)
    expect(limite.bloqueado('10.0.0.1', t0)).toBe(true)
    expect(limite.bloqueado('10.0.0.2', t0)).toBe(false)
  })

  test('libera quando a janela passa', () => {
    const limite = criarLimiteFalhas({ maximo: 1, janelaMs: 60_000 })
    limite.registrarFalha('10.0.0.1', t0)
    expect(limite.bloqueado('10.0.0.1', depois(59_999))).toBe(true)
    expect(limite.bloqueado('10.0.0.1', depois(60_000))).toBe(false)
  })

  test('memoria limitada: janelas vencidas sao descartadas', () => {
    const limite = criarLimiteFalhas({ maximo: 5, janelaMs: 1000 })
    for (let i = 0; i < 100; i++) limite.registrarFalha(`10.0.${i}.1`, t0)
    limite.registrarFalha('10.9.9.9', depois(1000))
    expect(limite.tamanho()).toBe(1)
  })
})
