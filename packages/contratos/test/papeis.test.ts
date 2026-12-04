import { expect, test } from 'vitest'
import { PAPEIS } from '../src/index.js'

test('papeis do sistema', () => {
  expect(PAPEIS).toEqual(['dono', 'gerente', 'recepcao', 'camareira'])
})
