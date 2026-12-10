import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { entrarComo, test, type MotelDemo } from './apoio.js'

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

/** Recepcao: turno aberto, 201 encerrada (Luxo 3h, R$ 150,00 em Pix), 202 aberta, turno fechado declarando R$ 140,00. */
async function movimentarComoRecepcao(page: Page, motel: MotelDemo) {
  await entrarComo(page, motel, 'recepcao')
  await page.goto('/mapa')
  const id = async (suite: string) =>
    page.getByRole('listitem', { includeHidden: true }).filter({ hasText: suite }).getAttribute('data-suite-id')
  await expect(page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })).toBeVisible()
  const id201 = await id('201')
  const id202 = await id('202')
  await comandoDireto(page, motel.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  const estadiaId = crypto.randomUUID()
  const abrir = (suiteId: string | null, estadia: string) =>
    comandoDireto(page, motel.motelId, 'estadia.abrir', {
      id: estadia,
      suiteId,
      linhaId: 'lux-3h',
      pessoas: 2,
      tipoChegada: 'carro',
      maioridadeConferida: true,
    })
  await abrir(id201, estadiaId)
  await abrir(id202, crypto.randomUUID())
  await comandoDireto(page, motel.motelId, 'estadia.encerrar', {
    estadiaId,
    totalEsperadoCentavos: 15000,
    pagamentos: [{ id: crypto.randomUUID(), forma: 'pix', valorCentavos: 15000, recebidoCentavos: 15000 }],
  })
  await comandoDireto(page, motel.motelId, 'turno.fechar', {
    declarado: { dinheiro: 0, pix: 14000, debito: 0, credito: 0 },
  })
}

test('gerente ve turno, dia e auditoria; recepcao nao acessa nenhuma das tres', async ({ page, browser, motelNovo }) => {
  await movimentarComoRecepcao(page, motelNovo)

  // recepcao e devolvida ao mapa nas tres rotas
  for (const rota of ['/relatorios/turnos', '/relatorios/dia', '/auditoria']) {
    await page.goto(rota)
    await expect(page).toHaveURL('/mapa')
  }

  const gerente = await (await browser.newContext()).newPage()
  await entrarComo(gerente, motelNovo, 'gerente')

  await gerente.goto('/relatorios/turnos')
  const turno = gerente.getByRole('list', { name: 'Turnos fechados' }).getByRole('listitem')
  await expect(turno).toHaveCount(1)
  await expect(turno).toContainText('Recepção Demo')
  await expect(turno).toContainText('Esperado: R$ 150,00')
  await expect(turno).toContainText('Declarado: R$ 140,00')
  await expect(turno).toContainText('Diferença: Falta R$ 10,00')

  await gerente.goto('/relatorios/dia')
  await expect(gerente.getByText('Faturamento').locator('xpath=..')).toContainText('R$ 150,00')
  await expect(gerente.getByText('Estadias encerradas').locator('xpath=..')).toContainText('1')
  await expect(gerente.getByText('Ticket médio').locator('xpath=..')).toContainText('R$ 150,00')
  await expect(gerente.getByRole('list', { name: 'Recebido por forma' })).toContainText('Pix: R$ 150,00')

  await gerente.goto('/auditoria')
  const eventos = gerente.getByRole('list', { name: 'Eventos' }).getByRole('listitem')
  await expect(eventos.filter({ hasText: 'Estadia encerrada (total R$ 150,00)' })).toContainText('Recepção Demo')
  await expect(eventos.filter({ hasText: 'Estadia encerrada' })).toContainText('suíte 201')
  await expect(eventos.filter({ hasText: 'Turno fechado' })).toHaveCount(1)
  await expect(eventos.filter({ hasText: 'Estadia aberta' })).toHaveCount(2)

  await gerente.getByRole('combobox', { name: /^Suíte/ }).selectOption({ label: '201' })
  await expect(eventos.filter({ hasText: 'Estadia aberta' })).toHaveCount(1)
  await expect(eventos.filter({ hasText: 'Turno fechado' })).toHaveCount(0)
  await expect(eventos.first()).toContainText('suíte 201')

  await eventos.filter({ hasText: 'Estadia encerrada' }).getByText('Detalhes').click()
  await expect(eventos.filter({ hasText: 'Estadia encerrada' })).toContainText('"totalCentavos": 15000')
})
