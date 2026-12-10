import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { EsquemaConteudoTabela, TIPOS_MOTIVO } from '@gestor/contratos'
import { sqlAdmin } from './banco.js'
import { criarMotel, criarUsuario, type UsuarioTeste } from './fabrica.js'

export type TipoMotivo = (typeof TIPOS_MOTIVO)[number]

export interface Cenario {
  motel: { id: string; slug: string }
  dono: UsuarioTeste
  gerente: UsuarioTeste
  recepcao: UsuarioTeste
  recepcao2: UsuarioTeste
  camareira: UsuarioTeste
  categorias: { std: string; lux: string }
  suites: { S1: string; S2: string; L1: string }
  produtos: { agua: string; cerveja: string }
  motivos: Record<TipoMotivo, string>
  tabelaId: string
}

export interface OpcoesCenario {
  modoCobranca?: 'contratado' | 'automatico' | 'ambos'
  exigirMaioridade?: boolean
  fechamentoCego?: boolean
}

export const PIN_GERENCIAL = '4321'

interface TabelaBaseVetores {
  datasEspeciais: unknown[]
  categorias: { id: string }[]
  linhas: { categoriaId: string }[]
}

// Tabela publicada = tabelaBase dos vetores sem fuso/congelamentoMin e sem a categoria `sem`,
// com std/lux trocados pelos uuids das categorias criadas.
function conteudoPublicado(ids: { std: string; lux: string }) {
  const bruto = JSON.parse(
    readFileSync(new URL('../../docs/especificacao/vetores-tarifa.json', import.meta.url), 'utf8'),
  ) as { tabelaBase: TabelaBaseVetores }
  const { datasEspeciais, categorias, linhas } = bruto.tabelaBase
  const troca = (id: string) => (id === 'std' ? ids.std : id === 'lux' ? ids.lux : id)
  return EsquemaConteudoTabela.parse({
    datasEspeciais,
    categorias: categorias.filter((c) => c.id === 'std' || c.id === 'lux').map((c) => ({ ...c, id: troca(c.id) })),
    linhas: linhas.map((l) => ({ ...l, categoriaId: troca(l.categoriaId) })),
  })
}

export async function criarCenario(opcoes: OpcoesCenario = {}): Promise<Cenario> {
  const motel = await criarMotel()
  await sqlAdmin`update moteis set
      modo_cobranca = ${opcoes.modoCobranca ?? 'ambos'},
      exigir_maioridade = ${opcoes.exigirMaioridade ?? true},
      fechamento_cego = ${opcoes.fechamentoCego ?? false}
    where id = ${motel.id}`

  const dono = await criarUsuario(motel.id, 'dono')
  const gerente = await criarUsuario(motel.id, 'gerente')
  const recepcao = await criarUsuario(motel.id, 'recepcao')
  const recepcao2 = await criarUsuario(motel.id, 'recepcao')
  const camareira = await criarUsuario(motel.id, 'camareira')
  await sqlAdmin`update membros set pin_hash = extensions.crypt(${PIN_GERENCIAL}, extensions.gen_salt('bf', 4))
    where motel_id = ${motel.id} and usuario_id in ${sqlAdmin([dono.id, gerente.id])}`

  const [std] = await sqlAdmin`insert into categorias (motel_id, nome, ordem) values (${motel.id}, 'Standard', 1) returning id`
  const [lux] = await sqlAdmin`insert into categorias (motel_id, nome, ordem) values (${motel.id}, 'Luxo', 2) returning id`
  const categorias = { std: std!.id as string, lux: lux!.id as string }

  const suite = async (nome: string, categoriaId: string, ordem: number) =>
    (
      await sqlAdmin`insert into suites (motel_id, categoria_id, nome, ordem)
        values (${motel.id}, ${categoriaId}, ${nome}, ${ordem}) returning id`
    )[0]!.id as string
  const suites = {
    S1: await suite('S1', categorias.std, 1),
    S2: await suite('S2', categorias.std, 2),
    L1: await suite('L1', categorias.lux, 3),
  }

  const produto = async (nome: string, preco: number) =>
    (
      await sqlAdmin`insert into produtos (motel_id, nome, preco_centavos)
        values (${motel.id}, ${nome}, ${preco}) returning id`
    )[0]!.id as string
  const produtos = { agua: await produto('Água', 500), cerveja: await produto('Cerveja', 1200) }

  const motivos = {} as Record<TipoMotivo, string>
  for (const tipo of TIPOS_MOTIVO) {
    motivos[tipo] = (
      await sqlAdmin`insert into motivos (motel_id, tipo, descricao)
        values (${motel.id}, ${tipo}, ${`Motivo de ${tipo}`}) returning id`
    )[0]!.id as string
  }

  const tabelaId = randomUUID()
  await sqlAdmin`insert into tabelas_preco (id, motel_id, versao, status, conteudo, publicada_em, publicada_por)
    values (${tabelaId}, ${motel.id}, 1, 'publicada', ${sqlAdmin.json(conteudoPublicado(categorias))}, ${new Date().toISOString()}, ${dono.id})`

  return { motel, dono, gerente, recepcao, recepcao2, camareira, categorias, suites, produtos, motivos, tabelaId }
}

