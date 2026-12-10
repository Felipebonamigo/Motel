/** Lógica pura do "Lançar consumo" (05 §3.2): busca, grade por grupo, carrinho e envio em sequência. */

export interface ProdutoDaGrade {
  id: string
  nome: string
  grupo: string
  ativo: boolean
}

/** Uma linha do carrinho; o `id` nasce uma vez e é o id do consumo no comando (idempotência na retentativa). */
export interface ItemDoCarrinho {
  id: string
  produtoId: string
  quantidade: number
}

const QUANTIDADE_MAXIMA = 99

const normalizar = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** Só produtos ativos; a busca ignora acento e maiúscula. */
export function filtrarProdutos<P extends ProdutoDaGrade>(produtos: readonly P[], busca: string): P[] {
  const termo = normalizar(busca)
  return produtos.filter((p) => p.ativo && normalizar(p.nome).includes(termo))
}

export function agruparPorGrupo<P extends { grupo: string }>(produtos: readonly P[]): { grupo: string; produtos: P[] }[] {
  const grupos = new Map<string, P[]>()
  for (const p of produtos) grupos.set(p.grupo, [...(grupos.get(p.grupo) ?? []), p])
  return [...grupos].map(([grupo, lista]) => ({ grupo, produtos: lista }))
}

/** Toque no produto: soma 1 na linha dele (ou cria a linha com id novo). */
export function somarAoCarrinho(carrinho: readonly ItemDoCarrinho[], produtoId: string, novoId: () => string): ItemDoCarrinho[] {
  const existente = carrinho.find((i) => i.produtoId === produtoId)
  if (!existente) return [...carrinho, { id: novoId(), produtoId, quantidade: 1 }]
  return carrinho.map((i) => (i === existente ? { ...i, quantidade: Math.min(QUANTIDADE_MAXIMA, i.quantidade + 1) } : i))
}

/** Quantidade editada à mão: de 1 a 99; zero ou menos tira a linha. */
export function definirQuantidade(carrinho: readonly ItemDoCarrinho[], itemId: string, quantidade: number): ItemDoCarrinho[] {
  if (quantidade < 1) return carrinho.filter((i) => i.id !== itemId)
  return carrinho.map((i) => (i.id === itemId ? { ...i, quantidade: Math.min(QUANTIDADE_MAXIMA, quantidade) } : i))
}

export interface ResultadoDaSequencia {
  entraram: ItemDoCarrinho[]
  falhou: ItemDoCarrinho | null
  /** O que ainda não entrou (o que falhou e o que nem foi tentado): é o que a tela mantém no carrinho. */
  faltam: ItemDoCarrinho[]
}

/** Um comando por item, em ordem; para no primeiro que não entrar. `enviarUm` devolve false se falhou. */
export async function lancarEmSequencia(
  itens: readonly ItemDoCarrinho[],
  enviarUm: (item: ItemDoCarrinho) => Promise<boolean>,
): Promise<ResultadoDaSequencia> {
  const entraram: ItemDoCarrinho[] = []
  for (const item of itens) {
    if (!(await enviarUm(item))) return { entraram, falhou: item, faltam: itens.slice(entraram.length) }
    entraram.push(item)
  }
  return { entraram, falhou: null, faltam: [] }
}
