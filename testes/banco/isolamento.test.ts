import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, test } from 'vitest'
import { comoServidor, sqlAdmin } from '../apoio/banco.js'
import { ambiente, criarMotel, criarUsuario, type UsuarioTeste } from '../apoio/fabrica.js'

let A: { id: string; slug: string }
let B: { id: string; slug: string }
let donoA: UsuarioTeste
let recepcaoA: UsuarioTeste
let camareiraA: UsuarioTeste
let donoB: UsuarioTeste

async function semearAcrescimo(motelId: string, atorId: string) {
  const comandoId = randomUUID()
  await sqlAdmin`insert into comandos (id, motel_id, tipo, ator_id, resultado)
    values (${comandoId}, ${motelId}, 'motel.configurar', ${atorId}, ${sqlAdmin.json({ ok: true })})`
  await sqlAdmin`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, ocorrido_em)
    values (${motelId}, 'motel.configurado', 'motel', ${motelId}, ${atorId}, ${comandoId}, now())`
  await sqlAdmin`insert into acessos (motel_id, usuario_id, metodo, rota, status)
    values (${motelId}, ${atorId}, 'POST', '/api/comandos', 200)`
}

beforeAll(async () => {
  A = await criarMotel('Motel A')
  B = await criarMotel('Motel B')
  donoA = await criarUsuario(A.id, 'dono')
  recepcaoA = await criarUsuario(A.id, 'recepcao')
  camareiraA = await criarUsuario(A.id, 'camareira')
  donoB = await criarUsuario(B.id, 'dono')
  await semearAcrescimo(A.id, donoA.id)
  await semearAcrescimo(B.id, donoB.id)
})

describe('I9 — leitura nao cruza moteis', () => {
  test('moteis: cada dono ve so o seu', async () => {
    expect((await donoA.cliente.from('moteis').select('id')).data).toEqual([{ id: A.id }])
    expect((await donoB.cliente.from('moteis').select('id')).data).toEqual([{ id: B.id }])
  })
  test('membros: so do proprio motel', async () => {
    const r = await donoA.cliente.from('membros').select('motel_id')
    expect(r.error).toBeNull()
    expect(r.data!.length).toBe(3)
    expect(r.data!.every((m) => m.motel_id === A.id)).toBe(true)
  })
  test('perfis: os do proprio motel, nunca os de outro', async () => {
    const r = await donoA.cliente.from('perfis').select('usuario_id')
    expect(r.error).toBeNull()
    const ids = r.data!.map((p) => p.usuario_id).sort()
    expect(ids).toEqual([donoA.id, recepcaoA.id, camareiraA.id].sort())
  })
})

describe('I11 — navegador nao escreve', () => {
  test('update em moteis nao altera nada', async () => {
    const r = await donoA.cliente.from('moteis').update({ nome: 'x' }).eq('id', A.id).select()
    expect(r.data ?? []).toEqual([])
    expect((await sqlAdmin`select nome from moteis where id = ${A.id}`)[0]!.nome).not.toBe('x')
  })
  test('insert recusado em perfis, membros, eventos, comandos, dispositivos', async () => {
    const c = donoA.cliente
    expect((await c.from('perfis').insert({ usuario_id: donoA.id, nome: 'x' })).error).not.toBeNull()
    expect((await c.from('membros').insert({ motel_id: A.id, usuario_id: donoA.id, papel: 'dono' })).error).not.toBeNull()
    expect(
      (
        await c.from('eventos').insert({
          motel_id: A.id, tipo: 't', entidade_tipo: 'x', entidade_id: A.id,
          ator_id: donoA.id, comando_id: A.id, ocorrido_em: new Date(0).toISOString(),
        })
      ).error,
    ).not.toBeNull()
    expect(
      (await c.from('comandos').insert({ id: randomUUID(), motel_id: A.id, tipo: 't', ator_id: donoA.id, resultado: {} })).error,
    ).not.toBeNull()
    expect((await c.from('dispositivos').insert({ id: randomUUID(), motel_id: A.id })).error).not.toBeNull()
  })
  test('delete em membros nao apaga nada', async () => {
    await donoA.cliente.from('membros').delete().eq('motel_id', A.id)
    expect((await sqlAdmin`select count(*)::int as n from membros where motel_id = ${A.id}`)[0]!.n).toBe(3)
  })
})

