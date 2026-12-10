export type LinhaImpressao =
  | {
      tipo: 'texto'
      texto: string
      alinhamento?: 'esquerda' | 'centro' | 'direita'
      negrito?: boolean
      grande?: boolean
    }
  | { tipo: 'par'; esquerda: string; direita: string; negrito?: boolean }
  | { tipo: 'separador' }
  | { tipo: 'espaco' }

export interface DocumentoImpressao {
  titulo: string
  linhas: LinhaImpressao[]
}
