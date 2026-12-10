import { useSyncExternalStore } from 'react'

/** Erro de leitura com o status HTTP da resposta (0 = a requisicao nem chegou). */
export class ErroLeitura extends Error {
  readonly status: number
  constructor(mensagem: string, status: number) {
    super(mensagem)
    this.name = 'ErroLeitura'
    this.status = status
  }
}

/** So rede ou servidor derrubam a conexao; 4xx de uma consulta especifica (RLS, filtro) nao. */
export function falhaDeRede(erro: unknown): boolean {
  if (erro instanceof TypeError) return true
  return erro instanceof ErroLeitura && (erro.status === 0 || erro.status >= 500)
}

export type EstadoConexao = 'conectado' | 'reconectando' | 'sem_conexao'

export interface EntradaConexao {
  online: boolean
  ultimaLeituraFalhou: boolean
  canalConectado: boolean
}

/** 05-telas-e-fluxos.md §3: vermelho = navegador offline ou ultima leitura falhou; ambar = canal fora; verde = canal ok. */
export function estadoDaConexao(e: EntradaConexao): EstadoConexao {
  if (!e.online || e.ultimaLeituraFalhou) return 'sem_conexao'
  return e.canalConectado ? 'conectado' : 'reconectando'
}

// Estado compartilhado entre o canal de tempo real, as leituras e os eventos online/offline do navegador.
let canalConectado = false
let ultimaLeituraFalhou = false
const ouvintes = new Set<() => void>()

function avisar() {
  ouvintes.forEach((o) => o())
}

export function definirCanalConectado(valor: boolean): void {
  if (canalConectado === valor) return
  canalConectado = valor
  avisar()
}

export function definirUltimaLeituraFalhou(valor: boolean): void {
  if (ultimaLeituraFalhou === valor) return
  ultimaLeituraFalhou = valor
  avisar()
}

function assinar(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte)
  addEventListener('online', ouvinte)
  addEventListener('offline', ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
    removeEventListener('online', ouvinte)
    removeEventListener('offline', ouvinte)
  }
}

function lerEstado(): EstadoConexao {
  return estadoDaConexao({ online: navigator.onLine, ultimaLeituraFalhou, canalConectado })
}

export function useConexao(): EstadoConexao {
  return useSyncExternalStore(assinar, lerEstado)
}
