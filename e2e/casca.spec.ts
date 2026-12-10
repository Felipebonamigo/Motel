import { expect } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import postgres from 'postgres'
// @ts-expect-error script .mjs sem tipos
import { criarMotelDemo } from '../scripts/demo.mjs'
import { entrarComo, test, type MotelDemo } from './apoio.js'

test('camareira cai em /limpeza e so ve Limpeza no menu', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'camareira')
  await expect(page).toHaveURL('/limpeza')
  const menu = page.getByRole('navigation', { name: 'Menu principal' })
  await expect(menu.getByRole('link')).toHaveText(['Limpeza'])
})

test('camareira digitando /caixa volta para /limpeza', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'camareira')
  await page.goto('/caixa')
  await expect(page).toHaveURL('/limpeza')
})

test('recepcao cai em /mapa e nao ve cadastros nem relatorios', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await expect(page).toHaveURL('/mapa')
  const menu = page.getByRole('navigation', { name: 'Menu principal' })
  await expect(menu.getByRole('link', { name: 'Mapa' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Caixa' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Tarifas' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: 'Auditoria' })).toHaveCount(0)
  await page.goto('/auditoria')
  await expect(page).toHaveURL('/mapa')
})

test('rota ainda nao construida mostra "Em construção"', async ({ page, motelNovo }) => {
  await entrarComo(page, motelNovo, 'dono')
  await page.goto('/configuracoes')
  await expect(page.getByText('Em construção')).toBeVisible()
})

test('com a rede cortada aparece a faixa "Sem conexão"', async ({ page, context, motelNovo }) => {
  await entrarComo(page, motelNovo, 'recepcao')
  await expect(page.getByRole('status', { name: 'Conexão' })).toHaveText(/Conectado/)
  await context.setOffline(true)
  await expect(page.getByText('Sem conexão: os dados podem estar desatualizados')).toBeVisible()
  await expect(page.getByRole('status', { name: 'Conexão' })).toHaveText(/Sem conexão/)
  await context.setOffline(false)
  await expect(page.getByText('Sem conexão: os dados podem estar desatualizados')).toHaveCount(0)
})

test('membro de dois moteis escolhe o motel no cabecalho', async ({ page, motelNovo }) => {
  const outro = (await criarMotelDemo(`e2e-${randomBytes(3).toString('hex')}`)) as MotelDemo
  const sql = postgres(process.env.DATABASE_URL_ADMIN!, { max: 1, onnotice: () => {} })
  try {
    await sql`insert into membros (motel_id, usuario_id, papel)
      values (${outro.motelId}, ${motelNovo.usuarios.recepcao.id}, 'recepcao')`
  } finally {
    await sql.end()
  }
  await entrarComo(page, motelNovo, 'recepcao')
  const seletor = page.getByRole('combobox', { name: 'Motel' })
  await expect(seletor).toHaveValue(motelNovo.motelId)
  await seletor.selectOption(outro.motelId)
  await expect(seletor).toHaveValue(outro.motelId)
})
