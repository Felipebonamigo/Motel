import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import { FormularioCadastro, type Campo } from '../../componentes/FormularioCadastro.js'
import { useProdutos } from '../../dados/consultas.js'
import type { Produto } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'

const CAMPOS: Campo[] = [
  { nome: 'nome', rotulo: 'Nome', tipo: 'texto' },
  { nome: 'grupo', rotulo: 'Grupo', tipo: 'texto' },
  { nome: 'precoCentavos', rotulo: 'Preço', tipo: 'dinheiro' },
  {
    nome: 'tipoFiscal',
    rotulo: 'Tipo fiscal',
    tipo: 'selecao',
    opcoes: [
      { valor: 'mercadoria', rotulo: 'Mercadoria' },
      { valor: 'servico', rotulo: 'Serviço' },
    ],
  },
  {
    nome: 'ativo',
    rotulo: 'Ativo',
    tipo: 'caixa',
    avisoAoDesmarcar: 'Ao desativar, o produto deixa de aparecer no lançamento de consumo.',
  },
]

type Aberto = { item: Produto | null; chave: string }

/** Cadastro de produtos agrupados por grupo (05-telas-e-fluxos.md §1, `/cadastros/produtos`). */
export function Produtos() {
  const produtos = useProdutos()
  const [aberto, setAberto] = useState<Aberto | null>(null)

  if (produtos.isPending) return <Carregando />
  if (produtos.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler os produtos."
        aoTentar={() => void produtos.refetch()}
      />
    )
  }

  const lista = produtos.data
  const grupos = [...new Set(lista.map((p) => p.grupo))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const abrir = (item: Produto | null) => setAberto({ item, chave: crypto.randomUUID() })

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Produtos</h1>
        <Button type="button" className="min-h-11" onClick={() => abrir(null)}>
          Novo produto
        </Button>
      </div>

      {lista.length === 0 && <Vazio texto="Nenhum produto cadastrado." />}

      {grupos.map((g) => (
        <div key={g} className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">{g}</h2>
          <ul className="flex flex-col gap-2">
            {lista
              .filter((p) => p.grupo === g)
              .map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <span className="flex flex-wrap items-center gap-3">
                    <span>{p.nome}</span>
                    <span>{formatarCentavos(p.precoCentavos)}</span>
                    {!p.ativo && <span className="text-sm text-muted-foreground">Inativo</span>}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => abrir(p)}
                  >
                    Editar
                    <span className="sr-only"> produto {p.nome}</span>
                  </Button>
                </li>
              ))}
          </ul>
        </div>
      ))}

      {aberto && (
        <FormularioCadastro
          key={aberto.chave}
          titulo={aberto.item ? 'Editar produto' : 'Novo produto'}
          comando="produto.salvar"
          campos={CAMPOS}
          inicial={
            aberto.item
              ? { ...aberto.item }
              : { precoCentavos: 0, tipoFiscal: 'mercadoria', ativo: true }
          }
          {...(aberto.item ? { fixos: { id: aberto.item.id } } : {})}
          aoFechar={() => setAberto(null)}
        />
      )}
    </section>
  )
}
