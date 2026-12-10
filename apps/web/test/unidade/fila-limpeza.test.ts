import { describe, expect, it } from 'vitest'
import { montarFila } from '../../src/telas/limpeza/fila.js'

const suite = (id: string, status: string, statusDesde: string, ativa = true) =>
  ({ id, nome: id, status, statusDesde, ativa }) as never
const limpeza = (suiteId: string, camareiraId: string) => ({ suiteId, camareiraId }) as never

describe('montarFila (camareira eu)', () => {
  it('limpando vem antes de suja; as minhas primeiro; suja da mais antiga para a mais nova', () => {
    const fila = montarFila(
      [
        suite('s-nova', 'suja', '2026-12-10T15:00:00Z'),
        suite('s-velha', 'suja', '2026-12-10T13:00:00Z'),
        suite('l-outra', 'em_limpeza', '2026-12-10T14:00:00Z'),
        suite('l-minha', 'em_limpeza', '2026-12-10T14:30:00Z'),
      ],
      [limpeza('l-outra', 'outra'), limpeza('l-minha', 'eu')],
      'eu',
    )
    expect(fila.limpar.map((s) => s.id)).toEqual(['l-minha', 'l-outra', 's-velha', 's-nova'])
  })

  it('conferir frigobar so com conta solicitada; ocupada, livre, manutencao e inativa ficam de fora', () => {
    const fila = montarFila(
      [
        suite('conta', 'conta_solicitada', '2026-12-10T14:00:00Z'),
        suite('conta-inativa', 'conta_solicitada', '2026-12-10T14:00:00Z', false),
        suite('ocupada', 'ocupada', '2026-12-10T14:00:00Z'),
        suite('livre', 'livre', '2026-12-10T14:00:00Z'),
        suite('manut', 'manutencao', '2026-12-10T14:00:00Z'),
      ],
      [],
      'eu',
    )
    expect(fila.conferir.map((s) => s.id)).toEqual(['conta'])
    expect(fila.limpar).toEqual([])
  })
})
