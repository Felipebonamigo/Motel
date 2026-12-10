import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import { FormularioCadastro, type Campo } from '../../componentes/FormularioCadastro.js'
import { useCategorias, useSuites } from '../../dados/consultas.js'
import type { Categoria, Suite } from '../../dados/tipos.js'

type Aberto =
  | { tipo: 'categoria'; item: Categoria | null; chave: string }
  | { tipo: 'suite'; item: Suite | null; chave: string }

const CAMPOS_CATEGORIA: Campo[] = [
  { nome: 'nome', rotulo: 'Nome', tipo: 'texto' },
  { nome: 'ordem', rotulo: 'Ordem', tipo: 'inteiro' },
  {
    nome: 'ativa',
    rotulo: 'Ativa',
    tipo: 'caixa',
    avisoAoDesmarcar: 'Ao desativar, a categoria deixa de aparecer ao criar suítes.',
  },
]

/** Cadastro de categorias e suítes (05-telas-e-fluxos.md §1, `/cadastros/suites`). */
export function Suites() {
  const categorias = useCategorias()
  const suites = useSuites()
  const [aberto, setAberto] = useState<Aberto | null>(null)

  if (categorias.isPending || suites.isPending) return <Carregando />
  if (categorias.isError || suites.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler as categorias e suítes."
        aoTentar={() => {
          void categorias.refetch()
          void suites.refetch()
        }}
      />
    )
  }

  const listaCategorias = categorias.data
  const listaSuites = suites.data
  // `chave` renova o estado do formulario a cada abertura. O id da suite/categoria nova e do servidor.
  const abrir = (tipo: Aberto['tipo'], item: Categoria | Suite | null) =>
    setAberto({ tipo, item, chave: crypto.randomUUID() } as Aberto)

  const atual = aberto?.tipo === 'suite' ? aberto.item : null
  const camposSuite: Campo[] = [
    { nome: 'nome', rotulo: 'Nome', tipo: 'texto' },
    {
      nome: 'categoriaId',
      rotulo: 'Categoria',
      tipo: 'selecao',
      // Ao editar, a categoria atual entra mesmo inativa.
      opcoes: listaCategorias
        .filter((c) => c.ativa || c.id === atual?.categoriaId)
        .map((c) => ({ valor: c.id, rotulo: c.ativa ? c.nome : `${c.nome} (inativa)` })),
    },
    { nome: 'ordem', rotulo: 'Ordem', tipo: 'inteiro' },
    {
      nome: 'ativa',
      rotulo: 'Ativa',
      tipo: 'caixa',
      avisoAoDesmarcar: 'Ao desativar, some do mapa.',
    },
  ]

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Suítes</h1>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => abrir('categoria', null)}
          >
            Nova categoria
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={!listaCategorias.some((c) => c.ativa)}
            onClick={() => abrir('suite', null)}
          >
            Nova suíte
          </Button>
        </div>
      </div>

      {!listaCategorias.some((c) => c.ativa) && (
        <Vazio texto="Nenhuma categoria ativa. Crie uma categoria para começar." />
      )}

      {listaCategorias.map((c) => {
        const daCategoria = listaSuites.filter((s) => s.categoriaId === c.id)
        return (
          <div key={c.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-medium">{c.nome}</h2>
              <div className="flex items-center gap-3">
                {!c.ativa && <span className="text-sm text-muted-foreground">Inativa</span>}
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => abrir('categoria', c)}
                >
                  Editar
                  <span className="sr-only"> categoria {c.nome}</span>
                </Button>
              </div>
            </div>
            {daCategoria.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma suíte nesta categoria.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {daCategoria.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                  >
                    <span className="flex items-center gap-3">
                      <span>{s.nome}</span>
                      {!s.ativa && <span className="text-sm text-muted-foreground">Inativa</span>}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => abrir('suite', s)}
                    >
                      Editar
                      <span className="sr-only"> suíte {s.nome}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}

      {aberto?.tipo === 'categoria' && (
        <FormularioCadastro
          key={aberto.chave}
          titulo={aberto.item ? 'Editar categoria' : 'Nova categoria'}
          comando="categoria.salvar"
          campos={CAMPOS_CATEGORIA}
          inicial={
            aberto.item ? { ...aberto.item } : { ordem: listaCategorias.length, ativa: true }
          }
          {...(aberto.item ? { fixos: { id: aberto.item.id } } : {})}
          aoFechar={() => setAberto(null)}
        />
      )}
      {aberto?.tipo === 'suite' && (
        <FormularioCadastro
          key={aberto.chave}
          titulo={aberto.item ? 'Editar suíte' : 'Nova suíte'}
          comando="suite.salvar"
          campos={camposSuite}
          inicial={aberto.item ? { ...aberto.item } : { ordem: listaSuites.length, ativa: true }}
          {...(aberto.item ? { fixos: { id: aberto.item.id } } : {})}
          aoFechar={() => setAberto(null)}
        />
      )}
    </section>
  )
}
