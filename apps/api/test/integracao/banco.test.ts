import { randomUUID } from 'node:crypto'
import { beforeAll, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarMotel, criarUsuario, type UsuarioTeste } from '../../../../testes/apoio/fabrica.js'
import { comTenant, registrarAcesso } from '../../src/banco.js'

let A: { id: string }
let B: { id: string }
let donoA: UsuarioTeste
let donoB: UsuarioTeste

beforeAll(async () => {
  A = await criarMotel('Motel A')
  B = await criarMotel('Motel B')
  donoA = await criarUsuario(A.id, 'dono')
  donoB = await criarUsuario(B.id, 'dono')
})

test('comTenant le so o motel fixado', async () => {
  expect(await comTenant(A.id, donoA.id, (tx) => tx`select id from moteis`)).toEqual([{ id: A.id }])
})

test('chamadas concorrentes nao misturam motel (set_config por transacao)', async () => {
  const [ra, rb] = await Promise.all([
    comTenant(A.id, donoA.id, (tx) => tx`select id from moteis`),
    comTenant(B.id, donoB.id, (tx) => tx`select id from moteis`),
  ])
  expect(ra).toEqual([{ id: A.id }])
  expect(rb).toEqual([{ id: B.id }])
})

test('excecao dentro de fn desfaz a transacao', async () => {
  const comandoId = randomUUID()
  await expect(
    comTenant(A.id, donoA.id, async (tx) => {
      await tx`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, ocorrido_em)
        values (${A.id}, 'teste.rollback', 'motel', ${A.id}, ${donoA.id}, ${comandoId}, now())`
      throw new Error('falha proposital')
    }),
  ).rejects.toThrow('falha proposital')
  expect(await sqlAdmin`select id from eventos where comando_id = ${comandoId}`).toHaveLength(0)
})

test('comTenant recusa id que nao e uuid antes de abrir transacao', async () => {
  await expect(comTenant('lixo', donoA.id, (tx) => tx`select 1`)).rejects.toThrow()
})

test('registrarAcesso grava sem motel e sem usuario', async () => {
  const rota = `/x-${randomUUID()}`
  await registrarAcesso({ metodo: 'POST', rota, status: 401 })
  expect(await sqlAdmin`select motel_id, usuario_id, status from acessos where rota = ${rota}`).toEqual([
    { motel_id: null, usuario_id: null, status: 401 },
  ])
})

test('registrarAcesso troca id invalido por null e nao lanca', async () => {
  const rota = `/x-${randomUUID()}`
  await expect(registrarAcesso({ motelId: 'lixo', usuarioId: 'lixo', metodo: 'POST', rota, status: 400 })).resolves.toBeUndefined()
  expect(await sqlAdmin`select motel_id, usuario_id from acessos where rota = ${rota}`).toEqual([
    { motel_id: null, usuario_id: null },
  ])
})
