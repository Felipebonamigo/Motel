import { EsquemaConteudoTabela, type ConteudoTabela } from '@gestor/contratos'
import { rotulosDasLinhas } from './rotulo.js'

const CAMPOS: Record<string, string> = {
  id: 'identificador',
  nome: 'nome',
  categoriaId: 'categoria',
  modalidade: 'modalidade',
  pessoasIncluidas: 'pessoas incluídas',
  pessoaExtra: 'pessoa extra',
  janelasEntrada: 'faixas de entrada',
  precoCentavos: 'preço',
  termino: 'término',
  excedente: 'excedente',
  fracaoMin: 'fração',
  toleranciaMin: 'tolerância',
  conversao: 'conversão',
  baseAutomatica: 'modo automático',
  inicio: 'início',
  fim: 'fim',
  tratarComoDiaSemana: 'cobrar como',
}
const ORDEM = ['categorias', 'linhas', 'datasEspeciais']

/** Inteiro >= 0 e <= max digitado como texto; null se vazio, com sinal, decimal ou acima do teto. */
export function lerInteiro(texto: string, max: number): number | null {
  if (!/^\d+$/.test(texto)) return null
  const n = Number(texto)
  return n <= max ? n : null
}

/** Valida o rascunho contra o esquema dos contratos e devolve avisos em português ("Linha Luxo 3h: preço inválido."). */
export function avisosDoConteudo(conteudo: ConteudoTabela): string[] {
  const r = EsquemaConteudoTabela.safeParse(conteudo)
  if (r.success) return []
  let rotulos = new Map<string, string>()
  try {
    rotulos = rotulosDasLinhas(conteudo.linhas, conteudo.categorias)
  } catch {
    // linha malformada: cai no "Linha N"
  }
  const achados: Array<{ ordem: number; texto: string }> = []
  for (const { path } of r.error.issues) {
    const [secao, indice, campo] = path
    const i = typeof indice === 'number' ? indice : -1
    let texto: string
    if (typeof secao !== 'string' || i < 0) {
      texto = 'Tabela: há itens demais ou o conteúdo está incompleto.'
    } else {
      const nomeDoCampo = typeof campo === 'string' ? `${CAMPOS[campo] ?? 'campo'} inválido` : 'formato inválido'
      let onde: string
      if (secao === 'categorias') onde = `Categoria ${conteudo.categorias?.[i]?.nome || i + 1}`
      else if (secao === 'linhas') onde = `Linha ${rotulos.get(String(conteudo.linhas?.[i]?.id)) || i + 1}`
      else onde = `Data especial ${conteudo.datasEspeciais?.[i]?.nome || i + 1}`
      texto = `${onde}: ${nomeDoCampo}.`
    }
    achados.push({ ordem: ORDEM.indexOf(String(secao)), texto })
  }
  const unicos = [...new Map(achados.map((a) => [a.texto, a])).values()]
  return unicos.sort((a, b) => a.ordem - b.ordem).map((a) => a.texto)
}
