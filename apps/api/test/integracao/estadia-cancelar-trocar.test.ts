import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, PIN_GERENCIAL, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let contratado: Cenario
let proxima = 10

const pin = (cen: Cenario) => ({ aprovadorId: cen.gerente.id, pin: PIN_GERENCIAL })

async function novaSuite(cen: Cenario, categoriaId: string) {
  const [s] = await sqlAdmin`insert into suites (motel_id, categoria_id, nome, ordem)
    values (${cen.motel.id}, ${categoriaId}, ${'T' + proxima}, ${proxima}) returning id`
  proxima++
  return s!.id as string
}
async function abrir(cen: Cenario, suiteId: string, linhaId: string | null = 'std-2h-semana') {
  api.relogio.definir(INSTANTE_INICIAL)
  const id = randomUUID()
  const r = await api.enviar(cen.recepcao, 'estadia.abrir', {
    id, suiteId, linhaId, pessoas: 2, tipoChegada: 'carro', maioridadeConferida: true,
  })
  expect(r.status).toBe(200)
  return id
}
const estadia = async (id: string) => (await sqlAdmin`select * from estadias where id = ${id}`)[0]!
const statusSuite = async (id: string) => (await sqlAdmin`select status from suites where id = ${id}`)[0]!.status
const cancelar = (cen: Cenario, u: Cenario['recepcao'], estadiaId: string, extra = {}) =>
  api.enviar(u, 'estadia.cancelar', { estadiaId, motivoId: cen.motivos.cancelamento }, extra)
const trocar = (cen: Cenario, u: Cenario['recepcao'], estadiaId: string, novaSuiteId: string, manterTarifa: boolean, extra = {}) =>
  api.enviar(u, 'estadia.trocar_suite', { estadiaId, novaSuiteId, manterTarifa, motivoId: cen.motivos.troca_suite }, extra)

