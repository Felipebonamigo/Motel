import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { entrarComo, test, type MotelDemo } from './apoio.js'

async function abrirReceber(page: Page, motel: MotelDemo) {
  await entrarComo(page, motel, 'recepcao')
  await page.goto('/caixa')
  await page.getByRole('button', { name: 'Abrir turno' }).click()
  await expect(page.getByRole('heading', { name: 'Turno aberto' })).toBeVisible()
  await page.goto('/mapa')
  const abrir = async () => {
    await page.getByRole('listitem').filter({ hasText: '201' }).getByRole('button').click()
    const painel = page.getByRole('dialog', { name: 'Suíte 201' })
    await expect(painel).toBeVisible()
    return painel
  }
  let painel = await abrir()
  await painel.getByRole('radio', { name: /^Luxo 3h/ }).check()
  await painel.getByLabel('Maioridade conferida em documento').check()
  await painel.getByRole('button', { name: 'Registrar entrada' }).click()
  await expect(painel).toHaveCount(0)
  painel = await abrir()
  await painel.getByRole('button', { name: 'Pedir conta' }).click()
  await painel.getByRole('button', { name: 'Receber e encerrar' }).click()
  await painel.getByRole('button', { name: 'Adicionar Pix' }).click()
  return painel
}

for (const vp of [
  { nome: 'computador', width: 1366, height: 768, largura: 448 },
  { nome: 'celular', width: 390, height: 844, largura: 390 },
]) {
  test(`painel da suite no ${vp.nome}: lugar certo, valor com cara de campo e encerrar sempre a vista`, async ({
    page,
    motelNovo,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    const painel = await abrirReceber(page, motelNovo)

    // 05 §3: lateral no desktop, tela cheia no celular
    await expect
      .poll(() => painel.boundingBox())
      .toEqual({ x: vp.width - vp.largura, y: 0, width: vp.largura, height: vp.height })

    // valor: rotulo acima, borda visivel e altura de toque
    const valor = painel.getByLabel('Valor', { exact: true })
    await expect(valor).toHaveCSS('border-top-width', '1px')
    const campo = (await valor.boundingBox())!
    const rotulo = (await painel.getByText('Valor', { exact: true }).boundingBox())!
    expect(rotulo.y + rotulo.height).toBeLessThanOrEqual(campo.y)
    expect(campo.height).toBeGreaterThanOrEqual(44)

    // dois pagamentos: o conteudo passa da altura da tela
    await painel.getByRole('button', { name: 'Adicionar Dinheiro' }).click()
    // com o painel rolado ate o topo, a confirmacao e o botao que encerra continuam inteiros na tela
    await painel.evaluate((el) => el.scrollTo(0, 0))
    await expect(painel.getByRole('button', { name: 'Encerrar estadia' })).toBeInViewport({ ratio: 1 })
    await expect(painel.getByRole('checkbox', { name: /Conferi/ })).toBeInViewport({ ratio: 1 })
    // a barra encosta no fim do painel: nada aparece por baixo dela
    const barra = (await painel.getByTestId('barra-encerrar').boundingBox())!
    expect(Math.round(barra.y + barra.height)).toBe(vp.height)
  })
}
