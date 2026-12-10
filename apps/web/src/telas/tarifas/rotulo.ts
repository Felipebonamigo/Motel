import type { ConteudoTabela } from '@gestor/contratos'
import { textoDaFaixa, faixaDeJanela } from './faixas.js'

type Linha = ConteudoTabela['linhas'][number]
type CategoriaDaTabela = Pick<ConteudoTabela['categorias'][number], 'id' | 'nome'>

// A linha de tarifa não tem `nome` (F8): o rótulo é montado aqui, só para a tela.
const eh = (a: { inicio: number; fim: number }[], b: { inicio: number; fim: number }[]) =>
  a.length === b.length && a.every((j, i) => j.inicio === b[i]!.inicio && j.fim === b[i]!.fim)
const SEMANA = [{ inicio: 1080, fim: 8280 }]
const FIM_DE_SEMANA = [{ inicio: 8280, fim: 1080 }]

function duracao(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `${h}h` : `${h}h${m < 10 ? '0' : ''}${m}`
}

function hora(minutoDoDia: number): string {
  const h = Math.floor(minutoDoDia / 60)
  const m = minutoDoDia % 60
  return `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}`
}

function baseDoRotulo(linha: Linha, categorias: readonly CategoriaDaTabela[]): string {
  const nome = categorias.find((c) => c.id === linha.categoriaId)?.nome ?? 'Categoria'
  if (linha.modalidade === 'pernoite') return `${nome} Pernoite`
  if (linha.modalidade === 'diaria') return `${nome} Diária`
  return linha.termino.tipo === 'duracao'
    ? `${nome} ${duracao(linha.termino.minutos)}`
    : `${nome} até ${hora(linha.termino.minutoDoDia)}`
}

function sufixoDaJanela(linha: Linha): string {
  const j = linha.janelasEntrada
  if (eh(j, SEMANA)) return 'semana'
  if (eh(j, FIM_DE_SEMANA)) return 'fim de semana'
  const primeira = j[0]
  const f = primeira ? faixaDeJanela(primeira) : 'semana_inteira'
  return f === 'semana_inteira' ? '' : textoDaFaixa(f)
}

/**
 * Rótulo de todas as linhas (`id` -> texto): categoria + "Pernoite" | "Diária" | "Nh". Quando duas linhas
 * da mesma categoria teriam o mesmo texto, entra o sufixo da janela de entrada; se ainda igual, " (n)".
 */
export function rotulosDasLinhas(linhas: readonly Linha[], categorias: readonly CategoriaDaTabela[]): Map<string, string> {
  const bases = linhas.map((l) => baseDoRotulo(l, categorias))
  const comSufixo = linhas.map((l, i) => {
    const colide = bases.some((b, k) => k !== i && b === bases[i] && linhas[k]!.categoriaId === l.categoriaId)
    const s = colide ? sufixoDaJanela(l) : ''
    return s ? `${bases[i]} ${s}` : bases[i]!
  })
  const saida = new Map<string, string>()
  const vistos = new Map<string, number>()
  linhas.forEach((l, i) => {
    const texto = comSufixo[i]!
    const repetido = comSufixo.filter((t) => t === texto).length > 1
    const n = (vistos.get(texto) ?? 0) + 1
    vistos.set(texto, n)
    saida.set(l.id, repetido ? `${texto} (${n})` : texto)
  })
  return saida
}

/**
 * Rótulo de UMA linha. Passe `linhas` (as da tabela) para o desempate por janela; sem elas não há sufixo.
 * Usado pelo editor (T9) e pelas telas que mostram a linha escolhida (T10, T13, T14, T18).
 */
export function rotuloDaLinha(
  linha: Linha,
  categorias: readonly CategoriaDaTabela[],
  linhas: readonly Linha[] = [linha],
): string {
  const todas = linhas.some((l) => l.id === linha.id) ? linhas : [...linhas, linha]
  return rotulosDasLinhas(todas, categorias).get(linha.id) ?? baseDoRotulo(linha, categorias)
}
