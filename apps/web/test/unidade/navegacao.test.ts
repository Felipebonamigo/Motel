import { PAPEIS } from '@gestor/contratos'
import { describe, expect, test } from 'vitest'
import { itensDoMenu, papeisDaRota, rotaInicial, ROTAS } from '../../src/casca/navegacao.js'

describe('rotaInicial (05-telas-e-fluxos.md §1)', () => {
  test('camareira vai para /limpeza', () => expect(rotaInicial('camareira')).toBe('/limpeza'))
  test.each(['recepcao', 'gerente', 'dono'] as const)('%s vai para /mapa', (p) => expect(rotaInicial(p)).toBe('/mapa'))
})

describe('itensDoMenu', () => {
  const rotas = (p: (typeof PAPEIS)[number]) => itensDoMenu(p).map((i) => i.rota)

  test('camareira ve so Limpeza', () => {
    expect(itensDoMenu('camareira')).toEqual([{ rota: '/limpeza', rotulo: 'Limpeza' }])
  })

  test('recepcao nao ve cadastros, relatorios, auditoria nem configuracoes', () => {
    const r = rotas('recepcao')
    expect(r).toEqual(['/mapa', '/limpeza', '/caixa'])
    for (const proibida of ['/cadastros', '/relatorios', '/auditoria', '/configuracoes']) {
      expect(r.some((x) => x.startsWith(proibida))).toBe(false)
    }
  })

  test('gerente nao ve /configuracoes, mas ve cadastros e relatorios', () => {
    const r = rotas('gerente')
    expect(r).not.toContain('/configuracoes')
    expect(r).toContain('/cadastros/tarifas')
    expect(r).toContain('/relatorios/turnos')
    expect(r).toContain('/auditoria')
  })

  test('dono ve /configuracoes', () => expect(rotas('dono')).toContain('/configuracoes'))

  test('toda rota do menu tem rotulo em portugues e e permitida ao papel', () => {
    for (const p of PAPEIS) {
      for (const item of itensDoMenu(p)) {
        expect(item.rotulo.length).toBeGreaterThan(0)
        expect(papeisDaRota(item.rota)).toContain(p)
      }
    }
  })
})

describe('tabela de rotas', () => {
  test('rotas sao unicas', () => {
    const caminhos = ROTAS.map((r) => r.rota)
    expect(new Set(caminhos).size).toBe(caminhos.length)
  })

  test('rotaInicial sempre e permitida ao proprio papel', () => {
    for (const p of PAPEIS) expect(papeisDaRota(rotaInicial(p))).toContain(p)
  })

  test('/caixa nao e permitida a camareira', () => expect(papeisDaRota('/caixa')).not.toContain('camareira'))
})
