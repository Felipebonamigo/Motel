import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

// Roda contra `vite build` + `vite preview` (porta 5174): o service worker nao existe no servidor de desenvolvimento.
test.use({ baseURL: 'http://127.0.0.1:5174' })

test('manifest instalavel com os tres icones', async ({ request }) => {
  const resposta = await request.get('/manifest.webmanifest')
  expect(resposta.ok()).toBe(true)
  const manifest = await resposta.json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.lang).toBe('pt-BR')
  const icones = manifest.icons as { src: string; sizes: string; purpose?: string }[]
  expect(icones.map((i) => `${i.sizes}${i.purpose ? ` ${i.purpose}` : ''}`).sort()).toEqual(['192x192', '512x512', '512x512 maskable'])
  const maskable = icones.find((i) => i.purpose === 'maskable')!
  const comum = icones.find((i) => i.sizes === '512x512' && !i.purpose)!
  expect(maskable.src).not.toBe(comum.src)
  for (const icone of icones) expect((await request.get(`/${icone.src}`)).ok()).toBe(true)
})

test('sem rede o app abre com a faixa, comandos desabilitados, e a rede volta sem recarregar', async ({ page, context, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/caixa')
  const abrirTurno = page.getByRole('button', { name: 'Abrir turno' })
  await expect(abrirTurno).toBeEnabled()
  // o service worker precisa controlar a pagina para servir o shell offline
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await expect(abrirTurno).toBeEnabled()

  const doCache: string[] = []
  page.on('response', (r) => {
    if (r.fromServiceWorker() && (new URL(r.url()).pathname.startsWith('/api/') || r.url().includes('127.0.0.1:54321'))) doCache.push(r.url())
  })

  // comando desabilitado assim que a conexao cai, sem recarregar
  await context.setOffline(true)
  await expect(abrirTurno).toBeDisabled()
  await page.reload()
  await expect(page.getByText('Sem conexão: os dados podem estar desatualizados')).toBeVisible()
  await expect(page).toHaveURL(/\/caixa$/)
  await expect(page.getByRole('banner').getByText(motelNovo.nome)).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('Sem conexão: os dados podem estar desatualizados')).toHaveCount(0)
  await expect(page.getByRole('status', { name: 'Conexão' })).toHaveText(/Conectado/)
  // os dados voltam sem recarregar
  await expect(abrirTurno).toBeEnabled({ timeout: 20_000 })
  expect(doCache).toEqual([])
})

test('/api e Supabase nunca vem do service worker', async ({ page, motelNovo }) => {
  const doCache: string[] = []
  page.on('response', (r) => {
    if (r.fromServiceWorker() && (r.url().includes('/api/') || r.url().includes(':54321'))) doCache.push(r.url())
  })
  await entrarComo(page, motelNovo, 'recepcao')
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.reload()
  await expect(page.getByRole('banner').getByText(motelNovo.nome)).toBeVisible()
  expect(doCache).toEqual([])
})

test('token vencido e sem rede: reabre a casca com a faixa; com a rede, renova e continua logado', async ({ page, context, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/caixa')
  await expect(page.getByRole('button', { name: 'Abrir turno' })).toBeEnabled()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  // aparelho dormiu: o access token venceu (expires_at no passado), o refresh token segue valido
  await page.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))!
    const sessao = JSON.parse(localStorage.getItem(chave)!)
    sessao.expires_at = Math.floor(Date.now() / 1000) - 3600
    localStorage.setItem(chave, JSON.stringify(sessao))
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Sem conexão: os dados podem estar desatualizados')).toBeVisible()
  await expect(page).toHaveURL(/\/caixa$/)
  await expect(page.getByRole('banner').getByText(motelNovo.nome)).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('Sem conexão: os dados podem estar desatualizados')).toHaveCount(0)
  await expect(page).toHaveURL(/\/caixa$/)
  await expect(page.getByRole('button', { name: 'Abrir turno' })).toBeEnabled({ timeout: 20_000 })
})

test('sair sem rede encerra a sessao local: nada de token, e a rede volta em /entrar', async ({ page, context, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await expect(page.getByRole('banner').getByText(motelNovo.nome)).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page).toHaveURL(/\/entrar$/)
  await context.setOffline(false)
  await page.reload()
  await expect(page).toHaveURL(/\/entrar$/)
  const chaves = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sb-') && k.endsWith('-auth-token')))
  expect(chaves).toEqual([])
})

test('refresh falhando com a rede de volta: mantem a casca e relê os motéis quando o token renova', async ({ page, motelNovo }) => {
  test.setTimeout(180_000) // o supabase-js segura a nova tentativa de refresh por 60 s apos uma falha
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/caixa')
  await expect(page.getByRole('button', { name: 'Abrir turno' })).toBeEnabled()
  await page.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))!
    const sessao = JSON.parse(localStorage.getItem(chave)!)
    sessao.expires_at = Math.floor(Date.now() / 1000) - 3600
    localStorage.setItem(chave, JSON.stringify(sessao))
  })
  // rede ok para as leituras, mas o endpoint de refresh falha
  await page.route('**/auth/v1/token*', (rota) => rota.abort('connectionrefused'))
  await page.reload()
  await expect(page.getByRole('banner').getByText(motelNovo.nome)).toBeVisible({ timeout: 30_000 })
  await expect(page).toHaveURL(/\/caixa$/)
  await page.unroute('**/auth/v1/token*')
  await expect(page.getByRole('button', { name: 'Abrir turno' })).toBeEnabled({ timeout: 120_000 })
  await expect(page).toHaveURL(/\/caixa$/)
})
