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

test('painel da suite ocupada: consumo, pessoas, pedir conta e prorrogar', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  // includeHidden: com o painel aberto o mapa fica aria-hidden
  const cartao = page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })
  await expect(cartao).toBeVisible()
  await comandoDireto(page, motelNovo.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  const id201 = await cartao.getAttribute('data-suite-id')
  await comandoDireto(page, motelNovo.motelId, 'estadia.abrir', {
    id: crypto.randomUUID(),
    suiteId: id201,
    linhaId: 'lux-3h',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })

  await cartao.getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 201' })
  await expect(painel).toContainText('Entrada')
  await expect(painel).toContainText('Decorrido')
  const conta = painel.getByRole('list', { name: 'Itens da conta' })
  await expect(conta).toContainText('Luxo 3h')
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 150,00')

  // lançar consumo: busca "águ", 2 x Água; limpa a busca e 1 x Cerveja (F21)
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByLabel('Buscar produto').fill('águ')
  await expect(painel.getByRole('button', { name: /^Cerveja/ })).toHaveCount(0)
  const agua = painel.getByRole('button', { name: /^Água 500/ })
  await agua.click()
  await agua.click()
  await painel.getByLabel('Buscar produto').fill('')
  await painel.getByRole('button', { name: /^Cerveja/ }).click()
  await expect(painel.getByLabel('Quantidade de Água 500')).toHaveValue('2')
  await expect(painel.getByLabel('Quantidade de Cerveja')).toHaveValue('1')
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()

  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 172,00', { timeout: 5000 })
  await expect(conta).toContainText('Água 500 × 2')
  await expect(conta).toContainText('Cerveja × 1')
  await expect(cartao).toContainText('R$ 172,00')

  // alterar pessoas para 3: +R$ 30,00 de pessoa extra
  await painel.getByRole('button', { name: 'Alterar pessoas' }).click()
  await painel.getByLabel('Pessoas', { exact: true }).fill('3')
  await painel.getByRole('button', { name: 'Salvar pessoas' }).click()
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 202,00', { timeout: 5000 })
  await expect(conta).toContainText('Pessoa extra 1 ×')
  await expect(conta).toContainText('R$ 30,00')

  // pedir conta: o cartão vira "Conta", o painel mostra o congelamento
  await painel.getByRole('button', { name: 'Pedir conta' }).click()
  await expect(painel).toContainText('Congelamento', { timeout: 5000 })
  await expect(cartao).toContainText('Conta', { timeout: 5000 })
  await expect(painel.getByRole('button', { name: 'Receber e encerrar' })).toBeVisible()
  await expect(painel.getByRole('button', { name: 'Prorrogar' })).toBeVisible()
  await expect(painel.getByRole('button', { name: 'Pedir conta' })).toHaveCount(0)

  // ainda dá para lançar consumo com a conta pedida
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByRole('button', { name: /^Refrigerante/ }).click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 210,00', { timeout: 5000 })

  // prorrogar: volta a Ocupada
  await painel.getByRole('button', { name: 'Prorrogar' }).click()
  await expect(painel.getByRole('button', { name: 'Pedir conta' })).toBeVisible({ timeout: 5000 })
  await expect(cartao).toContainText('Ocupada')
})

test('consumo em lote para no primeiro erro e diz o que entrou', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  // includeHidden: com o painel aberto o mapa fica aria-hidden
  const cartao = page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })
  await expect(cartao).toBeVisible()
  await comandoDireto(page, motelNovo.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  const id201 = await cartao.getAttribute('data-suite-id')
  await comandoDireto(page, motelNovo.motelId, 'estadia.abrir', {
    id: crypto.randomUUID(),
    suiteId: id201,
    linhaId: 'lux-3h',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })

  await cartao.getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 201' })
  const conta = painel.getByRole('list', { name: 'Itens da conta' })

  // o 2º comando de consumo é recusado pela "API"; o 3º nem é tentado
  let chamadas = 0
  await page.route('**/api/comandos', async (rota) => {
    if (rota.request().postData()?.includes('estadia.lancar_consumo') && ++chamadas === 2) {
      return rota.fulfill({ status: 409, json: { ok: false, erro: { codigo: 'PRODUTO_INATIVO' } } })
    }
    return rota.continue()
  })
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByRole('button', { name: /^Água 500/ }).click()
  await painel.getByRole('button', { name: /^Cerveja/ }).click()
  await painel.getByRole('button', { name: /^Refrigerante/ }).click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()

  await expect(painel.getByRole('alert')).toContainText('Entraram: 1 × Água 500. Não entrou: 1 × Cerveja.')
  await expect(painel.getByRole('alert')).toContainText('Este produto está desativado.')
  expect(chamadas).toBe(2)
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 155,00', { timeout: 5000 })
  // o que entrou saiu do carrinho; ficam o que falhou e o que não foi tentado
  await expect(painel.getByLabel('Quantidade de Água 500')).toHaveCount(0)
  await expect(painel.getByLabel('Quantidade de Cerveja')).toHaveValue('1')
  await expect(painel.getByLabel('Quantidade de Refrigerante')).toHaveValue('1')
})
