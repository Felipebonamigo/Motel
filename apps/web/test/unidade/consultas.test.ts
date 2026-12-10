import { describe, expect, test } from 'vitest'
import { lerDoMotel, turnoAbertoDoOperador } from '../../src/dados/consultas.js'

// Cliente falso: cada chamada encadeada e gravada e devolve o proprio construtor.
function falso() {
  const chamadas: [string, ...unknown[]][] = []
  const construtor: Record<string, unknown> = new Proxy(
    {},
    {
      get: (_, nome: string) => (...args: unknown[]) => {
        chamadas.push([nome, ...args])
        return construtor
      },
    },
  )
  return { cliente: { from: (...a: unknown[]) => (chamadas.push(['from', ...a]), construtor) }, construtor, chamadas }
}

describe('lerDoMotel', () => {
  test('toda lista parte de from(tabela).select(*).eq(motel_id, motel)', () => {
    const { cliente, chamadas } = falso()
    lerDoMotel(cliente as never, 'suites', 'motel-1')
    expect(chamadas).toEqual([['from', 'suites'], ['select', '*'], ['eq', 'motel_id', 'motel-1']])
  })
})

describe('turnoAbertoDoOperador', () => {
  test('filtra operador logado, status aberto e um so', () => {
    const { cliente, construtor, chamadas } = falso()
    const base = lerDoMotel(cliente as never, 'turnos', 'motel-1')
    turnoAbertoDoOperador(base, 'user-9')
    void construtor
    expect(chamadas.slice(3)).toEqual([['eq', 'operador_id', 'user-9'], ['eq', 'status', 'aberto'], ['limit', 1]])
  })
})
