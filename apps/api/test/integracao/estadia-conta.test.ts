import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, PIN_GERENCIAL, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let estadiaId: string
const extras: string[] = []

const mais = (base: string, min: number) => new Date(new Date(base).getTime() + min * 60_000).toISOString()
const abrir = async (suiteId: string, linhaId = 'std-2h-semana') => {
  const id = randomUUID()
  const r = await api.enviar(c.recepcao, 'estadia.abrir', { id, suiteId, linhaId, pessoas: 2, tipoChegada: 'carro', maioridadeConferida: true })
  expect(r.status).toBe(200)
  return id
}
const estadia = async (id = estadiaId) => (await sqlAdmin`select * from estadias where id = ${id}`)[0]!
const statusSuite = async (id: string) => (await sqlAdmin`select status from suites where id = ${id}`)[0]!.status
const ajustar = (u: Cenario['recepcao'], dados: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  api.enviar(u, 'estadia.ajustar', { id: randomUUID(), estadiaId, tipo: 'desconto', valorCentavos: 1000, motivoId: c.motivos.desconto, ...dados }, extra)
const aprov = { aprovacao: { aprovadorId: '', pin: PIN_GERENCIAL } }

beforeAll(async () => {
  c = await criarCenario()
  aprov.aprovacao.aprovadorId = c.gerente.id
  for (const n of [3, 4, 5, 6])
    extras.push(
      (await sqlAdmin`insert into suites (motel_id, categoria_id, nome, ordem) values (${c.motel.id}, ${c.categorias.std}, ${'S' + n}, ${n}) returning id`)[0]!.id as string,
    )
  api.relogio.definir(INSTANTE_INICIAL)
  expect((await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
  estadiaId = await abrir(c.suites.S1)
})

describe('solicitar_conta e prorrogar', () => {
  test('prorrogar sem conta solicitada: 409 CONTA_NAO_SOLICITADA', async () => {
    const r = await api.enviar(c.recepcao, 'estadia.prorrogar', { estadiaId })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('CONTA_NAO_SOLICITADA')
  })

  test('solicitar_conta aos +115 min: grava instante, suite conta_solicitada, total 6000; repetir: CONTA_JA_SOLICITADA', async () => {
    const t = mais(INSTANTE_INICIAL, 115)
    api.relogio.definir(t)
    const r = await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.contaSolicitadaEm).toBe(t)
    expect(r.corpo.resultado.totais.totalCentavos).toBe(6000)
    expect(((await estadia()).conta_solicitada_em as Date).toISOString()).toBe(t)
    expect(await statusSuite(c.suites.S1)).toBe('conta_solicitada')
    const de_novo = await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId })
    expect(de_novo.status).toBe(409)
    expect(de_novo.corpo.erro.codigo).toBe('CONTA_JA_SOLICITADA')
  })

  test('prorrogar: conta_solicitada_em nulo e suite ocupada', async () => {
    const r = await api.enviar(c.recepcao, 'estadia.prorrogar', { estadiaId })
    expect(r.status).toBe(200)
    expect((await estadia()).conta_solicitada_em).toBeNull()
    expect(await statusSuite(c.suites.S1)).toBe('ocupada')
  })
})

describe('estadia.ajustar', () => {
  test('gerente: desconto 1000 com motivo desconto: grava criado_por', async () => {
    const id = randomUUID()
    const r = await ajustar(c.gerente, { id })
    expect(r.status).toBe(200)
    const [a] = await sqlAdmin`select * from ajustes where id = ${id}`
    expect(a).toMatchObject({ criado_por: c.gerente.id, aprovado_por: null, valor_centavos: 1000, tipo: 'desconto' })
  })

  test('motivo de tipo acrescimo num desconto: 409 MOTIVO_INVALIDO', async () => {
    const r = await ajustar(c.gerente, { motivoId: c.motivos.acrescimo })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
  })

  test('desconto alem do total: DESCONTO_EXCESSIVO; exatamente o total: 200', async () => {
    // conta = 6000 - 1000 (desconto do teste anterior) = 5000
    const antes = Number((await sqlAdmin`select count(*)::int as n from ajustes where estadia_id = ${estadiaId}`)[0]!.n)
    const acima = await ajustar(c.gerente, { valorCentavos: 5001 })
    expect(acima.status).toBe(409)
    expect(acima.corpo.erro.codigo).toBe('DESCONTO_EXCESSIVO')
    expect(Number((await sqlAdmin`select count(*)::int as n from ajustes where estadia_id = ${estadiaId}`)[0]!.n)).toBe(antes)
    const exato = await ajustar(c.gerente, { valorCentavos: 5000 })
    expect(exato.status).toBe(200)
  })

  test('recepcao sem aprovacao: 403; com PIN do gerente: 200 e aprovado_por', async () => {
    const e2 = await abrir(c.suites.S2)
    const sem = await ajustar(c.recepcao, { estadiaId: e2 })
    expect(sem.status).toBe(403)
    const id = randomUUID()
    const com = await ajustar(c.recepcao, { id, estadiaId: e2 }, aprov)
    expect(com.status).toBe(200)
    const [a] = await sqlAdmin`select criado_por, aprovado_por from ajustes where id = ${id}`
    expect(a).toMatchObject({ criado_por: c.recepcao.id, aprovado_por: c.gerente.id })
  })
})

describe('estadia.corrigir_entrada', () => {
  const corrigir = (u: Cenario['recepcao'], id: string, novaEntradaEm: string, extra: Record<string, unknown> = {}) =>
    api.enviar(u, 'estadia.corrigir_entrada', { estadiaId: id, novaEntradaEm, motivoId: c.motivos.correcao_horario }, extra)

  test('30 min antes: 200, entrada nova, evento com anterior e novo', async () => {
    api.relogio.definir(INSTANTE_INICIAL)
    const e = await abrir(extras[0]!)
    const nova = mais(INSTANTE_INICIAL, -30)
    const r = await corrigir(c.gerente, e, nova)
    expect(r.status).toBe(200)
    expect(((await estadia(e)).entrada_em as Date).toISOString()).toBe(nova)
    const [ev] = await sqlAdmin`select payload from eventos where tipo = 'estadia.entrada_corrigida' and entidade_id = ${e}`
    expect(ev!.payload).toMatchObject({ anterior: INSTANTE_INICIAL, novo: nova })
  })

  test('futuro: 409 HORARIO_INVALIDO', async () => {
    const e = await abrir(extras[1]!)
    const r = await corrigir(c.gerente, e, mais(INSTANTE_INICIAL, 1))
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('HORARIO_INVALIDO')
  })

  test('25 h antes: 409 HORARIO_INVALIDO', async () => {
    const e = await abrir(extras[2]!)
    const r = await corrigir(c.gerente, e, mais(INSTANTE_INICIAL, -25 * 60))
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('HORARIO_INVALIDO')
  })

  test('pernoite contratado (22:30 local) corrigido para 20:00 local: 409 LINHA_INDISPONIVEL, entrada intacta', async () => {
    const entrada = '2026-12-03T01:30:00.000Z' // 22:30 em Sao Paulo
    api.relogio.definir(entrada)
    const e = await abrir(extras[3]!, 'std-pernoite')
    const r = await corrigir(c.gerente, e, '2026-12-02T23:00:00.000Z') // 20:00 local
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('LINHA_INDISPONIVEL')
    expect(((await estadia(e)).entrada_em as Date).toISOString()).toBe(entrada)
  })
})
