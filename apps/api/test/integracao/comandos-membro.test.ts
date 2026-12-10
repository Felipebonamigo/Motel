import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, test, vi } from 'vitest'
import { ambiente } from '../../../../testes/apoio/fabrica.js'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi } from '../../../../testes/apoio/api.js'
import { criarCenario, type Cenario } from '../../../../testes/apoio/cenario.js'
import { criarManipuladorMembroCriar } from '../../src/manipuladores/membro.js'

let c: Cenario
const api = criarApi()

beforeAll(async () => {
  c = await criarCenario()
})

const membroDe = async (usuarioId: string) =>
  (await sqlAdmin`select * from membros where motel_id = ${c.motel.id} and usuario_id = ${usuarioId}`)[0]!

async function entrar(email: string, senha: string) {
  const cli = createClient(ambiente.url, ambiente.anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  return cli.auth.signInWithPassword({ email, password: senha })
}

describe('membro.criar', () => {
  test('dono cria recepcao: e-mail sintetico, login no Auth funciona, perfis e membros existem', async () => {
    const senha = `inicial-${randomUUID().slice(0, 8)}`
    const id = randomUUID()
    const r = await api.enviar(c.dono, 'membro.criar', { nome: 'Maria Teste', login: 'maria', senhaInicial: senha, papel: 'recepcao' }, { id })
    expect(r.status).toBe(200)
    const { membroId, usuarioId, email } = r.corpo.resultado
    expect(email).toBe(`maria.${c.motel.slug}@login.exemplo.test`)
    expect((await entrar(email, senha)).error).toBeNull()
    const [m] = await sqlAdmin`select papel, ativo, motel_id from membros where id = ${membroId} and usuario_id = ${usuarioId}`
    expect(m).toMatchObject({ papel: 'recepcao', ativo: true, motel_id: c.motel.id })
    const [p] = await sqlAdmin`select nome from perfis where usuario_id = ${usuarioId}`
    expect(p!.nome).toBe('Maria Teste')
    const ev = await sqlAdmin`select tipo, entidade_id, payload from eventos where comando_id = ${id}`
    expect(ev).toHaveLength(1)
    expect(ev[0]).toMatchObject({ tipo: 'membro.criado', entidade_id: membroId })
    expect(JSON.stringify(ev[0]!.payload)).not.toContain(senha)
    expect(JSON.stringify(r.corpo)).not.toContain(senha)
  })

  test('login que ja e e-mail e usado como esta', async () => {
    const email = `real.${randomUUID().slice(0, 8)}@exemplo.test`
    const r = await api.enviar(c.dono, 'membro.criar', { nome: 'Ana Teste', login: email, senhaInicial: 'senha-inicial-1', papel: 'gerente' })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.email).toBe(email)
  })

  test('mesmo login de novo: 409 LOGIN_DUPLICADO', async () => {
    const dados = { nome: 'Joana Teste', login: 'joana', senhaInicial: 'senha-inicial-1', papel: 'camareira' }
    expect((await api.enviar(c.dono, 'membro.criar', dados)).status).toBe(200)
    const r = await api.enviar(c.dono, 'membro.criar', dados)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('LOGIN_DUPLICADO')
  })

  test('gerente cria gerente: 403 SEM_PERMISSAO', async () => {
    const r = await api.enviar(c.gerente, 'membro.criar', { nome: 'Gil Teste', login: 'gil', senhaInicial: 'senha-inicial-1', papel: 'gerente' })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
  })

  test('recepcao nao cria membro: 403', async () => {
    const r = await api.enviar(c.recepcao, 'membro.criar', { nome: 'Rui Teste', login: 'rui', senhaInicial: 'senha-inicial-1', papel: 'camareira' })
    expect(r.status).toBe(403)
  })

  test('falha ao inserir apos criar no Auth: apaga o usuario do Auth e nao grava nada', async () => {
    const apagar = vi.fn(async () => {})
    // usuario que ja e membro do motel: viola unique (motel_id, usuario_id)
    const criar = vi.fn(async () => c.recepcao.id)
    const apiFalha = criarApi({
      manipuladores: { 'membro.criar': criarManipuladorMembroCriar({ criarUsuarioAuth: criar, apagarUsuarioAuth: apagar }) },
    })
    const [{ n: membrosAntes }] = (await sqlAdmin`select count(*)::int as n from membros where motel_id = ${c.motel.id}`) as [{ n: number }]
    const [{ n: perfisAntes }] = (await sqlAdmin`select count(*)::int as n from perfis`) as [{ n: number }]
    const r = await apiFalha.enviar(c.dono, 'membro.criar', { nome: 'Zed Teste', login: 'zed', senhaInicial: 'senha-inicial-1', papel: 'recepcao' })
    expect(r.status).toBe(500)
    expect(apagar).toHaveBeenCalledExactlyOnceWith(c.recepcao.id)
    const [{ n: membrosDepois }] = (await sqlAdmin`select count(*)::int as n from membros where motel_id = ${c.motel.id}`) as [{ n: number }]
    const [{ n: perfisDepois }] = (await sqlAdmin`select count(*)::int as n from perfis`) as [{ n: number }]
    expect(membrosDepois).toBe(membrosAntes)
    expect(perfisDepois).toBe(perfisAntes)
  })

  test('compensacao que tambem falha: 500, erro original relancado, usuario orfao registrado', async () => {
    const erroAuth = new Error('auth fora do ar')
    const apagar = vi.fn(async () => {
      throw erroAuth
    })
    const criar = vi.fn(async () => c.recepcao.id)
    const apiFalha = criarApi({
      manipuladores: { 'membro.criar': criarManipuladorMembroCriar({ criarUsuarioAuth: criar, apagarUsuarioAuth: apagar }) },
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const [{ n: antes }] = (await sqlAdmin`select count(*)::int as n from membros where motel_id = ${c.motel.id}`) as [{ n: number }]
      const r = await apiFalha.enviar(c.dono, 'membro.criar', { nome: 'Yan Teste', login: 'yan', senhaInicial: 'senha-inicial-1', papel: 'recepcao' })
      expect(r.status).toBe(500)
      expect(r.corpo.erro.codigo).toBe('ERRO_INTERNO')
      expect(log).toHaveBeenCalledWith('COMPENSACAO_AUTH_FALHOU', c.recepcao.id, erroAuth)
      // o erro relancado e o do banco (unique de membros), nao o do Auth
      const relancado = log.mock.calls.find((a) => String(a[0]).startsWith('ERRO_INTERNO'))![1] as { message?: string }
      expect(relancado).not.toBe(erroAuth)
      const [{ n: depois }] = (await sqlAdmin`select count(*)::int as n from membros where motel_id = ${c.motel.id}`) as [{ n: number }]
      expect(depois).toBe(antes)
    } finally {
      log.mockRestore()
    }
  })
})

describe('membro.alterar', () => {
  test('gerente altera dono: 403', async () => {
    const dono = await membroDe(c.dono.id)
    const r = await api.enviar(c.gerente, 'membro.alterar', { membroId: dono.id, ativo: false })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
  })

  test('gerente promove recepcao a gerente: 403', async () => {
    const rec = await membroDe(c.recepcao.id)
    const r = await api.enviar(c.gerente, 'membro.alterar', { membroId: rec.id, papel: 'gerente' })
    expect(r.status).toBe(403)
    expect((await membroDe(c.recepcao.id)).papel).toBe('recepcao')
  })

  test('membro de outro motel: 409 NAO_ENCONTRADO', async () => {
    const r = await api.enviar(c.dono, 'membro.alterar', { membroId: randomUUID(), ativo: false })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NAO_ENCONTRADO')
  })

  test('dono desativa o unico dono: 409 ULTIMO_DONO; rebaixar o unico dono tambem', async () => {
    const dono = await membroDe(c.dono.id)
    const r = await api.enviar(c.dono, 'membro.alterar', { membroId: dono.id, ativo: false })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ULTIMO_DONO')
    const r2 = await api.enviar(c.dono, 'membro.alterar', { membroId: dono.id, papel: 'gerente' })
    expect(r2.status).toBe(409)
    expect(r2.corpo.erro.codigo).toBe('ULTIMO_DONO')
    expect((await membroDe(c.dono.id)).ativo).toBe(true)
  })

  test('dono desativa recepcao: 200, evento com anterior/novo; comando seguinte dela e 403', async () => {
    const rec = await membroDe(c.recepcao2.id)
    const id = randomUUID()
    const r = await api.enviar(c.dono, 'membro.alterar', { membroId: rec.id, ativo: false }, { id })
    expect(r.status).toBe(200)
    expect((await membroDe(c.recepcao2.id)).ativo).toBe(false)
    const [ev] = await sqlAdmin`select tipo, entidade_id, payload from eventos where comando_id = ${id}`
    expect(ev).toMatchObject({ tipo: 'membro.alterado', entidade_id: rec.id })
    expect(ev!.payload.anterior).toEqual({ ativo: true })
    expect(ev!.payload.novo).toEqual({ ativo: false })
    const seguinte = await api.enviar(c.recepcao2, 'membro.definir_pin', { pin: '1234' })
    expect(seguinte.status).toBe(403)
  })

  test('dono altera papel da camareira: 200', async () => {
    const cam = await membroDe(c.camareira.id)
    const r = await api.enviar(c.dono, 'membro.alterar', { membroId: cam.id, papel: 'recepcao' })
    expect(r.status).toBe(200)
    expect((await membroDe(c.camareira.id)).papel).toBe('recepcao')
  })
})

describe('membro.definir_pin', () => {
  test('gerente define o proprio PIN: hash bcrypt, sem o PIN em evento nem resultado', async () => {
    const id = randomUUID()
    const r = await api.enviar(c.gerente, 'membro.definir_pin', { pin: '8765' }, { id })
    expect(r.status).toBe(200)
    const m = await membroDe(c.gerente.id)
    expect(m.pin_hash).toMatch(/^\$2/)
    expect(m.pin_hash).not.toBe('8765')
    expect(m.pin_tentativas).toBe(0)
    const [ok] = await sqlAdmin`select extensions.crypt('8765', ${m.pin_hash}) = ${m.pin_hash} as ok`
    expect(ok!.ok).toBe(true)
    const [ev] = await sqlAdmin`select tipo, entidade_id, payload from eventos where comando_id = ${id}`
    expect(ev).toMatchObject({ tipo: 'membro.pin_definido', entidade_id: m.id })
    expect(JSON.stringify(ev!.payload)).not.toContain('8765')
    const [cmd] = await sqlAdmin`select resultado from comandos where id = ${id}`
    expect(JSON.stringify(cmd!.resultado)).not.toContain('8765')
    expect(JSON.stringify(r.corpo)).not.toContain('8765')
  })

  test('definir PIN zera tentativas e bloqueio', async () => {
    await sqlAdmin`update membros set pin_tentativas = 3, pin_bloqueado_ate = '2030-01-01T00:00:00Z'
      where motel_id = ${c.motel.id} and usuario_id = ${c.dono.id}`
    const r = await api.enviar(c.dono, 'membro.definir_pin', { pin: '123456' })
    expect(r.status).toBe(200)
    const m = await membroDe(c.dono.id)
    expect(m.pin_tentativas).toBe(0)
    expect(m.pin_bloqueado_ate).toBeNull()
  })

  test('recepcao nao define PIN: 403', async () => {
    const r = await api.enviar(c.recepcao, 'membro.definir_pin', { pin: '4321' })
    expect(r.status).toBe(403)
  })
})
