import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()

test('noite completa: turno, duas estadias, consumo, limpeza, cancelamento e fechamento', async () => {
  const c = await criarCenario()
  const inicio = new Date(INSTANTE_INICIAL).getTime()
  const aos = (min: number) => api.relogio.definir(new Date(inicio + min * 60_000).toISOString())
  let enviadas = 0
  const ok = async (r: ReturnType<typeof api.enviar>) => {
    const resp = await r
    enviadas++
    expect(resp.status, JSON.stringify(resp.corpo)).toBe(200)
    return resp.corpo.resultado
  }
  const abrir = (suiteId: string, linhaId?: string) => {
    const id = randomUUID()
    return ok(
      api.enviar(c.recepcao, 'estadia.abrir', {
        id,
        suiteId,
        ...(linhaId ? { linhaId } : {}),
        pessoas: 2,
        tipoChegada: 'carro',
        maioridadeConferida: true,
      }),
    ).then(() => id)
  }
  const statusSuite = async (id: string) => (await sqlAdmin`select status from suites where id = ${id}`)[0]!.status

  const t0 = Date.now() - 1000 // marca para o intervalo de `acessos`
  aos(0)
  await ok(api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 10000 }))
  const e1 = await abrir(c.suites.S1, 'std-2h-semana')
  const el1 = await abrir(c.suites.L1)

  await ok(api.enviar(c.recepcao, 'estadia.lancar_consumo', { id: randomUUID(), estadiaId: e1, produtoId: c.produtos.agua, quantidade: 2 }))
  aos(115)
  await ok(api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId: e1 }))
  await ok(api.enviar(c.camareira, 'estadia.lancar_consumo', { id: randomUUID(), estadiaId: e1, produtoId: c.produtos.cerveja, quantidade: 1 }))

  aos(120)
  const enc1 = await ok(
    api.enviar(c.recepcao, 'estadia.encerrar', {
      estadiaId: e1,
      totalEsperadoCentavos: 8200,
      pagamentos: [{ id: randomUUID(), forma: 'dinheiro', valorCentavos: 8200, recebidoCentavos: 10000 }],
    }),
  )
  expect(enc1).toMatchObject({ totalCentavos: 8200, trocoCentavos: 1800 })
  expect(await statusSuite(c.suites.S1)).toBe('suja')

  await ok(api.enviar(c.camareira, 'suite.iniciar_limpeza', { id: randomUUID(), suiteId: c.suites.S1 }))
  await ok(api.enviar(c.camareira, 'suite.concluir_limpeza', { suiteId: c.suites.S1 }))
  expect(await statusSuite(c.suites.S1)).toBe('livre')

  const e2 = await abrir(c.suites.S1, 'std-2h-semana')
  await ok(api.enviar(c.gerente, 'estadia.cancelar', { estadiaId: e2, motivoId: c.motivos.cancelamento }))

  aos(200)
  const enc2 = await ok(
    api.enviar(c.recepcao, 'estadia.encerrar', {
      estadiaId: el1,
      totalEsperadoCentavos: 18750,
      pagamentos: [{ id: randomUUID(), forma: 'credito', valorCentavos: 18750, recebidoCentavos: 18750 }],
    }),
  )
  expect(enc2.totalCentavos).toBe(18750)

  const fech = await ok(api.enviar(c.recepcao, 'turno.fechar', { declarado: { dinheiro: 18200, pix: 0, debito: 0, credito: 18750 } }))
  expect(fech.esperado.dinheiro).toBe(18200)
  expect(fech.diferencaCentavos).toBe(0)

  // eventos na ordem esperada, todos com ator
  const eventos = await sqlAdmin`select tipo, ator_id from eventos where motel_id = ${c.motel.id} order by id`
  expect(eventos.map((e) => e.tipo)).toEqual([
    'turno.aberto',
    'estadia.aberta',
    'estadia.aberta',
    'estadia.consumo_lancado',
    'estadia.conta_solicitada',
    'estadia.consumo_lancado',
    'estadia.encerrada',
    'suite.limpeza_iniciada',
    'suite.limpeza_concluida',
    'estadia.aberta',
    'estadia.cancelada',
    'estadia.encerrada',
    'turno.fechado',
  ])
  expect(eventos.every((e) => e.ator_id)).toBe(true)

  // consistencia cruzada suite x estadia
  const ocupadasSemEstadia = await sqlAdmin`select s.id from suites s
    where s.motel_id = ${c.motel.id} and s.status = 'ocupada'
      and not exists (select 1 from estadias e where e.suite_id = s.id and e.status = 'aberta')`
  const abertasEmSuiteNaoOcupada = await sqlAdmin`select e.id from estadias e join suites s on s.id = e.suite_id
    where e.motel_id = ${c.motel.id} and e.status = 'aberta' and s.status <> 'ocupada'`
  expect(ocupadasSemEstadia).toHaveLength(0)
  expect(abertasEmSuiteNaoOcupada).toHaveLength(0)

  // acessos: uma linha por requisicao enviada (todas passam por `ok`)
  const usuarios = [c.recepcao.id, c.camareira.id, c.gerente.id]
  const acessos = await sqlAdmin`select count(*)::int as n from acessos
    where motel_id = ${c.motel.id} and usuario_id in ${sqlAdmin(usuarios)} and em >= ${new Date(t0).toISOString()}`
  expect(enviadas).toBe(13)
  expect(acessos[0]!.n).toBe(enviadas)
})
