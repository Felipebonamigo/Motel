import { faixaDeJanela, janelaDeFaixa, type Faixa } from './faixas.js'

import type { LinhaDaTabela } from './rascunho.js'
export type { LinhaDaTabela }

/** Estado do formulário da linha: números como texto até validar, faixas na linguagem do dono. */
export interface EstadoLinha {
  modalidade: LinhaDaTabela['modalidade']
  semanaInteira: boolean
  faixas: Faixa[]
  precoCentavos: number
  termino: 'duracao' | 'hora_limite'
  duracaoH: string
  duracaoMin: string
  saidaAte: string // HH:MM
  excedenteTipo: 'fixo' | 'percentual'
  excedenteCentavos: number
  excedentePercentual: string
  fracaoMin: string
  toleranciaMin: string
  converte: boolean
  conversaoH: string
  conversaoMin: string
  conversaoLinhaId: string
  conversaoTeto: boolean
  baseAutomatica: boolean
}

const dois = (n: number) => (n < 10 ? `0${n}` : String(n))

export function estadoDeLinha(l: LinhaDaTabela): EstadoLinha {
  const faixas = l.janelasEntrada.map(faixaDeJanela)
  const dura = l.termino.tipo === 'duracao' ? l.termino.minutos : 0
  const saida = l.termino.tipo === 'hora_limite' ? l.termino.minutoDoDia : 720
  return {
    modalidade: l.modalidade,
    semanaInteira: l.janelasEntrada.length === 0 || faixas.includes('semana_inteira'),
    faixas: faixas.filter((f): f is Faixa => f !== 'semana_inteira'),
    precoCentavos: l.precoCentavos,
    termino: l.termino.tipo,
    duracaoH: String(Math.floor(dura / 60)),
    duracaoMin: String(dura % 60),
    saidaAte: `${dois(Math.floor(saida / 60))}:${dois(saida % 60)}`,
    excedenteTipo: l.excedente.tipo,
    excedenteCentavos: l.excedente.tipo === 'fixo' ? l.excedente.valorCentavos : 0,
    excedentePercentual: l.excedente.tipo === 'percentual' ? String(l.excedente.percentual) : '0',
    fracaoMin: String(l.fracaoMin),
    toleranciaMin: String(l.toleranciaMin),
    converte: !!l.conversao,
    conversaoH: String(Math.floor((l.conversao?.aposMin ?? 0) / 60)),
    conversaoMin: String((l.conversao?.aposMin ?? 0) % 60),
    conversaoLinhaId: l.conversao?.paraLinhaId ?? '',
    conversaoTeto: l.conversao?.teto ?? false,
    baseAutomatica: l.baseAutomatica,
  }
}

export const LINHA_NOVA = (categoriaId: string): LinhaDaTabela => ({
  id: '',
  categoriaId,
  modalidade: 'periodo',
  janelasEntrada: [{ inicio: 0, fim: 0 }],
  precoCentavos: 0,
  termino: { tipo: 'duracao', minutos: 120 },
  excedente: { tipo: 'fixo', valorCentavos: 0 },
  fracaoMin: 60,
  toleranciaMin: 0,
  baseAutomatica: false,
})

const inteiro = (t: string): number | null => (/^\d{1,6}$/.test(t.trim()) ? Number(t.trim()) : null)

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Campos recusados (nomes de EstadoLinha) ou a linha pronta. */
export function linhaDeEstado(
  base: LinhaDaTabela,
  e: EstadoLinha,
): { linha: LinhaDaTabela } | { invalidos: Set<keyof EstadoLinha> } {
  const ruins = new Set<keyof EstadoLinha>()
  const minutos = (h: string, m: string, campo: keyof EstadoLinha, minimo: number): number => {
    const hh = inteiro(h)
    const mm = inteiro(m)
    if (hh === null || mm === null || mm > 59 || hh * 60 + mm < minimo) {
      ruins.add(campo)
      return 0
    }
    return hh * 60 + mm
  }

  const horasValidas = e.faixas.every((f) => HORA.test(f.deHora) && HORA.test(f.ateHora))
  if (!e.semanaInteira && (e.faixas.length === 0 || !horasValidas)) ruins.add('faixas')

  let termino: LinhaDaTabela['termino']
  if (e.termino === 'duracao') {
    termino = { tipo: 'duracao', minutos: minutos(e.duracaoH, e.duracaoMin, 'duracaoH', 1) }
  } else {
    const m = HORA.exec(e.saidaAte)
    if (!m) ruins.add('saidaAte')
    termino = { tipo: 'hora_limite', minutoDoDia: m ? Number(m[1]) * 60 + Number(m[2]) : 0 }
  }

  let excedente: LinhaDaTabela['excedente']
  if (e.excedenteTipo === 'fixo') {
    excedente = { tipo: 'fixo', valorCentavos: e.excedenteCentavos }
  } else {
    const p = inteiro(e.excedentePercentual)
    if (p === null) ruins.add('excedentePercentual')
    excedente = { tipo: 'percentual', percentual: p ?? 0 }
  }

  const fracao = inteiro(e.fracaoMin)
  if (fracao === null || fracao < 1) ruins.add('fracaoMin')
  const tolerancia = inteiro(e.toleranciaMin)
  if (tolerancia === null) ruins.add('toleranciaMin')

  let conversao: LinhaDaTabela['conversao']
  if (e.converte) {
    const apos = minutos(e.conversaoH, e.conversaoMin, 'conversaoH', 1)
    if (!e.conversaoLinhaId) ruins.add('conversaoLinhaId')
    conversao = { aposMin: apos, paraLinhaId: e.conversaoLinhaId, teto: e.conversaoTeto }
  }

  if (ruins.size > 0) return { invalidos: ruins }
  const semConversao = { ...base }
  delete semConversao.conversao
  return {
    linha: {
      ...semConversao,
      modalidade: e.modalidade,
      janelasEntrada: e.semanaInteira ? [{ inicio: 0, fim: 0 }] : e.faixas.map(janelaDeFaixa),
      precoCentavos: e.precoCentavos,
      termino,
      excedente,
      fracaoMin: fracao ?? 60,
      toleranciaMin: tolerancia ?? 0,
      baseAutomatica: e.baseAutomatica,
      ...(conversao ? { conversao } : {}),
    },
  }
}
