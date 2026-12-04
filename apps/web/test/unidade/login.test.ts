import { expect, test } from 'vitest'
import { normalizarLogin } from '../../src/sessao/login.js'

test('login sem @ vira e-mail sintetico do motel', () => {
  expect(normalizarLogin(' Maria ', 'demo', 'exemplo.test')).toBe('maria.demo@login.exemplo.test')
})
test('login com @ e usado como e-mail, so normalizado', () => {
  expect(normalizarLogin('Dono@Exemplo.test', 'demo', 'exemplo.test')).toBe('dono@exemplo.test')
})
test('codigo do motel tambem e normalizado', () => {
  expect(normalizarLogin('joao', ' Demo ', 'exemplo.test')).toBe('joao.demo@login.exemplo.test')
})
