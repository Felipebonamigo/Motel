import type { StatusSuite } from '../../dados/tipos.js'

const ROTULO_PLURAL: Record<StatusSuite, string> = {
  livre: 'Livres',
  ocupada: 'Ocupadas',
  conta_solicitada: 'Contas',
  suja: 'Sujas',
  em_limpeza: 'Limpando',
  manutencao: 'Manutenção',
}
const ORDEM: readonly StatusSuite[] = ['livre', 'ocupada', 'conta_solicitada', 'suja', 'em_limpeza', 'manutencao']

/** Contadores por status; tocar num deles filtra o mapa (de novo, limpa o filtro). */
export function Contadores({
  contagem,
  filtro,
  aoFiltrar,
}: {
  contagem: Record<StatusSuite, number>
  filtro: StatusSuite | null
  aoFiltrar: (status: StatusSuite | null) => void
}) {
  return (
    <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-2">
      {ORDEM.map((status) => (
        <button
          key={status}
          type="button"
          aria-pressed={filtro === status}
          onClick={() => aoFiltrar(filtro === status ? null : status)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm aria-pressed:border-foreground aria-pressed:bg-muted"
        >
          {ROTULO_PLURAL[status]}
          <span className="font-semibold tabular-nums">{contagem[status]}</span>
        </button>
      ))}
    </div>
  )
}
