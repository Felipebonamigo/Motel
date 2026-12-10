import { montarTabela, somarConta, type ConteudoTabela, type TotaisConta } from '@gestor/contratos'
import { calcularConta, ErroTarifa, type ResultadoCalculo } from '@gestor/motor-tarifas'
import { mensagemDeErro } from '../comandos/mensagens.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import { useAjustes, useConsumos, useMotel, useTabelaDaEstadia } from './consultas.js'
import { useAgora } from './relogio.js'
import type { Estadia } from './tipos.js'

export type Previa = { calculo: ResultadoCalculo; totais: TotaisConta }
export type PreviaOuErro = Previa | { erro: string }

interface EntradaPrevia {
  conteudo: ConteudoTabela
  motel: { fuso: string; congelamentoMin: number }
  estadia: Pick<Estadia, 'categoriaId' | 'linhaId' | 'entradaEm' | 'contaSolicitadaEm' | 'pessoas'>
  agora: Date
  consumos: ReadonlyArray<{ totalCentavos: number; estornadoEm: string | null }>
  ajustes: ReadonlyArray<{ tipo: 'desconto' | 'acrescimo'; valorCentavos: number }>
}

/** Hospedagem pelo motor (tabela da estadia) + `somarConta` dos contratos: a mesma soma do servidor. */
export function calcularPrevia({ conteudo, motel, estadia, agora, consumos, ajustes }: EntradaPrevia): PreviaOuErro {
  // `agora` so renova a cada tick (15 s): uma estadia aberta depois do ultimo tick teria entrada > agora.
  const entradaMs = Date.parse(estadia.entradaEm)
  const instante = agora.getTime() < entradaMs ? estadia.entradaEm : agora.toISOString()
  try {
    const calculo = calcularConta({
      tabela: montarTabela(conteudo, motel),
      categoriaId: estadia.categoriaId,
      linhaId: estadia.linhaId,
      entrada: estadia.entradaEm,
      agora: instante,
      contaSolicitadaEm: estadia.contaSolicitadaEm,
      pessoas: estadia.pessoas,
    })
    const totais = somarConta({
      hospedagemCentavos: calculo.totalCentavos,
      consumosCentavos: consumos.filter((c) => c.estornadoEm === null).map((c) => c.totalCentavos),
      ajustes: ajustes.map((a) => ({ tipo: a.tipo, valorCentavos: a.valorCentavos })),
    })
    return { calculo, totais }
  } catch (e) {
    if (e instanceof ErroTarifa) return { erro: mensagemDeErro(e.codigo) }
    return { erro: 'Não foi possível calcular a conta.' }
  }
}

/**
 * Prévia da conta de uma estadia aberta. `null` enquanto carrega e para a camareira (ela não vê dinheiro:
 * nem consulta consumos nem ajustes). `agoraExterno` deixa o mapa usar um único "agora" em todos os cartões.
 */
export function usePrevia(estadia: Estadia, agoraExterno?: Date): PreviaOuErro | null {
  const proprio = useAgora()
  const agora = agoraExterno ?? proprio
  const veDinheiro = useSessao().papel !== 'camareira'
  const motel = useMotel()
  const tabela = useTabelaDaEstadia(veDinheiro ? estadia.tabelaPrecoId : null)
  const consumos = useConsumos(veDinheiro ? estadia.id : null)
  const ajustes = useAjustes(veDinheiro ? estadia.id : null)

  if (!veDinheiro) return null
  if (tabela.isError || consumos.isError || ajustes.isError || motel.isError) {
    return { erro: 'Não foi possível ler os dados da conta.' }
  }
  const conteudo = tabela.data?.[0]?.conteudo
  if (!conteudo || !motel.data || !consumos.data || !ajustes.data) return null
  return calcularPrevia({
    conteudo,
    motel: motel.data,
    estadia,
    agora,
    consumos: consumos.data,
    ajustes: ajustes.data,
  })
}