// ---- Apoio dos testes de banco (insercao direta via sqlAdmin; nunca usar em teste de API) ----

export const ENTRADA_PADRAO = '2026-12-01T17:00:00.000Z'

export async function inserirTurno(c: Cenario, operadorId: string, fundoCentavos = 0): Promise<string> {
  const [t] = await sqlAdmin`insert into turnos (motel_id, operador_id, fundo_troco_centavos, aberto_em)
    values (${c.motel.id}, ${operadorId}, ${fundoCentavos}, ${ENTRADA_PADRAO}) returning id`
  return t!.id as string
}

// `campos` sobrescreve colunas de `estadias` (nomes snake_case). Sem `turno_entrada_id`, usa o turno aberto da recepcao
// (criando-o se nao existir).
export async function inserirEstadia(
  c: Cenario,
  suiteId: string,
  campos: Record<string, unknown> = {},
): Promise<string> {
  const [suite] = await sqlAdmin`select categoria_id from suites where id = ${suiteId}`
  let turnoId = campos.turno_entrada_id as string | undefined
  if (!turnoId) {
    const [aberto] = await sqlAdmin`select id from turnos
      where motel_id = ${c.motel.id} and operador_id = ${c.recepcao.id} and status = 'aberto'`
    turnoId = (aberto?.id as string | undefined) ?? (await inserirTurno(c, c.recepcao.id))
  }
  const linha = {
    motel_id: c.motel.id,
    suite_id: suiteId,
    categoria_id: suite!.categoria_id,
    tabela_preco_id: c.tabelaId,
    turno_entrada_id: turnoId,
    entrada_em: ENTRADA_PADRAO,
    aberta_por: c.recepcao.id,
    ...campos,
  }
  const [e] = await sqlAdmin`insert into estadias ${sqlAdmin(linha as unknown as Record<string, never>)} returning id`
  return e!.id as string
}

export async function inserirPagamento(
  c: Cenario,
  estadiaId: string,
  turnoId: string,
  forma: 'dinheiro' | 'pix' | 'debito' | 'credito',
  valorCentavos: number,
  recebidoCentavos: number,
): Promise<string> {
  const [p] = await sqlAdmin`insert into pagamentos
      (motel_id, estadia_id, turno_id, forma, valor_centavos, recebido_centavos, recebido_por, recebido_em)
    values (${c.motel.id}, ${estadiaId}, ${turnoId}, ${forma}, ${valorCentavos}, ${recebidoCentavos},
      ${c.recepcao.id}, ${ENTRADA_PADRAO})
    returning id`
  return p!.id as string
}
