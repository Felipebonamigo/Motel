import { randomUUID } from 'node:crypto'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { ErroNegocio, ErroPermissao } from '@gestor/contratos'
import { ErroTarifa } from '@gestor/motor-tarifas'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi } from '../../../../testes/apoio/api.js'
import { criarCenario, type Cenario } from '../../../../testes/apoio/cenario.js'
import type { Manipulador } from '../../src/manipuladores/index.js'

// Decisao: o injetor substitui o manipulador de um tipo do catalogo que ja tem schema ('suite.liberar',
// permitido a dono, gerente e recepcao). Cada teste troca `atual`; a app e criada uma vez.
const TIPO = 'suite.liberar'
let atual: Manipulador<unknown> = async () => ({})
let chamadas = 0
const delegar: Manipulador<unknown> = async (ctx, dados) => {
  chamadas++
  return atual(ctx, dados)
}
const api = criarApi({ manipuladores: { [TIPO]: delegar, 'suite.bloquear': delegar } })

let c: Cenario
const dados = () => ({ suiteId: randomUUID() })

beforeAll(async () => {
  c = await criarCenario()
})

afterEach(() => {
  vi.restoreAllMocks()
  chamadas = 0
})

async function eventosDe(comandoId: string) {
  return sqlAdmin`select ocorrido_em from eventos where comando_id = ${comandoId}`
}
async function comandosDe(id: string) {
  return sqlAdmin`select id from comandos where id = ${id}`
}

describe('falhas do pipeline', () => {
  test('excecao inesperada: 500 ERRO_INTERNO com id, sem vazar a mensagem, tudo desfeito', async () => {
    const erroLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const id = randomUUID()
    atual = async (ctx) => {
      await ctx.registrarEvento({ tipo: 'suite.liberada', entidadeTipo: 'suite', entidadeId: randomUUID() })
      throw new Error('boom')
    }
    const r = await api.enviar(c.recepcao, TIPO, dados(), { id })
    expect(r.status).toBe(500)
    expect(r.corpo.erro.codigo).toBe('ERRO_INTERNO')
    expect(r.corpo.erro.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.stringify(r.corpo)).not.toContain('boom')
    expect(erroLog.mock.calls.some((a) => String(a[0]).includes(r.corpo.erro.id))).toBe(true)
    expect(await eventosDe(id)).toHaveLength(0)
    expect(await comandosDe(id)).toHaveLength(0)
  })

  test('ErroNegocio: 409 com codigo e detalhes', async () => {
    atual = async () => {
      throw new ErroNegocio('SUITE_OCUPADA', { a: 1 })
    }
    const r = await api.enviar(c.recepcao, TIPO, dados())
    expect(r.status).toBe(409)
    expect(r.corpo).toEqual({ ok: false, erro: { codigo: 'SUITE_OCUPADA', detalhes: { a: 1 } } })
  })

  test('ErroTarifa: 409 com o mesmo codigo', async () => {
    atual = async () => {
      throw new ErroTarifa('SEM_TARIFA')
    }
    const r = await api.enviar(c.recepcao, TIPO, dados())
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SEM_TARIFA')
  })

  test('ErroPermissao: 403', async () => {
    atual = async () => {
      throw new ErroPermissao('SEM_PERMISSAO')
    }
    const r = await api.enviar(c.recepcao, TIPO, dados())
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
  })

  test.each([
    ['estadias_uma_aberta_por_suite', 'SUITE_OCUPADA'],
    ['turnos_um_aberto_por_operador', 'TURNO_JA_ABERTO'],
    ['tabelas_preco_uma_publicada', 'TABELA_INVALIDA'],
  ])('violacao do indice unico %s vira 409 %s', async (indice, codigo) => {
    atual = async () => {
      throw Object.assign(new Error('duplicate key'), { code: '23505', constraint_name: indice })
    }
    const r = await api.enviar(c.recepcao, TIPO, dados())
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe(codigo)
    expect(JSON.stringify(r.corpo)).not.toContain('duplicate')
  })
})

