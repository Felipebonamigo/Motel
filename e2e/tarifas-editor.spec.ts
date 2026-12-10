import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

test('dono edita o rascunho: preço da linha, pessoa extra da Luxo, faixas legíveis; tudo persiste ao recarregar', async ({
  page,
  motelNovo,
}) => {
  await entrarComo(page, motelNovo, 'dono')
  await page.goto('/cadastros/tarifas')

  // sem rascunho: mostra a publicada e oferece editar
  await expect(page.getByText('Rascunho, não publicado')).toHaveCount(0)
  await page.getByRole('button', { name: 'Editar tabela' }).click()
  await expect(page.getByText('Rascunho, não publicado')).toBeVisible()

  // preço de "Standard 2h semana" -> R$ 65,00
  const linha = page
    .getByRole('region', { name: 'Standard' })
    .getByRole('listitem')
    .filter({ hasText: 'Standard 2h semana' })
  await expect(linha).toContainText('R$ 60,00')
  await linha.getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Preço', { exact: true }).click()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('6500')
  await expect(page.getByLabel('Preço', { exact: true })).toHaveValue('R$ 65,00')
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Alterações não salvas')).toBeVisible()

  // pessoa extra da Luxo -> R$ 35,00 (era R$ 30,00)
  const luxo = page.getByRole('region', { name: 'Luxo' })
  await luxo.getByLabel('Pessoa extra', { exact: true }).click()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('3500')
  await expect(luxo.getByLabel('Pessoa extra', { exact: true })).toHaveValue('R$ 35,00')

  // pessoas incluídas da Luxo: 2 -> 3 (campo de texto; vazio bloqueia o salvamento)
  const incluidas = luxo.getByLabel('Pessoas incluídas')
  await incluidas.fill('')
  await expect(luxo.getByText('Confira este campo.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled()
  await incluidas.fill('3')
  await expect(luxo.getByText('Confira este campo.')).toHaveCount(0)

  await page.getByRole('button', { name: 'Salvar rascunho' }).click()
  await expect(page.getByText('Alterações não salvas')).toHaveCount(0)

  // recarrega: valores persistidos
  await page.reload()
  await expect(page.getByText('Rascunho, não publicado')).toBeVisible()
  await expect(
    page
      .getByRole('region', { name: 'Standard' })
      .getByRole('listitem')
      .filter({ hasText: 'Standard 2h semana' }),
  ).toContainText('R$ 65,00')
  await expect(
    page.getByRole('region', { name: 'Luxo' }).getByLabel('Pessoa extra', { exact: true }),
  ).toHaveValue('R$ 35,00')

  await expect(
    page.getByRole('region', { name: 'Luxo' }).getByLabel('Pessoas incluídas'),
  ).toHaveValue('3')

  // pernoite: sete faixas legíveis
  const pernoite = page.getByRole('listitem').filter({ hasText: 'Standard Pernoite' })
  await expect(pernoite.getByRole('listitem')).toHaveCount(7)
  await expect(pernoite).toContainText('segunda 22:00 até terça 04:00')
  await expect(pernoite).toContainText('sábado 22:00 até domingo 04:00')

  // data especial existente aparece
  await expect(page.getByRole('heading', { name: 'Datas especiais' })).toBeVisible()
  await expect(page.getByText('Feriado ficticio', { exact: true })).toBeVisible()

  // nova data especial na hora do motel, persistida
  await page.getByRole('button', { name: 'Nova data especial' }).click()
  await page.getByLabel('Nome').fill('Reveillon')
  await page.getByLabel('Início').fill('2026-12-31T22:00')
  await page.getByLabel('Fim').fill('2027-01-01T06:00')
  await page.getByLabel('Cobrar como').selectOption({ label: 'sábado' })
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await page.getByRole('button', { name: 'Salvar rascunho' }).click()
  await expect(page.getByText('Alterações não salvas')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('listitem').filter({ hasText: 'Reveillon' })).toContainText(
    '31/12 22:00 até 01/01 06:00, cobra como sábado',
  )
})

test('gerente também edita o rascunho', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'gerente')
  await page.goto('/cadastros/tarifas')
  await expect(page.getByRole('button', { name: 'Editar tabela' })).toBeVisible()
})
