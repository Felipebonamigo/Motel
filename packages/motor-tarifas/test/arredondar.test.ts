import { expect, test } from 'vitest'
import { meiaParaCima } from '../src/arredondar.js'

test.each([
  [60000, 100, 600],
  [149850, 100, 1499],
  [149849, 100, 1498],
  [1, 2, 1],
  [0, 100, 0],
  [300000, 100, 3000],
])('meiaParaCima(%i, %i) = %i', (n, d, r) => expect(meiaParaCima(n, d)).toBe(r))
