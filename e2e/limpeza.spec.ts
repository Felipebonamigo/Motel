import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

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

async function alvoDeToque(botao: ReturnType<Page['locator']>) {
  // poll: o dialogo abre com zoom-in (escala 95%) e a medida so vale depois da animacao
  await expect.poll(async () => (await botao.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
  await expect.poll(async () => (await botao.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(44)
}

test('camareira: fila de limpeza sem dinheiro e conferencia do frigobar', async ({
  browser,
  page,
  motelNovo,
}) => {
  const motelId = motelNovo.motelId
  // recepcao prepara: 201 encerrada (Suja) e 202 ocupada
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  const cartao = (n: string) => page.getByRole('listitem').filter({ hasText: n })
  await expect(cartao('201')).toBeVisible()
  const id201 = await cartao('201').getAttribute('data-suite-id')
  const id202 = await cartao('202').getAttribute('data-suite-id')
  const estadia201 = crypto.randomUUID()
  const estadia202 = crypto.randomUUID()
  await comandoDireto(page, motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  for (const [id, suiteId] of [
    [estadia201, id201],
    [estadia202, id202],
  ] as const) {
    await comandoDireto(page, motelId, 'estadia.abrir', {
      id,
      suiteId,
      linhaId: 'lux-3h',
      pessoas: 2,
      tipoChegada: 'carro',
      maioridadeConferida: true,
    })
  }
  await comandoDireto(page, motelId, 'estadia.solicitar_conta', { estadiaId: estadia201 })
  await comandoDireto(page, motelId, 'estadia.encerrar', {
    estadiaId: estadia201,
    totalEsperadoCentavos: 15000,
    pagamentos: [
      { id: crypto.randomUUID(), forma: 'pix', valorCentavos: 15000, recebidoCentavos: 15000 },
    ],
  })

  const contexto = await browser.newContext()
  const cam = await contexto.newPage()
  await entrarComo(cam, motelNovo, 'camareira')
  await expect(cam).toHaveURL(/\/limpeza$/)
  await expect(cam.getByRole('heading', { name: 'Limpeza', level: 1 })).toBeVisible()
  const limpar = cam.getByRole('region', { name: 'Limpar' })
  const conferir = cam.getByRole('region', { name: 'Conferir frigobar' })
  const item201 = limpar.getByRole('listitem').filter({ hasText: '201' })

  // 201 suja na fila, com "ha N min"; 202 ocupada (sem conta pedida) nao aparece em lugar nenhum
  await expect(item201).toContainText('Suja')
  await expect(item201).toContainText(/há \d+ min/)
  await expect(cam.getByRole('listitem').filter({ hasText: '202' })).toHaveCount(0)
  await expect(conferir).toContainText('Nenhuma suíte')

  // recepcao pede a conta da 202: ela aparece em "Conferir frigobar" sem recarregar
  await comandoDireto(page, motelId, 'estadia.solicitar_conta', { estadiaId: estadia202 })
  const item202 = conferir.getByRole('listitem').filter({ hasText: '202' })
  await expect(item202).toBeVisible({ timeout: 5000 })

  // iniciar: 201 vira Limpando; concluir: sai da fila e fica Livre no mapa da recepcao
  const iniciar = item201.getByRole('button', { name: 'Iniciar' })
  await alvoDeToque(iniciar)
  await iniciar.click()
  await expect(item201).toContainText('Limpando', { timeout: 5000 })
  await expect(limpar.getByRole('listitem').first()).toContainText('201')
  const concluir = item201.getByRole('button', { name: 'Concluir' })
  await alvoDeToque(concluir)
  await concluir.click()
  await expect(limpar.getByRole('listitem').filter({ hasText: '201' })).toHaveCount(0, {
    timeout: 5000,
  })
  await page.goto('/mapa')
  await expect(cartao('201')).toContainText('Livre', { timeout: 5000 })

  // conferir frigobar da 202: produtos sem preco; 1 Cerveja
  const abrir = item202.getByRole('button', { name: 'Conferir frigobar' })
  await alvoDeToque(abrir)
  await abrir.click()
  const dialogo = cam.getByRole('dialog', { name: 'Frigobar da suíte 202' })
  await expect(dialogo.getByRole('button', { name: /^Cerveja/ })).toBeVisible()
  await alvoDeToque(dialogo.getByRole('button', { name: /^Cerveja/ }))
  await dialogo.getByRole('button', { name: /^Cerveja/ }).click()
  await expect(dialogo.getByLabel('Quantidade de Cerveja')).toHaveValue('1')
  await dialogo.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(dialogo).toHaveCount(0, { timeout: 5000 })

  // em nenhum ponto a camareira ve dinheiro
  await expect(cam.locator('body')).not.toContainText('R$')

  // a conta da recepcao subiu R$ 12,00 (150,00 + 12,00)
  await expect(cartao('202')).toContainText('R$ 162,00', { timeout: 5000 })
  await contexto.close()
})
