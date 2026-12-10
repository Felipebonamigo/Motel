import { beforeAll, describe, expect, test } from 'vitest'
import { comoServidor, sqlAdmin } from './banco.js'
import type { Cenario } from './cenario.js'

// Gera, por tabela, os testes I9 (leitura nao cruza), I10 (API sem motel fixado / com outro motel) e I11 (navegador nao escreve).
export function descreverIsolamento(tabelas: string[], preparar: () => Promise<{ A: Cenario; B: Cenario }>): void {
  let A: Cenario
  let B: Cenario
  beforeAll(async () => {
    ;({ A, B } = await preparar())
  })

  // contagem + resumo do conteudo de todas as linhas do motel: detecta insert, update e delete.
  async function foto(tabela: string, motelId: string) {
    const [r] = await sqlAdmin`select count(*)::int as n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as h
      from ${sqlAdmin(tabela)} t where motel_id = ${motelId}`
    return r
  }

  for (const tabela of tabelas) {
    describe(`isolamento — ${tabela}`, () => {
      test('I9: usuario de A so le linhas de A', async () => {
        const r = await A.dono.cliente.from(tabela).select('motel_id')
        expect(r.error).toBeNull()
        expect(r.data!.length).toBeGreaterThan(0)
        expect(r.data!.every((l) => l.motel_id === A.motel.id)).toBe(true)
      })

      test('I11: insert, update e delete pelo navegador nao alteram nada', async () => {
        const antesA = await foto(tabela, A.motel.id)
        const antesB = await foto(tabela, B.motel.id)
        const c = A.dono.cliente
        await c.from(tabela).insert({ motel_id: A.motel.id })
        await c.from(tabela).insert({ motel_id: B.motel.id })
        await c.from(tabela).update({ motel_id: A.motel.id }).eq('motel_id', A.motel.id)
        await c.from(tabela).update({ motel_id: A.motel.id }).eq('motel_id', B.motel.id)
        await c.from(tabela).delete().eq('motel_id', A.motel.id)
        await c.from(tabela).delete().eq('motel_id', B.motel.id)
        expect(await foto(tabela, A.motel.id)).toEqual(antesA)
        expect(await foto(tabela, B.motel.id)).toEqual(antesB)
      })

      test('I10: servidor sem motel fixado le 0 linhas', async () => {
        const linhas = await comoServidor(null, null, (tx) => tx`select motel_id from ${tx(tabela)}`)
        expect(linhas).toHaveLength(0)
      })

      test('I10: servidor com A fixado le 0 linhas de B e le as de A', async () => {
        const deB = await comoServidor(A.motel.id, A.dono.id, (tx) => tx`select motel_id from ${tx(tabela)} where motel_id = ${B.motel.id}`)
        expect(deB).toHaveLength(0)
        const deA = await comoServidor(A.motel.id, A.dono.id, (tx) => tx`select motel_id from ${tx(tabela)}`)
        expect(deA.length).toBeGreaterThan(0)
        expect(deA.every((l) => l.motel_id === A.motel.id)).toBe(true)
      })
    })
  }
}
