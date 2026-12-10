import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, PIN_GERENCIAL, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let proxima = 10
let turnoId: string
let abertaId: string

const aos = (min: number) => api.relogio.definir(new Date(new Date(INSTANTE_INICIAL).getTime() + min * 60_000).toISOString())

async function novaEstadia() {
  const [s] = await sqlAdmin`insert into suites (motel_id, categoria_id, nome, ordem)
    values (${c.motel.id}, ${c.categorias.std}, ${'F' + proxima}, ${proxima}) returning id`
  proxima++
  aos(0)
  const id = randomUUID()
  const r = await api.enviar(c.recepcao, 'estadia.abrir', {
    id,
    suiteId: s!.id as string,
    linhaId: 'std-2h-semana',
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
  })
  expect(r.status).toBe(200)
  return id
}
const encerrar = async (estadiaId: string, minutos: number, total: number, forma: string, recebido = total) => {
  aos(minutos)
  const r = await api.enviar(c.recepcao, 'estadia.encerrar', {
    estadiaId,
    totalEsperadoCentavos: total,
    pagamentos: [{ id: randomUUID(), forma, valorCentavos: total, recebidoCentavos: recebido }],
  })
  expect(r.status).toBe(200)
}
const aprov = () => ({ aprovacao: { aprovadorId: c.gerente.id, pin: PIN_GERENCIAL } })
const fechar = (declarado: Record<string, number>) => api.enviar(c.recepcao, 'turno.fechar', { declarado })

beforeAll(async () => {
  c = await criarCenario()
  aos(0)
  const t = await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 10000 })
  expect(t.status).toBe(200)
  turnoId = t.corpo.resultado.turnoId

  const e1 = await novaEstadia()
  const e2 = await novaEstadia()
  const e3 = await novaEstadia()
  abertaId = await novaEstadia()
  // dinheiro 8000 (recebido 10000, troco 2000 fora do esperado)
  await encerrar(e1, 131, 8000, 'dinheiro', 10000)
  // pix 6000
  await encerrar(e2, 125, 6000, 'pix')
  // credito 5000: 6000 de hospedagem menos desconto de 1000
  aos(0)
  const d = await api.enviar(c.gerente, 'estadia.ajustar', {
    id: randomUUID(), estadiaId: e3, tipo: 'desconto', valorCentavos: 1000, motivoId: c.motivos.desconto,
  })
  expect(d.status).toBe(200)
  await encerrar(e3, 125, 5000, 'credito')

  aos(140)
  expect((await api.enviar(c.recepcao, 'caixa.movimentar', { id: randomUUID(), tipo: 'suprimento', valorCentavos: 2000 })).status).toBe(200)
  expect(
    (await api.enviar(c.recepcao, 'caixa.movimentar', { id: randomUUID(), tipo: 'sangria', valorCentavos: 3000, motivoId: c.motivos.sangria }, aprov())).status,
  ).toBe(200)
  expect(
    (await api.enviar(c.recepcao, 'caixa.movimentar', { id: randomUUID(), tipo: 'despesa', valorCentavos: 500, motivoId: c.motivos.despesa }, aprov())).status,
  ).toBe(200)
})

describe('turno.fechar', () => {
  test('fecha com esperado por forma, diferenca -500 e estadia aberta intacta', async () => {
    aos(150)
    const r = await fechar({ dinheiro: 16000, pix: 6000, debito: 0, credito: 5000 })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado).toEqual({
      turnoId,
      esperado: { dinheiro: 16500, pix: 6000, debito: 0, credito: 5000 },
      diferencaCentavos: -500,
    })
    const [t] = await sqlAdmin`select * from turnos where id = ${turnoId}`
    expect(t).toMatchObject({
      status: 'fechado',
      declarado: { dinheiro: 16000, pix: 6000, debito: 0, credito: 5000 },
      esperado: { dinheiro: 16500, pix: 6000, debito: 0, credito: 5000 },
      diferenca_centavos: -500,
    })
    expect((t!.fechado_em as Date).toISOString()).toBe(api.relogio.agora().toISOString())
    expect((await sqlAdmin`select status from estadias where id = ${abertaId}`)[0]!.status).toBe('aberta')
  })

  test('fechar de novo: 409 SEM_TURNO_ABERTO', async () => {
    const r = await fechar({ dinheiro: 0, pix: 0, debito: 0, credito: 0 })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SEM_TURNO_ABERTO')
  })

  test('turno novo abre e recebe o pagamento da estadia que ficou aberta', async () => {
    aos(160)
    const t = await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })
    expect(t.status).toBe(200)
    const novo = t.corpo.resultado.turnoId as string
    expect(novo).not.toBe(turnoId)
    await encerrar(abertaId, 125, 6000, 'pix')
    const ps = await sqlAdmin`select turno_id from pagamentos where estadia_id = ${abertaId}`
    expect(ps).toEqual([{ turno_id: novo }])
  })

  test('com fechamento_cego o resultado ainda traz o esperado (primeira vez que o operador o ve)', async () => {
    await sqlAdmin`update moteis set fechamento_cego = true where id = ${c.motel.id}`
    aos(260)
    const r = await fechar({ dinheiro: 0, pix: 6000, debito: 0, credito: 0 })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.esperado).toEqual({ dinheiro: 0, pix: 6000, debito: 0, credito: 0 })
    expect(r.corpo.resultado.diferencaCentavos).toBe(0)
  })
})
