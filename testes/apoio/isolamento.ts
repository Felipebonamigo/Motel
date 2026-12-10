import { beforeAll, describe, expect, test } from 'vitest'
import { comoServidor, sqlAdmin } from './banco.js'
import type { Cenario } from './cenario.js'

// alteracao real por tabela, usada no update de I11
const ALTERACAO: Record<string, Record<string, unknown>> = {
  categorias: { ordem: 98 },
  suites: { ordem: 98 },
  tabelas_preco: { versao: 98 },
  motivos: { descricao: 'alterado' },
  produtos: { preco_centavos: 98 },
  turnos: { fundo_troco_centavos: 98 },
  estadias: { pessoas: 3 },
  consumos: { quantidade: 3 },
  ajustes: { observacao: 'alterado' },
  pagamentos: { valor_centavos: 98 },
  movimentos_caixa: { observacao: 'alterado' },
  limpezas: { concluida_em: '2026-12-01T19:00:00.000Z' },
}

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

      test('I11: insert, update e delete pelo navegador sao recusados por permissao', async () => {
        const antesA = await foto(tabela, A.motel.id)
        const antesB = await foto(tabela, B.motel.id)
        const c = A.dono.cliente
        const geradas = (
          await sqlAdmin`select column_name from information_schema.columns
            where table_schema = 'public' and table_name = ${tabela} and is_generated = 'ALWAYS'`
        ).map((r) => r.column_name as string)
        for (const alvo of [A, B]) {
          const [modelo] = await sqlAdmin`select * from ${sqlAdmin(tabela)} where motel_id = ${alvo.motel.id} limit 1`
          const { id, ...resto } = modelo as Record<string, unknown>
          delete resto.criado_em
          for (const g of geradas) delete resto[g]
          const nova: Record<string, unknown> = { ...resto }
          for (const k of ['nome', 'descricao']) if (typeof nova[k] === 'string') nova[k] = `${nova[k]} novo`
          if ('versao' in nova) nova.versao = 99
          if (nova.status === 'publicada') Object.assign(nova, { status: 'rascunho', publicada_em: null })

          const ins = await c.from(tabela).insert(nova)
          expect(ins.error?.code, `insert ${tabela}`).toBe('42501')
          const upd = await c.from(tabela).update(ALTERACAO[tabela]!).eq('id', id as string)
          expect(upd.error?.code, `update ${tabela}`).toBe('42501')
          const del = await c.from(tabela).delete().eq('id', id as string)
          expect(del.error?.code, `delete ${tabela}`).toBe('42501')
        }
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
