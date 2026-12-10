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

async function abrirPainel(page: Page, suite: string) {
  await page.getByRole('listitem').filter({ hasText: suite }).getByRole('button').click()
  const painel = page.getByRole('dialog', { name: `Suíte ${suite}` })
  await expect(painel).toBeVisible()
  return painel
}

async function irParaOMapaComTurno(page: Page, motelId: string) {
  await page.goto('/mapa')
  await expect(page.getByRole('listitem').filter({ hasText: '101' })).toBeVisible()
  await comandoDireto(page, motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  await expect(page.getByText('Abra o caixa para registrar entradas')).toHaveCount(0, { timeout: 10_000 })
}

test('recepcao escolhe a linha, confere a maioridade e registra a entrada', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await irParaOMapaComTurno(page, motelNovo.motelId)

  const painel = await abrirPainel(page, '201')
  const luxo = painel.getByRole('radio', { name: /^Luxo 3h/ })
  await expect(luxo).toBeVisible()
  await expect(painel.getByRole('radio', { name: /^Luxo 3h.*R\$ 150,00.*saída até \d\d:\d\d/ })).toBeVisible()
  await expect(painel.getByLabel('Pessoas')).toHaveValue('2')

  // sem escolher a tarifa e sem a maioridade, o botao fica desabilitado
  const registrar = painel.getByRole('button', { name: 'Registrar entrada' })
  await expect(registrar).toBeDisabled()
  await luxo.check()
  await expect(registrar).toBeDisabled()
  await painel.getByLabel('Maioridade conferida em documento').check()
  await expect(registrar).toBeEnabled()
  await registrar.click()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  const cartao = page.getByRole('listitem').filter({ hasText: '201' })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })
  await expect(cartao).toContainText('R$ 150,00')
})

test('duplo clique em Registrar entrada cria uma estadia so', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await irParaOMapaComTurno(page, motelNovo.motelId)
  let envios = 0
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/comandos') && r.postData()?.includes('estadia.abrir')) envios++
  })

  const painel = await abrirPainel(page, '202')
  await painel.getByRole('radio', { name: /^Luxo 3h/ }).check()
  await painel.getByLabel('Maioridade conferida em documento').check()
  await painel.getByRole('button', { name: 'Registrar entrada' }).dblclick()

  await expect(page.getByRole('button', { name: 'Ocupadas 1' })).toBeVisible({ timeout: 5000 })
  await expect(page.getByRole('button', { name: 'Livres 5' })).toBeVisible()
  expect(envios).toBe(1)
})

test('sem turno aberto o painel nao oferece entrada; bloquear, liberar e limpar levam a suite de volta a Livre', async ({
  page,
  motelNovo,
}) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')

  let painel = await abrirPainel(page, '101')
  await expect(painel.getByRole('button', { name: 'Registrar entrada' })).toHaveCount(0)
  await expect(painel.getByRole('link', { name: 'Abrir caixa' })).toBeVisible()

  // bloquear pede a observacao
  await painel.getByRole('button', { name: 'Bloquear para manutenção' }).click()
  await painel.getByRole('button', { name: 'Confirmar bloqueio' }).click()
  await expect(painel.getByRole('alert')).toContainText('Descreva o motivo do bloqueio.')
  await painel.getByLabel('Observação do bloqueio').fill('Ar-condicionado com defeito')
  await painel.getByRole('button', { name: 'Confirmar bloqueio' }).click()
  await expect(painel).toContainText('Manutenção', { timeout: 5000 })
  await expect(page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '101' })).toContainText('Manutenção')

  // liberar: vira Suja, nunca Livre direto
  await painel.getByRole('button', { name: 'Liberar', exact: true }).click()
  await expect(painel.getByRole('button', { name: 'Iniciar limpeza' })).toBeVisible({ timeout: 5000 })
  await expect(page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '101' })).toContainText('Suja')

  await painel.getByRole('button', { name: 'Iniciar limpeza' }).click()
  await expect(painel.getByRole('button', { name: 'Concluir limpeza' })).toBeVisible({ timeout: 5000 })
  await painel.getByRole('button', { name: 'Concluir limpeza' }).click()
  await expect(page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '101' })).toContainText('Livre', { timeout: 5000 })
  painel = page.getByRole('dialog', { name: 'Suíte 101' })
  await expect(painel.getByRole('button', { name: 'Bloquear para manutenção' })).toBeVisible()
})
