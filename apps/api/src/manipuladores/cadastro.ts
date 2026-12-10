import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import type { Sql } from '../banco.js'
import type { Contexto, Manipulador } from './contexto.js'

type Linha = Record<string, unknown>

interface Cadastro<D extends { id?: string | undefined }> {
  tabela: 'categorias' | 'suites' | 'produtos' | 'motivos'
  evento: string
  entidadeTipo: string
  /** Campo de `dados` -> coluna. `id` fica de fora. */
  colunas: { [K in Exclude<keyof D, 'id'>]-?: string }
  /** Colunas que identificam a linha dentro do motel (unique do banco); repetir -> NOME_DUPLICADO. */
  chaveNatural: string[]
  /** Regras proprias: roda com a linha atual (null ao criar) antes de gravar. */
  validar?: (ctx: Contexto, dados: D, atual: Linha | null) => Promise<void>
  /** Colunas extras so no insert (ex.: instantes que o banco preencheria com now()). */
  extraInsert?: (ctx: Contexto) => Linha
}

// atalho: o NOME_DUPLICADO e checado antes de gravar; dois comandos simultaneos com o mesmo nome fazem o
// unique do banco recusar um deles como ERRO_INTERNO (500). Mapear a violacao se isso incomodar na pratica.
async function nomeEmUso(
  tx: Sql,
  tabela: string,
  motelId: string,
  chave: Record<string, unknown>,
  ignorarId: string | undefined,
): Promise<boolean> {
  const condicoes = Object.entries(chave).map(([col, v]) => tx`${tx(col)} = ${v as never}`)
  const juntas = condicoes.reduce((a, b) => tx`${a} and ${b}`)
  const achadas = await tx`select id from ${tx(tabela)} where motel_id = ${motelId} and ${juntas}
    and id is distinct from ${ignorarId ?? null}`
  return achadas.length > 0
}

function criarSalvar<D extends { id?: string | undefined }>(cfg: Cadastro<D>): Manipulador<D> {
  const campos = Object.keys(cfg.colunas) as Exclude<keyof D, 'id'>[]
  return async (ctx, dados) => {
    const { tx } = ctx
    let atual: Linha | null = null
    if (dados.id !== undefined) {
      const [l] = await tx`select * from ${tx(cfg.tabela)} where id = ${dados.id} and motel_id = ${ctx.motelId} for update`
      if (!l) throw new ErroNegocio('NAO_ENCONTRADO')
      atual = l
    }

    const chave: Record<string, unknown> = {}
    for (const col of cfg.chaveNatural) {
      const campo = campos.find((c) => cfg.colunas[c] === col)!
      chave[col] = dados[campo]
    }
    if (await nomeEmUso(tx, cfg.tabela, ctx.motelId, chave, dados.id)) throw new ErroNegocio('NOME_DUPLICADO')

    await cfg.validar?.(ctx, dados, atual)

    const novo: Record<string, unknown> = {}
    const linha: Linha = {}
    for (const c of campos) {
      novo[c as string] = dados[c]
      linha[cfg.colunas[c]] = dados[c]
    }

    let id: string
    const payload: Record<string, unknown> = { novo }
    if (atual) {
      id = atual.id as string
      const anterior: Record<string, unknown> = {}
      for (const c of campos) anterior[c as string] = atual[cfg.colunas[c]]
      payload.anterior = anterior
      await tx`update ${tx(cfg.tabela)} set ${tx(linha, Object.keys(linha))} where id = ${id} and motel_id = ${ctx.motelId}`
    } else {
      const nova = { motel_id: ctx.motelId, ...linha, ...cfg.extraInsert?.(ctx) }
      const [criada] = await tx`insert into ${tx(cfg.tabela)} ${tx(nova, Object.keys(nova))} returning id`
      id = criada!.id as string
    }

    await ctx.registrarEvento({
      tipo: cfg.evento,
      entidadeTipo: cfg.entidadeTipo,
      entidadeId: id,
      ...(cfg.tabela === 'suites' ? { suiteId: id } : {}),
      payload,
    })
    return { id }
  }
}

export const salvarCategoria = criarSalvar<DadosDe<'categoria.salvar'>>({
  tabela: 'categorias',
  evento: 'categoria.salva',
  entidadeTipo: 'categoria',
  colunas: { nome: 'nome', ordem: 'ordem', ativa: 'ativa' },
  chaveNatural: ['nome'],
  extraInsert: (ctx) => ({ criado_em: ctx.agora }),
})

export const salvarSuite = criarSalvar<DadosDe<'suite.salvar'>>({
  tabela: 'suites',
  evento: 'suite.salva',
  entidadeTipo: 'suite',
  colunas: { nome: 'nome', categoriaId: 'categoria_id', ordem: 'ordem', ativa: 'ativa' },
  chaveNatural: ['nome'],
  // status nasce 'livre' (default do banco); status_desde/criado_em vem de ctx.agora. Alterar nunca mexe em status.
  extraInsert: (ctx) => ({ status_desde: ctx.agora, criado_em: ctx.agora }),
  validar: async (ctx, dados, atual) => {
    const [cat] = await ctx.tx`select id from categorias where id = ${dados.categoriaId} and motel_id = ${ctx.motelId}`
    if (!cat) throw new ErroNegocio('NAO_ENCONTRADO')
    // A suite ja esta travada (for update) quando ha `atual`; checar depois da trava enxerga check-in concorrente.
    if (atual && !dados.ativa) {
      const [aberta] = await ctx.tx`select id from estadias where suite_id = ${atual.id as string} and status = 'aberta'`
      if (aberta) throw new ErroNegocio('SUITE_OCUPADA')
    }
  },
})

export const salvarProduto = criarSalvar<DadosDe<'produto.salvar'>>({
  tabela: 'produtos',
  evento: 'produto.salvo',
  entidadeTipo: 'produto',
  colunas: { nome: 'nome', grupo: 'grupo', precoCentavos: 'preco_centavos', tipoFiscal: 'tipo_fiscal', ativo: 'ativo' },
  chaveNatural: ['nome'],
  extraInsert: (ctx) => ({ criado_em: ctx.agora }),
})

export const salvarMotivo = criarSalvar<DadosDe<'motivo.salvar'>>({
  tabela: 'motivos',
  evento: 'motivo.salvo',
  entidadeTipo: 'motivo',
  colunas: { tipo: 'tipo', descricao: 'descricao', ativo: 'ativo' },
  chaveNatural: ['tipo', 'descricao'],
  extraInsert: (ctx) => ({ criado_em: ctx.agora }),
})
