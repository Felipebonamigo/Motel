import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { entrarComo, test, type MotelDemo } from './apoio.js'

/** CampoDinheiro recebe so digitos (centavos): "10000" vira R$ 100,00. */
async function digitar(escopo: ReturnType<Page['locator']> | Page, rotulo: string, centavos: string) {
  const campo = escopo.getByLabel(rotulo, { exact: true })
  await campo.click()
  await campo.pressSequentially(centavos)
}

test('resposta perdida depois da gravacao: o reenvio leva o mesmo id e devolve o resultado original', async ({
  page,
  motelNovo,
}: {
  page: Page
  motelNovo: MotelDemo
}) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/caixa')
  await digitar(page, 'Fundo de troco', '10000')
  await page.getByRole('button', { name: 'Abrir turno' }).click()
  await expect(page.getByRole('heading', { name: 'Turno aberto' })).toBeVisible()

  // 1o envio de caixa.movimentar: o servidor grava (route.fetch), mas a resposta se perde (abort).
  const envelopes: Array<{ id: string }> = []
  let perdeu = false
  await page.route('**/api/comandos', async (rota) => {
    const corpo = rota.request().postData() ?? ''
    if (!corpo.includes('caixa.movimentar')) return rota.continue()
    envelopes.push(JSON.parse(corpo) as { id: string })
    if (!perdeu) {
      perdeu = true
      // a 1a gravacao precisa ter dado certo no servidor; senao o teste nao prova nada
      expect((await rota.fetch()).status()).toBe(200)
      return rota.abort('failed')
    }
    return rota.continue()
  })

  await page.getByRole('button', { name: 'Suprimento' }).click()
  const dialogo = page.getByRole('dialog')
  await digitar(dialogo, 'Valor', '2000')
  await dialogo.getByRole('button', { name: 'Registrar suprimento' }).click()
  await expect(dialogo.getByRole('alert')).toContainText('Sem conexão com o servidor')

  // mesmos dados: o reenvio e o mesmo envelope
  await dialogo.getByRole('button', { name: 'Registrar suprimento' }).click()
  await expect(dialogo).toHaveCount(0)

  expect(envelopes).toHaveLength(2)
  expect(envelopes[1]!.id).toBe(envelopes[0]!.id)
  const lista = page.getByRole('list', { name: 'Movimentos do turno' })
  await expect(lista.getByRole('listitem').filter({ hasText: 'Suprimento' })).toHaveCount(1)
})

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

test('consumo com resposta perdida: a quantidade trava e o reenvio reaproveita o mesmo id', async ({
  page,
  motelNovo,
}: {
  page: Page
  motelNovo: MotelDemo
}) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  const cartao = page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })
  await expect(cartao).toBeVisible()
  await comandoDireto(page, motelNovo.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  await comandoDireto(page, motelNovo.motelId, 'estadia.abrir', {
    id: crypto.randomUUID(),
    suiteId: await cartao.getAttribute('data-suite-id'),
    linhaId: 'lux-3h',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })
  await cartao.getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 201' })

  const envelopes: Array<{ id: string; dados: { id: string; quantidade: number } }> = []
  let perdeu = false
  await page.route('**/api/comandos', async (rota) => {
    const corpo = rota.request().postData() ?? ''
    if (!corpo.includes('estadia.lancar_consumo')) return rota.continue()
    envelopes.push(JSON.parse(corpo))
    if (!perdeu) {
      perdeu = true
      // a 1a gravacao precisa ter dado certo no servidor; senao o teste nao prova nada
      expect((await rota.fetch()).status()).toBe(200)
      return rota.abort('failed')
    }
    return rota.continue()
  })

  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByRole('button', { name: /^Água 500/ }).click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(painel.getByRole('alert')).toContainText('Sem conexão com o servidor')

  // o servidor pode ter gravado: mudar a quantidade reenviaria dado diferente com o mesmo id
  const quantidade = painel.getByLabel('Quantidade de Água 500')
  await expect(quantidade).toBeDisabled()
  await expect(painel.getByRole('alert')).toContainText('Confira a conta antes de lançar de novo')

  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(painel.getByRole('button', { name: 'Confirmar consumo' })).toHaveCount(0)
  expect(envelopes).toHaveLength(2)
  expect(envelopes[1]!.id).toBe(envelopes[0]!.id)
  expect(envelopes[1]!.dados.id).toBe(envelopes[0]!.dados.id)
  const conta = painel.getByRole('list', { name: 'Itens da conta' })
  await expect(conta.getByRole('listitem').filter({ hasText: 'Água 500' })).toHaveCount(1)
})

test('consumo incerto removido: o aviso de conferir a conta continua', async ({
  page,
  motelNovo,
}: {
  page: Page
  motelNovo: MotelDemo
}) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  const cartao = page.getByRole('listitem', { includeHidden: true }).filter({ hasText: '201' })
  await expect(cartao).toBeVisible()
  await comandoDireto(page, motelNovo.motelId, 'turno.abrir', { fundoTrocoCentavos: 0 })
  await comandoDireto(page, motelNovo.motelId, 'estadia.abrir', {
    id: crypto.randomUUID(),
    suiteId: await cartao.getAttribute('data-suite-id'),
    linhaId: 'lux-3h',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  await expect(cartao).toContainText('Ocupada', { timeout: 5000 })
  await cartao.getByRole('button').click()
  const painel = page.getByRole('dialog', { name: 'Suíte 201' })

  let perdeu = false
  await page.route('**/api/comandos', async (rota) => {
    const corpo = rota.request().postData() ?? ''
    if (perdeu || !corpo.includes('estadia.lancar_consumo')) return rota.continue()
    perdeu = true
    expect((await rota.fetch()).status()).toBe(200)
    return rota.abort('failed')
  })

  await painel.getByRole('button', { name: 'Lançar consumo' }).click()
  await painel.getByRole('button', { name: /^Água 500/ }).click()
  await painel.getByRole('button', { name: 'Confirmar consumo' }).click()
  await expect(painel.getByRole('alert')).toContainText('Sem conexão com o servidor')

  await painel.getByRole('button', { name: 'Remover Água 500' }).click()
  await expect(painel.getByRole('alert')).toContainText('Um item removido pode já ter entrado na conta')
})
