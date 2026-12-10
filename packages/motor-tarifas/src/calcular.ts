// calcularConta: algoritmo de docs/especificacao/03-motor-de-tarifas.md §4, passos na ordem.
import { meiaParaCima } from './arredondar.js'
import { janelaContem } from './janela.js'
import { minutoLocal } from './tempo.js'
import {
  ErroTarifa,
  type EntradaCalculo,
  type ItemConta,
  type LinhaTarifa,
  type ResultadoCalculo,
  type TabelaPrecos,
} from './tipos.js'

const MS_MINUTO = 60_000

/** Passo 1: fim = agora, salvo conta solicitada dentro do congelamento. */
function instanteFinal(e: EntradaCalculo): number {
  const agora = Date.parse(e.agora)
  if (e.contaSolicitadaEm) {
    const solicitada = Date.parse(e.contaSolicitadaEm)
    if (agora <= solicitada + e.tabela.congelamentoMin * MS_MINUTO) return solicitada
  }
  return agora
}

/** Passo 4: minuto da semana e do dia da entrada, no fuso da tabela, com data especial. */
function localDaEntrada(tabela: TabelaPrecos, entradaMs: number): { minutoDaSemana: number; minutoDoDia: number } {
  const { diaSemana, minutoDoDia } = minutoLocal(entradaMs, tabela.fuso)
  const especial = tabela.datasEspeciais.find(
    (d) => Date.parse(d.inicio) <= entradaMs && entradaMs < Date.parse(d.fim),
  )
  const dia = especial ? especial.tratarComoDiaSemana : diaSemana
  return { minutoDaSemana: dia * 1440 + minutoDoDia, minutoDoDia }
}

/** Passo 5: linha contratada ou escolha automatica. */
function escolherLinha(e: EntradaCalculo, minutoDaSemana: number): LinhaTarifa {
  const abre = (l: LinhaTarifa) => l.janelasEntrada.some((j) => janelaContem(j, minutoDaSemana))
  if (e.linhaId) {
    const l = e.tabela.linhas.find((x) => x.id === e.linhaId)
    if (!l || l.categoriaId !== e.categoriaId || !abre(l)) throw new ErroTarifa('LINHA_INDISPONIVEL')
    return l
  }
  const candidatas = e.tabela.linhas.filter((l) => l.categoriaId === e.categoriaId && l.baseAutomatica && abre(l))
  if (candidatas.length === 0) throw new ErroTarifa('SEM_TARIFA')
  if (candidatas.length > 1) throw new ErroTarifa('TARIFA_AMBIGUA')
  return candidatas[0]!
}

/** Passo 7.2: minutos incluidos no preco da linha. */
function minutosIncluidos(linha: LinhaTarifa, minutoDoDiaDaEntrada: number): number {
  if (linha.termino.tipo === 'duracao') return linha.termino.minutos
  const d = (linha.termino.minutoDoDia - minutoDoDiaDaEntrada + 1440) % 1440
  return d === 0 ? 1440 : d
}

interface CalculoLinha {
  linha: LinhaTarifa
  incluido: number
  itens: ItemConta[]
  soma: number
}

/** Passos 7.2 a 7.5 de uma linha. */
function calcularLinha(linha: LinhaTarifa, decorrido: number, minutoDoDiaDaEntrada: number): CalculoLinha {
  const incluido = minutosIncluidos(linha, minutoDoDiaDaEntrada)
  const excedenteMin = decorrido - incluido
  const fracoes = excedenteMin <= linha.toleranciaMin ? 0 : Math.ceil(excedenteMin / linha.fracaoMin)
  const valorFracao =
    linha.excedente.tipo === 'fixo'
      ? linha.excedente.valorCentavos
      : meiaParaCima(linha.precoCentavos * linha.excedente.percentual, 100)
  const itens: ItemConta[] = [{ tipo: 'base', linhaTarifaId: linha.id, quantidade: 1, valorCentavos: linha.precoCentavos }]
  if (fracoes > 0) {
    itens.push({ tipo: 'excedente', linhaTarifaId: linha.id, quantidade: fracoes, valorCentavos: fracoes * valorFracao })
  }
  return { linha, incluido, itens, soma: itens.reduce((s, i) => s + i.valorCentavos, 0) }
}

export function calcularConta(e: EntradaCalculo): ResultadoCalculo {
  const fim = instanteFinal(e)
  const entradaMs = Date.parse(e.entrada)
  if (fim < entradaMs) throw new ErroTarifa('INTERVALO_INVALIDO')
  if (!e.tabela.categorias.some((c) => c.id === e.categoriaId)) throw new ErroTarifa('CATEGORIA_DESCONHECIDA')

  const { minutoDaSemana, minutoDoDia } = localDaEntrada(e.tabela, entradaMs)
  const inicial = escolherLinha(e, minutoDaSemana)

  const entradaMin = Math.floor(entradaMs / MS_MINUTO)
  const decorrido = Math.floor(fim / MS_MINUTO) - entradaMin

  const final = calcularLinha(inicial, decorrido, minutoDoDia)
  const itens = final.itens
  return {
    linhaInicialId: inicial.id,
    linhaFinalId: final.linha.id,
    regra: 'normal',
    itens,
    totalCentavos: itens.reduce((s, i) => s + i.valorCentavos, 0),
    fimPrevisto: new Date((entradaMin + final.incluido) * MS_MINUTO).toISOString(),
    minutosDecorridos: decorrido,
  }
}
