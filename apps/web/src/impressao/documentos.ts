import { formatarCentavos } from '../formato/dinheiro.js'
import { formatarDataHora } from '../formato/tempo.js'
import type { LinhaDaConta } from '../telas/mapa/linhas-da-conta.js'
import type { DocumentoImpressao, LinhaImpressao } from './tipos.js'

// Funções puras: o instante vem por argumento (de `agoraSincronizado()` na tela) e o dinheiro já vem calculado
// (motor + `somarConta` ou resposta do servidor). Aqui só se formata. Nenhum dado de hóspede entra.

type Forma = 'dinheiro' | 'pix' | 'debito' | 'credito'
type PorForma = Record<Forma, number>
interface MotelDoDocumento {
  nome: string
  fuso: string
}

const ROTULO: Record<Forma, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Débito',
  credito: 'Crédito',
}
const ORDEM: readonly Forma[] = ['dinheiro', 'pix', 'debito', 'credito']
const NAO_FISCAL: LinhaImpressao = {
  tipo: 'texto',
  texto: 'Não é documento fiscal',
  alinhamento: 'centro',
}

function cabecalho(
  motel: MotelDoDocumento,
  titulo: string,
  agora: Date,
  suiteNome?: string,
): LinhaImpressao[] {
  return [
    { tipo: 'texto', texto: motel.nome, alinhamento: 'centro', negrito: true, grande: true },
    { tipo: 'texto', texto: titulo, alinhamento: 'centro' },
    {
      tipo: 'texto',
      texto: formatarDataHora(agora.toISOString(), motel.fuso),
      alinhamento: 'centro',
    },
    ...(suiteNome
      ? [{ tipo: 'texto', texto: `Suíte ${suiteNome}`, alinhamento: 'centro' } as const]
      : []),
    { tipo: 'separador' },
  ]
}

// Consumo estornado fica fora do papel: não entra no total e só confundiria quem confere.
const itensDaConta = (linhas: readonly LinhaDaConta[]): LinhaImpressao[] =>
  linhas
    .filter((l) => !l.estornado)
    .map((l) => ({ tipo: 'par', esquerda: l.rotulo, direita: formatarCentavos(l.valorCentavos) }))

const total = (centavos: number): LinhaImpressao => ({
  tipo: 'par',
  esquerda: 'Total',
  direita: formatarCentavos(centavos),
  negrito: true,
})

export function montarPrevia(e: {
  motel: MotelDoDocumento
  suiteNome: string
  agora: Date
  linhas: readonly LinhaDaConta[]
  totalCentavos: number
}): DocumentoImpressao {
  const titulo = 'Prévia da conta'
  return {
    titulo,
    linhas: [
      ...cabecalho(e.motel, titulo, e.agora, e.suiteNome),
      ...itensDaConta(e.linhas),
      { tipo: 'separador' },
      total(e.totalCentavos),
      { tipo: 'espaco' },
      {
        tipo: 'texto',
        texto: 'Valor parcial: pode mudar até o encerramento.',
        alinhamento: 'centro',
      },
      NAO_FISCAL,
    ],
  }
}

export function montarRecibo(e: {
  motel: MotelDoDocumento
  suiteNome: string
  agora: Date
  linhas: readonly LinhaDaConta[]
  totalCentavos: number
  pagamentos: ReadonlyArray<{ forma: Forma; valorCentavos: number; recebidoCentavos: number }>
  trocoCentavos: number
}): DocumentoImpressao {
  const titulo = 'Recibo'
  // Consumos e ajustes não vêm na resposta de `estadia.encerrar` (só o calculo da hospedagem e o total): se mudaram
  // entre a tela e o servidor, uma linha de conferência faz os itens impressos somarem o Total do servidor.
  const somaItens = e.linhas.filter((l) => !l.estornado).reduce((s, l) => s + l.valorCentavos, 0)
  const conferencia: LinhaImpressao[] =
    somaItens === e.totalCentavos
      ? []
      : [{ tipo: 'par', esquerda: 'Diferença de conferência', direita: formatarCentavos(e.totalCentavos - somaItens) }]
  return {
    titulo,
    linhas: [
      ...cabecalho(e.motel, titulo, e.agora, e.suiteNome),
      ...itensDaConta(e.linhas),
      ...conferencia,
      { tipo: 'separador' },
      total(e.totalCentavos),
      { tipo: 'separador' },
      ...e.pagamentos.map((p): LinhaImpressao => ({
        tipo: 'par',
        esquerda: ROTULO[p.forma],
        direita: formatarCentavos(p.valorCentavos),
      })),
      { tipo: 'par', esquerda: 'Troco', direita: formatarCentavos(e.trocoCentavos) },
      { tipo: 'espaco' },
      NAO_FISCAL,
    ],
  }
}

export function montarFechamento(e: {
  motel: MotelDoDocumento
  agora: Date
  esperado: PorForma
  declarado: PorForma
  diferencaCentavos: number
}): DocumentoImpressao {
  const titulo = 'Fechamento de turno'
  return {
    titulo,
    linhas: [
      ...cabecalho(e.motel, titulo, e.agora),
      ...ORDEM.flatMap((f): LinhaImpressao[] => [
        {
          tipo: 'par',
          esquerda: `${ROTULO[f]} esperado`,
          direita: formatarCentavos(e.esperado[f]),
        },
        {
          tipo: 'par',
          esquerda: `${ROTULO[f]} declarado`,
          direita: formatarCentavos(e.declarado[f]),
        },
      ]),
      { tipo: 'separador' },
      {
        tipo: 'par',
        esquerda: 'Diferença',
        direita: formatarCentavos(e.diferencaCentavos),
        negrito: true,
      },
    ],
  }
}
