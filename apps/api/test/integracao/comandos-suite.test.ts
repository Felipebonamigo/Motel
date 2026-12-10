import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, type Cenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()
let c: Cenario
let proxima = 10

type Usuario = Cenario['recepcao']

async function novaSuite() {
  const [s] = await sqlAdmin`insert into suites (motel_id, categoria_id, nome, ordem)
    values (${c.motel.id}, ${c.categorias.std}, ${'L' + proxima}, ${proxima}) returning id`
  proxima++
  return s!.id as string
}
async function abrir(suiteId: string) {
  api.relogio.definir(INSTANTE_INICIAL)
  const id = randomUUID()
  const r = await api.enviar(c.recepcao, 'estadia.abrir', {
    id, suiteId, linhaId: 'std-2h-semana', pessoas: 2, tipoChegada: 'carro', maioridadeConferida: true,
  })
  expect(r.status).toBe(200)
  return id
}
// suite suja via estadia cancelada (nenhum pagamento envolvido)
async function sujarPorEstadia(suiteId: string) {
  const id = await abrir(suiteId)
  const r = await api.enviar(c.gerente, 'estadia.cancelar', { estadiaId: id, motivoId: c.motivos.cancelamento })
  expect(r.status).toBe(200)
  return id
}
const statusSuite = async (id: string) => (await sqlAdmin`select status from suites where id = ${id}`)[0]!.status
const limpezas = async (suiteId: string) =>
  await sqlAdmin`select * from limpezas where suite_id = ${suiteId} order by criado_em, iniciada_em`
const iniciar = (u: Usuario, suiteId: string, id = randomUUID()) =>
  api.enviar(u, 'suite.iniciar_limpeza', { id, suiteId })
const concluir = (u: Usuario, suiteId: string) => api.enviar(u, 'suite.concluir_limpeza', { suiteId })
const bloquear = (u: Usuario, suiteId: string) =>
  api.enviar(u, 'suite.bloquear', { suiteId, observacao: 'Vazamento no banheiro' })
const liberar = (u: Usuario, suiteId: string) => api.enviar(u, 'suite.liberar', { suiteId })

