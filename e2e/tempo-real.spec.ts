import { expect } from '@playwright/test'
import { entrarComo, test } from './apoio.js'

// Duas recepcoes no mesmo motel: o que uma muda aparece na outra pelo tempo real (migration 0005),
// sem recarregar e bem antes da releitura periodica de 30 s.
test('mudanca de status numa pagina aparece na outra em ate 5 s', async ({ browser, motelNovo }) => {
  const a = await (await browser.newContext()).newPage()
  const b = await (await browser.newContext()).newPage()
  await entrarComo(a, motelNovo, 'recepcao')
  await entrarComo(b, motelNovo, 'recepcao')
  await a.goto('/mapa')
  await b.goto('/mapa')

  // marcador: se a pagina B recarregasse, ele sumiria
  await b.evaluate(() => ((window as unknown as { __semRecarga: boolean }).__semRecarga = true))
  const linhaB = b.getByRole('listitem').filter({ hasText: '101' })
  await expect(linhaB).toContainText('Livre')
  await expect(b.getByText('Conectado')).toBeVisible()

  // token da pagina A: o mesmo que o navegador usa no enviarComando
  const token = await a.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))
    return JSON.parse(localStorage.getItem(chave!)!).access_token as string
  })
  const id101 = await b.getByRole('listitem').filter({ hasText: '101' }).getAttribute('data-suite-id')

  const resposta = await a.request.post('/api/comandos', {
    headers: { authorization: `Bearer ${token}` },
    data: {
      id: crypto.randomUUID(),
      tipo: 'suite.bloquear',
      motelId: motelNovo.motelId,
      dispositivoId: crypto.randomUUID(),
      dados: { suiteId: id101, observacao: 'Vazamento no banheiro' },
    },
  })
  expect(resposta.status(), await resposta.text()).toBe(200)

  await expect(linhaB).toContainText('Manutenção', { timeout: 5000 })
  expect(await b.evaluate(() => (window as unknown as { __semRecarga?: boolean }).__semRecarga)).toBe(true)
})
