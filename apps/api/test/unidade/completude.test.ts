import { TIPOS_COMANDO } from '@gestor/contratos'
import { describe, expect, test } from 'vitest'
import { manipuladores } from '../../src/manipuladores/index.js'

// Vive aqui (e nao em packages/contratos) porque contratos nao pode importar a API.
describe('completude do catalogo', () => {
  test('todo tipo de comando tem manipulador, e nenhum manipulador e orfao', () => {
    for (const tipo of TIPOS_COMANDO) expect(manipuladores[tipo], tipo).toBeTypeOf('function')
    expect(Object.keys(manipuladores).sort()).toEqual([...TIPOS_COMANDO].sort())
  })
})
