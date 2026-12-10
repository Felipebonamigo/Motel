import { expect } from '@playwright/test'
import postgres from 'postgres'
import { randomBytes } from 'node:crypto'
// @ts-expect-error script .mjs sem tipos
import { criarMotelDemo } from '../scripts/demo.mjs'
import { entrarComo, test, type MotelDemo } from './apoio.js'

// Usuario membro de dois motéis: a RLS deixa ler os dois, entao a tela precisa filtrar pelo motel atual.
test('/mapa lista so as suites do motel atual para quem e membro de dois moteis', async ({ page, motelNovo }) => {
  const outro = (await criarMotelDemo(`e2e-${randomBytes(3).toString('hex')}`)) as MotelDemo
  const sql = postgres(process.env.DATABASE_URL_ADMIN!, { max: 1, onnotice: () => {} })
  try {
    await sql`insert into membros (motel_id, usuario_id, papel)
      values (${outro.motelId}, ${motelNovo.usuarios.recepcao.id}, 'recepcao')`
    await sql`update suites set nome = 'Suite do outro motel' where motel_id = ${outro.motelId} and nome = '101'`
  } finally {
    await sql.end()
  }

  await entrarComo(page, motelNovo, 'recepcao')
  await page.goto('/mapa')
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: '101' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(6)
  await expect(page.getByText('Suite do outro motel')).toHaveCount(0)
})
