import { montarTabela, type ConteudoTabela } from '@gestor/contratos'
import { calcularConta, ErroTarifa, type ItemConta } from '@gestor/motor-tarifas'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { instanteLocal } from './datas.js'
import { lerInteiro } from './validacao.js'
import { rotulosDasLinhas } from './rotulo.js'

export interface FormularioSimulador {
  categoriaId: string
  /** null = modo automático. */
  linhaId: string | null
  /** `YYYY-MM-DDTHH:MM` na hora do motel. */
  entrada: string
  saida: string
  pessoas: string
}

export type ResultadoSimulador =
  { ok: true; itens: string[]; totalCentavos: number } | { ok: false; mensagem: string }

function textoDoItem(item: ItemConta, rotulo: string): string {
  const total = formatarCentavos(item.valorCentavos)
  if (item.tipo === 'base') return `${rotulo} ${total}`
  const nome = item.tipo === 'excedente' ? 'Excedente' : 'Pessoa extra'
  if (item.quantidade === 1 && item.tipo === 'pessoa_extra') return `${nome} ${total}`
  // divisão inteira em centavos; se não fechar (arredondamento do percentual), mostra só o total
  if (item.valorCentavos % item.quantidade !== 0) return `${nome} (${item.quantidade}) ${total}`
  const unitario = formatarCentavos(item.valorCentavos / item.quantidade)
  return item.quantidade === 1
    ? `${nome} 1 × ${unitario}`
    : `${nome} ${item.quantidade} × ${unitario} = ${total}`
}

/** `calcularConta` no rascunho: a saída entra como "agora". Erro do motor vira mensagem, nunca exceção. */
export function simular(
  conteudo: ConteudoTabela,
  motel: { fuso: string; congelamentoMin: number },
  f: FormularioSimulador,
): ResultadoSimulador {
  const entrada = instanteLocal(f.entrada, motel.fuso)
  const saida = instanteLocal(f.saida, motel.fuso)
  const pessoas = lerInteiro(f.pessoas, 99)
  if (!entrada || !saida) return { ok: false, mensagem: 'Preencha a entrada e a saída.' }
  if (pessoas === null || pessoas < 1)
    return { ok: false, mensagem: 'Informe quantas pessoas (de 1 a 99).' }
  try {
    const r = calcularConta({
      tabela: montarTabela(conteudo, motel),
      categoriaId: f.categoriaId,
      linhaId: f.linhaId,
      entrada,
      agora: saida,
      pessoas,
    })
    const rotulos = rotulosDasLinhas(conteudo.linhas, conteudo.categorias)
    return {
      ok: true,
      itens: r.itens.map((i) => textoDoItem(i, rotulos.get(i.linhaTarifaId) ?? 'Hospedagem')),
      totalCentavos: r.totalCentavos,
    }
  } catch (e) {
    if (e instanceof ErroTarifa) return { ok: false, mensagem: mensagemDeErro(e.codigo) }
    return { ok: false, mensagem: 'Não foi possível calcular com esta tabela.' }
  }
}
