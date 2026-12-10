import { randomUUID } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, PIN_GERENCIAL, type Cenario } from '../../../../testes/apoio/cenario.js'
import { criarUsuario } from '../../../../testes/apoio/fabrica.js'

let c: Cenario
let outro: Cenario
const api = criarApi()
const PIN_ERRADO = '9876'

beforeAll(async () => {
  c = await criarCenario()
  outro = await criarCenario()
  api.relogio.definir(INSTANTE_INICIAL)
  expect((await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 10000 })).status).toBe(200)
  expect((await api.enviar(c.gerente, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
})

beforeEach(async () => {
  api.relogio.definir(INSTANTE_INICIAL)
  await sqlAdmin`update membros set pin_tentativas = 0, pin_bloqueado_ate = null where motel_id = ${c.motel.id}`
})

const sangria = (
  u: Cenario['recepcao'],
  aprovacao?: { aprovadorId: string; pin: string },
  extra: { motelId?: string } = {},
) =>
  api.enviar(u, 'caixa.movimentar', { id: randomUUID(), tipo: 'sangria', valorCentavos: 1000, motivoId: c.motivos.sangria }, {
    ...(aprovacao ? { aprovacao } : {}),
    ...extra,
  })

const estadoGerente = async (usuarioId = c.gerente.id) =>
  (await sqlAdmin`select id, pin_tentativas, pin_bloqueado_ate from membros where usuario_id = ${usuarioId} and motel_id = ${c.motel.id}`)[0]!

const contarMovimentos = async () =>
  Number((await sqlAdmin`select count(*)::int as n from movimentos_caixa where motel_id = ${c.motel.id} and tipo = 'sangria'`)[0]!.n)

const contarEventosPin = async () =>
  Number((await sqlAdmin`select count(*)::int as n from eventos where motel_id = ${c.motel.id} and tipo = 'aprovacao.pin_incorreto'`)[0]!.n)

describe('aprovacao por PIN', () => {
  test('PIN certo do gerente: 200, aprovado_por e aprovador_id gravados', async () => {
    await sqlAdmin`update membros set pin_tentativas = 3 where usuario_id = ${c.gerente.id}`
    const antes = await contarMovimentos()
    const r = await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_GERENCIAL })
    expect(r.status).toBe(200)
    expect(await contarMovimentos()).toBe(antes + 1)
    const [m] = await sqlAdmin`select aprovado_por from movimentos_caixa where id = ${r.corpo.resultado.movimentoId}`
    expect(m!.aprovado_por).toBe(c.gerente.id)
    const [e] = await sqlAdmin`select aprovador_id, ator_id from eventos where comando_id is not null and tipo = 'caixa.movimentado' order by id desc limit 1`
    expect(e).toMatchObject({ aprovador_id: c.gerente.id, ator_id: c.recepcao.id })
    expect((await estadoGerente()).pin_tentativas).toBe(0)
  })

  test('PIN errado: 403 PIN_INVALIDO, tentativa gravada e evento sem o PIN', async () => {
    const antes = await contarMovimentos()
    const eventosAntes = await contarEventosPin()
    const r = await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_ERRADO })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
    expect(await contarMovimentos()).toBe(antes)
    const g = await estadoGerente()
    expect(g.pin_tentativas).toBe(1)
    expect(await contarEventosPin()).toBe(eventosAntes + 1)
    const [e] = await sqlAdmin`select * from eventos where tipo = 'aprovacao.pin_incorreto' and entidade_id = ${g.id} order by id desc limit 1`
    expect(e).toMatchObject({ ator_id: c.recepcao.id, entidade_tipo: 'membro', entidade_id: g.id, motel_id: c.motel.id })
    expect(JSON.stringify(e)).not.toContain(PIN_ERRADO)
    expect(JSON.stringify(r.corpo)).not.toContain(PIN_ERRADO)
  })

  test('aprovadorId inexistente no motel: PIN_INVALIDO e nenhum evento', async () => {
    const eventosAntes = await contarEventosPin()
    const r = await sangria(c.recepcao, { aprovadorId: randomUUID(), pin: PIN_GERENCIAL })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
    expect(await contarEventosPin()).toBe(eventosAntes)
  })

  test('5 PINs errados: bloqueio de 15 min; PIN certo bloqueado = PIN_BLOQUEADO; apos 16 min passa', async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_ERRADO })
      expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
      if (i < 5) expect((await estadoGerente()).pin_tentativas).toBe(i)
    }
    const g = await estadoGerente()
    expect(g.pin_tentativas).toBe(0)
    expect((g.pin_bloqueado_ate as Date).toISOString()).toBe(new Date(new Date(INSTANTE_INICIAL).getTime() + 15 * 60_000).toISOString())

    const antes = await contarMovimentos()
    const bloqueado = await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_GERENCIAL })
    expect(bloqueado.status).toBe(403)
    expect(bloqueado.corpo.erro.codigo).toBe('PIN_BLOQUEADO')
    expect(await contarMovimentos()).toBe(antes)

    api.relogio.avancar(16)
    expect((await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_GERENCIAL })).status).toBe(200)
  })

  test('aprovador que e a propria recepcao ou a camareira: PIN_INVALIDO', async () => {
    for (const u of [c.recepcao, c.camareira]) {
      const r = await sangria(c.recepcao, { aprovadorId: u.id, pin: PIN_GERENCIAL })
      expect(r.status).toBe(403)
      expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
    }
  })

  test('aprovador gerente de outro motel: PIN_INVALIDO', async () => {
    const r = await sangria(c.recepcao, { aprovadorId: outro.gerente.id, pin: PIN_GERENCIAL })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
  })

  test('aprovador sem PIN definido: PIN_INVALIDO', async () => {
    const semPin = await criarUsuario(c.motel.id, 'gerente')
    const r = await sangria(c.recepcao, { aprovadorId: semPin.id, pin: PIN_GERENCIAL })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
  })

  test('ator de outro motel: SEM_PERMISSAO e a contagem do gerente nao muda', async () => {
    const r = await sangria(outro.recepcao, { aprovadorId: c.gerente.id, pin: PIN_ERRADO }, { motelId: c.motel.id })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('SEM_PERMISSAO')
    expect((await estadoGerente()).pin_tentativas).toBe(0)
  })

  test('gerente com decisao direta que envia aprovacao: sempre conferida', async () => {
    const r = await sangria(c.gerente, { aprovadorId: c.dono.id, pin: PIN_ERRADO })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('PIN_INVALIDO')
    expect((await estadoGerente(c.dono.id)).pin_tentativas).toBe(1)
  })

  test('o PIN nao aparece em resposta, evento nem comandos', async () => {
    const r = await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_GERENCIAL })
    await sangria(c.recepcao, { aprovadorId: c.gerente.id, pin: PIN_ERRADO })
    const eventos = await sqlAdmin`select * from eventos where motel_id = ${c.motel.id}`
    const comandos = await sqlAdmin`select * from comandos where motel_id = ${c.motel.id}`
    for (const texto of [JSON.stringify(r.corpo), JSON.stringify(eventos), JSON.stringify(comandos)]) {
      expect(texto).not.toContain(PIN_GERENCIAL)
      expect(texto).not.toContain(PIN_ERRADO)
    }
  })
})
