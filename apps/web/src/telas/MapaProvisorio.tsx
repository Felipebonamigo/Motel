import { useConexao } from '../dados/conexao.js'
import { useSuites } from '../dados/consultas.js'
import type { StatusSuite } from '../dados/tipos.js'

// Provisorio (Fase 1C, Task 3): so prova a leitura e o tempo real. A Task 12 troca pelo mapa de suites.
const ROTULO: Record<StatusSuite, string> = {
  livre: 'Livre',
  ocupada: 'Ocupada',
  conta_solicitada: 'Conta solicitada',
  suja: 'Suja',
  em_limpeza: 'Em limpeza',
  manutencao: 'Manutenção',
}

const ROTULO_CONEXAO = { conectado: 'Conectado', reconectando: 'Reconectando', sem_conexao: 'Sem conexão' }

export function MapaProvisorio() {
  const suites = useSuites()
  const conexao = useConexao()
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Mapa</h1>
      <p className="text-slate-400">{ROTULO_CONEXAO[conexao]}</p>
      {suites.isPending && <p>Carregando…</p>}
      {suites.isError && (
        <div role="alert">
          <p>Não foi possível ler as suítes.</p>
          <button type="button" onClick={() => void suites.refetch()} className="min-h-11 rounded-lg border px-4">
            Tentar de novo
          </button>
        </div>
      )}
      {suites.data?.length === 0 && <p>Nenhuma suíte cadastrada.</p>}
      <ul className="flex flex-col gap-2">
        {suites.data?.map((s) => (
          <li key={s.id} data-suite-id={s.id} className="flex justify-between rounded-lg border border-slate-700 p-3">
            <span>{s.nome}</span>
            <span>{ROTULO[s.status]}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}
