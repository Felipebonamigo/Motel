import { describe, expect, it } from 'vitest'
import { faixaDeJanela, janelaDeFaixa, repetirFaixa, textoDaFaixa, type Faixa } from '../../src/telas/tarifas/faixas.js'

const domSex: Faixa = { deDia: 0, deHora: '18:00', ateDia: 5, ateHora: '18:00' }
const sexDom: Faixa = { deDia: 5, deHora: '18:00', ateDia: 0, ateHora: '18:00' }
const sabDom: Faixa = { deDia: 6, deHora: '22:00', ateDia: 0, ateHora: '04:00' }

describe('janelaDeFaixa', () => {
  it('domingo 18:00 até sexta 18:00', () => expect(janelaDeFaixa(domSex)).toEqual({ inicio: 1080, fim: 8280 }))
  it('sexta 18:00 até domingo 18:00', () => expect(janelaDeFaixa(sexDom)).toEqual({ inicio: 8280, fim: 1080 }))
  it('sábado 22:00 até domingo 04:00', () => expect(janelaDeFaixa(sabDom)).toEqual({ inicio: 9960, fim: 240 }))
})

describe('faixaDeJanela', () => {
  it('início igual ao fim é a semana inteira', () => expect(faixaDeJanela({ inicio: 0, fim: 0 })).toBe('semana_inteira'))
  it('9960/240', () => expect(faixaDeJanela({ inicio: 9960, fim: 240 })).toEqual(sabDom))
  it('ida e volta', () => {
    for (const f of [domSex, sexDom, sabDom]) expect(faixaDeJanela(janelaDeFaixa(f))).toEqual(f)
  })
})

describe('repetirFaixa', () => {
  it('segunda e terça 22:00 até 04:00', () =>
    expect(repetirFaixa([1, 2], '22:00', '04:00')).toEqual([
      { inicio: 2760, fim: 3120 },
      { inicio: 4200, fim: 4560 },
    ]))
  it('sábado vira para domingo', () => expect(repetirFaixa([6], '22:00', '04:00')).toEqual([{ inicio: 9960, fim: 240 }]))
  it('no mesmo dia quando termina depois de começar', () =>
    expect(repetirFaixa([3], '08:00', '12:30')).toEqual([{ inicio: 4320 + 480, fim: 4320 + 750 }]))
})

describe('textoDaFaixa', () => {
  it('legível', () => {
    expect(textoDaFaixa({ deDia: 1, deHora: '22:00', ateDia: 2, ateHora: '04:00' })).toBe('segunda 22:00 até terça 04:00')
    expect(textoDaFaixa(sabDom)).toBe('sábado 22:00 até domingo 04:00')
  })
})
