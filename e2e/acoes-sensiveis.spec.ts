import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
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

/** CampoDinheiro recebe so digitos (centavos): "1000" vira R$ 10,00. */
async function digitar(painel: Locator, rotulo: string, centavos: string) {
  const campo = painel.getByLabel(rotulo)
  await campo.click()
  await campo.pressSequentially(centavos)
}

/** Abre o turno e uma estadia Luxo 3h na suite; devolve o cartao dela no mapa. */
async function estadiaNaSuite(page: Page, motel: MotelDemo, nome: string) {
  await page.goto('/mapa')
  // includeHidden: com o painel aberto o mapa fica aria-hidden
  const cartao = (n: string) => page.getByRole('listitem', { includeHidden: true }).filter({ hasText: n })
  await expect(cartao(nome)).toBeVisible()
  await comandoDireto(page, motel.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  await comandoDireto(page, motel.motelId, 'estadia.abrir', {
    id: crypto.randomUUID(),
    suiteId: await cartao(nome).getAttribute('data-suite-id'),
    linhaId: 'lux-3h',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  await expect(cartao(nome)).toContainText('Ocupada', { timeout: 5000 })
  return cartao
}

async function aprovar(page: Page, motel: MotelDemo) {
  const aprovacao = page.getByRole('dialog', { name: 'Aprovação do gerente' })
  await expect(aprovacao).toBeVisible()
  await aprovacao.getByLabel('PIN').fill(motel.pin)
  await aprovacao.getByRole('button', { name: 'Aprovar' }).click()
  await expect(aprovacao).toHaveCount(0)
}

const total = (conta: Locator) => conta.getByRole('listitem').filter({ hasText: 'Total' })
const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h! * 60 + m!
}

test('recepção: desconto, acréscimo, estorno, correção de horário e trocas de suíte', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  const cartao = await estadiaNaSuite(page, motelNovo, '201')
  await cartao('201').getByRole('button').click()
  let painel = page.getByRole('dialog', { name: 'Suíte 201' })
  const conta = painel.getByRole('list', { name: 'Itens da conta' })
  await expect(total(conta)).toContainText('R$ 150,00')

  // (a) desconto R$ 10,00 com motivo: pede aprovação; o PIN do gerente libera
  await painel.getByRole('button', { name: 'Desconto ou acréscimo' }).click()
  await digitar(painel, 'Valor', '1000')
  await painel.getByRole('button', { name: 'Aplicar desconto' }).click()
  await expect(painel.getByRole('alert')).toContainText('Escolha um motivo')
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de desconto' })
  await painel.getByRole('button', { name: 'Aplicar desconto' }).click()
  await aprovar(page, motelNovo)
  await expect(total(conta)).toContainText('R$ 140,00', { timeout: 5000 })
  await expect(conta).toContainText('Desconto')

  // acréscimo R$ 5,00: o motivo da lista é o do tipo acréscimo
  await painel.getByRole('button', { name: 'Desconto ou acréscimo' }).click()
  await painel.getByLabel('Acréscimo').check()
  await digitar(painel, 'Valor', '500')
  await expect(painel.getByLabel('Motivo').getByRole('option', { name: 'Motivo de desconto' })).toHaveCount(0)
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de acrescimo' })
  await painel.getByRole('button', { name: 'Aplicar acréscimo' }).click()
  await aprovar(page, motelNovo)
  await expect(total(conta)).toContainText('R$ 145,00', { timeout: 5000 })

  // (b) estorno de 1 consumo: confirma com o valor escrito; sai do total e fica riscado
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByRole('button', { name: /^Cerveja/ }).click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(total(conta)).toContainText('R$ 157,00', { timeout: 5000 })
  await painel.getByRole('button', { name: 'Estornar Cerveja × 1' }).click()
  await expect(painel).toContainText('Estornar Cerveja × 1 (R$ 12,00)')
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de estorno' })
  await painel.getByRole('button', { name: 'Confirmar estorno' }).click()
  await aprovar(page, motelNovo)
  await expect(total(conta)).toContainText('R$ 145,00', { timeout: 5000 })
  await expect(conta.locator('del', { hasText: 'Cerveja × 1' })).toBeVisible()
  await expect(conta).toContainText('estornado')

  // (e) corrigir a entrada para 30 min antes: o decorrido aumenta 30 min
  const decorrido = painel.locator('dt', { hasText: 'Decorrido' }).locator('xpath=following-sibling::dd[1]')
  const antes = minutos((await decorrido.innerText()).trim())
  await painel.getByRole('button', { name: 'Corrigir horário' }).click()
  const campo = painel.getByLabel('Nova entrada')
  const atual = await campo.inputValue()
  const trinta = new Date(Date.parse(`${atual}:00Z`) - 30 * 60_000).toISOString().slice(0, 16)
  await campo.fill(trinta)
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de correcao_horario' })
  await painel.getByRole('button', { name: 'Corrigir entrada' }).click()
  await aprovar(page, motelNovo)
  await expect
    .poll(async () => minutos((await decorrido.innerText()).trim()) - antes, { timeout: 5000 })
    .toBeGreaterThanOrEqual(30)
  expect(minutos((await decorrido.innerText()).trim()) - antes).toBeLessThanOrEqual(32)

  // (c) trocar para 202 (mesma categoria): sem aprovação; 201 vira Suja, 202 Ocupada com a mesma entrada
  const entrada = await painel.locator('dt', { hasText: 'Entrada' }).locator('xpath=following-sibling::dd[1]').innerText()
  await painel.getByRole('button', { name: 'Trocar suíte' }).click()
  await painel.getByLabel('Nova suíte').selectOption({ label: '202' })
  await expect(painel.getByText('manter a tarifa atual ou recalcular')).toHaveCount(0)
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de troca_suite' })
  await painel.getByRole('button', { name: 'Confirmar troca' }).click()
  await expect(page.getByRole('dialog', { name: 'Aprovação do gerente' })).toHaveCount(0)
  await expect(cartao('201')).toContainText('Suja', { timeout: 5000 })
  await expect(cartao('202')).toContainText('Ocupada')
  await expect(page.getByRole('dialog', { name: 'Suíte 201' })).toHaveCount(0)
  await cartao('202').getByRole('button').click()
  painel = page.getByRole('dialog', { name: 'Suíte 202' })
  await expect(painel.locator('dt', { hasText: 'Entrada' }).locator('xpath=following-sibling::dd[1]')).toHaveText(entrada)

  // (d) trocar para 101 (outra categoria): pergunta da tarifa e aprovação
  await painel.getByRole('button', { name: 'Trocar suíte' }).click()
  await painel.getByLabel('Nova suíte').selectOption({ label: '101' })
  await expect(painel.getByRole('group', { name: /Manter a tarifa atual ou recalcular pela nova categoria/ })).toBeVisible()
  await painel.getByLabel('Manter a tarifa atual').check()
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de troca_suite' })
  await painel.getByRole('button', { name: 'Confirmar troca' }).click()
  await aprovar(page, motelNovo)
  await expect(cartao('202')).toContainText('Suja', { timeout: 5000 })
  await expect(cartao('101')).toContainText('Ocupada')
})

test('recepção: cancelar estadia sem consumo, com motivo e aprovação', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  const cartao = await estadiaNaSuite(page, motelNovo, '202')
  await cartao('202').getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 202' })

  await painel.getByRole('button', { name: 'Cancelar estadia' }).click()
  await expect(painel).toContainText('Cancelar a estadia da suíte 202? A suíte vai para Suja. Não dá para desfazer.')
  await painel.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await expect(painel.getByRole('alert')).toContainText('Escolha um motivo')
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de cancelamento' })
  await painel.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await aprovar(page, motelNovo)
  await expect(cartao('202')).toContainText('Suja', { timeout: 5000 })
})

