import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

/** Mesmo caminho do navegador: token da sessao aberta na pagina, comando direto na API. */
async function comandoDireto(page: Page, motelId: string, tipo: string, dados: Record<string, unknown>) {
  const token = await page.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))
    return JSON.parse(localStorage.getItem(chave!)!).access_token as string
  })
  const resposta = await page.request.post('/api/comandos', {
    headers: { authorization: `Bearer ${token}` },
    data: { id: crypto.randomUUID(), tipo, motelId, dispositivoId: crypto.randomUUID(), dados },
  })
  expect(resposta.status(), await resposta.text()).toBe(200)
}

test('mapa mostra as 6 suites, avisa sem turno e reflete a entrada ao vivo', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')

  for (const nome of ['101', '102', '103', '104', '201', '202']) {
    await expect(page.getByRole('listitem').filter({ hasText: nome })).toBeVisible()
  }
  await expect(page.getByRole('button', { name: 'Livres 6' })).toBeVisible()

  // sem turno aberto
  await expect(page.getByText('Abra o caixa para registrar entradas')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Abrir caixa' })).toHaveAttribute('href', '/caixa')

  // turno + entrada por comando direto: o cartao muda sem recarregar
  await page.evaluate(() => ((window as unknown as { __semRecarga: boolean }).__semRecarga = true))
  await comandoDireto(page, motelNovo.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  await expect(page.getByText('Abra o caixa para registrar entradas')).toHaveCount(0, { timeout: 5000 })

  const id201 = await page.getByRole('listitem').filter({ hasText: '201' }).getAttribute('data-suite-id')
  await comandoDireto(page, motelNovo.motelId, 'estadia.abrir', {
    id: crypto.randomUUID(),
    suiteId: id201,
    linhaId: 'lux-3h',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  const cartao = page.getByRole('listitem').filter({ hasText: '201' })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })
  await expect(cartao).toContainText('R$ 150,00')
  await expect(page.getByRole('button', { name: 'Ocupadas 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Livres 5' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __semRecarga?: boolean }).__semRecarga)).toBe(true)

  // filtro por status
  await page.getByRole('button', { name: 'Ocupadas 1' }).click()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
  await page.getByRole('button', { name: 'Ocupadas 1' }).click()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(6)
})

test('setas movem o foco entre cartoes, Enter abre o painel e Esc fecha', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  const primeiro = page.getByRole('listitem').filter({ hasText: '101' }).getByRole('button')
  const segundo = page.getByRole('listitem').filter({ hasText: '102' }).getByRole('button')
  await expect(primeiro).toBeVisible()
  await primeiro.focus()
  await page.keyboard.press('ArrowRight')
  await expect(segundo).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(primeiro).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  const painel = page.getByRole('dialog', { name: 'Suíte 102' })
  await expect(painel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
