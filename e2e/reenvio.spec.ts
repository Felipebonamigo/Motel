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
      await rota.fetch()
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
