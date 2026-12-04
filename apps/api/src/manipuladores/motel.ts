import { ErroNegocio, type DadosMotelConfigurar } from '@gestor/contratos'
import type { Manipulador } from './contexto.js'

const COLUNAS = {
  nome: 'nome',
  fuso: 'fuso',
  modoCobranca: 'modo_cobranca',
  congelamentoMin: 'congelamento_min',
  exigirMaioridade: 'exigir_maioridade',
  fechamentoCego: 'fechamento_cego',
} as const satisfies Record<keyof DadosMotelConfigurar, string>

type Campo = keyof typeof COLUNAS

export const configurarMotel: Manipulador<DadosMotelConfigurar> = async (ctx, dados) => {
  const campos = (Object.keys(dados) as Campo[]).filter((c) => dados[c] !== undefined)

  const [atual] = await ctx.tx`select * from moteis where id = ${ctx.motelId} for update`
  if (!atual) throw new ErroNegocio('NAO_ENCONTRADO')

  const anterior: Record<string, unknown> = {}
  const novo: Record<string, unknown> = {}
  const linha: Record<string, unknown> = {}
  for (const c of campos) {
    anterior[c] = atual[COLUNAS[c]]
    novo[c] = dados[c]
    linha[COLUNAS[c]] = dados[c]
  }

  await ctx.tx`update moteis set ${ctx.tx(linha, Object.keys(linha))} where id = ${ctx.motelId}`
  await ctx.registrarEvento({
    tipo: 'motel.configurado',
    entidadeTipo: 'motel',
    entidadeId: ctx.motelId,
    payload: { anterior, novo },
  })
  return { motelId: ctx.motelId }
}
