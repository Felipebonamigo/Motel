import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

async function abrirRascunho(page: import('@playwright/test').Page) {
  await page.goto('/cadastros/tarifas')
  await page.getByRole('button', { name: 'Editar tabela' }).click()
  await expect(page.getByText('Rascunho, não publicado')).toBeVisible()
}

async function alternarAutomatico(page: import('@playwright/test').Page, rotulo: string) {
  await page
    .getByRole('listitem')
    .filter({ hasText: rotulo })
    .getByRole('button', { name: 'Editar' })
    .click()
  await page.getByLabel('Usar no modo automático').click()
  await page.getByRole('button', { name: 'Aplicar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('problemas ao vivo bloqueiam Publicar; simulador calcula; publicar pede confirmação e vira a versão vigente', async ({
  page,
  motelNovo,
}) => {
  await entrarComo(page, motelNovo, 'dono')
  await abrirRascunho(page)
  const problemas = page.getByRole('region', { name: 'Problemas' })
  const publicar = page.getByRole('button', { name: 'Publicar', exact: true })

  // (a) duas linhas automáticas no mesmo horário: erro, e Publicar fica desabilitado mesmo com o rascunho salvo
  await expect(problemas).toContainText('Nenhum problema')
  await alternarAutomatico(page, 'Standard 12h')
  await expect(problemas).toContainText('Standard 12h')
  await expect(problemas).toContainText('mesmo horário')
  await page.getByRole('button', { name: 'Salvar rascunho' }).click()
  await expect(page.getByText('Alterações não salvas')).toHaveCount(0)
  await expect(publicar).toBeDisabled()
  await alternarAutomatico(page, 'Standard 12h')
  await expect(problemas).not.toContainText('mesmo horário')
  await page.getByRole('button', { name: 'Salvar rascunho' }).click()
  await expect(page.getByText('Alterações não salvas')).toHaveCount(0)
  await expect(publicar).toBeEnabled()

  // (b) simulador: Luxo, automático, 14:00 até 17:20, 2 pessoas
  const simulador = page.getByRole('region', { name: 'Simulador' })
  await simulador.getByLabel('Categoria').selectOption({ label: 'Luxo' })
  await simulador.getByLabel('Entrada').fill('2026-12-15T14:00')
  await simulador.getByLabel('Saída').fill('2026-12-15T17:20')
  await simulador.getByLabel('Pessoas').fill('2')
  await expect(simulador).toContainText('Luxo 3h R$ 150,00')
  await expect(simulador).toContainText('Excedente 1 × R$ 37,50')
  await expect(simulador.getByText('Total R$ 187,50')).toBeVisible()

  // (c) 3 pessoas: pessoa extra de R$ 30,00
  await simulador.getByLabel('Pessoas').fill('3')
  await expect(simulador).toContainText('Pessoa extra R$ 30,00')
  await expect(simulador.getByText('Total R$ 217,50')).toBeVisible()

  // (d) publicar: confirmação, depois a versão nova é a publicada
  await publicar.click()
  await expect(page.getByRole('dialog')).toContainText(
    'Estadias em andamento continuam na tabela antiga.',
  )
  await page.getByRole('button', { name: 'Confirmar publicação' }).click()
  await expect(page.getByText('Rascunho, não publicado')).toHaveCount(0)
  await expect(page.getByText('Tabela publicada: versão 2')).toBeVisible()
})

test('gerente vê o editor e o simulador, mas não o botão Publicar', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'gerente')
  await abrirRascunho(page)
  await expect(page.getByRole('region', { name: 'Simulador' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Problemas' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toHaveCount(0)
})
