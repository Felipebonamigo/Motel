import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import './impressao.css'
import type { DocumentoImpressao, LinhaImpressao } from './tipos.js'

const ALINHAMENTO = { esquerda: 'text-left', centro: 'text-center', direita: 'text-right' } as const

function Linha({ linha }: { linha: LinhaImpressao }) {
  switch (linha.tipo) {
    case 'texto':
      return (
        <div
          className={[
            ALINHAMENTO[linha.alinhamento ?? 'esquerda'],
            linha.negrito ? 'negrito' : '',
            linha.grande ? 'grande' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {linha.texto}
        </div>
      )
    case 'par':
      return (
        <div className={linha.negrito ? 'linha-par negrito' : 'linha-par'}>
          <span>{linha.esquerda}</span>
          <span>{linha.direita}</span>
        </div>
      )
    case 'separador':
      return <div className="linha-separador" />
    case 'espaco':
      return <div className="linha-espaco" />
  }
}

/** Única chamada de `window.print()` do projeto: renderiza o documento fora do app, imprime e remove. */
export function imprimir(documento: DocumentoImpressao): void {
  const alvo = document.createElement('div')
  alvo.id = 'documento-impressao'
  document.body.append(alvo)
  const raiz = createRoot(alvo)
  try {
    flushSync(() =>
      raiz.render(
        <>
          {documento.linhas.map((l, i) => (
            <Linha key={i} linha={l} />
          ))}
        </>,
      ),
    )
    window.print()
  } finally {
    raiz.unmount()
    alvo.remove()
  }
}
