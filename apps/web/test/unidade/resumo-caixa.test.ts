import { describe, expect, it } from 'vitest'
import { resumoDoTurno } from '../../src/telas/caixa/resumo.js'

const pag = (forma: 'dinheiro' | 'pix' | 'debito' | 'credito', valorCentavos: number) => ({
  forma,
  valorCentavos,
})
const mov = (tipo: 'sangria' | 'suprimento' | 'despesa', valorCentavos: number) => ({
  tipo,
  valorCentavos,
})

describe('resumoDoTurno', () => {
  it('soma por forma e calcula o dinheiro esperado (fundo + dinheiro + suprimento - sangria - despesa)', () => {
    const r = resumoDoTurno(
      { fundoTrocoCentavos: 10000 },
      [pag('dinheiro', 8000), pag('pix', 6000), pag('credito', 5000)],
      [mov('suprimento', 2000), mov('sangria', 3000), mov('despesa', 500)],
    )
    expect(r.dinheiroEsperado).toBe(16500)
    expect(r.porForma).toEqual({ dinheiro: 8000, pix: 6000, debito: 0, credito: 5000 })
  })

  it('turno vazio: so o fundo', () => {
    const r = resumoDoTurno({ fundoTrocoCentavos: 10000 }, [], [])
    expect(r.dinheiroEsperado).toBe(10000)
    expect(r.porForma).toEqual({ dinheiro: 0, pix: 0, debito: 0, credito: 0 })
  })

  it('soma varios pagamentos da mesma forma', () => {
    const r = resumoDoTurno({ fundoTrocoCentavos: 0 }, [pag('pix', 100), pag('pix', 250)], [])
    expect(r.porForma.pix).toBe(350)
  })
})
