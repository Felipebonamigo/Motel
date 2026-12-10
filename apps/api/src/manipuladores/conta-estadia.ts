import { somarConta, type TotaisConta } from '@gestor/contratos'
import { calcularConta, type ResultadoCalculo } from '@gestor/motor-tarifas'
import type { Contexto } from './contexto.js'
import type { EstadiaLinha } from './estadia-comum.js'
import { carregarTabela } from './tabela.js'

/**
 * Unica composicao de conta da API (04-comandos-e-api.md §5, encerrar passo 3-4): hospedagem pelo motor com a
 * tabela DA ESTADIA e `agora = ctx.agora`, consumos nao estornados e ajustes. `estadia.encerrar` reutiliza.
 */
export async function calcularContaDaEstadia(
  ctx: Contexto,
  estadia: EstadiaLinha,
): Promise<{ calculo: ResultadoCalculo; totais: TotaisConta }> {
  const { tx } = ctx
  const [motel] = await tx`select fuso, congelamento_min from moteis where id = ${ctx.motelId}`
  const tabela = await carregarTabela(tx, estadia.tabela_preco_id, {
    id: ctx.motelId,
    fuso: motel!.fuso as string,
    congelamentoMin: motel!.congelamento_min as number,
  })
  const calculo = calcularConta({
    tabela,
    categoriaId: estadia.categoria_id,
    linhaId: estadia.linha_id,
    entrada: estadia.entrada_em.toISOString(),
    agora: ctx.agora.toISOString(),
    contaSolicitadaEm: estadia.conta_solicitada_em?.toISOString() ?? null,
    pessoas: estadia.pessoas,
  })
  const consumos = await tx`select total_centavos from consumos where estadia_id = ${estadia.id} and estornado_em is null`
  const ajustes = await tx`select tipo, valor_centavos from ajustes where estadia_id = ${estadia.id}`
  const totais = somarConta({
    hospedagemCentavos: calculo.totalCentavos,
    consumosCentavos: consumos.map((l) => l.total_centavos as number),
    ajustes: ajustes.map((a) => ({ tipo: a.tipo as 'desconto' | 'acrescimo', valorCentavos: a.valor_centavos as number })),
  })
  return { calculo, totais }
}
