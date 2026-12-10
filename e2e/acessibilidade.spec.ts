import { AxeBuilder } from '@axe-core/playwright'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

const VIEWPORTS = [
  { nome: '1366x768', width: 1366, height: 768 },
  { nome: '390x844', width: 390, height: 844 },
]

async function violacoes(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)
}

async function semRolagemHorizontal(page: Page) {
  const larguras = await page.evaluate(() => ({
    conteudo: document.documentElement.scrollWidth,
    janela: document.documentElement.clientWidth,
  }))
  expect(larguras.conteudo).toBeLessThanOrEqual(larguras.janela)
}

for (const vp of VIEWPORTS) {
  test(`acessibilidade e sem rolagem horizontal em ${vp.nome}`, async ({ page, motelNovo }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })

    await page.goto('/entrar')
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
    expect(await violacoes(page), '/entrar').toEqual([])
    await semRolagemHorizontal(page)

    await entrarComo(page, motelNovo, 'dono')

    await page.goto('/mapa')
    const cartao = page.getByRole('listitem').filter({ hasText: '101' })
    await expect(cartao).toBeVisible()
    expect(await violacoes(page), '/mapa').toEqual([])
    await semRolagemHorizontal(page)
    await cartao.getByRole('button').click()
    const painel = page.getByRole('dialog', { name: 'Suíte 101' })
    await expect(painel).toBeVisible()
    // espera a animacao de abertura terminar antes de medir contraste
    await page.waitForTimeout(500)
    expect(await violacoes(page), '/mapa com painel').toEqual([])
    await semRolagemHorizontal(page)
    await page.keyboard.press('Escape')
    await expect(painel).toHaveCount(0)

    for (const rota of ['/limpeza', '/caixa', '/cadastros/tarifas']) {
      await page.goto(rota)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(await violacoes(page), rota).toEqual([])
      await semRolagemHorizontal(page)
    }
  })
}
