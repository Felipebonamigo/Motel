import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import { sqlAdmin } from '../apoio/banco.js'
import { criarCenario, type Cenario } from '../apoio/cenario.js'
import { descreverIsolamento } from '../apoio/isolamento.js'

let A: Cenario
let B: Cenario

async function preparar() {
  if (!A) [A, B] = await Promise.all([criarCenario(), criarCenario()])
  return { A, B }
}

descreverIsolamento(['categorias', 'suites', 'tabelas_preco', 'motivos', 'produtos'], preparar)

describe('cadastros', () => {
  beforeAll(async () => {
    await preparar()
  })

  test('I3: so uma tabela publicada por motel', async () => {
    await expect(
      sqlAdmin`insert into tabelas_preco (motel_id, versao, status, conteudo, publicada_em)
        values (${A.motel.id}, 2, 'publicada', '{}', ${new Date().toISOString()})`,
    ).rejects.toThrow(/tabelas_preco_uma_publicada/)
  })

  test('I4: publicada e imutavel, exceto publicada -> arquivada; rascunho aceita alteracao', async () => {
    await expect(
      sqlAdmin`update tabelas_preco set conteudo = '{}' where id = ${A.tabelaId}`,
    ).rejects.toThrow()

    const [rascunho] = await sqlAdmin`insert into tabelas_preco (motel_id, versao, conteudo)
      values (${A.motel.id}, 2, '{}') returning id`
    await sqlAdmin`update tabelas_preco set conteudo = '{"a":1}' where id = ${rascunho!.id}`
    const [lido] = await sqlAdmin`select conteudo from tabelas_preco where id = ${rascunho!.id}`
    expect(lido!.conteudo).toEqual({ a: 1 })

    // arquivar a publicada do motel B (nao interfere nos demais testes de A)
    await sqlAdmin`update tabelas_preco set status = 'arquivada' where id = ${B.tabelaId}`
    const [arq] = await sqlAdmin`select status from tabelas_preco where id = ${B.tabelaId}`
    expect(arq!.status).toBe('arquivada')
    await expect(
      sqlAdmin`update tabelas_preco set status = 'publicada' where id = ${B.tabelaId}`,
    ).rejects.toThrow()
  })

  test('I8: suite de A nao aceita categoria de B', async () => {
    await expect(
      sqlAdmin`insert into suites (motel_id, categoria_id, nome)
        values (${A.motel.id}, ${B.categorias.std}, ${`X-${randomUUID().slice(0, 6)}`})`,
    ).rejects.toThrow(/foreign key|chave estrangeira/i)
  })
})
