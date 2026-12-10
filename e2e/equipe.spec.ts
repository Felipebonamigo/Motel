import { expect } from '@playwright/test'
import { entrarComo, test, type MotelDemo } from './apoio.js'
import type { Page } from '@playwright/test'

const SENHA_NOVA = 'senha-da-noite-1'

async function entrarComLogin(page: Page, motel: MotelDemo, login: string, senha: string) {
  await page.goto('/entrar')
  await page.getByLabel('Código do motel').fill(motel.slug)
  await page.getByLabel('Usuário ou e-mail').fill(login)
  await page.getByLabel('Senha').fill(senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

test('dono cria membro, ele entra; dono desativa e o acesso some', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'dono')
  await page.goto('/cadastros/equipe')

  await page.getByRole('button', { name: 'Novo membro' }).click()
  await page.getByLabel('Nome').fill('Recepção Noite')
  await page.getByLabel('Login').fill('noite')
  await page.getByLabel('Senha inicial').fill(SENHA_NOVA)
  await expect(page.getByLabel('Senha inicial')).toHaveAttribute('type', 'password')
  await page.getByLabel('Papel').selectOption({ label: 'Recepção' })
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Recepção Noite' })).toBeVisible()

  await page.getByRole('button', { name: 'Sair' }).click()
  await page.waitForURL('**/entrar')
  await entrarComLogin(page, motelNovo, 'noite', SENHA_NOVA)
  await page.waitForURL('**/mapa')

  // recepção não abre /meu-pin
  await page.goto('/meu-pin')
  await page.waitForURL('**/mapa')

  await page.getByRole('button', { name: 'Sair' }).click()
  await page.waitForURL('**/entrar')
  await entrarComo(page, motelNovo, 'dono')
  await page.goto('/cadastros/equipe')
  const linha = page.getByRole('listitem').filter({ hasText: 'Recepção Noite' })
  await linha.getByRole('button', { name: 'Desativar' }).click()
  await expect(linha).toContainText('Inativo')

  await page.getByRole('button', { name: 'Sair' }).click()
  await page.waitForURL('**/entrar')
  await entrarComLogin(page, motelNovo, 'noite', SENHA_NOVA)
  await expect(page.getByRole('alert')).toContainText(/incorretos|acesso/)
  await expect(page).toHaveURL(/\/entrar/)
})

test('gerente define o proprio PIN, nao cria gerente/dono e nao entra em configuracoes', async ({
  page,
  motelNovo,
}) => {
  await entrarComo(page, motelNovo, 'gerente')

  await page.goto('/meu-pin')
  await page.getByLabel('Novo PIN', { exact: true }).fill('123')
  await page.getByLabel('Repita o PIN').fill('123')
  await page.getByRole('button', { name: 'Salvar PIN' }).click()
  await expect(page.getByRole('alert')).toBeVisible()

  await page.getByLabel('Novo PIN', { exact: true }).fill('5678')
  await page.getByLabel('Repita o PIN').fill('5679')
  await page.getByRole('button', { name: 'Salvar PIN' }).click()
  await expect(page.getByRole('alert')).toContainText('não conferem')

  await page.getByLabel('Repita o PIN').fill('5678')
  await page.getByRole('button', { name: 'Salvar PIN' }).click()
  await expect(page.getByText('PIN salvo.')).toBeVisible()
  await expect(page.getByLabel('Novo PIN', { exact: true })).toHaveValue('')

  await page.goto('/cadastros/equipe')
  await page.getByRole('button', { name: 'Novo membro' }).click()
  const papeis = page.getByLabel('Papel').locator('option')
  await expect(papeis.filter({ hasText: 'Recepção' })).toHaveCount(1)
  await expect(papeis.filter({ hasText: 'Camareira' })).toHaveCount(1)
  await expect(papeis.filter({ hasText: 'Gerente' })).toHaveCount(0)
  await expect(papeis.filter({ hasText: 'Dono' })).toHaveCount(0)

  await page.goto('/configuracoes')
  await page.waitForURL('**/mapa')
})

test('dono muda a tolerancia de congelamento e o valor persiste', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'dono')
  await page.goto('/configuracoes')
  await page.getByLabel('Tolerância de congelamento (min)').fill('20')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Configurações salvas.')).toBeVisible()

  await page.reload()
  await expect(page.getByLabel('Tolerância de congelamento (min)')).toHaveValue('20')
})
