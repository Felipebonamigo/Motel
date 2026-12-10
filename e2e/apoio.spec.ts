import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

test('entrarComo leva a recepcao ao motel criado', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await expect(page.getByText(motelNovo.nome)).toBeVisible()
})
