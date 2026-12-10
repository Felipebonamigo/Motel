import { expect, test } from 'vitest'
import { minutoLocal } from '../src/tempo.js'

test.each([
  ['2026-12-04T15:00:00.000Z', 'America/Sao_Paulo', 5, 720], // sexta 12:00
  ['2026-12-06T02:30:00.000Z', 'America/Sao_Paulo', 6, 1410], // sábado 23:30
  ['2026-12-06T02:30:00.000Z', 'America/Manaus', 6, 1350], // sábado 22:30
  ['2026-12-06T03:00:00.000Z', 'America/Sao_Paulo', 0, 0], // domingo 00:00 (meia-noite é 0, não 24)
  ['2026-12-06T03:00:00.000Z', 'UTC', 0, 180],
])('%s em %s', (iso, fuso, diaSemana, minutoDoDia) => {
  expect(minutoLocal(Date.parse(iso), fuso)).toEqual({ diaSemana, minutoDoDia })
})
