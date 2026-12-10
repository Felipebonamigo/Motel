import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, type Cenario, type OpcoesCenario } from '../../../../testes/apoio/cenario.js'

const api = criarApi()

async function cenarioComTurno(opcoes: OpcoesCenario = {}): Promise<Cenario> {
  const c = await criarCenario(opcoes)
  api.relogio.definir(INSTANTE_INICIAL)
  expect((await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
  return c
}

const abrir = (c: Cenario, dados: Record<string, unknown>, u = c.recepcao) =>
  api.enviar(u, 'estadia.abrir', {
    id: randomUUID(),
    pessoas: 2,
    tipoChegada: 'carro',
    maioridadeConferida: true,
    ...dados,
  })

const statusSuite = async (suiteId: string) =>
  (await sqlAdmin`select status, status_desde from suites where id = ${suiteId}`)[0]!
const totalEstadias = async (c: Cenario) =>
  Number((await sqlAdmin`select count(*)::int as n from estadias where motel_id = ${c.motel.id}`)[0]!.n)

describe('estadia.abrir (modo ambos)', () => {
  let c: Cenario
  beforeAll(async () => {
    c = await cenarioComTurno()
  })

  test('S1 com linha contratada: abre, grava estadia, suite ocupada, evento', async () => {
    api.relogio.definir(INSTANTE_INICIAL)
    const id = randomUUID()
    const r = await abrir(c, { id, suiteId: c.suites.S1, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado).toEqual({
      estadiaId: id,
      entradaEm: INSTANTE_INICIAL,
      fimPrevisto: '2026-12-01T19:00:00.000Z',
      linhaInicialId: 'std-2h-semana',
    })
    const [e] = await sqlAdmin`select * from estadias where id = ${id}`
    const [turno] = await sqlAdmin`select id from turnos where operador_id = ${c.recepcao.id} and status = 'aberto'`
    expect(e).toMatchObject({
      status: 'aberta',
      categoria_id: c.categorias.std,
      tabela_preco_id: c.tabelaId,
      linha_id: 'std-2h-semana',
      turno_entrada_id: turno!.id,
      aberta_por: c.recepcao.id,
      pessoas: 2,
    })
    expect((e!.entrada_em as Date).toISOString()).toBe(INSTANTE_INICIAL)
    const s = await statusSuite(c.suites.S1)
    expect(s.status).toBe('ocupada')
    expect((s.status_desde as Date).toISOString()).toBe(INSTANTE_INICIAL)
    const [ev] = await sqlAdmin`select suite_id from eventos where tipo = 'estadia.aberta' and entidade_id = ${id}`
    expect(ev!.suite_id).toBe(c.suites.S1)
  })

  test('S2 sem linhaId (automatico): linha_id nulo e linhaInicialId calculada', async () => {
    const id = randomUUID()
    const r = await abrir(c, { id, suiteId: c.suites.S2 })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.linhaInicialId).toBe('std-2h-semana')
    const [e] = await sqlAdmin`select linha_id from estadias where id = ${id}`
    expect(e!.linha_id).toBeNull()
  })

  test('de novo em S1: 409 SUITE_INDISPONIVEL', async () => {
    const antes = await totalEstadias(c)
    const r = await abrir(c, { suiteId: c.suites.S1, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
    expect(await totalEstadias(c)).toBe(antes)
  })

  test('linha fora da janela ou de outra categoria: 409 LINHA_INDISPONIVEL; nada gravado', async () => {
    const a = await abrir(c, { suiteId: c.suites.L1, linhaId: 'std-2h-semana' })
    expect(a.status).toBe(409)
    expect(a.corpo.erro.codigo).toBe('LINHA_INDISPONIVEL')
    expect((await statusSuite(c.suites.L1)).status).toBe('livre')
  })

  test('camareira: 403', async () => {
    const r = await abrir(c, { suiteId: c.suites.L1, linhaId: 'lux-3h' }, c.camareira)
    expect(r.status).toBe(403)
  })

  test('suite em manutencao, suja ou inativa: 409 SUITE_INDISPONIVEL, status intacto', async () => {
    for (const status of ['manutencao', 'suja'] as const) {
      await sqlAdmin`update suites set status = ${status} where id = ${c.suites.L1}`
      const r = await abrir(c, { suiteId: c.suites.L1, linhaId: 'lux-3h' })
      expect(r.status).toBe(409)
      expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
      expect((await statusSuite(c.suites.L1)).status).toBe(status)
    }
    await sqlAdmin`update suites set status = 'livre', ativa = false where id = ${c.suites.L1}`
    const r = await abrir(c, { suiteId: c.suites.L1, linhaId: 'lux-3h' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
    await sqlAdmin`update suites set ativa = true where id = ${c.suites.L1}`
  })

  test('maioridade nao conferida: 409 MAIORIDADE_NAO_CONFERIDA', async () => {
    const r = await abrir(c, { suiteId: c.suites.L1, linhaId: 'lux-3h', maioridadeConferida: false })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('MAIORIDADE_NAO_CONFERIDA')
    expect((await statusSuite(c.suites.L1)).status).toBe('livre')
  })

  test('suite inexistente: 409 NAO_ENCONTRADO', async () => {
    const r = await abrir(c, { suiteId: randomUUID(), linhaId: 'lux-3h' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('NAO_ENCONTRADO')
  })

  test('concorrente vencedor (conexao admin) segura a suite; a abertura espera na trava e volta 409 SUITE_INDISPONIVEL', async () => {
    let resposta: ReturnType<typeof abrir> | undefined
    let respondeu = false
    await sqlAdmin.begin(async (t) => {
      await t`select id from suites where id = ${c.suites.L1} for update`
      resposta = abrir(c, { suiteId: c.suites.L1, linhaId: 'lux-3h' })
      void resposta.then(() => (respondeu = true))
      await new Promise((ok) => setTimeout(ok, 400))
      expect(respondeu).toBe(false) // bloqueada na trava
      await t`update suites set status = 'ocupada' where id = ${c.suites.L1}`
    })
    const r = await resposta!
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SUITE_INDISPONIVEL')
    const [n] = await sqlAdmin`select count(*)::int as n from estadias where suite_id = ${c.suites.L1} and status = 'aberta'`
    expect(n!.n).toBe(0)
  })
})

describe('estadia.abrir (casos de motel)', () => {
  test('ator sem turno aberto: 409 SEM_TURNO_ABERTO, suite livre', async () => {
    const c = await criarCenario()
    const r = await abrir(c, { suiteId: c.suites.S1, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SEM_TURNO_ABERTO')
    expect((await statusSuite(c.suites.S1)).status).toBe('livre')
    expect(await totalEstadias(c)).toBe(0)
  })

  test('motel sem tabela publicada: 409 SEM_TABELA_PUBLICADA', async () => {
    const c = await cenarioComTurno()
    await sqlAdmin`update tabelas_preco set status = 'arquivada' where motel_id = ${c.motel.id}`
    const r = await abrir(c, { suiteId: c.suites.S1, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SEM_TABELA_PUBLICADA')
    expect((await statusSuite(c.suites.S1)).status).toBe('livre')
  })

  test('S1 com std-pernoite as 14h (fora da janela): 409 LINHA_INDISPONIVEL, nada gravado', async () => {
    const c = await cenarioComTurno()
    const r = await abrir(c, { suiteId: c.suites.S1, linhaId: 'std-pernoite' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('LINHA_INDISPONIVEL')
    expect((await statusSuite(c.suites.S1)).status).toBe('livre')
    expect(await totalEstadias(c)).toBe(0)
  })

  test('motel automatico com linhaId: 409 MODO_COBRANCA_INVALIDO', async () => {
    const c = await cenarioComTurno({ modoCobranca: 'automatico' })
    const r = await abrir(c, { suiteId: c.suites.S1, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('MODO_COBRANCA_INVALIDO')
    expect(await totalEstadias(c)).toBe(0)
  })

  test('motel contratado sem linhaId: 409 MODO_COBRANCA_INVALIDO', async () => {
    const c = await cenarioComTurno({ modoCobranca: 'contratado' })
    const r = await abrir(c, { suiteId: c.suites.S1 })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('MODO_COBRANCA_INVALIDO')
    expect((await statusSuite(c.suites.S1)).status).toBe('livre')
  })
})

describe('estadia.abrir (id de entidade repetido)', () => {
  test('mesmo id de estadia em outro comando do mesmo motel: 409 ID_REUTILIZADO, segunda suite intacta', async () => {
    const c = await cenarioComTurno()
    const id = randomUUID()
    expect((await abrir(c, { id, suiteId: c.suites.S1, linhaId: 'std-2h-semana' })).status).toBe(200)
    const r = await abrir(c, { id, suiteId: c.suites.S2, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ID_REUTILIZADO')
    expect((await statusSuite(c.suites.S2)).status).toBe('livre')
    expect(await totalEstadias(c)).toBe(1)
  })

  test('id de estadia que ja existe em outro motel: 409 ID_REUTILIZADO, nada gravado', async () => {
    const a = await cenarioComTurno()
    const b = await cenarioComTurno()
    const id = randomUUID()
    expect((await abrir(a, { id, suiteId: a.suites.S1, linhaId: 'std-2h-semana' })).status).toBe(200)
    const r = await abrir(b, { id, suiteId: b.suites.S1, linhaId: 'std-2h-semana' })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('ID_REUTILIZADO')
    expect((await statusSuite(b.suites.S1)).status).toBe('livre')
    expect(await totalEstadias(b)).toBe(0)
  })
})
