import { ErroNegocio, montarTabela, type ConteudoTabela, type DadosDe } from '@gestor/contratos'
import { validarTabela, type TabelaPrecos } from '@gestor/motor-tarifas'
import type { Sql } from '../banco.js'
import type { Manipulador } from './contexto.js'

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Le uma versao da tabela de precos e monta a entrada do motor (conteudo + fuso/congelamento do motel). */
export async function carregarTabela(
  tx: Sql,
  tabelaPrecoId: string,
  motel: { id: string; fuso: string; congelamentoMin: number },
): Promise<TabelaPrecos> {
  const [l] =
    await tx`select conteudo from tabelas_preco where id = ${tabelaPrecoId} and motel_id = ${motel.id}`
  if (!l) throw new ErroNegocio('NAO_ENCONTRADO')
  return montarTabela(l.conteudo as ConteudoTabela, motel)
}

// Versao nova = maior + 1, sob a trava da linha do motel (serializa criacao de rascunhos e publicacoes do mesmo motel).
export const salvarRascunho: Manipulador<DadosDe<'tabela.salvar_rascunho'>> = async (
  ctx,
  dados,
) => {
  const { tx } = ctx
  await tx`select id from moteis where id = ${ctx.motelId} for update`

  let id: string
  let versao: number
  if (dados.id !== undefined) {
    const [atual] = await tx`select id, versao, status from tabelas_preco
      where id = ${dados.id} and motel_id = ${ctx.motelId} for update`
    if (!atual) throw new ErroNegocio('NAO_ENCONTRADO')
    if (atual.status !== 'rascunho') throw new ErroNegocio('TABELA_NAO_EDITAVEL')
    await tx`update tabelas_preco set conteudo = ${tx.json(dados.conteudo)} where id = ${dados.id}`
    id = dados.id
    versao = atual.versao as number
  } else {
    const [m] =
      await tx`select coalesce(max(versao), 0) + 1 as versao from tabelas_preco where motel_id = ${ctx.motelId}`
    versao = m!.versao as number
    const [nova] =
      await tx`insert into tabelas_preco (motel_id, versao, status, conteudo, criado_em)
      values (${ctx.motelId}, ${versao}, 'rascunho', ${tx.json(dados.conteudo)}, ${ctx.agora}) returning id`
    id = nova!.id as string
  }

  await ctx.registrarEvento({
    tipo: 'tabela.rascunho_salvo',
    entidadeTipo: 'tabela_preco',
    entidadeId: id,
    payload: { versao },
  })
  return { id, versao }
}

export const publicarTabela: Manipulador<DadosDe<'tabela.publicar'>> = async (ctx, dados) => {
  const { tx } = ctx
  const [motel] =
    await tx`select fuso, congelamento_min from moteis where id = ${ctx.motelId} for update`
  const [alvo] = await tx`select id, versao, status, conteudo from tabelas_preco
    where id = ${dados.id} and motel_id = ${ctx.motelId} for update`
  if (!alvo) throw new ErroNegocio('NAO_ENCONTRADO')
  if (alvo.status !== 'rascunho') throw new ErroNegocio('TABELA_NAO_EDITAVEL')

  const conteudo = alvo.conteudo as ConteudoTabela
  const tabela = montarTabela(conteudo, {
    fuso: motel!.fuso as string,
    congelamentoMin: motel!.congelamento_min as number,
  })
  const problemas: Array<{
    codigo: string
    severidade: string
    caminho: string
    mensagem: string
  }> = validarTabela(tabela)

  // toda categoria usada precisa ser categoria ATIVA do motel
  const ids = [
    ...new Set([
      ...conteudo.categorias.map((c) => c.id),
      ...conteudo.linhas.map((l) => l.categoriaId),
    ]),
  ]
  // id que nao e uuid nao existe no banco; consultar com ele daria 22P02 (500)
  const candidatos = ids.filter((i) => REGEX_UUID.test(i))
  const ativas = new Set<string>(
    candidatos.length === 0
      ? []
      : (
          await tx`select id from categorias where motel_id = ${ctx.motelId} and ativa and id in ${tx(candidatos)}`
        ).map((l) => l.id as string),
  )
  conteudo.categorias.forEach((c, i) => {
    if (!ativas.has(c.id))
      problemas.push({
        codigo: 'CATEGORIA_INEXISTENTE_OU_INATIVA',
        severidade: 'erro',
        caminho: `categorias[${i}].id`,
        mensagem: 'a categoria nao existe ou esta inativa neste motel',
      })
  })
  conteudo.linhas.forEach((l, i) => {
    if (!ativas.has(l.categoriaId))
      problemas.push({
        codigo: 'CATEGORIA_INEXISTENTE_OU_INATIVA',
        severidade: 'erro',
        caminho: `linhas[${i}].categoriaId`,
        mensagem: 'a categoria nao existe ou esta inativa neste motel',
      })
  })
  if (problemas.some((p) => p.severidade === 'erro'))
    throw new ErroNegocio('TABELA_INVALIDA', { problemas })

  // O indice unico parcial exige que a antiga saia de 'publicada' antes de a nova entrar.
  await tx`update tabelas_preco set status = 'arquivada' where motel_id = ${ctx.motelId} and status = 'publicada'`
  await tx`update tabelas_preco set status = 'publicada', publicada_em = ${ctx.agora}, publicada_por = ${ctx.usuarioId}
    where id = ${dados.id}`

  await ctx.registrarEvento({
    tipo: 'tabela.publicada',
    entidadeTipo: 'tabela_preco',
    entidadeId: dados.id,
    payload: { versao: alvo.versao, avisos: problemas.length },
  })
  return { id: dados.id, versao: alvo.versao as number }
}
