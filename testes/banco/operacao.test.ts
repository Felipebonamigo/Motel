import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { comoServidor, sqlAdmin } from '../apoio/banco.js'
import {
  criarCenario,
  ENTRADA_PADRAO,
  inserirEstadia,
  inserirPagamento,
  inserirTurno,
  type Cenario,
} from '../apoio/cenario.js'
import { descreverIsolamento } from '../apoio/isolamento.js'

const TABELAS = ['turnos', 'estadias', 'consumos', 'ajustes', 'pagamentos', 'movimentos_caixa', 'limpezas']

interface Base {
  turnoId: string
  estadiaId: string // aberta, na S1
  pagamentoId: string
}

let A: Cenario
let B: Cenario
const base = new Map<string, Base>()

// Uma linha em cada tabela de operacao, para o motel `c`.
async function popular(c: Cenario): Promise<Base> {
  const turnoId = await inserirTurno(c, c.recepcao.id, 10000)
  const estadiaId = await inserirEstadia(c, c.suites.S1, { turno_entrada_id: turnoId })
  const pagamentoId = await inserirPagamento(c, estadiaId, turnoId, 'dinheiro', 8000, 10000)
  await sqlAdmin`insert into consumos (motel_id, estadia_id, produto_id, descricao, quantidade, preco_unit_centavos, origem, lancado_por, lancado_em)
    values (${c.motel.id}, ${estadiaId}, ${c.produtos.agua}, 'Água', 2, 500, 'recepcao', ${c.recepcao.id}, ${ENTRADA_PADRAO})`
  await sqlAdmin`insert into ajustes (motel_id, estadia_id, tipo, valor_centavos, motivo_id, criado_por)
    values (${c.motel.id}, ${estadiaId}, 'desconto', 1000, ${c.motivos.desconto}, ${c.gerente.id})`
  await sqlAdmin`insert into movimentos_caixa (motel_id, turno_id, tipo, valor_centavos, motivo_id, criado_por)
    values (${c.motel.id}, ${turnoId}, 'sangria', 5000, ${c.motivos.sangria}, ${c.recepcao.id})`
  await sqlAdmin`insert into limpezas (motel_id, suite_id, estadia_id, camareira_id, iniciada_em)
    values (${c.motel.id}, ${c.suites.S2}, ${estadiaId}, ${c.camareira.id}, ${ENTRADA_PADRAO})`
  return { turnoId, estadiaId, pagamentoId }
}

async function preparar() {
  if (!A) {
    ;[A, B] = await Promise.all([criarCenario(), criarCenario()])
    base.set(A.motel.id, await popular(A))
    base.set(B.motel.id, await popular(B))
  }
  return { A, B }
}

descreverIsolamento(TABELAS, preparar)

