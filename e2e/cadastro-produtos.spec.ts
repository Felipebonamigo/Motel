import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

test('gerente cadastra produto com preco digitado, altera e desativa; cria motivo agrupado por tipo', async ({
  page,
  motelNovo,
}) => {
  await entrarComo(page, motelNovo, 'gerente')
  await page.goto('/cadastros/produtos')

  // produto novo: preco digitado da direita para a esquerda (8, 5, 0 -> R$ 8,50)
  await page.getByRole('button', { name: 'Novo produto' }).click()
  await page.getByLabel('Nome').fill('Chocolate')
  await page.getByLabel('Grupo').fill('Frigobar')
  await page.getByLabel('Preço').click()
  await page.keyboard.type('850')
  await expect(page.getByLabel('Preço')).toHaveValue('R$ 8,50')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const linha = page.getByRole('listitem').filter({ hasText: 'Chocolate' })
  await expect(linha).toContainText('R$ 8,50')
  await expect(page.getByRole('heading', { name: 'Frigobar' })).toBeVisible()

  // altera para R$ 9,00
  await linha.getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Preço').click()
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('900')
  await expect(page.getByLabel('Preço')).toHaveValue('R$ 9,00')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Chocolate' })).toContainText('R$ 9,00')

  // desativa
  await page.getByRole('listitem').filter({ hasText: 'Chocolate' }).getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Ativo').uncheck()
  await expect(page.getByRole('dialog')).toContainText('Ao desativar')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Chocolate' })).toContainText('Inativo')

  // motivo de desconto, agrupado sob "Desconto"
  await page.goto('/cadastros/motivos')
  await page.getByRole('button', { name: 'Novo motivo' }).click()
  await page.getByLabel('Tipo').selectOption({ label: 'Desconto' })
  await page.getByLabel('Descrição').fill('Cliente frequente')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Desconto' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Cliente frequente' })).toBeVisible()
})
