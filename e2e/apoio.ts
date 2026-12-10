import { randomBytes } from 'node:crypto'
import { test as base, type Page } from '@playwright/test'
// @ts-expect-error script .mjs sem tipos
import { criarMotelDemo } from '../scripts/demo.mjs'

export type Papel = 'dono' | 'gerente' | 'recepcao' | 'camareira'

export interface MotelDemo {
  motelId: string
  slug: string
  nome: string
  senha: string
  pin: string
  usuarios: Record<Papel, { id: string; email: string; nome: string }>
}

// Cada teste ganha o seu motel (slug `e2e-xxxxxx`), sem depender de outro teste.
export const test = base.extend<{ motelNovo: MotelDemo }>({
  motelNovo: async ({}, use) => {
    const slug = `e2e-${randomBytes(3).toString('hex')}`
    await use((await criarMotelDemo(slug)) as MotelDemo)
  },
})

/**
 * Troca `window.print` por um registro do documento renderizado (texto) no momento da chamada.
 * Chamar antes de navegar. `impressoes(page)` devolve o que foi impresso até agora.
 */
export async function capturarImpressao(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __impressoes: string[] }
    w.__impressoes = []
    window.print = () => {
      w.__impressoes.push(document.getElementById('documento-impressao')?.textContent ?? '')
    }
  })
}

export const impressoes = (page: Page) =>
  page.evaluate(() => (window as unknown as { __impressoes: string[] }).__impressoes)

export async function entrarComo(page: Page, motel: MotelDemo, papel: Papel) {
  await page.goto('/entrar')
  await page.getByLabel('Código do motel').fill(motel.slug)
  await page.getByLabel('Usuário ou e-mail').fill(motel.usuarios[papel].email)
  await page.getByLabel('Senha').fill(motel.senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL((url) => url.pathname !== '/entrar')
}
