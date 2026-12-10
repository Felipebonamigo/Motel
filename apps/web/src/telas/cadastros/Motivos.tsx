import { TIPOS_MOTIVO } from '@gestor/contratos'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import { FormularioCadastro, type Campo } from '../../componentes/FormularioCadastro.js'
import { useMotivos } from '../../dados/consultas.js'
import type { Motivo, TipoMotivo } from '../../dados/tipos.js'

const ROTULO_TIPO: Record<TipoMotivo, string> = {
  desconto: 'Desconto',
  acrescimo: 'Acréscimo',
  cancelamento: 'Cancelamento',
  estorno: 'Estorno',
  sangria: 'Sangria',
  despesa: 'Despesa',
  troca_suite: 'Troca de suíte',
  correcao_horario: 'Correção de horário',
}

const CAMPOS: Campo[] = [
  {
    nome: 'tipo',
    rotulo: 'Tipo',
    tipo: 'selecao',
    opcoes: TIPOS_MOTIVO.map((t) => ({ valor: t, rotulo: ROTULO_TIPO[t] })),
  },
  { nome: 'descricao', rotulo: 'Descrição', tipo: 'texto' },
  {
    nome: 'ativo',
    rotulo: 'Ativo',
    tipo: 'caixa',
    avisoAoDesmarcar: 'Ao desativar, o motivo deixa de aparecer nas escolhas.',
  },
]

type Aberto = { item: Motivo | null; chave: string }

/** Cadastro de motivos agrupados por tipo (05-telas-e-fluxos.md §1, `/cadastros/motivos`). */
export function Motivos() {
  const motivos = useMotivos()
  const [aberto, setAberto] = useState<Aberto | null>(null)

  if (motivos.isPending) return <Carregando />
  if (motivos.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler os motivos."
        aoTentar={() => void motivos.refetch()}
      />
    )
  }

  const lista = motivos.data
  const abrir = (item: Motivo | null) => setAberto({ item, chave: crypto.randomUUID() })

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Motivos</h1>
        <Button type="button" className="min-h-11" onClick={() => abrir(null)}>
          Novo motivo
        </Button>
      </div>

      {lista.length === 0 && <Vazio texto="Nenhum motivo cadastrado." />}

      {TIPOS_MOTIVO.map((t) => {
        const doTipo = lista.filter((m) => m.tipo === t)
        if (doTipo.length === 0) return null
        return (
          <div key={t} className="flex flex-col gap-2">
            <h2 className="text-lg font-medium">{ROTULO_TIPO[t]}</h2>
            <ul className="flex flex-col gap-2">
              {doTipo.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <span className="flex items-center gap-3">
                    <span>{m.descricao}</span>
                    {!m.ativo && <span className="text-sm text-muted-foreground">Inativo</span>}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => abrir(m)}
                  >
                    Editar
                    <span className="sr-only"> motivo {m.descricao}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      {aberto && (
        <FormularioCadastro
          key={aberto.chave}
          titulo={aberto.item ? 'Editar motivo' : 'Novo motivo'}
          comando="motivo.salvar"
          campos={CAMPOS}
          inicial={aberto.item ? { ...aberto.item } : { ativo: true }}
          {...(aberto.item ? { fixos: { id: aberto.item.id } } : {})}
          aoFechar={() => setAberto(null)}
        />
      )}
    </section>
  )
}