test('com consumo lançado, cancelar fica travado até estornar', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  const cartao = await estadiaNaSuite(page, motelNovo, '202')
  await cartao('202').getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 202' })
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByRole('button', { name: /^Cerveja/ }).click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(painel.getByRole('list', { name: 'Itens da conta' })).toContainText('Cerveja × 1', { timeout: 5000 })
  await painel.getByRole('button', { name: 'Cancelar estadia' }).click()
  await expect(painel).toContainText('Estorne os consumos antes de cancelar a estadia.')
  await expect(painel.getByRole('button', { name: 'Confirmar cancelamento' })).toBeDisabled()
})

test('gerente: as mesmas ações passam sem diálogo de aprovação', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'gerente')
  const cartao = await estadiaNaSuite(page, motelNovo, '201')
  await cartao('201').getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 201' })
  const conta = painel.getByRole('list', { name: 'Itens da conta' })

  await painel.getByRole('button', { name: 'Desconto ou acréscimo' }).click()
  await digitar(painel, 'Valor', '1000')
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de desconto' })
  await painel.getByRole('button', { name: 'Aplicar desconto' }).click()
  await expect(total(conta)).toContainText('R$ 140,00', { timeout: 5000 })

  await painel.getByRole('button', { name: 'Cancelar estadia' }).click()
  await painel.getByLabel('Motivo').selectOption({ label: 'Motivo de cancelamento' })
  await painel.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await expect(cartao('201')).toContainText('Suja', { timeout: 5000 })
  await expect(page.getByRole('dialog', { name: 'Aprovação do gerente' })).toHaveCount(0)
})
