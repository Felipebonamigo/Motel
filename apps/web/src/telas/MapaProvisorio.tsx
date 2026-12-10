import { Carregando, ErroDeLeitura, Vazio } from '../componentes/EstadosDeTela.js'
import { StatusSuite } from '../componentes/StatusSuite.js'
import { useSuites } from '../dados/consultas.js'

// Provisorio (Fase 1C, Task 3): so prova a leitura e o tempo real. A Task 12 troca pelo mapa de suites.
export function MapaProvisorio() {
  const suites = useSuites()
  const ativas = suites.data?.filter((s) => s.ativa)
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Mapa</h1>
      {suites.isPending && <Carregando />}
      {suites.isError && <ErroDeLeitura texto="Não foi possível ler as suítes." aoTentar={() => void suites.refetch()} />}
      {ativas?.length === 0 && <Vazio texto="Nenhuma suíte cadastrada." />}
      <ul className="flex flex-col gap-2">
        {ativas?.map((s) => (
          <li key={s.id} data-suite-id={s.id} className="flex justify-between rounded-lg border border-border p-3">
            <span>{s.nome}</span>
            <StatusSuite status={s.status} />
          </li>
        ))}
      </ul>
    </section>
  )
}