describe('tipo de comando fora do catalogo', () => {
  // a protecao e o z.enum do envelope: nomes herdados de Object.prototype nao chegam a nenhum manipulador
  test.each(['toString', '__proto__', 'constructor'])('tipo %s: 400 ENTRADA_INVALIDA', async (tipo) => {
    const r = await api.enviar(c.recepcao, tipo, {})
    expect(r.status).toBe(400)
    expect(r.corpo.erro.codigo).toBe('ENTRADA_INVALIDA')
  })
})

describe('contexto', () => {
  test('exigirAprovacao: recepcao sem aprovacao recebe 403 APROVACAO_NECESSARIA', async () => {
    atual = async (ctx) => {
      ctx.exigirAprovacao()
      return {}
    }
    const r = await api.enviar(c.recepcao, TIPO, dados())
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('APROVACAO_NECESSARIA')
  })

  test('exigirAprovacao: gerente passa', async () => {
    atual = async (ctx) => {
      ctx.exigirAprovacao()
      return {}
    }
    expect((await api.enviar(c.gerente, TIPO, dados())).status).toBe(200)
  })

  test('eventos.ocorrido_em e o instante do relogio falso', async () => {
    api.relogio.definir('2026-12-02T10:30:00.000Z')
    const id = randomUUID()
    atual = async (ctx) => {
      await ctx.registrarEvento({ tipo: 'suite.liberada', entidadeTipo: 'suite', entidadeId: randomUUID() })
      return {}
    }
    expect((await api.enviar(c.recepcao, TIPO, dados(), { id })).status).toBe(200)
    const ev = await eventosDe(id)
    expect(ev).toHaveLength(1)
    expect((ev[0]!.ocorrido_em as Date).toISOString()).toBe('2026-12-02T10:30:00.000Z')
    api.relogio.definir('2026-12-01T17:00:00.000Z')
  })
})

describe('papel e idempotencia', () => {
  test('membro inativo: 403 SEM_PERMISSAO', async () => {
    const outro = await criarCenario()
    await sqlAdmin`update membros set ativo = false where usuario_id = ${outro.recepcao.id}`
    atual = async () => ({})
    const r = await api.enviar(outro.recepcao, TIPO, dados())
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
  })

  test('mesmo id, ator e tipo: devolve o resultado gravado e nao roda o manipulador de novo', async () => {
    atual = async () => ({ n: randomUUID() })
    const id = randomUUID()
    const d = dados()
    const r1 = await api.enviar(c.recepcao, TIPO, d, { id })
    const r2 = await api.enviar(c.recepcao, TIPO, d, { id })
    expect(r1.status).toBe(200)
    expect(r2).toEqual(r1)
    expect(chamadas).toBe(1)
  })

  test('mesmo id com tipo diferente: 409 ID_REUTILIZADO sem o resultado gravado', async () => {
    atual = async () => ({ segredo: 'resultado-gravado' })
    const id = randomUUID()
    expect((await api.enviar(c.recepcao, TIPO, dados(), { id })).status).toBe(200)
    const r = await api.enviar(c.recepcao, 'suite.bloquear', { suiteId: randomUUID(), observacao: 'teste' }, { id })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ID_REUTILIZADO')
    expect(JSON.stringify(r.corpo)).not.toContain('resultado-gravado')
  })

  test('mesmo id enviado por outro membro: 409 ID_REUTILIZADO', async () => {
    atual = async () => ({ segredo: 'resultado-gravado' })
    const id = randomUUID()
    const d = dados()
    expect((await api.enviar(c.recepcao, TIPO, d, { id })).status).toBe(200)
    const r = await api.enviar(c.gerente, TIPO, d, { id })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ID_REUTILIZADO')
    expect(JSON.stringify(r.corpo)).not.toContain('resultado-gravado')
  })

  test('ator desativado depois: mesmo id devolve 403 SEM_PERMISSAO', async () => {
    const outro = await criarCenario()
    atual = async () => ({})
    const id = randomUUID()
    const d = dados()
    expect((await api.enviar(outro.recepcao, TIPO, d, { id })).status).toBe(200)
    await sqlAdmin`update membros set ativo = false where usuario_id = ${outro.recepcao.id}`
    const r = await api.enviar(outro.recepcao, TIPO, d, { id })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
  })
})
