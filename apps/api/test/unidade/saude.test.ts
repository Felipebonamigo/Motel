import { expect, test } from 'vitest'
import { criarApp } from '../../src/app.js'

test('GET /api/saude devolve ok e o agora do relogio injetado', async () => {
  const r = await criarApp({ relogio: () => new Date('2026-12-01T17:00:00.000Z') }).request('/api/saude')
  expect(r.status).toBe(200)
  expect(await r.json()).toEqual({ ok: true, agora: '2026-12-01T17:00:00.000Z' })
})
