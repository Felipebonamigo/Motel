import { expect, test } from 'vitest'
import { janelaContem } from '../src/janela.js'

test.each([
  [{ inicio: 0, fim: 0 }, 5000, true], // semana inteira
  [{ inicio: 1080, fim: 8280 }, 1080, true], // início incluso
  [{ inicio: 1080, fim: 8280 }, 8280, false], // fim excluso
  [{ inicio: 8280, fim: 1080 }, 9000, true], // cruza a virada da semana
  [{ inicio: 8280, fim: 1080 }, 500, true],
  [{ inicio: 8280, fim: 1080 }, 1080, false],
  [{ inicio: 9960, fim: 240 }, 100, true],
])('%o contem %i = %s', (j, m, r) => expect(janelaContem(j, m)).toBe(r))
