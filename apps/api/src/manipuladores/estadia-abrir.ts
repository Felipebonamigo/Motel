import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import { calcularConta } from '@gestor/motor-tarifas'
import type { Manipulador } from './contexto.js'
import { mudarStatusSuite } from './suite-status.js'
import { carregarTabela } from './tabela.js'
import { turnoAbertoDoAtor } from './turno.js'

// Ordem de travas: estadia (nova, sem trava) -> suite -> turno.
// A ordem de validacao (maioridade -> modo -> tabela -> suite -> turno) difere da lista do §5 de proposito:
// a suite e travada antes do turno por causa da ordem de travas. So muda qual codigo sai quando ha 2+ erros.
export const abrirEstadia: Manipulador<DadosDe<'estadia.abrir'>> = async (ctx, dados) => {
  const { tx } = ctx
  const [motel] = await tx`select fuso, congelamento_min, modo_cobranca, exigir_maioridade
    from moteis where id = ${ctx.motelId}`
  if (motel!.exigir_maioridade && !dados.maioridadeConferida) throw new ErroNegocio('MAIORIDADE_NAO_CONFERIDA')

  const linhaId = dados.linhaId ?? null
  const modo = motel!.modo_cobranca as 'contratado' | 'automatico' | 'ambos'
  if (linhaId !== null ? modo === 'automatico' : modo === 'contratado') throw new ErroNegocio('MODO_COBRANCA_INVALIDO')

  const [publicada] = await tx`select id from tabelas_preco where motel_id = ${ctx.motelId} and status = 'publicada'`
  if (!publicada) throw new ErroNegocio('SEM_TABELA_PUBLICADA')

  await mudarStatusSuite(ctx, dados.suiteId, ['livre'], 'ocupada')
  const turno = await turnoAbertoDoAtor(ctx)

  const [suite] = await tx`select categoria_id from suites where id = ${dados.suiteId}`
  const categoriaId = suite!.categoria_id as string
  const tabela = await carregarTabela(tx, publicada.id as string, {
    id: ctx.motelId,
    fuso: motel!.fuso as string,
    congelamentoMin: motel!.congelamento_min as number,
  })
  const entrada = ctx.agora.toISOString()
  // ErroTarifa (ex.: LINHA_INDISPONIVEL) vira 409 no pipeline; tudo esta na mesma transacao, entao nada fica gravado
  const calculo = calcularConta({ tabela, categoriaId, linhaId, entrada, agora: entrada, pessoas: dados.pessoas })

  await tx`insert into estadias (id, motel_id, suite_id, categoria_id, tabela_preco_id, linha_id, turno_entrada_id,
      entrada_em, pessoas, tipo_chegada, maioridade_conferida, aberta_por, criado_em)
    values (${dados.id}, ${ctx.motelId}, ${dados.suiteId}, ${categoriaId}, ${publicada.id as string}, ${linhaId},
      ${turno.id}, ${entrada}, ${dados.pessoas}, ${dados.tipoChegada}, ${dados.maioridadeConferida},
      ${ctx.usuarioId}, ${entrada})`
  await ctx.registrarEvento({
    tipo: 'estadia.aberta',
    entidadeTipo: 'estadia',
    entidadeId: dados.id,
    suiteId: dados.suiteId,
    payload: { linhaId, pessoas: dados.pessoas, tipoChegada: dados.tipoChegada },
  })
  return { estadiaId: dados.id, entradaEm: entrada, fimPrevisto: calculo.fimPrevisto, linhaInicialId: calculo.linhaInicialId }
}