describe('I12 — pin_hash nao sai do banco', () => {
  test('select de pin_hash falha; tem_pin e as demais colunas sao legiveis', async () => {
    expect((await donoA.cliente.from('membros').select('pin_hash')).error).not.toBeNull()
    expect((await donoA.cliente.from('membros').select('id, papel, ativo, tem_pin')).error).toBeNull()
  })
})

describe('I10 — API sem motel fixado nao le nem escreve', () => {
  test('select vazio e insert recusado', async () => {
    expect(await comoServidor(null, null, (tx) => tx`select id from moteis`)).toHaveLength(0)
    expect(await comoServidor(null, null, (tx) => tx`select id from membros`)).toHaveLength(0)
    await expect(
      comoServidor(
        null,
        null,
        (tx) => tx`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, ocorrido_em)
          values (${A.id}, 't', 'x', ${A.id}, ${donoA.id}, ${A.id}, now())`,
      ),
    ).rejects.toThrow()
  })
  test('com motel A fixado nao le nem escreve em B', async () => {
    expect(await comoServidor(A.id, donoA.id, (tx) => tx`select id from membros where motel_id = ${B.id}`)).toHaveLength(0)
    await expect(
      comoServidor(A.id, donoA.id, (tx) => tx`update moteis set nome = 'invadido' where id = ${B.id} returning id`),
    ).resolves.toHaveLength(0)
    await expect(
      comoServidor(
        A.id,
        donoA.id,
        (tx) => tx`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, ocorrido_em)
          values (${B.id}, 't', 'x', ${B.id}, ${donoA.id}, ${B.id}, now())`,
      ),
    ).rejects.toThrow()
  })
  test('com motel A fixado le e escreve em A', async () => {
    expect(await comoServidor(A.id, donoA.id, (tx) => tx`select id from moteis`)).toEqual([{ id: A.id }])
    const linhas = await comoServidor(
      A.id,
      donoA.id,
      (tx) => tx`insert into eventos (motel_id, tipo, entidade_tipo, entidade_id, ator_id, comando_id, ocorrido_em)
        values (${A.id}, 't', 'x', ${A.id}, ${donoA.id}, ${randomUUID()}, now()) returning motel_id`,
    )
    expect(linhas).toEqual([{ motel_id: A.id }])
  })
  test('acessos: servidor insere sem motel fixado, mas nao le', async () => {
    await comoServidor(null, null, (tx) => tx`insert into acessos (metodo, rota, status) values ('POST', '/api/comandos', 401)`)
    // sem grant de select (spec 02 §4): a leitura e recusada, nao apenas vazia
    await expect(comoServidor(A.id, donoA.id, (tx) => tx`select id from acessos`)).rejects.toThrow(/permission denied/)
  })
})

describe('I7 — somente-acrescimo, ate para o postgres', () => {
  for (const tabela of ['eventos', 'comandos', 'acessos'] as const) {
    test(`${tabela}: update e delete recusados pelo trigger`, async () => {
      await expect(sqlAdmin`update ${sqlAdmin(tabela)} set motel_id = motel_id`).rejects.toThrow(/somente-acrescimo/)
      await expect(sqlAdmin`delete from ${sqlAdmin(tabela)}`).rejects.toThrow(/somente-acrescimo/)
    })
  }
})

