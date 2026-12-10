import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi } from '../../../../testes/apoio/api.js'
import { criarCenario, inserirEstadia, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let outro: Cenario

beforeAll(async () => {
  c = await criarCenario()
  outro = await criarCenario()
})

async function eventoDe(comandoId: string) {
  const ev = await sqlAdmin`select tipo, entidade_tipo, entidade_id, payload from eventos where comando_id = ${comandoId}`
  expect(ev).toHaveLength(1)
  return ev[0]!
}

interface Caso {
  tipo: string
  tabela: 'categorias' | 'suites' | 'produtos' | 'motivos'
  evento: string
  entidade: string
  /** Dados validos para criar; `n` torna o nome unico dentro do motel. */
  criar: (n: string, cen?: Cenario) => Record<string, unknown>
  /** Alteracao parcial de `criar`. */
  alterar: Record<string, unknown>
  /** Colunas conferidas no banco depois de criar. */
  coluna: string
  /** Dados que repetem o nome (ou a chave natural) de uma linha ja existente do cenario. */
  repetido: () => Record<string, unknown>
}

const casos: Caso[] = [
  {
    tipo: 'categoria.salvar',
    tabela: 'categorias',
    evento: 'categoria.salva',
    entidade: 'categoria',
    criar: (n) => ({ nome: `Cat ${n}`, ordem: 5, ativa: true }),
    alterar: { nome: 'Cat Renomeada', ordem: 7, ativa: false },
    coluna: 'nome',
    repetido: () => ({ nome: 'Standard', ordem: 1, ativa: true }),
  },
  {
    tipo: 'suite.salvar',
    tabela: 'suites',
    evento: 'suite.salva',
    entidade: 'suite',
    criar: (n, cen = c) => ({ nome: `Su ${n}`, categoriaId: cen.categorias.std, ordem: 5, ativa: true }),
    alterar: { nome: 'Su Renomeada', ordem: 7, ativa: false },
    coluna: 'nome',
    repetido: () => ({ nome: 'S1', categoriaId: c.categorias.std, ordem: 1, ativa: true }),
  },
  {
    tipo: 'produto.salvar',
    tabela: 'produtos',
    evento: 'produto.salvo',
    entidade: 'produto',
    criar: (n) => ({ nome: `Pr ${n}`, grupo: 'bebidas', precoCentavos: 900, tipoFiscal: 'mercadoria', ativo: true }),
    alterar: { nome: 'Pr Renomeado', precoCentavos: 1100, tipoFiscal: 'servico', ativo: false },
    coluna: 'nome',
    repetido: () => ({ nome: 'Água', grupo: 'geral', precoCentavos: 500, tipoFiscal: 'mercadoria', ativo: true }),
  },
  {
    tipo: 'motivo.salvar',
    tabela: 'motivos',
    evento: 'motivo.salvo',
    entidade: 'motivo',
    criar: (n) => ({ tipo: 'desconto', descricao: `Mo ${n}`, ativo: true }),
    alterar: { descricao: 'Mo Renomeado', ativo: false },
    coluna: 'descricao',
    repetido: () => ({ tipo: 'desconto', descricao: 'Motivo de desconto', ativo: true }),
  },
]

describe.each(casos)('$tipo', (k) => {
  test('cria sem id: 200, linha existe, evento com payload.novo', async () => {
    const dados = k.criar(randomUUID().slice(0, 8))
    const id = randomUUID()
    const r = await api.enviar(c.gerente, k.tipo, dados, { id })
    expect(r.status).toBe(200)
    const novoId = r.corpo.resultado.id as string
    const [linha] = await sqlAdmin`select * from ${sqlAdmin(k.tabela)} where id = ${novoId}`
    expect(linha!.motel_id).toBe(c.motel.id)
    const ev = await eventoDe(id)
    expect(ev.tipo).toBe(k.evento)
    expect(ev.entidade_tipo).toBe(k.entidade)
    expect(ev.entidade_id).toBe(novoId)
    expect(ev.payload.novo).toBeDefined()
    expect(ev.payload.anterior).toBeUndefined()
  })

  test('altera com id: evento com anterior e novo', async () => {
    const criar = await api.enviar(c.dono, k.tipo, k.criar(randomUUID().slice(0, 8)))
    const alvo = criar.corpo.resultado.id as string
    const [antes] = await sqlAdmin`select * from ${sqlAdmin(k.tabela)} where id = ${alvo}`
    const id = randomUUID()
    const dados = { ...k.criar('x'), ...k.alterar, id: alvo }
    const r = await api.enviar(c.dono, k.tipo, dados, { id })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado).toEqual({ id: alvo })
    const [depois] = await sqlAdmin`select * from ${sqlAdmin(k.tabela)} where id = ${alvo}`
    expect(depois![k.coluna]).not.toBe(antes![k.coluna])
    const ev = await eventoDe(id)
    expect(ev.entidade_id).toBe(alvo)
    expect(ev.payload.anterior).toBeDefined()
    expect(ev.payload.novo).toBeDefined()
  })

  test('id inexistente (ou de outro motel): 409 NAO_ENCONTRADO', async () => {
    const dados = { ...k.criar(randomUUID().slice(0, 8)), id: randomUUID() }
    const r = await api.enviar(c.dono, k.tipo, dados)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NAO_ENCONTRADO')

    const alheio = await api.enviar(outro.dono, k.tipo, k.criar(randomUUID().slice(0, 8), outro))
    const r2 = await api.enviar(c.dono, k.tipo, { ...k.criar(randomUUID().slice(0, 8)), id: alheio.corpo.resultado.id })
    expect(r2.status).toBe(409)
    expect(r2.corpo.erro.codigo).toBe('NAO_ENCONTRADO')
  })

  test('nome repetido: 409 NOME_DUPLICADO, tanto ao criar quanto ao alterar', async () => {
    const r = await api.enviar(c.dono, k.tipo, k.repetido())
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NOME_DUPLICADO')

    const criar = await api.enviar(c.dono, k.tipo, k.criar(randomUUID().slice(0, 8)))
    const r2 = await api.enviar(c.dono, k.tipo, { ...k.repetido(), id: criar.corpo.resultado.id })
    expect(r2.status).toBe(409)
    expect(r2.corpo.erro.codigo).toBe('NOME_DUPLICADO')
  })

  test('salvar sem mudar o nome da propria linha nao e duplicado', async () => {
    const dados = k.criar(randomUUID().slice(0, 8))
    const criar = await api.enviar(c.dono, k.tipo, dados)
    const r = await api.enviar(c.dono, k.tipo, { ...dados, id: criar.corpo.resultado.id })
    expect(r.status).toBe(200)
  })

  test('recepcao: 403 SEM_PERMISSAO, nada criado', async () => {
    const id = randomUUID()
    const r = await api.enviar(c.recepcao, k.tipo, k.criar(randomUUID().slice(0, 8)), { id })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
    expect(await sqlAdmin`select 1 from eventos where comando_id = ${id}`).toHaveLength(0)
  })
})

