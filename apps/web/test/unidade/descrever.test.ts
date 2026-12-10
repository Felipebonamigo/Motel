import { TIPOS_EVENTO } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { descreverEvento } from '../../src/telas/auditoria/descrever.js'

describe('descreverEvento', () => {
  it.each(TIPOS_EVENTO)('%s tem frase em portugues, nao o codigo', (tipo) => {
    const frase = descreverEvento({ tipo, payload: {} })
    expect(frase.length).toBeGreaterThan(3)
    expect(frase).not.toBe(tipo)
    expect(frase).not.toMatch(/[a-z]+\.[a-z_]+/)
  })
  it('inclui valores formatados', () => {
    expect(descreverEvento({ tipo: 'estadia.encerrada', payload: { totalCentavos: 15000 } })).toBe(
      'Estadia encerrada (total R$ 150,00)',
    )
    expect(descreverEvento({ tipo: 'estadia.ajustada', payload: { tipo: 'desconto', valorCentavos: 500 } })).toBe(
      'Desconto lançado na conta (valor R$ 5,00)',
    )
  })
  it('payload ruim nao quebra', () => {
    expect(descreverEvento({ tipo: 'turno.fechado', payload: { diferencaCentavos: 'x' } })).toBe('Turno fechado')
  })
})