beforeAll(async () => {
  c = await criarCenario()
  contratado = await criarCenario({ modoCobranca: 'contratado' })
  api.relogio.definir(INSTANTE_INICIAL)
  for (const cen of [c, contratado]) {
    expect((await api.enviar(cen.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
  }
})

describe('estadia.cancelar', () => {
  test('gerente cancela: cancelada, saida_em = relogio, motivo, suite suja, sem pagamento', async () => {
    const suiteId = await novaSuite(c, c.categorias.std)
    const id = await abrir(c, suiteId)
    api.relogio.avancar(10)
    const r = await cancelar(c, c.gerente, id)
    expect(r.status).toBe(200)
    const e = await estadia(id)
    expect(e).toMatchObject({ status: 'cancelada', motivo_cancelamento_id: c.motivos.cancelamento })
    expect((e.saida_em as Date).toISOString()).toBe(api.relogio.agora().toISOString())
    expect(await statusSuite(suiteId)).toBe('suja')
    expect(await sqlAdmin`select 1 from pagamentos where estadia_id = ${id}`).toHaveLength(0)
    const ev = await sqlAdmin`select 1 from eventos where tipo = 'estadia.cancelada' and entidade_id = ${id}`
    expect(ev).toHaveLength(1)
  })

  test('recepcao: sem aprovacao 403, com PIN 200', async () => {
    const suiteId = await novaSuite(c, c.categorias.std)
    const id = await abrir(c, suiteId)
    const sem = await cancelar(c, c.recepcao, id)
    expect(sem.status).toBe(403)
    expect(sem.corpo.erro.codigo).toBe('APROVACAO_NECESSARIA')
    expect((await estadia(id)).status).toBe('aberta')
    const com = await cancelar(c, c.recepcao, id, { aprovacao: pin(c) })
    expect(com.status).toBe(200)
  })

  test('com consumo nao estornado: 409 CANCELAMENTO_COM_CONSUMO; apos estornar: 200', async () => {
    const suiteId = await novaSuite(c, c.categorias.std)
    const id = await abrir(c, suiteId)
    const consumoId = randomUUID()
    expect((await api.enviar(c.recepcao, 'estadia.lancar_consumo', { id: consumoId, estadiaId: id, produtoId: c.produtos.agua, quantidade: 1 })).status).toBe(200)
    const r = await cancelar(c, c.gerente, id)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('CANCELAMENTO_COM_CONSUMO')
    expect((await estadia(id)).status).toBe('aberta')
    expect(await statusSuite(suiteId)).toBe('ocupada')
    expect((await api.enviar(c.gerente, 'estadia.estornar_consumo', { consumoId, motivoId: c.motivos.estorno })).status).toBe(200)
    expect((await cancelar(c, c.gerente, id)).status).toBe(200)
  })
})

describe('estadia.trocar_suite', () => {
  test('mesma categoria (recepcao): suite nova ocupada, antiga suja, resto igual, evento {de, para}', async () => {
    const s1 = await novaSuite(c, c.categorias.std)
    const s2 = await novaSuite(c, c.categorias.std)
    const id = await abrir(c, s1)
    const antes = await estadia(id)
    const r = await trocar(c, c.recepcao, id, s2, true)
    expect(r.status).toBe(200)
    const e = await estadia(id)
    expect(e.suite_id).toBe(s2)
    expect(e.entrada_em).toEqual(antes.entrada_em)
    expect(e.linha_id).toBe(antes.linha_id)
    expect(e.categoria_id).toBe(antes.categoria_id)
    expect(await statusSuite(s1)).toBe('suja')
    expect(await statusSuite(s2)).toBe('ocupada')
    const [ev] = await sqlAdmin`select payload from eventos where tipo = 'estadia.suite_trocada' and entidade_id = ${id}`
    expect(ev!.payload).toEqual({ de: s1, para: s2 })
  })

  test('com conta solicitada: suite nova fica conta_solicitada', async () => {
    const s1 = await novaSuite(c, c.categorias.std)
    const s2 = await novaSuite(c, c.categorias.std)
    const id = await abrir(c, s1)
    expect((await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId: id })).status).toBe(200)
    expect((await trocar(c, c.recepcao, id, s2, true)).status).toBe(200)
    expect(await statusSuite(s2)).toBe('conta_solicitada')
  })

  test('suite nova nao livre: 409 SUITE_INDISPONIVEL; nada muda', async () => {
    const s1 = await novaSuite(c, c.categorias.std)
    const s2 = await novaSuite(c, c.categorias.std)
    const id = await abrir(c, s1)
    await sqlAdmin`update suites set status = 'suja' where id = ${s2}`
    const r = await trocar(c, c.recepcao, id, s2, true)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
    expect((await estadia(id)).suite_id).toBe(s1)
    expect(await statusSuite(s1)).toBe('ocupada')
    expect(await statusSuite(s2)).toBe('suja')
  })

  test('outra categoria: recepcao sem aprovacao 403; PIN + manter 200; PIN + nao manter 200', async () => {
    const s1 = await novaSuite(c, c.categorias.std)
    const l1 = await novaSuite(c, c.categorias.lux)
    const id = await abrir(c, s1)
    const sem = await trocar(c, c.recepcao, id, l1, true)
    expect(sem.status).toBe(403)
    expect(sem.corpo.erro.codigo).toBe('APROVACAO_NECESSARIA')
    expect((await estadia(id)).suite_id).toBe(s1)
    expect(await statusSuite(l1)).toBe('livre')

    expect((await trocar(c, c.recepcao, id, l1, true, { aprovacao: pin(c) })).status).toBe(200)
    expect(await estadia(id)).toMatchObject({ suite_id: l1, categoria_id: c.categorias.std, linha_id: 'std-2h-semana' })

    // volta para outra suite lux sem manter tarifa
    const s3 = await novaSuite(c, c.categorias.std)
    const id2 = await abrir(c, s3)
    const l2 = await novaSuite(c, c.categorias.lux)
    expect((await trocar(c, c.recepcao, id2, l2, false, { aprovacao: pin(c) })).status).toBe(200)
    expect(await estadia(id2)).toMatchObject({ suite_id: l2, categoria_id: c.categorias.lux, linha_id: null })
  })

  test('motel so contratado: outra categoria com manterTarifa false: 409 TROCA_EXIGE_MANTER_TARIFA', async () => {
    const s1 = await novaSuite(contratado, contratado.categorias.std)
    const l1 = await novaSuite(contratado, contratado.categorias.lux)
    const id = await abrir(contratado, s1)
    const r = await trocar(contratado, contratado.gerente, id, l1, false)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('TROCA_EXIGE_MANTER_TARIFA')
    expect((await estadia(id)).suite_id).toBe(s1)
  })

  test('trocar S1 -> L1 sem manter tarifa e encerrar aos +60: 15000 (lux-3h desde a entrada original)', async () => {
    const s1 = await novaSuite(c, c.categorias.std)
    const l1 = await novaSuite(c, c.categorias.lux)
    const id = await abrir(c, s1)
    api.relogio.avancar(30)
    expect((await trocar(c, c.gerente, id, l1, false)).status).toBe(200)
    api.relogio.avancar(30)
    const r = await api.enviar(c.recepcao, 'estadia.encerrar', {
      estadiaId: id,
      totalEsperadoCentavos: 15000,
      pagamentos: [{ id: randomUUID(), forma: 'pix', valorCentavos: 15000, recebidoCentavos: 15000 }],
    })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.totalCentavos).toBe(15000)
    expect(r.corpo.resultado.calculo.linhaFinalId).toBe('lux-3h')
  })
})

