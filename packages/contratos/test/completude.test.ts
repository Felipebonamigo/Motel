import { describe, expect, test } from 'vitest'
import { ESQUEMAS_DADOS, TIPOS_COMANDO } from '../src/index.js'

describe('completude do catalogo', () => {
  test('todo tipo de comando tem schema de dados, e nenhum schema e orfao', () => {
    for (const tipo of TIPOS_COMANDO) expect(ESQUEMAS_DADOS[tipo], tipo).toBeDefined()
    expect(Object.keys(ESQUEMAS_DADOS).sort()).toEqual([...TIPOS_COMANDO].sort())
  })
})
