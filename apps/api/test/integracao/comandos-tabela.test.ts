import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi } from '../../../../testes/apoio/api.js'
import { comTenant } from '../../src/banco.js'
import { carregarTabela } from '../../src/manipuladores/tabela.js'
import { criarCenario, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- conteudo jsonb da tabela do cenario
let conteudoValido: any

beforeAll(async () => {
  c = await criarCenario()
  const [t] = await sqlAdmin`select conteudo from tabelas_preco where id = ${c.tabelaId}`
  conteudoValido = t!.conteudo
})

const copia = () => structuredClone(conteudoValido)

async function salvar(conteudo: unknown, id?: string) {
  return api.enviar(c.dono, 'tabela.salvar_rascunho', { ...(id ? { id } : {}), conteudo })
}

async function linhaDe(id: string) {
  const [l] = await sqlAdmin`select * from tabelas_preco where id = ${id}`
  return l!
}

async function rascunhoDe(conteudo: unknown): Promise<string> {
  const r = await salvar(conteudo)
  expect(r.status).toBe(200)
  return r.corpo.resultado.id as string
}

describe('tabela.salvar_rascunho', () => {
  test('sem id cria rascunho com versao = maior + 1; com id altera o mesmo rascunho', async () => {
    const r = await salvar(conteudoValido)
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.versao).toBe(2)
    const id = r.corpo.resultado.id as string
    const [{ n }] =
      (await sqlAdmin`select count(*)::int as n from eventos where entidade_id = ${id}`) as [
        { n: number },
      ]
    expect(n).toBe(1)

    const alterado = copia()
    alterado.linhas[0].precoCentavos = 6500
    const r2 = await salvar(alterado, id)
    expect(r2.status).toBe(200)
    expect(r2.corpo.resultado).toEqual({ id, versao: 2 })
    const linha = await linhaDe(id)
    expect(linha.status).toBe('rascunho')
    expect(linha.conteudo.linhas[0].precoCentavos).toBe(6500)
  })

  test('id da publicada -> 409 TABELA_NAO_EDITAVEL', async () => {
    const r = await salvar(conteudoValido, c.tabelaId)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('TABELA_NAO_EDITAVEL')
  })

  test('id inexistente -> 409 NAO_ENCONTRADO', async () => {
    const r = await salvar(conteudoValido, randomUUID())
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NAO_ENCONTRADO')
  })
})

