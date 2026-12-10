import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { calcularConta, ErroTarifa, type EntradaCalculo, type ResultadoCalculo, type TabelaPrecos } from '../src/index.js'

// Fonte da verdade (03-motor-de-tarifas.md §5.1). O JSON NAO e editado: vetor que falha e defeito do codigo.
interface Vetor {
  id: string
  nome: string
  fuso: string
  entrada: Omit<EntradaCalculo, 'tabela'>
  esperado: ResultadoCalculo | { erro: string }
}
const json = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../../docs/especificacao/vetores-tarifa.json', import.meta.url)), 'utf8'),
) as { tabelaBase: Omit<TabelaPrecos, 'fuso'>; vetores: Vetor[] }

test.each(json.vetores)('$id $nome', (vetor) => {
  const tabela = { ...json.tabelaBase, fuso: vetor.fuso } as TabelaPrecos
  const entrada = { tabela, ...vetor.entrada }
  if ('erro' in vetor.esperado) {
    const codigo = vetor.esperado.erro
    let lancado: unknown
    try {
      calcularConta(entrada)
    } catch (e) {
      lancado = e
    }
    expect(lancado).toBeInstanceOf(ErroTarifa)
    expect((lancado as ErroTarifa).codigo).toBe(codigo)
  } else {
    expect(calcularConta(entrada)).toEqual(vetor.esperado)
  }
})
