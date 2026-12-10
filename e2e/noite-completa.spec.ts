import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

/** CampoDinheiro recebe so digitos (centavos): "10000" vira R$ 100,00. */
async function digitar(campo: Locator, centavos: string) {
  await campo.click()
  await campo.pressSequentially(centavos)
}

async function abrirPainel(page: Page, suite: string) {
  await page.getByRole('listitem').filter({ hasText: suite }).getByRole('button').click()
  const painel = page.getByRole('dialog', { name: `Suíte ${suite}` })
  await expect(painel).toBeVisible()
  return painel
}

test('noite completa: dono, recepcao, camareira e gerente, ate o relatorio bater com o recebido', async ({
  browser,
  motelNovo,
}) => {
  const contexto = async (papel: 'dono' | 'recepcao' | 'camareira' | 'gerente') => {
    const ctx = await browser.newContext()
    const pagina = await ctx.newPage()
    await entrarComo(pagina, motelNovo, papel)
    return pagina
  }
  const dono = await contexto('dono')
  const recepcao = await contexto('recepcao')
  const camareira = await contexto('camareira')
  const gerente = await contexto('gerente')

  // 1. dono publica a tabela (F11: tabela.publicar e so do dono)
  await dono.goto('/cadastros/tarifas')
  await dono.getByRole('button', { name: 'Editar tabela' }).click()
  await expect(dono.getByText('Rascunho, não publicado')).toBeVisible()
  await dono.getByRole('button', { name: 'Publicar', exact: true }).click()
  await dono.getByRole('button', { name: 'Confirmar publicação' }).click()
  await expect(dono.getByText('Tabela publicada: versão 2')).toBeVisible()

  // 2. recepcao abre o turno com fundo de troco zero
  await recepcao.goto('/caixa')
  await digitar(recepcao.getByLabel('Fundo de troco'), '0')
  await recepcao.getByRole('button', { name: 'Abrir turno' }).click()
  await expect(recepcao.getByRole('heading', { name: 'Turno aberto' })).toBeVisible()

  // 3. entrada na 201 (Luxo 3h, R$ 150,00)
  await recepcao.goto('/mapa')
  let painel = await abrirPainel(recepcao, '201')
  await painel.getByRole('radio', { name: /^Luxo 3h/ }).check()
  await painel.getByLabel('Maioridade conferida em documento').check()
  await painel.getByRole('button', { name: 'Registrar entrada' }).click()
  const cartao = recepcao.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })

  // 4. consumo: 2 x Agua (R$ 10,00) -> R$ 160,00
  // registrar a entrada fecha o painel (entrada.spec): reabre o da 201 ocupada
  await expect(recepcao.getByRole('dialog')).toHaveCount(0)
  painel = await abrirPainel(recepcao, '201')
  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  const agua = painel.getByRole('button', { name: /^Água 500/ })
  await agua.click()
  await agua.click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  const conta = painel.getByRole('list', { name: 'Itens da conta' })
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 160,00', {
    timeout: 5000,
  })

  // 5. pedir conta
  await painel.getByRole('button', { name: 'Pedir conta' }).click()
  await expect(cartao).toContainText('Conta', { timeout: 5000 })

  // 6. camareira confere o frigobar: 1 Cerveja (R$ 12,00) -> R$ 172,00, sem ver dinheiro
  await expect(camareira).toHaveURL(/\/limpeza$/)
  const conferir = camareira.getByRole('region', { name: 'Conferir frigobar' })
  const item201 = conferir.getByRole('listitem').filter({ hasText: '201' })
  await expect(item201).toBeVisible({ timeout: 10_000 })
  await item201.getByRole('button', { name: 'Conferir frigobar' }).click()
  const frigobar = camareira.getByRole('dialog', { name: 'Frigobar da suíte 201' })
  await frigobar.getByRole('button', { name: /^Cerveja/ }).click()
  await frigobar.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(frigobar).toHaveCount(0, { timeout: 5000 })
  await expect(camareira.locator('body')).not.toContainText('R$')

  // 7. recepcao recebe em Pix (R$ 100,00) e dinheiro (R$ 72,00) e encerra
  await expect(conta.getByRole('listitem').filter({ hasText: 'Total' })).toContainText('R$ 172,00', {
    timeout: 10_000,
  })
  await painel.getByRole('button', { name: 'Receber e encerrar' }).click()
  const receber = painel.getByRole('region', { name: 'Receber pagamento' })
  const totalNaTela = (await receber.getByTestId('total-a-receber').textContent())!.trim()
  expect(totalNaTela).toBe('R$ 172,00')
  await receber.getByRole('button', { name: 'Adicionar Pix' }).click()
  await digitar(
    receber.getByRole('group', { name: 'Pagamento 1 (Pix)' }).getByLabel('Valor', { exact: true }),
    '10000',
  )
  await receber.getByRole('button', { name: 'Adicionar Dinheiro' }).click()
  const dinheiro = receber.getByRole('group', { name: 'Pagamento 2 (Dinheiro)' })
  await dinheiro.getByRole('button', { name: 'Restante' }).click()
  await expect(dinheiro.getByLabel('Valor', { exact: true })).toHaveValue('R$ 72,00')
  await expect(receber.getByTestId('restante')).toHaveText('R$ 0,00')
  await receber.getByRole('checkbox', { name: /Conferi/ }).check()
  await receber.getByRole('button', { name: 'Encerrar estadia' }).click()
  const recibo = painel.getByRole('status').filter({ hasText: 'Estadia encerrada' })
  await expect(recibo).toBeVisible({ timeout: 5000 })
  await expect(recibo).toContainText(totalNaTela)
  await painel.getByRole('button', { name: 'Fechar painel' }).click()
  await expect(cartao).toContainText('Suja', { timeout: 5000 })

  // 8. camareira limpa a 201
  const limpar = camareira.getByRole('region', { name: 'Limpar' })
  const suja = limpar.getByRole('listitem').filter({ hasText: '201' })
  await expect(suja).toContainText('Suja', { timeout: 10_000 })
  await suja.getByRole('button', { name: 'Iniciar' }).click()
  await expect(suja).toContainText('Limpando', { timeout: 5000 })
  await suja.getByRole('button', { name: 'Concluir' }).click()
  await expect(limpar.getByRole('listitem').filter({ hasText: '201' })).toHaveCount(0, { timeout: 5000 })

  // 9. a 201 volta a Livre no mapa da recepcao
  await expect(cartao).toContainText('Livre', { timeout: 10_000 })

  // 10. recepcao fecha o turno declarando exatamente o recebido
  await recepcao.goto('/caixa')
  await recepcao.getByRole('button', { name: 'Fechar turno' }).click()
  await digitar(recepcao.getByLabel('Dinheiro contado'), '7200')
  await digitar(recepcao.getByLabel('Pix contado'), '10000')
  await recepcao.getByRole('dialog').getByRole('button', { name: 'Fechar turno' }).click()
  await expect(recepcao.getByRole('heading', { name: 'Turno fechado' })).toBeVisible()
  await expect(recepcao.getByText('Esperado: R$ 172,00')).toBeVisible()
  await expect(recepcao.getByText('Diferença: R$ 0,00')).toBeVisible()

  // 11. gerente: turno, dia (igual ao recebido na tela) e auditoria
  await gerente.goto('/relatorios/turnos')
  const turno = gerente.getByRole('list', { name: 'Turnos fechados' }).getByRole('listitem')
  await expect(turno).toHaveCount(1)
  await expect(turno).toContainText('Esperado: R$ 172,00')
  await expect(turno).toContainText('Declarado: R$ 172,00')

  await gerente.goto('/relatorios/dia')
  await expect(gerente.getByText('Faturamento').locator('xpath=..')).toContainText(totalNaTela)
  await expect(gerente.getByText('Estadias encerradas').locator('xpath=..')).toContainText('1')
  const formas = gerente.getByRole('list', { name: 'Recebido por forma' })
  await expect(formas).toContainText('Pix: R$ 100,00')
  await expect(formas).toContainText('Dinheiro: R$ 72,00')

  await gerente.goto('/auditoria')
  const eventos = gerente.getByRole('list', { name: 'Eventos' }).getByRole('listitem')
  await expect(eventos.filter({ hasText: 'Estadia encerrada (total R$ 172,00)' })).toContainText('suíte 201')
  await expect(eventos.filter({ hasText: 'Turno fechado' })).toHaveCount(1)
})
