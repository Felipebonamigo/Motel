/** Divisao inteira com arredondamento meio para cima (03-motor-de-tarifas.md §2). */
export function meiaParaCima(numerador: number, denominador: number): number {
  return Math.floor((2 * numerador + denominador) / (2 * denominador))
}
