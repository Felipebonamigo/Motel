import type { ItemConta } from '@gestor/motor-tarifas'

export interface LinhaDaConta {
  chave: string
  rotulo: string
  valorCentavos: number
  /** Consumo estornado: aparece riscado e não entra no total (que vem de `somarConta`). */
  estornado: boolean
}

/**
 * Linhas da conta na ordem de leitura: itens do motor (valores que o motor devolveu), consumos
 * (os estornados continuam à vista, marcados) e ajustes (desconto com sinal negativo). Só nomeia e ordena; o total vem de `somarConta`.
 */
export function linhasDaConta({
  itens,
  rotulos,
  consumos,
  ajustes,
}: {
  itens: readonly ItemConta[]
  rotulos: ReadonlyMap<string, string>
  consumos: ReadonlyArray<{ id: string; descricao: string; quantidade: number; totalCentavos: number; estornadoEm: string | null }>
  ajustes: ReadonlyArray<{ id: string; tipo: 'desconto' | 'acrescimo'; valorCentavos: number }>
}): LinhaDaConta[] {
  const rotuloDoItem = (i: ItemConta) =>
    i.tipo === 'base'
      ? (rotulos.get(i.linhaTarifaId) ?? 'Hospedagem')
      : i.tipo === 'excedente'
        ? `Excedente ${i.quantidade} ×`
        : `Pessoa extra ${i.quantidade} ×`
  return [
    ...itens.map((i, n) => ({ chave: `item-${n}`, rotulo: rotuloDoItem(i), valorCentavos: i.valorCentavos, estornado: false })),
    ...consumos.map((c) => ({
      chave: `consumo-${c.id}`,
      rotulo: `${c.descricao} × ${c.quantidade}`,
      valorCentavos: c.totalCentavos,
      estornado: c.estornadoEm !== null,
    })),
    ...ajustes.map((a) => ({
      chave: `ajuste-${a.id}`,
      rotulo: a.tipo === 'desconto' ? 'Desconto' : 'Acréscimo',
      valorCentavos: a.tipo === 'desconto' ? -a.valorCentavos : a.valorCentavos,
      estornado: false,
    })),
  ]
}
