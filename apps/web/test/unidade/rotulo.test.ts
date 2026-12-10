import type { ConteudoTabela } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { rotuloDaLinha, rotulosDasLinhas } from '../../src/telas/tarifas/rotulo.js'

type L = ConteudoTabela['linhas'][number]
const categorias = [
  { id: 'std', nome: 'Standard' },
  { id: 'lux', nome: 'Luxo' },
]
const semana = [{ inicio: 1080, fim: 8280 }]
const fds = [{ inicio: 8280, fim: 1080 }]
const todas = [{ inicio: 0, fim: 0 }]
const l = (id: string, categoriaId: string, resto: Partial<L>): L => ({
  id,
  categoriaId,
  modalidade: 'periodo',
  janelasEntrada: todas,
  precoCentavos: 1000,
  termino: { tipo: 'duracao', minutos: 120 },
  excedente: { tipo: 'fixo', valorCentavos: 0 },
  fracaoMin: 60,
  toleranciaMin: 0,
  baseAutomatica: false,
  ...resto,
})
const linhas: L[] = [
  l('a', 'std', { janelasEntrada: semana }),
  l('b', 'std', { janelasEntrada: fds }),
  l('c', 'std', { janelasEntrada: semana, termino: { tipo: 'duracao', minutos: 720 } }),
  l('d', 'std', { modalidade: 'pernoite', termino: { tipo: 'hora_limite', minutoDoDia: 720 }, janelasEntrada: [{ inicio: 9960, fim: 240 }] }),
  l('e', 'lux', { termino: { tipo: 'duracao', minutos: 180 } }),
  l('f', 'lux', { modalidade: 'diaria', termino: { tipo: 'duracao', minutos: 1440 } }),
  l('g', 'lux', { termino: { tipo: 'duracao', minutos: 90 } }),
]
const rotulo = (id: string) => rotuloDaLinha(linhas.find((x) => x.id === id)!, categorias, linhas)

describe('rotuloDaLinha', () => {
  it('categoria + duração', () => {
    expect(rotulo('e')).toBe('Luxo 3h')
    expect(rotulo('g')).toBe('Luxo 1h30')
  })
  it('pernoite e diária', () => {
    expect(rotulo('d')).toBe('Standard Pernoite')
    expect(rotulo('f')).toBe('Luxo Diária')
  })
  it('sufixo pela janela só quando colide', () => {
    expect(rotulo('a')).toBe('Standard 2h semana')
    expect(rotulo('b')).toBe('Standard 2h fim de semana')
    expect(rotulo('c')).toBe('Standard 12h')
  })
  it('sem a lista de linhas nunca há sufixo', () => {
    expect(rotuloDaLinha(linhas[0]!, categorias)).toBe('Standard 2h')
  })
  it('categoria desconhecida', () => {
    expect(rotuloDaLinha(l('x', 'zzz', {}), categorias)).toBe('Categoria 2h')
  })
  it('janela fora do padrão usa a faixa; ainda igual ganha número', () => {
    const extras = [
      l('p', 'lux', { janelasEntrada: [{ inicio: 2760, fim: 3120 }] }),
      l('q', 'lux', { janelasEntrada: [{ inicio: 4200, fim: 4560 }] }),
      l('r', 'lux', { janelasEntrada: [{ inicio: 4200, fim: 4560 }] }),
    ]
    const m = rotulosDasLinhas(extras, categorias)
    expect(m.get('p')).toBe('Luxo 2h segunda 22:00 até terça 04:00')
    expect(m.get('q')).toBe('Luxo 2h terça 22:00 até quarta 04:00 (1)')
    expect(m.get('r')).toBe('Luxo 2h terça 22:00 até quarta 04:00 (2)')
  })
  it('rótulos estáveis: mesma entrada, mesma saída', () => {
    expect(rotulosDasLinhas(linhas, categorias)).toEqual(rotulosDasLinhas(structuredClone(linhas), categorias))
  })
})

describe('rotuloDaLinha: casos extras', () => {
  it('período com hora limite usa "até HH:MM"', () => {
    const x = l('h', 'lux', { termino: { tipo: 'hora_limite', minutoDoDia: 810 } })
    expect(rotuloDaLinha(x, categorias)).toBe('Luxo até 13:30')
  })
  it('duas pernoites que colidem ganham sufixo da janela', () => {
    const p1 = l('p1', 'std', { modalidade: 'pernoite', janelasEntrada: semana, termino: { tipo: 'hora_limite', minutoDoDia: 720 } })
    const p2 = l('p2', 'std', { modalidade: 'pernoite', janelasEntrada: fds, termino: { tipo: 'hora_limite', minutoDoDia: 720 } })
    const m = rotulosDasLinhas([p1, p2], categorias)
    expect(m.get('p1')).toBe('Standard Pernoite semana')
    expect(m.get('p2')).toBe('Standard Pernoite fim de semana')
  })
})
