import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

test('gerente cadastra categoria e suite, renomeia, recusa nome repetido e desativa', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'gerente')
  await page.goto('/cadastros/suites')

  // categoria nova
  await page.getByRole('button', { name: 'Nova categoria' }).click()
  await page.getByLabel('Nome').fill('Temática')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Temática' })).toBeVisible()

  // suite nova na categoria
  await page.getByRole('button', { name: 'Nova suíte' }).click()
  await page.getByLabel('Nome').fill('301')
  await page.getByLabel('Categoria').selectOption({ label: 'Temática' })
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const linha = page.getByRole('listitem').filter({ hasText: '301' })
  await expect(linha).toBeVisible()

  // aparece no mapa como Livre
  await page.goto('/mapa')
  const noMapa = page.getByRole('listitem').filter({ hasText: '301' })
  await expect(noMapa).toContainText('Livre')

  // renomeia para 301A
  await page.goto('/cadastros/suites')
  await page.getByRole('listitem').filter({ hasText: '301' }).getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Nome').fill('301A')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: '301A' })).toBeVisible()

  // outra com o mesmo nome: recusada
  await page.getByRole('button', { name: 'Nova suíte' }).click()
  await page.getByLabel('Nome').fill('301A')
  await page.getByLabel('Categoria').selectOption({ label: 'Temática' })
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Já existe um item com esse nome.')
  await page.getByRole('button', { name: 'Cancelar' }).click()

  // desativa: some do mapa, continua na lista como inativa
  await page.getByRole('listitem').filter({ hasText: '301A' }).getByRole('button', { name: 'Editar' }).click()
  await page.getByLabel('Ativa').uncheck()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: '301A' })).toContainText('Inativa')
  await page.goto('/mapa')
  await expect(page.getByRole('heading', { name: 'Mapa' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: '301A' })).toHaveCount(0)
})

test('recepcao nao ve a rota de cadastro de suites', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/cadastros/suites')
  await expect(page).toHaveURL('/mapa')
})