describe('operacao', () => {
  beforeAll(async () => {
    await preparar()
  })

  test('I1: segunda estadia aberta na mesma suite e rejeitada', async () => {
    await expect(inserirEstadia(A, A.suites.S1)).rejects.toThrow(/estadias_uma_aberta_por_suite/)
  })

  test('I2: segundo turno aberto do mesmo operador e rejeitado; de outro operador e aceito', async () => {
    await expect(inserirTurno(A, A.recepcao.id)).rejects.toThrow(/turnos_um_aberto_por_operador/)
    await expect(inserirTurno(A, A.recepcao2.id)).resolves.toEqual(expect.any(String))
  })

  describe('I5: estadia encerrada tem total coerente', () => {
    const encerrada = {
      status: 'encerrada',
      saida_em: '2026-12-01T19:00:00.000Z',
      calculo: { total: 1 },
      total_hospedagem_centavos: 5000,
      total_consumo_centavos: 1000,
      total_ajustes_centavos: -500,
    }

    test('aceita quando total = hospedagem + consumo + ajustes', async () => {
      await expect(inserirEstadia(A, A.suites.L1, { ...encerrada, total_centavos: 5500 })).resolves.toEqual(
        expect.any(String),
      )
    })

    test('rejeita total diferente da soma', async () => {
      await expect(inserirEstadia(A, A.suites.L1, { ...encerrada, total_centavos: 5501 })).rejects.toThrow(
        /estadias_check2/,
      )
    })

    test('rejeita encerrada sem calculo', async () => {
      await expect(
        inserirEstadia(A, A.suites.L1, { ...encerrada, calculo: null, total_centavos: 5500 }),
      ).rejects.toThrow(/estadias_check2/)
    })
  })

  describe('I6: troco so em dinheiro, pagamento nunca negativo', () => {
    test('pix com recebido maior que o valor e rejeitado', async () => {
      const b = base.get(A.motel.id)!
      await expect(inserirPagamento(A, b.estadiaId, b.turnoId, 'pix', 8000, 10000)).rejects.toThrow(
        /pagamentos_check1/,
      )
    })

    test('dinheiro 8000 recebido 10000 e aceito com troco 2000', async () => {
      const b = base.get(A.motel.id)!
      const id = await inserirPagamento(A, b.estadiaId, b.turnoId, 'dinheiro', 8000, 10000)
      const [p] = await sqlAdmin`select troco_centavos from pagamentos where id = ${id}`
      expect(p!.troco_centavos).toBe(2000)
    })

    test('valor zero e rejeitado', async () => {
      const b = base.get(A.motel.id)!
      await expect(inserirPagamento(A, b.estadiaId, b.turnoId, 'dinheiro', 0, 0)).rejects.toThrow(
        /pagamentos_valor_centavos_check/,
      )
    })
  })

  describe('I7: somente-acrescimo', () => {
    for (const tabela of ['pagamentos', 'ajustes', 'movimentos_caixa']) {
      test(`${tabela}: update e delete por sqlAdmin sao rejeitados pelo trigger`, async () => {
        await expect(sqlAdmin`update ${sqlAdmin(tabela)} set criado_em = now() where motel_id = ${A.motel.id}`).rejects.toThrow(
          /somente-acrescimo/,
        )
        await expect(sqlAdmin`delete from ${sqlAdmin(tabela)} where motel_id = ${A.motel.id}`).rejects.toThrow(
          /somente-acrescimo/,
        )
        await expect(sqlAdmin`truncate ${sqlAdmin(tabela)}`).rejects.toThrow(/somente-acrescimo/)
      })

      test(`${tabela}: update e delete pelo servidor sao rejeitados por permissao`, async () => {
        await expect(
          comoServidor(A.motel.id, A.recepcao.id, (tx) => tx`update ${tx(tabela)} set criado_em = now()`),
        ).rejects.toThrow(/permission denied/)
        await expect(
          comoServidor(A.motel.id, A.recepcao.id, (tx) => tx`delete from ${tx(tabela)}`),
        ).rejects.toThrow(/permission denied/)
      })
    }
  })

  describe('I8: referencia nao cruza moteis', () => {
    test('estadia em A apontando suite de B e rejeitada', async () => {
      await expect(
        inserirEstadia(A, B.suites.L1, { categoria_id: A.categorias.lux, id: randomUUID() }),
      ).rejects.toThrow(/estadias_motel_id_suite_id_fkey/)
    })

    test('pagamento em A apontando turno de B e rejeitado', async () => {
      const a = base.get(A.motel.id)!
      const b = base.get(B.motel.id)!
      await expect(inserirPagamento(A, a.estadiaId, b.turnoId, 'pix', 1000, 1000)).rejects.toThrow(
        /pagamentos_motel_id_turno_id_fkey/,
      )
    })
  })

  describe('I13: leitura por papel', () => {
    test('camareira le 0 linhas das tabelas financeiras (que tem linhas)', async () => {
      for (const tabela of ['pagamentos', 'turnos', 'ajustes', 'movimentos_caixa']) {
        const [cont] = await sqlAdmin`select count(*)::int as n from ${sqlAdmin(tabela)} where motel_id = ${A.motel.id}`
        expect(cont!.n, `${tabela} precisa ter linhas`).toBeGreaterThan(0)
        const r = await A.camareira.cliente.from(tabela).select('id')
        expect(r.error).toBeNull()
        expect(r.data, tabela).toHaveLength(0)
      }
    })

    test('camareira le as tabelas operacionais do seu motel', async () => {
      for (const tabela of ['suites', 'estadias', 'consumos', 'limpezas']) {
        const r = await A.camareira.cliente.from(tabela).select('motel_id')
        expect(r.error).toBeNull()
        expect(r.data!.length, tabela).toBeGreaterThan(0)
        expect(r.data!.every((l) => l.motel_id === A.motel.id)).toBe(true)
      }
    })

    test('recepcao le pagamentos e turnos', async () => {
      for (const tabela of ['pagamentos', 'turnos']) {
        const r = await A.recepcao.cliente.from(tabela).select('motel_id')
        expect(r.error).toBeNull()
        expect(r.data!.length, tabela).toBeGreaterThan(0)
      }
    })
  })
})
