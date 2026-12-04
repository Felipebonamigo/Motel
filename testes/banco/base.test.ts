import { expect, test } from 'vitest'
import { comoServidor, sqlAdmin } from '../apoio/banco.js'

test('papel app_servidor existe, com login e sem bypass de RLS', async () => {
  const [r] = await sqlAdmin`select rolcanlogin, rolbypassrls from pg_roles where rolname = 'app_servidor'`
  expect(r).toEqual({ rolcanlogin: true, rolbypassrls: false })
})
test('motel_atual e nulo sem set_config e devolve o uuid quando fixado', async () => {
  const id = '11111111-1111-4111-8111-111111111111'
  expect(await comoServidor(null, null, async (tx) => (await tx`select app.motel_atual() as m`)[0]!.m)).toBeNull()
  expect(await comoServidor(id, id, async (tx) => (await tx`select app.motel_atual() as m`)[0]!.m)).toBe(id)
})
test('set_config nao vaza para a transacao seguinte', async () => {
  const id = '11111111-1111-4111-8111-111111111111'
  await comoServidor(id, id, async (tx) => tx`select 1`)
  expect(await comoServidor(null, null, async (tx) => (await tx`select app.motel_atual() as m`)[0]!.m)).toBeNull()
})
