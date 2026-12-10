import { describe, expect, it } from 'vitest'
import { estadoDeLinha, linhaDeEstado, LINHA_NOVA, type LinhaDaTabela } from '../../src/telas/tarifas/formulario-linha.js'

const pernoite: LinhaDaTabela = {
  id: 'p',
  categoriaId: 'c',
  modalidade: 'pernoite',
  janelasEntrada: [
    { inicio: 1320, fim: 1680 },
    { inicio: 9960, fim: 240 },
  ],
  precoCentavos: 15000,
  termino: { tipo: 'hora_limite', minutoDoDia: 720 },
  excedente: { tipo: 'fixo', valorCentavos: 3000 },
  fracaoMin: 60,
  toleranciaMin: 15,
  baseAutomatica: false,
}
const periodo: LinhaDaTabela = {
  id: 's',
  categoriaId: 'c',
  modalidade: 'periodo',
  janelasEntrada: [{ inicio: 0, fim: 0 }],
  precoCentavos: 6000,
  termino: { tipo: 'duracao', minutos: 150 },
  excedente: { tipo: 'percentual', percentual: 10 },
  fracaoMin: 30,
  toleranciaMin: 10,
  conversao: { aposMin: 360, paraLinhaId: 'p', teto: true },
  baseAutomatica: true,
}

describe('formulário da linha', () => {
  it.each([pernoite, periodo])('ida e volta preserva a linha %#', (l) => {
    expect(linhaDeEstado(l, estadoDeLinha(l))).toEqual({ linha: l })
  })

  it('desmarcar a conversão a remove', () => {
    const r = linhaDeEstado(periodo, { ...estadoDeLinha(periodo), converte: false })
    expect(r).toHaveProperty('linha')
    expect('linha' in r && r.linha.conversao).toBeUndefined()
  })

  it('recusa número inválido, faixa vazia e conversão sem linha', () => {
    const e = { ...estadoDeLinha(periodo), semanaInteira: false, faixas: [], fracaoMin: 'x', conversaoLinhaId: '' }
    const r = linhaDeEstado(periodo, e)
    expect('invalidos' in r && [...r.invalidos].sort()).toEqual(['conversaoLinhaId', 'faixas', 'fracaoMin'])
  })

  it('linha nova nasce válida e na semana inteira', () => {
    const l = LINHA_NOVA('c')
    expect(linhaDeEstado(l, estadoDeLinha(l))).toEqual({ linha: l })
  })
})
