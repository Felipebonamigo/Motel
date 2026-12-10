import { EsquemaConteudoTabela, montarTabela, type ConteudoTabela } from '@gestor/contratos'
import { validarTabela, type ProblemaTabela } from '@gestor/motor-tarifas'
import { rotulosDasLinhas } from './rotulo.js'

export interface ProblemaDaTela {
  codigo: string
  severidade: 'erro' | 'aviso'
  texto: string
}

/** Posição `secao[i]` de um caminho do motor ("linhas[2].janelasEntrada" -> ['linhas', 2]). */
function posicao(caminho: string): { secao: string; i: number } | null {
  const m = /^(\w+)\[(\d+)\]/.exec(caminho)
  return m ? { secao: m[1]!, i: Number(m[2]) } : null
}

/** Texto em português do problema do motor, nomeando linha, categoria ou data pelo que a tela mostra. */
export function textoDoProblema(p: ProblemaTabela, conteudo: ConteudoTabela): string {
  const rotulos = rotulosDasLinhas(conteudo.linhas, conteudo.categorias)
  const pos = posicao(p.caminho)
  const linha = pos?.secao === 'linhas' ? conteudo.linhas[pos.i] : undefined
  const categoria = pos?.secao === 'categorias' ? conteudo.categorias[pos.i] : undefined
  const data = pos?.secao === 'datasEspeciais' ? conteudo.datasEspeciais[pos.i] : undefined
  const onde = linha
    ? (rotulos.get(linha.id) ?? 'Linha')
    : categoria
      ? `Categoria ${categoria.nome}`
      : data
        ? `Data especial ${data.nome}`
        : 'Tabela'
  const nomeDaCategoria =
    conteudo.categorias.find((c) => c.id === linha?.categoriaId)?.nome ?? 'a categoria'

  switch (p.codigo) {
    case 'BASE_SOBREPOSTA':
      return `${onde}: está no modo automático e vale no mesmo horário de outra linha automática de ${nomeDaCategoria}. Desmarque o modo automático de uma delas ou separe os horários.`
    case 'BASE_COM_BURACO':
      return `${onde}: há horários da semana sem linha automática; uma entrada nesse horário não terá preço.`
    case 'SEM_JANELA':
      return `${onde}: não tem nenhuma faixa de horário de entrada.`
    case 'CONVERSAO_INVALIDA':
      return `${onde}: conversão inválida. ${p.mensagem}`
    case 'CONVERSAO_MAIS_BARATA':
      return `${onde}: converte para uma linha mais barata; o preço pode cair com o tempo.`
    case 'DATA_ESPECIAL_SOBREPOSTA':
      return `${onde}: ${p.mensagem}`
    case 'CATEGORIA_SEM_LINHA':
      return `${onde}: não tem nenhuma linha de preço.`
    case 'ID_DUPLICADO':
      return `${onde}: tem o mesmo identificador de outro item da tabela.`
    case 'VALOR_INVALIDO':
    case 'MINUTOS_INVALIDOS':
      return `${onde}: ${p.mensagem}`
    default:
      return `Problema na tabela (${p.codigo}). Revise o item.`
  }
}

/** `validarTabela` sobre o rascunho (ao vivo, no navegador). Erros primeiro; mesmo texto não se repete. */
export function problemasDaTabela(
  conteudo: ConteudoTabela,
  motel: { fuso: string; congelamentoMin: number },
): ProblemaDaTela[] {
  // fora do esquema, o salvamento já avisa os campos (avisosDoConteudo); o motor só roda em tabela bem formada
  if (!EsquemaConteudoTabela.safeParse(conteudo).success) return []
  const vistos = new Set<string>()
  const saida: ProblemaDaTela[] = []
  for (const p of validarTabela(montarTabela(conteudo, motel))) {
    const texto = textoDoProblema(p, conteudo)
    if (vistos.has(texto)) continue
    vistos.add(texto)
    saida.push({ codigo: p.codigo, severidade: p.severidade, texto })
  }
  return [
    ...saida.filter((p) => p.severidade === 'erro'),
    ...saida.filter((p) => p.severidade === 'aviso'),
  ]
}
