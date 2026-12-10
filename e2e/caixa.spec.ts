import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { capturarImpressao, entrarComo, impressoes, test } from './apoio.js'

/** CampoDinheiro recebe so digitos (centavos): "10000" vira R$ 100,00. */
async function digitar(page: Page, rotulo: string | RegExp, centavos: string) {
  const campo = page.getByLabel(rotulo)
  await campo.click()
  await campo.pressSequentially(centavos)
}

test('recepcao abre turno, faz suprimento, sangria com aprovacao e fecha o caixa', async ({
  page,
  motelNovo,
}) => {
  await capturarImpressao(page)
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/caixa')

  await digitar(page, 'Fundo de troco', '10000')
  await page.getByRole('button', { name: 'Abrir turno' }).click()
  await expect(page.getByRole('heading', { name: 'Turno aberto' })).toBeVisible()

  // fechamento cego (demo): o saldo esperado nao aparece
  await expect(page.getByText('Dinheiro esperado')).toHaveCount(0)
  await expect(page.getByText('Fundo de troco: R$ 100,00')).toBeVisible()

  // suprimento R$ 20,00 (direto)
  await page.getByRole('button', { name: 'Suprimento' }).click()
  await digitar(page, 'Valor', '2000')
  await page.getByRole('dialog').getByRole('button', { name: 'Registrar suprimento' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const lista = page.getByRole('list', { name: 'Movimentos do turno' })
  await expect(lista.getByRole('listitem').filter({ hasText: 'Suprimento' })).toContainText(
    'R$ 20,00',
  )

  // sangria R$ 30,00: precisa de aprovacao; PIN errado mantem o dialogo
  await page.getByRole('button', { name: 'Sangria' }).click()
  await digitar(page, 'Valor', '3000')
  await page.getByLabel('Motivo').selectOption({ label: 'Motivo de sangria' })
  await page.getByRole('dialog').getByRole('button', { name: 'Registrar sangria' }).click()
  const aprovacao = page.getByRole('dialog', { name: 'Aprovação do gerente' })
  await expect(aprovacao).toBeVisible()
  await aprovacao.getByLabel('PIN').fill('1111')
  await aprovacao.getByRole('button', { name: 'Aprovar' }).click()
  await expect(aprovacao.getByRole('alert')).toContainText('PIN incorreto')
  await expect(aprovacao).toBeVisible()
  await aprovacao.getByLabel('PIN').fill(motelNovo.pin)
  await aprovacao.getByRole('button', { name: 'Aprovar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(lista.getByRole('listitem').filter({ hasText: 'Sangria' })).toContainText('R$ 30,00')

  // fecha declarando R$ 90,00 em dinheiro: 100 + 20 - 30 = 90
  await page.getByRole('button', { name: 'Fechar turno' }).click()
  await digitar(page, 'Dinheiro contado', '9000')
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar turno' }).click()
  await expect(page.getByRole('heading', { name: 'Turno fechado' })).toBeVisible()
  await expect(page.getByText('Esperado: R$ 90,00')).toBeVisible()
  await expect(page.getByText('Declarado: R$ 90,00')).toBeVisible()
  await expect(page.getByText('Diferença: R$ 0,00')).toBeVisible()

  await page.getByRole('button', { name: 'Imprimir fechamento' }).click()
  const [fechamento] = await impressoes(page)
  expect(fechamento).toContain('Fechamento de turno')
  expect(fechamento).toContain('Dinheiro esperadoR$ 90,00')
  expect(fechamento).toContain('Dinheiro declaradoR$ 90,00')
  expect(fechamento).toContain('DiferençaR$ 0,00')
})

test('dono com fechamento nao cego ve o saldo esperado em dinheiro', async ({
  page,
  motelNovo,
}) => {
  await entrarComo(page, motelNovo, 'dono')
  await page.goto('/configuracoes')
  await page.getByLabel(/Fechamento cego/).uncheck()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Configurações salvas.')).toBeVisible()

  await page.goto('/caixa')
  await digitar(page, 'Fundo de troco', '5000')
  await page.getByRole('button', { name: 'Abrir turno' }).click()
  await expect(page.getByText('Dinheiro esperado: R$ 50,00')).toBeVisible()
})
