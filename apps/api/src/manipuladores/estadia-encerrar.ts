import { ErroNegocio, type DadosDe } from '@gestor/contratos'
import type { Manipulador } from './contexto.js'
import { calcularContaDaEstadia } from './conta-estadia.js'
import { travarEstadiaAberta } from './estadia-comum.js'
import { mudarStatusSuite } from './suite-status.js'
import { turnoAbertoDoAtor } from './turno.js'

// 04-comandos-e-api.md §5 estadia.encerrar. Ordem de travas: estadia -> suite -> turno.
// Qualquer erro lanca antes de gravar e o pipeline desfaz a transacao: nada fica gravado.
export const encerrarEstadia: Manipulador<DadosDe<'estadia.encerrar'>> = async (ctx, dados) => {
  const { tx } = ctx
  const e = await travarEstadiaAberta(ctx, dados.estadiaId)
  await mudarStatusSuite(ctx, e.suite_id, ['ocupada', 'conta_solicitada'], 'suja')
  const turno = await turnoAbertoDoAtor(ctx)

  const { calculo, totais } = await calcularContaDaEstadia(ctx, e)
  // totalEsperadoCentavos so compara: o valor que vale e sempre o do servidor
  if (dados.totalEsperadoCentavos !== totais.totalCentavos)
    throw new ErroNegocio('TOTAL_DIVERGENTE', { totalCentavos: totais.totalCentavos })
  const somaPagamentos = dados.pagamentos.reduce((s, p) => s + p.valorCentavos, 0)
  if (somaPagamentos !== totais.totalCentavos) throw new ErroNegocio('PAGAMENTO_DIVERGENTE')

  const instante = ctx.agora.toISOString()
  for (const p of dados.pagamentos)
    await tx`insert into pagamentos (id, motel_id, estadia_id, turno_id, forma, valor_centavos, recebido_centavos, recebido_por, recebido_em, criado_em)
      values (${p.id}, ${ctx.motelId}, ${e.id}, ${turno.id}, ${p.forma}, ${p.valorCentavos}, ${p.recebidoCentavos}, ${ctx.usuarioId}, ${instante}, ${instante})`
  await tx`update estadias set status = 'encerrada', saida_em = ${instante}, encerrada_por = ${ctx.usuarioId},
      calculo = ${tx.json(JSON.parse(JSON.stringify(calculo)))},
      total_hospedagem_centavos = ${totais.totalHospedagemCentavos}, total_consumo_centavos = ${totais.totalConsumoCentavos},
      total_ajustes_centavos = ${totais.totalAjustesCentavos}, total_centavos = ${totais.totalCentavos}
    where id = ${e.id}`

  const trocoCentavos = dados.pagamentos.reduce((s, p) => s + (p.forma === 'dinheiro' ? p.recebidoCentavos - p.valorCentavos : 0), 0)
  await ctx.registrarEvento({
    tipo: 'estadia.encerrada',
    entidadeTipo: 'estadia',
    entidadeId: e.id,
    suiteId: e.suite_id,
    payload: { totalCentavos: totais.totalCentavos, trocoCentavos, turnoId: turno.id, pagamentos: dados.pagamentos.length },
  })
  return { estadiaId: e.id, totalCentavos: totais.totalCentavos, calculo, trocoCentavos }
}