beforeAll(async () => {
  c = await criarCenario()
  api.relogio.definir(INSTANTE_INICIAL)
  expect((await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
})

describe('suite.iniciar_limpeza', () => {
  test('camareira inicia limpeza de suite suja: em_limpeza, limpeza ligada a estadia', async () => {
    const suiteId = await novaSuite()
    const estadiaId = await sujarPorEstadia(suiteId)
    api.relogio.avancar(30)
    const id = randomUUID()
    const r = await iniciar(c.camareira, suiteId, id)
    expect(r.status).toBe(200)
    expect(await statusSuite(suiteId)).toBe('em_limpeza')
    const [l] = await limpezas(suiteId)
    expect(l).toMatchObject({ id, camareira_id: c.camareira.id, estadia_id: estadiaId, concluida_em: null })
    expect((l!.iniciada_em as Date).toISOString()).toBe(api.relogio.agora().toISOString())
    expect((l!.criado_em as Date).toISOString()).toBe(api.relogio.agora().toISOString())
    expect(await sqlAdmin`select 1 from eventos where tipo = 'suite.limpeza_iniciada' and suite_id = ${suiteId}`).toHaveLength(1)
  })

  test('suite suja vinda de suite.liberar: estadia_id nulo', async () => {
    const suiteId = await novaSuite()
    expect((await bloquear(c.recepcao, suiteId)).status).toBe(200)
    expect((await liberar(c.recepcao, suiteId)).status).toBe(200)
    expect((await iniciar(c.camareira, suiteId)).status).toBe(200)
    const [l] = await limpezas(suiteId)
    expect(l!.estadia_id).toBeNull()
  })

  test('segunda limpeza apos outra estadia usa a estadia mais recente, nao a que ja tem limpeza', async () => {
    const suiteId = await novaSuite()
    const e1 = await sujarPorEstadia(suiteId)
    expect((await iniciar(c.camareira, suiteId)).status).toBe(200)
    expect((await concluir(c.camareira, suiteId)).status).toBe(200)
    api.relogio.avancar(60)
    const e2 = await sujarPorEstadia(suiteId)
    api.relogio.avancar(5)
    expect((await iniciar(c.camareira, suiteId)).status).toBe(200)
    const ls = await limpezas(suiteId)
    expect(ls.map((l) => l.estadia_id)).toEqual([e1, e2])
  })

  test('suite livre ou ocupada: 409 SUITE_NAO_SUJA', async () => {
    const livre = await novaSuite()
    const r1 = await iniciar(c.camareira, livre)
    expect(r1.status).toBe(409)
    expect(r1.corpo.erro.codigo).toBe('SUITE_NAO_SUJA')
    const ocupada = await novaSuite()
    await abrir(ocupada)
    const r2 = await iniciar(c.camareira, ocupada)
    expect(r2.status).toBe(409)
    expect(r2.corpo.erro.codigo).toBe('SUITE_NAO_SUJA')
    expect(await limpezas(livre)).toHaveLength(0)
  })
})

describe('suite.concluir_limpeza', () => {
  test('conclui: suite livre, concluida_em = relogio', async () => {
    const suiteId = await novaSuite()
    await sujarPorEstadia(suiteId)
    expect((await iniciar(c.camareira, suiteId)).status).toBe(200)
    api.relogio.avancar(25)
    const r = await concluir(c.camareira, suiteId)
    expect(r.status).toBe(200)
    expect(await statusSuite(suiteId)).toBe('livre')
    const [l] = await limpezas(suiteId)
    expect((l!.concluida_em as Date).toISOString()).toBe(api.relogio.agora().toISOString())
    expect(await sqlAdmin`select 1 from eventos where tipo = 'suite.limpeza_concluida' and suite_id = ${suiteId}`).toHaveLength(1)
  })

  test('suite que nao esta em_limpeza: 409 SUITE_INDISPONIVEL', async () => {
    const suiteId = await novaSuite()
    const r = await concluir(c.camareira, suiteId)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
  })
})

describe('suite.bloquear e suite.liberar', () => {
  test('recepcao bloqueia suite livre: manutencao, com evento', async () => {
    const suiteId = await novaSuite()
    const r = await bloquear(c.recepcao, suiteId)
    expect(r.status).toBe(200)
    expect(await statusSuite(suiteId)).toBe('manutencao')
    expect(await sqlAdmin`select 1 from eventos where tipo = 'suite.bloqueada' and suite_id = ${suiteId}`).toHaveLength(1)
  })

  test('bloquear suite ocupada: 409 SUITE_INDISPONIVEL', async () => {
    const suiteId = await novaSuite()
    await abrir(suiteId)
    const r = await bloquear(c.recepcao, suiteId)
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
  })

  test('liberar: suite suja', async () => {
    const suiteId = await novaSuite()
    await bloquear(c.recepcao, suiteId)
    const r = await liberar(c.recepcao, suiteId)
    expect(r.status).toBe(200)
    expect(await statusSuite(suiteId)).toBe('suja')
    expect(await sqlAdmin`select 1 from eventos where tipo = 'suite.liberada' and suite_id = ${suiteId}`).toHaveLength(1)
  })

  test('camareira bloqueia: 403', async () => {
    const suiteId = await novaSuite()
    const r = await bloquear(c.camareira, suiteId)
    expect(r.status).toBe(403)
    expect(await statusSuite(suiteId)).toBe('livre')
  })
})

describe('tabela de transicoes (01-glossario-e-estados.md §2)', () => {
  type Status = 'livre' | 'ocupada' | 'conta_solicitada' | 'suja' | 'em_limpeza' | 'manutencao'
  const comandos = {
    iniciar_limpeza: (s: string) => iniciar(c.recepcao, s),
    concluir_limpeza: (s: string) => concluir(c.recepcao, s),
    bloquear: (s: string) => bloquear(c.recepcao, s),
    liberar: (s: string) => liberar(c.recepcao, s),
  }
  // [comando, status de origem permitido, status de destino]
  const permitidas: [keyof typeof comandos, Status, Status][] = [
    ['iniciar_limpeza', 'suja', 'em_limpeza'],
    ['concluir_limpeza', 'em_limpeza', 'livre'],
    ['bloquear', 'livre', 'manutencao'],
    ['bloquear', 'suja', 'manutencao'],
    ['liberar', 'manutencao', 'suja'],
  ]
  const todos: Status[] = ['livre', 'ocupada', 'conta_solicitada', 'suja', 'em_limpeza', 'manutencao']

  // chega ao status so por comandos
  async function suiteEm(status: Status) {
    const suiteId = await novaSuite()
    if (status === 'livre') return suiteId
    if (status === 'manutencao') {
      expect((await bloquear(c.recepcao, suiteId)).status).toBe(200)
      return suiteId
    }
    if (status === 'ocupada' || status === 'conta_solicitada') {
      const id = await abrir(suiteId)
      if (status === 'conta_solicitada') {
        expect((await api.enviar(c.recepcao, 'estadia.solicitar_conta', { estadiaId: id })).status).toBe(200)
      }
      return suiteId
    }
    await sujarPorEstadia(suiteId)
    if (status === 'em_limpeza') expect((await iniciar(c.camareira, suiteId)).status).toBe(200)
    return suiteId
  }

  for (const cmd of Object.keys(comandos) as (keyof typeof comandos)[]) {
    for (const de of todos) {
      const destino = permitidas.find(([k, d]) => k === cmd && d === de)?.[2]
      test(`${cmd} a partir de ${de}: ${destino ? `-> ${destino}` : '409'}`, async () => {
        const suiteId = await suiteEm(de)
        const r = await comandos[cmd](suiteId)
        if (destino) {
          expect(r.status).toBe(200)
          expect(await statusSuite(suiteId)).toBe(destino)
        } else {
          expect(r.status).toBe(409)
          expect(await statusSuite(suiteId)).toBe(de)
        }
      })
    }
  }
})
