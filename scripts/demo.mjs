// Motel de demonstracao para o banco LOCAL: motel, 4 usuarios, catalogo e tabela publicada. Dados ficticios.
// Usado por `scripts/semear.mjs` (slug `demo`, idempotente) e pela fixture E2E (slug `e2e-xxxxxx`, sempre novo).
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import postgres from 'postgres'

export const SENHA_DEMO = 'senha-de-teste-123'
export const PIN_DEMO = '4321'
export const PAPEIS_DEMO = ['dono', 'gerente', 'recepcao', 'camareira']

const NOMES = {
  dono: 'Dono Demo',
  gerente: 'Gerente Demo',
  recepcao: 'Recepção Demo',
  camareira: 'Camareira Demo',
}
const TIPOS_MOTIVO = [
  'desconto',
  'acrescimo',
  'cancelamento',
  'estorno',
  'sangria',
  'despesa',
  'troca_suite',
  'correcao_horario',
]

export function emailDemo(papel, slug) {
  return `${papel}.${slug}@exemplo.test`
}

// Tabela publicada = tabelaBase dos vetores, so std/lux, com os ids trocados pelos uuids das categorias.
function conteudoPublicado(ids) {
  const { tabelaBase } = JSON.parse(
    readFileSync(new URL('../docs/especificacao/vetores-tarifa.json', import.meta.url), 'utf8'),
  )
  const troca = (id) => (id === 'std' ? ids.std : id === 'lux' ? ids.lux : id)
  return {
    datasEspeciais: tabelaBase.datasEspeciais,
    categorias: tabelaBase.categorias.filter((c) => c.id === 'std' || c.id === 'lux').map((c) => ({ ...c, id: troca(c.id) })),
    linhas: tabelaBase.linhas.filter((l) => l.categoriaId === 'std' || l.categoriaId === 'lux').map((l) => ({ ...l, categoriaId: troca(l.categoriaId) })),
  }
}

export async function criarMotelDemo(slug) {
  if (!process.env.SUPABASE_URL) process.loadEnvFile('.env.local')
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL_ADMIN } = process.env
  // As duas conexoes escrevem com poder de admin: as duas precisam ser locais.
  for (const [nome, url] of [['SUPABASE_URL', SUPABASE_URL], ['DATABASE_URL_ADMIN', DATABASE_URL_ADMIN]]) {
    if (!url) throw new Error(`criarMotelDemo: ${nome} nao definida`)
    const host = new URL(url).hostname
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`criarMotelDemo recusa rodar fora do banco local (${nome} aponta para ${host})`)
    }
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const sql = postgres(DATABASE_URL_ADMIN, { max: 1, onnotice: () => {} })
  const nome = slug === 'demo' ? 'Motel Demonstração' : `Motel Demonstração ${slug}`
  try {
    const [motel] = await sql`insert into moteis (nome, slug, fechamento_cego) values (${nome}, ${slug}, true)
      on conflict (slug) do update set nome = excluded.nome, fechamento_cego = true returning id`

    const usuarios = {}
    for (const papel of PAPEIS_DEMO) {
      const email = emailDemo(papel, slug)
      let id = (await sql`select id from auth.users where email = ${email}`)[0]?.id
      if (id) {
        const { error } = await admin.auth.admin.updateUserById(id, { password: SENHA_DEMO })
        if (error) throw error
      } else {
        const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA_DEMO, email_confirm: true })
        if (error) throw error
        id = data.user.id
      }
      await sql`insert into perfis (usuario_id, nome) values (${id}, ${NOMES[papel]})
        on conflict (usuario_id) do update set nome = excluded.nome`
      const [membro] = await sql`select id from membros where motel_id = ${motel.id} and usuario_id = ${id}`
      if (membro) await sql`update membros set papel = ${papel}, ativo = true where id = ${membro.id}`
      else await sql`insert into membros (motel_id, usuario_id, papel) values (${motel.id}, ${id}, ${papel})`
      if (papel === 'dono' || papel === 'gerente') {
        await sql`update membros set pin_hash = extensions.crypt(${PIN_DEMO}, extensions.gen_salt('bf', 4))
          where motel_id = ${motel.id} and usuario_id = ${id}`
      }
      usuarios[papel] = { id, email, nome: NOMES[papel] }
    }

    // Catalogo so na primeira vez: nada e apagado nem duplicado ao semear de novo.
    const [{ n }] = await sql`select count(*)::int as n from categorias where motel_id = ${motel.id}`
    if (n === 0) {
      const categoria = async (nomeCat, ordem) =>
        (await sql`insert into categorias (motel_id, nome, ordem) values (${motel.id}, ${nomeCat}, ${ordem}) returning id`)[0].id
      const std = await categoria('Standard', 1)
      const lux = await categoria('Luxo', 2)
      const suites = [
        ...['101', '102', '103', '104'].map((s) => [s, std]),
        ...['201', '202'].map((s) => [s, lux]),
      ]
      for (const [i, [nomeSuite, categoriaId]] of suites.entries()) {
        await sql`insert into suites (motel_id, categoria_id, nome, ordem)
          values (${motel.id}, ${categoriaId}, ${nomeSuite}, ${i + 1})`
      }
      for (const [nomeProduto, preco] of [['Água 500', 500], ['Refrigerante', 800], ['Cerveja', 1200]]) {
        await sql`insert into produtos (motel_id, nome, preco_centavos) values (${motel.id}, ${nomeProduto}, ${preco})`
      }
      for (const tipo of TIPOS_MOTIVO) {
        await sql`insert into motivos (motel_id, tipo, descricao) values (${motel.id}, ${tipo}, ${`Motivo de ${tipo}`})`
      }
      await sql`insert into tabelas_preco (id, motel_id, versao, status, conteudo, publicada_em, publicada_por)
        values (${randomUUID()}, ${motel.id}, 1, 'publicada', ${sql.json(conteudoPublicado({ std, lux }))},
          ${new Date().toISOString()}, ${usuarios.dono.id})`
    }

    return { motelId: motel.id, slug, nome, senha: SENHA_DEMO, pin: PIN_DEMO, usuarios }
  } finally {
    await sql.end()
  }
}
