import { expect, test } from '@playwright/test'

const SENHA = 'senha-de-teste-123'

async function entrar(page: import('@playwright/test').Page, login: string, senha: string) {
  await page.goto('/entrar')
  await page.getByLabel('Código do motel').fill('demo')
  await page.getByLabel('Usuário ou e-mail').fill(login)
  await page.getByLabel('Senha').fill(senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

test('login da recepcao mostra o motel e o papel', async ({ page }) => {
  await entrar(page, 'recepcao.demo@exemplo.test', SENHA)
  await expect(page).toHaveURL('/')
  await expect(page.getByText('Motel Demonstração')).toBeVisible()
  await expect(page.getByText('recepcao', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Olá, Recepção Demo' })).toBeVisible()
})

test('senha errada mostra erro', async ({ page }) => {
  await entrar(page, 'recepcao.demo@exemplo.test', 'senha-errada-000')
  await expect(page.getByRole('alert')).toHaveText('Usuário ou senha incorretos')
  await expect(page).toHaveURL('/entrar')
})

test('sem sessao, / redireciona para /entrar', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL('/entrar')
})