describe('suite.salvar — regras proprias', () => {
  test('categoriaId de outro motel: 409 NAO_ENCONTRADO', async () => {
    const r = await api.enviar(c.dono, 'suite.salvar', {
      nome: 'Su Alheia',
      categoriaId: outro.categorias.std,
      ordem: 1,
      ativa: true,
    })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NAO_ENCONTRADO')
  })

  test('suite nova nasce livre', async () => {
    const r = await api.enviar(c.dono, 'suite.salvar', {
      nome: 'Su Nova',
      categoriaId: c.categorias.lux,
      ordem: 9,
      ativa: true,
    })
    expect(r.status).toBe(200)
    const [s] = await sqlAdmin`select status from suites where id = ${r.corpo.resultado.id}`
    expect(s!.status).toBe('livre')
  })

  test('ativa:false com estadia aberta: 409 SUITE_OCUPADA, suite continua ativa', async () => {
    const cen = await criarCenario()
    await inserirEstadia(cen, cen.suites.S1)
    const r = await api.enviar(cen.dono, 'suite.salvar', {
      id: cen.suites.S1,
      nome: 'S1',
      categoriaId: cen.categorias.std,
      ordem: 1,
      ativa: false,
    })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_OCUPADA')
    const [s] = await sqlAdmin`select ativa from suites where id = ${cen.suites.S1}`
    expect(s!.ativa).toBe(true)
  })

  test('alterar suite nao mexe no status', async () => {
    const cen = await criarCenario()
    await sqlAdmin`update suites set status = 'suja' where id = ${cen.suites.S2}`
    const r = await api.enviar(cen.dono, 'suite.salvar', {
      id: cen.suites.S2,
      nome: 'S2 bis',
      categoriaId: cen.categorias.std,
      ordem: 2,
      ativa: true,
    })
    expect(r.status).toBe(200)
    const [s] = await sqlAdmin`select status from suites where id = ${cen.suites.S2}`
    expect(s!.status).toBe('suja')
  })
})

describe('produto.salvar — regras proprias', () => {
  test('precoCentavos 0 e aceito', async () => {
    const r = await api.enviar(c.dono, 'produto.salvar', {
      nome: 'Cortesia',
      grupo: 'geral',
      precoCentavos: 0,
      tipoFiscal: 'servico',
      ativo: true,
    })
    expect(r.status).toBe(200)
    const [p] = await sqlAdmin`select preco_centavos from produtos where id = ${r.corpo.resultado.id}`
    expect(p!.preco_centavos).toBe(0)
  })
})
