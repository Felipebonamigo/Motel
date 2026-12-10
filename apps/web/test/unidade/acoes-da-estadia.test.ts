import { describe, expect, it } from 'vitest'
import { suitesParaTroca } from '../../src/telas/mapa/troca.js'
import { lerNovaEntrada } from '../../src/telas/mapa/corrigir-horario.js'

const SP = 'America/Sao_Paulo'
// 2026-12-10 14:00 em São Paulo = 17:00Z
const ENTRADA = '2026-12-10T17:00:00.000Z'
const AGORA = '2026-12-10T18:00:00.000Z'

describe('lerNovaEntrada', () => {
  it('converte a hora local do motel em instante', () => {
    expect(lerNovaEntrada({ valor: '2026-12-10T13:30', fuso: SP, entradaAtualIso: ENTRADA, agoraIso: AGORA })).toEqual({
      iso: '2026-12-10T16:30:00.000Z',
    })
  })
  it('recusa texto que não é data e hora', () => {
    expect(lerNovaEntrada({ valor: '', fuso: SP, entradaAtualIso: ENTRADA, agoraIso: AGORA })).toEqual({ erro: 'Informe a data e a hora.' })
  })
  it('recusa horário no futuro', () => {
    expect(lerNovaEntrada({ valor: '2026-12-10T15:30', fuso: SP, entradaAtualIso: ENTRADA, agoraIso: AGORA })).toEqual({
      erro: 'A entrada não pode ser depois de agora.',
    })
  })
  it('recusa mais de 24 h antes da entrada registrada', () => {
    expect(lerNovaEntrada({ valor: '2026-12-09T13:59', fuso: SP, entradaAtualIso: ENTRADA, agoraIso: AGORA })).toEqual({
      erro: 'Só dá para antecipar a entrada em até 24 horas.',
    })
    expect('iso' in lerNovaEntrada({ valor: '2026-12-09T14:00', fuso: SP, entradaAtualIso: ENTRADA, agoraIso: AGORA })).toBe(true)
  })
  it('recusa o mesmo horário já registrado', () => {
    expect(lerNovaEntrada({ valor: '2026-12-10T14:00', fuso: SP, entradaAtualIso: ENTRADA, agoraIso: AGORA })).toEqual({
      erro: 'Este já é o horário de entrada.',
    })
  })
})

const suite = (id: string, categoriaId: string, status: string, ativa = true) =>
  ({ id, categoriaId, status, ativa, nome: id }) as never

describe('suitesParaTroca', () => {
  it('só suítes livres e ativas, exceto a atual', () => {
    const atual = suite('201', 'lux', 'ocupada')
    const r = suitesParaTroca([atual, suite('202', 'lux', 'livre'), suite('101', 'std', 'livre'), suite('102', 'std', 'suja'), suite('103', 'std', 'livre', false)], atual)
    expect(r.map((s) => s.suite.id)).toEqual(['202', '101'])
  })
  it('marca quando a categoria é outra', () => {
    const atual = suite('201', 'lux', 'ocupada')
    const r = suitesParaTroca([suite('202', 'lux', 'livre'), suite('101', 'std', 'livre')], atual)
    expect(r.map((s) => s.outraCategoria)).toEqual([false, true])
  })
})
