import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../../../../testes/apoio/banco.js'
import { criarApi, INSTANTE_INICIAL } from '../../../../testes/apoio/api.js'
import { criarCenario, type Cenario } from '../../../../testes/apoio/cenario.js'

let c: Cenario
const api = criarApi()

beforeAll(async () => {
  c = await criarCenario()
})

const movimentar = (u: Cenario['recepcao'], dados: Record<string, unknown>) =>
  api.enviar(u, 'caixa.movimentar', { id: randomUUID(), ...dados })

describe('turno.abrir e caixa.movimentar', () => {
  test('sem turno: movimento 409 SEM_TURNO_ABERTO', async () => {
    const r = await movimentar(c.recepcao, { tipo: 'suprimento', valorCentavos: 500 })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SEM_TURNO_ABERTO')
  })

  test('recepcao abre turno com fundo 10000; abrir de novo 409; recepcao2 abre o seu; camareira 403', async () => {
    api.relogio.definir(INSTANTE_INICIAL)
    const r = await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 10000 })
    expect(r.status).toBe(200)
    const [t] = await sqlAdmin`select status, aberto_em, fundo_troco_centavos, operador_id from turnos where id = ${r.corpo.resultado.turnoId}`
    expect(t).toMatchObject({ status: 'aberto', fundo_troco_centavos: 10000, operador_id: c.recepcao.id })
    expect((t!.aberto_em as Date).toISOString()).toBe(INSTANTE_INICIAL)

    const de_novo = await api.enviar(c.recepcao, 'turno.abrir', { fundoTrocoCentavos: 0 })
    expect(de_novo.status).toBe(409)
    expect(de_novo.corpo.erro.codigo).toBe('TURNO_JA_ABERTO')

    expect((await api.enviar(c.recepcao2, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(200)
    expect((await api.enviar(c.camareira, 'turno.abrir', { fundoTrocoCentavos: 0 })).status).toBe(403)
  })

  test('suprimento 2000 pela recepcao: direto, esperado = fundo + suprimento', async () => {
    const r = await movimentar(c.recepcao, { tipo: 'suprimento', valorCentavos: 2000 })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.dinheiroEsperadoCentavos).toBe(12000)
    const [m] = await sqlAdmin`select tipo, valor_centavos, criado_por, turno_id from movimentos_caixa where id = ${r.corpo.resultado.movimentoId}`
    expect(m).toMatchObject({ tipo: 'suprimento', valor_centavos: 2000, criado_por: c.recepcao.id })
  })

  test('sangria 3000 pelo gerente, motivo tipo sangria', async () => {
    expect((await api.enviar(c.gerente, 'turno.abrir', { fundoTrocoCentavos: 5000 })).status).toBe(200)
    const r = await movimentar(c.gerente, { tipo: 'sangria', valorCentavos: 3000, motivoId: c.motivos.sangria })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.dinheiroEsperadoCentavos).toBe(2000)
  })

  test('sangria com motivo de outro tipo ou sem motivo: 409 MOTIVO_INVALIDO', async () => {
    const a = await movimentar(c.gerente, { tipo: 'sangria', valorCentavos: 100, motivoId: c.motivos.desconto })
    expect(a.status).toBe(409)
    expect(a.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
    const b = await movimentar(c.gerente, { tipo: 'sangria', valorCentavos: 100 })
    expect(b.status).toBe(409)
    expect(b.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
  })

  test('sangria maior que o dinheiro esperado: 409 SALDO_INSUFICIENTE', async () => {
    const r = await movimentar(c.gerente, { tipo: 'sangria', valorCentavos: 2001, motivoId: c.motivos.sangria })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('SALDO_INSUFICIENTE')
  })

  test('despesa usa motivo tipo despesa', async () => {
    const r = await movimentar(c.gerente, { tipo: 'despesa', valorCentavos: 500, motivoId: c.motivos.despesa })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.dinheiroEsperadoCentavos).toBe(1500)
  })

  test('sangria pela recepcao sem aprovacao: 403 APROVACAO_NECESSARIA', async () => {
    const r = await movimentar(c.recepcao, { tipo: 'sangria', valorCentavos: 100, motivoId: c.motivos.sangria })
    expect(r.status).toBe(403)
    expect(r.corpo.erro.codigo).toBe('APROVACAO_NECESSARIA')
  })

  test('evento registrado em turno.abrir e caixa.movimentar', async () => {
    const id = randomUUID()
    await api.enviar(c.recepcao2, 'caixa.movimentar', { id: randomUUID(), tipo: 'suprimento', valorCentavos: 1 }, { id })
    const ev = await sqlAdmin`select tipo from eventos where comando_id = ${id}`
    expect(ev.map((e) => e.tipo)).toEqual(['caixa.movimentado'])
    const ab = await sqlAdmin`select tipo from eventos where motel_id = ${c.motel.id} and tipo = 'turno.aberto'`
    expect(ab.length).toBeGreaterThanOrEqual(3)
  })
})

describe('caixa.movimentar: motivo do suprimento', () => {
  // A especificacao nao tem tipo de motivo para suprimento: se vier motivoId, basta ser ativo e do motel.
  test('motivo de outro motel: 409 MOTIVO_INVALIDO (nao 500)', async () => {
    const outro = await criarCenario()
    const r = await movimentar(c.recepcao, { tipo: 'suprimento', valorCentavos: 100, motivoId: outro.motivos.sangria })
    expect(r.status).toBe(409)
    expect(r.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
  })

  test('motivo inexistente ou inativo: 409 MOTIVO_INVALIDO', async () => {
    const a = await movimentar(c.recepcao, { tipo: 'suprimento', valorCentavos: 100, motivoId: randomUUID() })
    expect(a.status).toBe(409)
    expect(a.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
    await sqlAdmin`update motivos set ativo = false where id = ${c.motivos.estorno}`
    const b = await movimentar(c.recepcao, { tipo: 'suprimento', valorCentavos: 100, motivoId: c.motivos.estorno })
    expect(b.status).toBe(409)
    expect(b.corpo.erro.codigo).toBe('MOTIVO_INVALIDO')
  })

  test('motivo ativo do motel: aceito e gravado', async () => {
    const r = await movimentar(c.recepcao, { tipo: 'suprimento', valorCentavos: 100, motivoId: c.motivos.desconto })
    expect(r.status).toBe(200)
    const [m] = await sqlAdmin`select motivo_id from movimentos_caixa where id = ${r.corpo.resultado.movimentoId}`
    expect(m!.motivo_id).toBe(c.motivos.desconto)
  })
})

describe('fechamento cego', () => {
  test('resultado de caixa.movimentar nao traz o esperado', async () => {
    const cc = await criarCenario({ fechamentoCego: true })
    expect((await api.enviar(cc.gerente, 'turno.abrir', { fundoTrocoCentavos: 1000 })).status).toBe(200)
    const r = await api.enviar(cc.gerente, 'caixa.movimentar', { id: randomUUID(), tipo: 'suprimento', valorCentavos: 100 })
    expect(r.status).toBe(200)
    expect(r.corpo.resultado.movimentoId).toBeTruthy()
    expect(r.corpo.resultado).not.toHaveProperty('dinheiroEsperadoCentavos')
  })
})