describe('leitura de eventos, comandos e acessos pelo navegador', () => {
  test('eventos: dono le, recepcao e camareira nao', async () => {
    const dono = await donoA.cliente.from('eventos').select('motel_id')
    expect(dono.error).toBeNull()
    expect(dono.data!.length).toBeGreaterThan(0)
    expect(dono.data!.every((e) => e.motel_id === A.id)).toBe(true)
    expect((await recepcaoA.cliente.from('eventos').select('id')).data ?? []).toEqual([])
    expect((await camareiraA.cliente.from('eventos').select('id')).data ?? []).toEqual([])
  })
  test('comandos e acessos: nem o dono le', async () => {
    expect((await donoA.cliente.from('comandos').select('id')).error).not.toBeNull()
    expect((await donoA.cliente.from('acessos').select('id')).error).not.toBeNull()
  })
  test('anon nao le nada', async () => {
    const anon = createClient(ambiente.url, ambiente.anonKey, { auth: { persistSession: false } })
    for (const tabela of ['moteis', 'perfis', 'membros', 'dispositivos', 'eventos', 'comandos', 'acessos']) {
      const r = await anon.from(tabela).select('*')
      expect(r.data ?? [], tabela).toEqual([])
    }
  })
})

// Achados da revisao independente da Task 3 (2026-12-04), aprovados pelo dono do projeto.
const TABELAS = ['moteis', 'perfis', 'membros', 'dispositivos', 'eventos', 'comandos', 'acessos'] as const

// Roda `fn` numa transacao que sempre e desfeita: se a protecao falhar, nada e apagado de verdade.
async function semEfeito(fn: (tx: typeof sqlAdmin) => Promise<unknown>) {
  return sqlAdmin.begin(async (tx) => {
    await fn(tx as unknown as typeof sqlAdmin)
    throw new Error('sentinela: o comando passou sem ser recusado')
  })
}

describe('revisao — truncate nao fura o somente-acrescimo', () => {
  for (const tabela of ['eventos', 'comandos', 'acessos'] as const) {
    test(`${tabela}: truncate recusado, ate para o postgres`, async () => {
      await expect(semEfeito((tx) => tx`truncate ${tx(tabela)}`)).rejects.toThrow(/somente-acrescimo/)
    })
  }
})

describe('revisao — service_role nao tem privilegio nas tabelas', () => {
  test('nenhum grant de tabela ou de coluna para service_role', async () => {
    const tabelas = await sqlAdmin`select table_name, privilege_type from information_schema.role_table_grants
      where grantee = 'service_role' and table_schema = 'public' and table_name in ${sqlAdmin(TABELAS)}`
    expect(tabelas).toEqual([])
    const colunas = await sqlAdmin`select table_name, column_name from information_schema.column_privileges
      where grantee = 'service_role' and table_schema = 'public' and table_name in ${sqlAdmin(TABELAS)}`
    expect(colunas).toEqual([])
  })
})

describe('revisao — contadores e padroes do schema public', () => {
  test('anon e authenticated nao usam os contadores de eventos e acessos', async () => {
    for (const papel of ['anon', 'authenticated']) {
      for (const seq of ['public.eventos_id_seq', 'public.acessos_id_seq']) {
        const [r] = await sqlAdmin`select has_sequence_privilege(${papel}, ${seq}, 'USAGE, SELECT, UPDATE') as pode`
        expect(r!.pode, `${papel} ${seq}`).toBe(false)
      }
    }
  })
  test('tabela nova no public nasce sem grant para anon, authenticated e service_role', async () => {
    const r = await sqlAdmin.begin(async (tx) => {
      await tx`create table zz_padrao_teste (id bigint generated always as identity primary key)`
      const linhas = await tx`select grantee from information_schema.role_table_grants
        where table_schema = 'public' and table_name = 'zz_padrao_teste'
          and grantee in ('anon', 'authenticated', 'service_role')`
      throw Object.assign(new Error('desfazer'), { linhas })
    }).catch((e: { linhas?: unknown[] }) => e.linhas)
    expect(r).toEqual([])
  })
})
