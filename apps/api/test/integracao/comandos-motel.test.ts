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

// Cada requisicao sai de um IP unico (via proxy), que marca a linha dela em `acessos`.
function ipNovo() {
  const n = () => Math.floor(Math.random() * 250) + 1
  return `10.${n()}.${n()}.${n()}`
}

async function enviar(corpo: unknown, tk?: string, extras: Record<string, string> = {}) {
  const ip = ipNovo()
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': ip, ...extras }
  if (tk) headers.authorization = `Bearer ${tk}`
  const r = await app.request('/api/comandos', { method: 'POST', headers, body: JSON.stringify(corpo) })
  return { status: r.status, corpo: (await r.json()) as Record<string, unknown>, ip }
}

async function eventosDe(comandoId: string) {
  return sqlAdmin`select tipo, ator_id, payload from eventos where comando_id = ${comandoId}`
}

async function acessoDe(ip: string) {
  return sqlAdmin`select status, usuario_id, motel_id from acessos
    where rota = '/api/comandos' and ip = ${ip}::inet`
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
    expect(await acessoDe(r.ip)).toEqual([{ status: 200, usuario_id: donoA.id, motel_id: A.id }])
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
    expect(await acessoDe(r.ip)).toEqual([{ status: 403, usuario_id: recepcaoA.id, motel_id: A.id }])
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
      expect(await acessoDe(r.ip)).toEqual([{ status: 401, usuario_id: null, motel_id: A.id }])
    }
  })

  test('dados invalidos: 400 ENTRADA_INVALIDA', async () => {
    const r = await enviar(envelope(A.id, { congelamentoMin: -1 }), await token(donoA))
    expect(r.status).toBe(400)
    expect((r.corpo.erro as { codigo: string }).codigo).toBe('ENTRADA_INVALIDA')
    expect(await acessoDe(r.ip)).toEqual([{ status: 400, usuario_id: null, motel_id: null }])
  })

  test('corpo que nao e JSON: 400 ENTRADA_INVALIDA', async () => {
    const r = await app.request('/api/comandos', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await token(donoA)}` },
      body: '{nao e json',
    })
    expect(r.status).toBe(400)
  })

  test('envelope com aprovacao e recusado enquanto nao ha verificacao de PIN (falha fechada)', async () => {
    const env = { ...envelope(A.id, { nome: 'Com PIN' }), aprovacao: { aprovadorId: donoA.id, pin: '1234' } }
    const r = await enviar(env, await token(donoA))
    expect(r.status).toBe(403)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'PIN_INVALIDO' } })
    expect(await eventosDe(env.id)).toHaveLength(0)
  })

  test('membro desativado nao recebe nem o resultado antigo do proprio comando', async () => {
    const gerente = await criarUsuario(A.id, 'gerente')
    await sqlAdmin`update membros set papel = 'dono' where usuario_id = ${gerente.id}`
    const env = envelope(A.id, { congelamentoMin: 40 })
    expect((await enviar(env, await token(gerente))).status).toBe(200)
    await sqlAdmin`update membros set ativo = false where usuario_id = ${gerente.id}`
    const r = await enviar(env, await token(gerente))
    expect(r.status).toBe(403)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'SEM_PERMISSAO' } })
  })
})

describe('revisao das Tasks 4 e 5', () => {
  test('token adulterado (sub trocado, assinatura original): 401 sem tocar o banco', async () => {
    const [cab, corpo, assinatura] = (await token(recepcaoA)).split('.')
    const claims = JSON.parse(Buffer.from(corpo!, 'base64url').toString())
    claims.sub = donoA.id
    const falso = [cab, Buffer.from(JSON.stringify(claims)).toString('base64url'), assinatura].join('.')
    const env = envelope(A.id, { nome: 'Adulterado' })
    const r = await enviar(env, falso)
    expect(r.status).toBe(401)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'NAO_AUTENTICADO' } })
    expect((await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome).not.toBe('Adulterado')
    expect(await eventosDe(env.id)).toHaveLength(0)
  })

  test('token de sessao encerrada (sair): 401 sem tocar o banco', async () => {
    const saiu = await criarUsuario(A.id, 'dono')
    const antigo = await token(saiu)
    await saiu.cliente.auth.signOut()
    const env = envelope(A.id, { nome: 'Depois de sair' })
    const r = await enviar(env, antigo)
    expect(r.status).toBe(401)
    expect((await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome).not.toBe('Depois de sair')
    expect(await eventosDe(env.id)).toHaveLength(0)
  })

  test('comando do catalogo ainda sem manipulador: 400 ENTRADA_INVALIDA, sem tocar o banco', async () => {
    const env = { ...envelope(A.id, {}), tipo: 'turno.fechar', dados: { declarado: { dinheiro: 0, pix: 0, debito: 0, credito: 0 } } }
    const r = await enviar(env, await token(donoA))
    expect(r.status).toBe(400)
    expect((r.corpo.erro as { codigo: string }).codigo).toBe('ENTRADA_INVALIDA')
    expect(await eventosDe(env.id)).toHaveLength(0)
  })

  test('x-forwarded-for invalido nao apaga o registro de acesso', async () => {
    const marca = randomUUID()
    const r = await enviar(envelope(A.id, { nome: 'x' }), undefined, { 'x-forwarded-for': 'nao-e-ip', 'user-agent': marca })
    expect(r.status).toBe(401)
    expect(await sqlAdmin`select ip from acessos where id = (select max(id) from acessos)`).toEqual([{ ip: null }])
  })

  test('com proxy confiavel, o IP gravado e o ultimo de x-forwarded-for (o que o proxy acrescentou)', async () => {
    const real = ipNovo()
    const r = await enviar(envelope(A.id, { nome: 'x' }), undefined, { 'x-forwarded-for': `1.2.3.4, ${real}` })
    expect(r.status).toBe(401)
    expect(await acessoDe(real)).toHaveLength(1)
  })

  test('motelId uuid de motel inexistente ainda registra o acesso, sem motel', async () => {
    const r = await enviar(envelope(randomUUID(), { nome: 'x' }), await token(donoA))
    expect(r.status).toBe(403)
    expect(await acessoDe(r.ip)).toEqual([{ status: 403, usuario_id: donoA.id, motel_id: null }])
  })

  test('mesmo id de comando usado em outro motel: 409 ID_REUTILIZADO, nao 500', async () => {
    const donoB = await criarUsuario(B.id, 'dono')
    const id = randomUUID()
    expect((await enviar(envelope(A.id, { congelamentoMin: 10 }, id), await token(donoA))).status).toBe(200)
    const r = await enviar(envelope(B.id, { congelamentoMin: 10 }, id), await token(donoB))
    expect(r.status).toBe(409)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'ID_REUTILIZADO' } })
    expect((await sqlAdmin`select congelamento_min from moteis where id = ${B.id}`)[0]!.congelamento_min).toBe(15)
  })
})

describe('POST /api/comandos — limite de falhas por IP', () => {
  const limitado = criarApp({
    relogio: () => new Date('2026-12-01T17:00:00.000Z'),
    limiteFalhas: { maximo: 2, janelaMs: 600_000 },
  })

  async function enviarLimitado(corpo: unknown, ip: string, tk?: string) {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': ip }
    if (tk) headers.authorization = `Bearer ${tk}`
    const r = await limitado.request('/api/comandos', { method: 'POST', headers, body: JSON.stringify(corpo) })
    return { status: r.status, corpo: (await r.json()) as Record<string, unknown> }
  }

  test('passado o maximo de 400/401, o IP recebe 429 sem gravar acesso; outro IP segue normal', async () => {
    const ip = ipNovo()
    expect((await enviarLimitado({}, ip)).status).toBe(400)
    expect((await enviarLimitado(envelope(A.id, { nome: 'x' }), ip)).status).toBe(401)
    const r = await enviarLimitado(envelope(A.id, { nome: 'x' }), ip)
    expect(r.status).toBe(429)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'MUITAS_TENTATIVAS' } })
    expect(await acessoDe(ip)).toHaveLength(2)
    expect((await enviarLimitado({}, ipNovo())).status).toBe(400)
  })

  test('comando autenticado e valido nao conta como falha', async () => {
    const ip = ipNovo()
    const tk = await token(donoA)
    for (let i = 0; i < 4; i++) {
      expect((await enviarLimitado(envelope(A.id, { congelamentoMin: 10 }), ip, tk)).status).toBe(200)
    }
  })
})
