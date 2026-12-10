import { useSyncExternalStore } from 'react'

/** Quantos comandos estão em voo neste aparelho. Diálogo que abriga envio não pode fechar no meio (o resultado se perderia). */
let emVoo = 0
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((o) => o())

/** Marca um envio em voo; devolve a função que o desmarca. */
export function marcarEmCurso(): () => void {
  emVoo++
  avisar()
  let feito = false
  return () => {
    if (feito) return
    feito = true
    emVoo--
    avisar()
  }
}

export function useHaComandoEmCurso(): boolean {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o)
      return () => void ouvintes.delete(o)
    },
    () => emVoo > 0,
  )
}