describe('tabela.publicar', () => {
  test('publica rascunho valido: arquiva a anterior e fica exatamente uma publicada', async () => {
    const motel = await criarCenario()
    const [t] = await sqlAdmin`select conteudo from tabelas_preco where id = ${motel.tabelaId}`
    const rasc = await api.enviar(motel.dono, 'tabela.salvar_rascunho', { conteudo: t!.conteudo })
    const id = rasc.corpo.resultado.id as string
    api.relogio.definir('2026-12-02T12:00:00.000Z')

    const r = await api.enviar(motel.dono, 'tabela.publicar', { id })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado).toEqual({ id, versao: 2 })

    const nova = await linhaDe(id)
    expect(nova.status).toBe('publicada')
    expect(new Date(nova.publicada_em).toISOString()).toBe('2026-12-02T12:00:00.000Z')
    expect(nova.publicada_por).toBe(motel.dono.id)
    expect((await linhaDe(motel.tabelaId)).status).toBe('arquivada')
    const pub =
      await sqlAdmin`select id from tabelas_preco where motel_id = ${motel.motel.id} and status = 'publicada'`
    expect(pub).toHaveLength(1)
    api.relogio.definir('2026-12-01T17:00:00.000Z')
  })

  test('gerente nao publica -> 403', async () => {
    const id = await rascunhoDe(conteudoValido)
    const r = await api.enviar(c.gerente, 'tabela.publicar', { id })
    expect(r.status).toBe(403)
  })

  test('duas bases sobrepostas -> 409 TABELA_INVALIDA com BASE_SOBREPOSTA; publicada antiga fica', async () => {
    const ruim = copia()
    const base = ruim.linhas.find((l: { baseAutomatica: boolean }) => l.baseAutomatica)
    ruim.linhas.push({ ...structuredClone(base), id: 'duplicada' })
    const id = await rascunhoDe(ruim)
    const r = await api.enviar(c.dono, 'tabela.publicar', { id })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('TABELA_INVALIDA')
    expect(r.corpo.erro.detalhes.problemas.map((p: { codigo: string }) => p.codigo)).toContain(
      'BASE_SOBREPOSTA',
    )
    expect((await linhaDe(c.tabelaId)).status).toBe('publicada')
    expect((await linhaDe(id)).status).toBe('rascunho')
  })

  test('categoriaId inexistente ou de categoria inativa -> 409 TABELA_INVALIDA', async () => {
    const inexistente = copia()
    inexistente.linhas[0].categoriaId = randomUUID()
    inexistente.categorias.push({
      id: inexistente.linhas[0].categoriaId,
      nome: 'Fantasma',
      pessoasIncluidas: 2,
      pessoaExtra: { tipo: 'fixo', valorCentavos: 0 },
    })
    const r1 = await api.enviar(c.dono, 'tabela.publicar', { id: await rascunhoDe(inexistente) })
    expect(r1.status).toBe(409)
    expect(r1.corpo.erro.codigo).toBe('TABELA_INVALIDA')

    const [inativa] =
      await sqlAdmin`insert into categorias (motel_id, nome, ativa) values (${c.motel.id}, 'Velha', false) returning id`
    const comInativa = copia()
    comInativa.categorias[0].id = inativa!.id
    for (const l of comInativa.linhas)
      if (l.categoriaId === conteudoValido.categorias[0].id) l.categoriaId = inativa!.id
    const r2 = await api.enviar(c.dono, 'tabela.publicar', { id: await rascunhoDe(comInativa) })
    expect(r2.status).toBe(409)
    expect(r2.corpo.erro.codigo).toBe('TABELA_INVALIDA')
    expect((await linhaDe(c.tabelaId)).status).toBe('publicada')
  })

  test('so avisos (BASE_COM_BURACO) publica -> 200', async () => {
    const motel = await criarCenario()
    const [t] = await sqlAdmin`select conteudo from tabelas_preco where id = ${motel.tabelaId}`
    const buraco = structuredClone(t!.conteudo)
    buraco.linhas = buraco.linhas.filter((l: { id: string }) => l.id !== 'std-2h-fds')
    const rasc = await api.enviar(motel.dono, 'tabela.salvar_rascunho', { conteudo: buraco })
    const r = await api.enviar(motel.dono, 'tabela.publicar', { id: rasc.corpo.resultado.id })
    expect(r.status).toBe(200)
  })

  test('tabela ja publicada -> 409 TABELA_NAO_EDITAVEL', async () => {
    const r = await api.enviar(c.dono, 'tabela.publicar', { id: c.tabelaId })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('TABELA_NAO_EDITAVEL')
  })

  test('categoriaId que nao e uuid -> 409 TABELA_INVALIDA (nunca 500)', async () => {
    const ruim = copia()
    ruim.linhas[0].categoriaId = 'cat-x'
    ruim.categorias[0].id = 'cat-x'
    const r = await api.enviar(c.dono, 'tabela.publicar', { id: await rascunhoDe(ruim) })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('TABELA_INVALIDA')
  })

  test('rascunho vazio nunca da 500', async () => {
    const motel = await criarCenario()
    const rasc = await api.enviar(motel.dono, 'tabela.salvar_rascunho', {
      conteudo: { datasEspeciais: [], categorias: [], linhas: [] },
    })
    const r = await api.enviar(motel.dono, 'tabela.publicar', { id: rasc.corpo.resultado.id })
    expect([200, 409]).toContain(r.status)
  })
})

describe('carregarTabela', () => {
  test('monta TabelaPrecos com fuso e congelamento do motel; outro motel -> NAO_ENCONTRADO', async () => {
    const outro = await criarCenario()
    const motel = { id: c.motel.id, fuso: 'America/Sao_Paulo', congelamentoMin: 15 }
    const t = await comTenant(c.motel.id, c.dono.id, (tx) => carregarTabela(tx, c.tabelaId, motel))
    expect(t.fuso).toBe('America/Sao_Paulo')
    expect(t.congelamentoMin).toBe(15)
    expect(t.linhas).toHaveLength(conteudoValido.linhas.length)
    await expect(
      comTenant(c.motel.id, c.dono.id, (tx) => carregarTabela(tx, outro.tabelaId, motel)),
    ).rejects.toMatchObject({ codigo: 'NAO_ENCONTRADO' })
  })
})
