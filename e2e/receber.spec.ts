import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { capturarImpressao, entrarComo, impressoes, test, type MotelDemo } from './apoio.js'

/** CampoDinheiro recebe so digitos (centavos): "10000" vira R$ 100,00. */
async function digitar(escopo: ReturnType<Page['locator']>, rotulo: string, centavos: string) {
  const campo = escopo.getByLabel(rotulo, { exact: true })
  await campo.click()
  await campo.pressSequentially(centavos)
}

/** Mesmo caminho do navegador: token da sessao aberta na pagina, comando direto na API. */
async function comandoDireto(
  page: Page,
  motelId: string,
  tipo: string,
  dados: Record<string, unknown>,
) {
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

/** Suite 201 (Luxo 3h, R$ 150,00) ocupada, com a conta pedida; devolve o cartao e o painel abertos. */
async function prepararContaPedida(page: Page, motel: MotelDemo) {
  await capturarImpressao(page)
  await entrarComo(page, motel, 'recepcao')
  await page.goto('/mapa')
  // includeHidden: com o painel aberto o mapa fica aria-hidden
  const cartao = page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })
  await expect(cartao).toBeVisible()
  await comandoDireto(page, motel.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  const id201 = await cartao.getAttribute('data-suite-id')
  await comandoDireto(page, motel.motelId, 'estadia.abrir', {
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
  return { cartao, painel }
}

test('recebe em Pix e dinheiro com troco e encerra a estadia', async ({ page, motelNovo }) => {
  const { cartao, painel } = await prepararContaPedida(page, motelNovo)
  const conta = painel.getByRole('list', { name: 'Itens da conta' })

  // 2 x Água (R$ 5,00): total 150,00 + 10,00 = R$ 160,00
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  const agua = painel.getByRole('button', { name: /^Água 500/ })
  await agua.click()
  await agua.click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText(
    'R$ 160,00',
    { timeout: 5000 },
  )
  await painel.getByRole('button', { name: 'Pedir conta' }).click()
  await expect(cartao).toContainText('Conta', { timeout: 5000 })

  let encerramentos = 0
  await page.route('**/api/comandos', async (rota) => {
    if (rota.request().postData()?.includes('estadia.encerrar')) encerramentos++
    return rota.continue()
  })

  // prévia impressa antes de receber: itens e total da conta, sem ser recibo
  await painel.getByRole('button', { name: 'Imprimir prévia' }).click()
  const [previa] = await impressoes(page)
  expect(previa).toContain('Prévia da conta')
  expect(previa).toContain('Luxo 3hR$ 150,00')
  expect(previa).toContain('TotalR$ 160,00')
  expect(previa).toContain('Não é documento fiscal')

  await painel.getByRole('button', { name: 'Receber e encerrar' }).click()
  const receber = painel.getByRole('region', { name: 'Receber pagamento' })
  await expect(receber.getByTestId('total-a-receber')).toHaveText('R$ 160,00')
  const encerrar = receber.getByRole('button', { name: 'Encerrar estadia' })
  const confirmo = receber.getByRole('checkbox', { name: /Conferi/ })
  await expect(encerrar).toBeDisabled()
  await expect(receber.getByTestId('restante')).toHaveText('R$ 160,00')

  // Pix R$ 100,00
  await receber.getByRole('button', { name: 'Adicionar Pix' }).click()
  const pix = receber.getByRole('group', { name: 'Pagamento 1 (Pix)' })
  await digitar(pix, 'Valor', '10000')
  await expect(receber.getByTestId('restante')).toHaveText('R$ 60,00')
  await expect(encerrar).toBeDisabled()
  await expect(confirmo).toBeDisabled()

  // Dinheiro: "restante" preenche R$ 60,00; recebido R$ 100,00 -> troco R$ 40,00
  await receber.getByRole('button', { name: 'Adicionar Dinheiro' }).click()
  const dinheiro = receber.getByRole('group', { name: 'Pagamento 2 (Dinheiro)' })
  await dinheiro.getByRole('button', { name: 'Restante' }).click()
  await expect(dinheiro.getByLabel('Valor', { exact: true })).toHaveValue('R$ 60,00')
  await expect(receber.getByTestId('restante')).toHaveText('R$ 0,00')
  await digitar(dinheiro, 'Recebido', '10000')
  await expect(dinheiro).toContainText('Troco R$ 40,00')
  await expect(receber.getByTestId('troco-total')).toHaveText('R$ 40,00')

  // so habilita depois de confirmar; duplo clique encerra uma vez
  await expect(encerrar).toBeDisabled()
  await confirmo.check()
  await expect(encerrar).toBeEnabled()
  await encerrar.dblclick()

  const recibo = painel.getByRole('status').filter({ hasText: 'Estadia encerrada' })
  await expect(recibo).toBeVisible({ timeout: 5000 })
  await expect(recibo.getByTestId('troco-recibo')).toHaveText('R$ 40,00')
  await expect(recibo).toContainText('Total da conta')
  await expect(recibo).not.toContainText('Total recebido')
  await expect(recibo).toContainText('R$ 160,00')
  expect(encerramentos).toBe(1)

  await recibo.getByRole('button', { name: 'Imprimir recibo' }).click()
  const impresso = (await impressoes(page)).at(-1)!
  expect(impresso).toContain('Recibo')
  expect(impresso).toContain('Suíte 201')
  expect(impresso).toContain('Água 500 × 2R$ 10,00')
  expect(impresso).toContain('TotalR$ 160,00')
  expect(impresso).toContain('PixR$ 100,00')
  expect(impresso).toContain('DinheiroR$ 60,00')
  expect(impresso).toContain('TrocoR$ 40,00')
  expect(impresso).toContain('Não é documento fiscal')

  await painel.getByRole('button', { name: 'Fechar painel' }).click()
  await expect(painel).toHaveCount(0)
  await expect(cartao).toContainText('Suja', { timeout: 5000 })
})

test('total divergente: adota o novo valor, zera a confirmação e reenvia com ele', async ({
  page,
  motelNovo,
}) => {
  const { painel } = await prepararContaPedida(page, motelNovo)
  await painel.getByRole('button', { name: 'Pedir conta' }).click()
  await painel.getByRole('button', { name: 'Receber e encerrar' }).click()
  const receber = painel.getByRole('region', { name: 'Receber pagamento' })
  await expect(receber.getByTestId('total-a-receber')).toHaveText('R$ 150,00')

  // 1o envio: a "API" diz que o total e outro. 2o envio: confere o que a tela mandou e aceita.
  let chamadas = 0
  let segundo: { totalEsperadoCentavos?: number } | null = null
  await page.route('**/api/comandos', async (rota) => {
    const corpo = rota.request().postData() ?? ''
    if (!corpo.includes('estadia.encerrar')) return rota.continue()
    if (++chamadas === 1) {
      return rota.fulfill({
        status: 409,
        json: {
          ok: false,
          erro: { codigo: 'TOTAL_DIVERGENTE', detalhes: { totalCentavos: 19750 } },
        },
      })
    }
    segundo = JSON.parse(corpo).dados
    return rota.fulfill({
      status: 200,
      json: {
        ok: true,
        resultado: {
          estadiaId: 'x',
          totalCentavos: 19750,
          calculo: {
            itens: [{ tipo: 'base', linhaTarifaId: 'lux-3h', quantidade: 1, valorCentavos: 19750 }],
          },
          trocoCentavos: 0,
        },
      },
    })
  })

  await receber.getByRole('button', { name: 'Adicionar Pix' }).click()
  const pix = receber.getByRole('group', { name: 'Pagamento 1 (Pix)' })
  await pix.getByRole('button', { name: 'Restante' }).click()
  const confirmo = receber.getByRole('checkbox', { name: /Conferi/ })
  await confirmo.check()
  await receber.getByRole('button', { name: 'Encerrar estadia' }).click()

  await expect(receber.getByRole('alert')).toContainText('O valor mudou para R$ 197,50', {
    timeout: 5000,
  })
  await expect(receber.getByTestId('total-a-receber')).toHaveText('R$ 197,50')
  await expect(confirmo).not.toBeChecked()
  await expect(receber.getByRole('button', { name: 'Encerrar estadia' })).toBeDisabled()
  await expect(receber.getByTestId('restante')).toHaveText('R$ 47,50')

  // reconfere: ajusta o Pix ate fechar com o novo total e confirma de novo
  await pix.getByRole('button', { name: 'Restante' }).click()
  await expect(receber.getByTestId('restante')).toHaveText('R$ 0,00')
  await expect(receber.getByRole('button', { name: 'Encerrar estadia' })).toBeDisabled()
  await confirmo.check()
  await receber.getByRole('button', { name: 'Encerrar estadia' }).click()

  await expect(painel.getByRole('status').filter({ hasText: 'Estadia encerrada' })).toBeVisible({
    timeout: 5000,
  })
  expect(chamadas).toBe(2)
  expect(segundo).toEqual(expect.objectContaining({ totalEsperadoCentavos: 19750 }))
})

test('Esc e toque fora não fecham o painel enquanto o encerramento está em andamento', async ({
  page,
  motelNovo,
}) => {
  const { painel } = await prepararContaPedida(page, motelNovo)
  await painel.getByRole('button', { name: 'Pedir conta' }).click()
  await painel.getByRole('button', { name: 'Receber e encerrar' }).click()
  const receber = painel.getByRole('region', { name: 'Receber pagamento' })
  await expect(receber.getByTestId('total-a-receber')).toHaveText('R$ 150,00')
  await receber.getByRole('button', { name: 'Adicionar Pix' }).click()
  await receber.getByRole('group', { name: 'Pagamento 1 (Pix)' }).getByRole('button', { name: 'Restante' }).click()
  await receber.getByRole('checkbox', { name: /Conferi/ }).check()

  // o servidor grava, mas a resposta chega devagar
  let respondeu = false
  await page.route('**/api/comandos', async (rota) => {
    if (!(rota.request().postData() ?? '').includes('estadia.encerrar')) return rota.continue()
    const resposta = await rota.fetch()
    await new Promise((r) => setTimeout(r, 1500))
    respondeu = true
    return rota.fulfill({ response: resposta })
  })
  await receber.getByRole('button', { name: 'Encerrar estadia' }).click()

  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await expect(painel).toBeVisible()
  expect(respondeu).toBe(false)

  const recibo = painel.getByRole('status').filter({ hasText: 'Estadia encerrada' })
  await expect(recibo).toBeVisible({ timeout: 8000 })
  await expect(recibo.getByTestId('troco-recibo')).toHaveText('R$ 0,00')

  // com o recibo na tela e nada em andamento, Esc fecha como sempre
  await page.keyboard.press('Escape')
  await expect(painel).toHaveCount(0)
})
