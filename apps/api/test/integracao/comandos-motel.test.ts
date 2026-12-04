import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarMotel, criarUsuario, type UsuarioTeste } from '../../../../testes/apoio/fabrica.js'
import { criarApp } from '../../src/app.js'

let A: { id: string }
let B: { id: string }
let donoA: UsuarioTeste
let recepcaoA: UsuarioTeste

const app = criarApp({ relogio: () => new Date('2026-12-01T17:00:00.000Z') })
const dispositivoId = randomUUID()

async function token(u: UsuarioTeste) {
  return (await u.cliente.auth.getSession()).data.session!.access_token
}

function envelope(motelId: string, dados: unknown, id = randomUUID()) {
  return { id, tipo: 'motel.configurar', motelId, dispositivoId, dados }
}

async function enviar(corpo: unknown, tk?: string) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (tk) headers.authorization = `Bearer ${tk}`
  const r = await app.request('/api/comandos', { method: 'POST', headers, body: JSON.stringify(corpo) })
  return { status: r.status, corpo: (await r.json()) as Record<string, unknown> }
}

async function eventosDe(comandoId: string) {
  return sqlAdmin`select tipo, ator_id, payload from eventos where comando_id = ${comandoId}`
}

async function acessoDe(status: number, usuarioId: string | null) {
  return sqlAdmin`select status from acessos where rota = '/api/comandos' and status = ${status}
    and usuario_id is not distinct from ${usuarioId} order by id desc limit 1`
}

beforeAll(async () => {
  A = await criarMotel('Motel A')
  B = await criarMotel('Motel B')
  donoA = await criarUsuario(A.id, 'dono')
  recepcaoA = await criarUsuario(A.id, 'recepcao')
})

describe('POST /api/comandos — motel.configurar', () => {
  test('sucesso: muda o nome, grava evento com anterior e novo, grava comando e acesso', async () => {
    const env = envelope(A.id, { nome: 'Novo Nome' })
    const r = await enviar(env, await token(donoA))
    expect(r.status).toBe(200)
    expect(r.corpo.ok).toBe(true)
    expect((await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome).toBe('Novo Nome')

    const ev = await eventosDe(env.id)
    expect(ev).toHaveLength(1)
    expect(ev[0]!.tipo).toBe('motel.configurado')
    expect(ev[0]!.ator_id).toBe(donoA.id)
    expect(ev[0]!.payload).toEqual({ anterior: { nome: 'Motel A' }, novo: { nome: 'Novo Nome' } })
    expect(await sqlAdmin`select id from comandos where id = ${env.id}`).toHaveLength(1)
    expect(await acessoDe(200, donoA.id)).toHaveLength(1)
  })

  test('idempotencia: mesmo envelope devolve o mesmo corpo e nao repete o efeito', async () => {
    const env = envelope(A.id, { congelamentoMin: 30 })
    const tk = await token(donoA)
    const r1 = await enviar(env, tk)
    const r2 = await enviar(env, tk)
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(r2.corpo).toEqual(r1.corpo)
    expect(await eventosDe(env.id)).toHaveLength(1)
  })

  test('mesmo id enviado por outro usuario: 409 ID_REUTILIZADO, sem ver o resultado', async () => {
    const env = envelope(A.id, { congelamentoMin: 25 })
    expect((await enviar(env, await token(donoA))).status).toBe(200)
    const r = await enviar(env, await token(recepcaoA))
    expect(r.status).toBe(409)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'ID_REUTILIZADO' } })
  })

  test('papel insuficiente: 403 SEM_PERMISSAO, nada muda', async () => {
    const antes = (await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome
    const env = envelope(A.id, { nome: 'Recepcao Mudou' })
    const r = await enviar(env, await token(recepcaoA))
    expect(r.status).toBe(403)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } })
    expect((await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome).toBe(antes)
    expect(await eventosDe(env.id)).toHaveLength(0)
    expect(await acessoDe(403, recepcaoA.id)).toHaveLength(1)
  })

  test('outro motel: dono de A com motelId de B recebe 403 e B fica intacto', async () => {
    const env = envelope(B.id, { nome: 'Invadido' })
    const r = await enviar(env, await token(donoA))
    expect(r.status).toBe(403)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } })
    expect((await sqlAdmin`select nome from moteis where id = ${B.id}`)[0]!.nome).toBe('Motel B')
    expect(await eventosDe(env.id)).toHaveLength(0)
  })

  test('sem token e com token lixo: 401 NAO_AUTENTICADO, acesso registrado sem usuario', async () => {
    for (const tk of [undefined, 'lixo.lixo.lixo']) {
      const r = await enviar(envelope(A.id, { nome: 'x' }), tk)
      expect(r.status).toBe(401)
      expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } })
    }
    expect(await acessoDe(401, null)).toHaveLength(1)
  })

  test('dados invalidos: 400 ENTRADA_INVALIDA', async () => {
    const r = await enviar(envelope(A.id, { congelamentoMin: -1 }), await token(donoA))
    expect(r.status).toBe(400)
    expect((r.corpo.erro as { codigo: string }).codigo).toBe('ENTRADA_INVALIDA')
    expect(await acessoDe(400, null)).toHaveLength(1)
  })

  test('corpo que nao e JSON: 400 ENTRADA_INVALIDA', async () => {
    const r = await app.request('/api/comandos', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await token(donoA)}` },
      body: '{nao e json',
    })
    expect(r.status).toBe(400)
  })
})
