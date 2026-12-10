import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, PIN_GERENCIAL, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let estadiaId: string

const abrir = async (suiteId: string) => {
  const id = randomUUID()
  const r = await api.enviar(c.recepcao, 'estadia.abrir', {
    id,
    suiteId,
    linhaId: 'std-2h-semana',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  expect(r.status).toBe(200)
  return id
}
const lancar = (u: Cenario['recepcao'], dados: Record<string, unknown>) =>
  api.enviar(u, 'estadia.lancar_consumo', { id: randomUUID(), estadiaId, produtoId: c.produtos.agua, quantidade: 1, ...dados })
const consumo = async (id: string) => (await sqlAdmin`select * from consumos where id = ${id}`)[0]!

beforeAll(async () => {
  c = await criarCenario()
  api.relogio.definir(INSTANTE_INICIAL)
  expect((await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
  estadiaId = await abrir(c.suites.S1)
})

describe('estadia.lancar_consumo', () => {
  test('recepcao lanca 2 x Agua: copia nome e preco; reajuste nao muda o antigo', async () => {
    const id = randomUUID()
    const r = await lancar(c.recepcao, { id, quantidade: 2 })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado).toEqual({ consumoId: id, totalCentavos: 1000 })
    const l = await consumo(id)
    expect(l).toMatchObject({ descricao: 'Água', preco_unit_centavos: 500, total_centavos: 1000, origem: 'recepcao', lancado_por: c.recepcao.id })
    expect((l.lancado_em as Date).toISOString()).toBe(INSTANTE_INICIAL)

    const s = await api.enviar(c.gerente, 'produto.salvar', { id: c.produtos.agua, nome: 'Água', precoCentavos: 900, grupo: 'geral', tipoFiscal: 'mercadoria', ativo: true })
    expect(s.status).toBe(200)
    expect((await consumo(id)).preco_unit_centavos).toBe(500)
    const novo = randomUUID()
    expect((await lancar(c.recepcao, { id: novo })).corpo.resultado.totalCentavos).toBe(900)
  })

  test('camareira lanca 1 x Cerveja: origem camareira', async () => {
    const id = randomUUID()
    const r = await lancar(c.camareira, { id, produtoId: c.produtos.cerveja })
    expect(r.status).toBe(200)
    expect((await consumo(id)).origem).toBe('camareira')
  })

  test('produto inativo: 409 PRODUTO_INATIVO', async () => {
    await sqlAdmin`update produtos set ativo = false where id = ${c.produtos.cerveja}`
    const r = await lancar(c.recepcao, { produtoId: c.produtos.cerveja })
    await sqlAdmin`update produtos set ativo = true where id = ${c.produtos.cerveja}`
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('PRODUTO_INATIVO')
  })

  test('estadia inexistente: 409 NAO_ENCONTRADO', async () => {
    const r = await lancar(c.recepcao, { estadiaId: randomUUID() })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NAO_ENCONTRADO')
  })

  test('depois de conta_solicitada ainda lanca', async () => {
    await sqlAdmin`update estadias set conta_solicitada_em = ${INSTANTE_INICIAL} where id = ${estadiaId}`
    const r = await lancar(c.recepcao, {})
    await sqlAdmin`update estadias set conta_solicitada_em = null where id = ${estadiaId}`
    expect(r.status).toBe(200)
  })

  test('estadia cancelada: 409 ESTADIA_NAO_ABERTA', async () => {
    // setup via sqlAdmin: ainda nao ha comando estadia.cancelar (Task seguinte)
    const id = await abrir(c.suites.S2)
    await sqlAdmin`update estadias set status = 'cancelada', saida_em = ${INSTANTE_INICIAL} where id = ${id}`
    const r = await lancar(c.recepcao, { estadiaId: id })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ESTADIA_NAO_ABERTA')
  })
})

describe('estadia.estornar_consumo', () => {
  const novoConsumo = async () => {
    const id = randomUUID()
    expect((await lancar(c.recepcao, { id })).status).toBe(200)
    return id
  }
  const estornar = (u: Cenario['recepcao'], consumoId: string, dados: Record<string, unknown> = {}, extra = {}) =>
    api.enviar(u, 'estadia.estornar_consumo', { consumoId, motivoId: c.motivos.estorno, ...dados }, extra)

  test('gerente estorna: marca e nao apaga; de novo 409 CONSUMO_JA_ESTORNADO', async () => {
    const id = await novoConsumo()
    const r = await estornar(c.gerente, id)
    expect(r.status).toBe(200)
    const l = await consumo(id)
    expect(l).toMatchObject({ estornado_por: c.gerente.id, motivo_estorno_id: c.motivos.estorno })
    expect((l.estornado_em as Date).toISOString()).toBe(INSTANTE_INICIAL)
    const r2 = await estornar(c.gerente, id)
    expect(r2.status).toBe(409)
    expect(r2.corpo.erro.codigo).toBe('CONSUMO_JA_ESTORNADO')
  })

  test('recepcao sem aprovacao: 403; com PIN do gerente: 200', async () => {
    const id = await novoConsumo()
    const sem = await estornar(c.recepcao, id)
    expect(sem.status).toBe(403)
    expect(sem.corpo.erro.codigo).toBe('APROVACAO_NECESSARIA')
    expect((await consumo(id)).estornado_em).toBeNull()
    const com = await estornar(c.recepcao, id, {}, { aprovacao: { aprovadorId: c.gerente.id, pin: PIN_GERENCIAL } })
    expect(com.status).toBe(200)
    expect((await consumo(id)).estornado_por).toBe(c.recepcao.id)
  })

  test('motivo de outro tipo: 409 MOTIVO_INVALIDO', async () => {
    const id = await novoConsumo()
    const r = await estornar(c.gerente, id, { motivoId: c.motivos.sangria })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
    expect((await consumo(id)).estornado_em).toBeNull()
  })

  test('camareira: 403', async () => {
    const id = await novoConsumo()
    expect((await estornar(c.camareira, id)).status).toBe(403)
  })

  test('consumo inexistente: 409', async () => {
    expect((await estornar(c.gerente, randomUUID())).status).toBe(409)
  })
})

describe('estadia.alterar_pessoas', () => {
  test('para 3: grava e evento com anterior/novo', async () => {
    const r = await api.enviar(c.recepcao, 'estadia.alterar_pessoas', { estadiaId, pessoas: 3 })
    expect(r.status).toBe(200)
    expect((await sqlAdmin`select pessoas from estadias where id = ${estadiaId}`)[0]!.pessoas).toBe(3)
    const [ev] = await sqlAdmin`select payload from eventos where tipo = 'estadia.pessoas_alteradas' and entidade_id = ${estadiaId}`
    expect(ev!.payload).toEqual({ anterior: 2, novo: 3 })
  })
})
