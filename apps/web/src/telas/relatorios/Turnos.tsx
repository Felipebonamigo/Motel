import { Carregando, ErroDeLeitura, Vazio } from '../../componentes/EstadosDeTela.js'
import { useMembros, useMotel, useTurnosFechados } from '../../dados/consultas.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { formatarDataHora } from '../../formato/tempo.js'
import { formasDoTurno, somaDasFormas } from './calculos.js'

/** "Sobra", "Falta" ou "Confere": o sinal nunca fica so na cor (01-glossario-e-estados.md §5). */
function Diferenca({ centavos }: { centavos: number }) {
  if (centavos === 0) return <span className="font-medium">Confere</span>
  const rotulo = centavos > 0 ? 'Sobra' : 'Falta'
  return (
    <span className={centavos > 0 ? 'font-medium text-ambar' : 'font-medium text-vermelho'}>
      {rotulo} {formatarCentavos(Math.abs(centavos))}
    </span>
  )
}

/** Turnos fechados e diferenças (05-telas-e-fluxos.md §1, `/relatorios/turnos`). Só leitura. */
export function Turnos() {
  const turnos = useTurnosFechados()
  const motel = useMotel()
  const membros = useMembros()

  if (turnos.isPending || motel.isPending || membros.isPending) return <Carregando />
  if (turnos.isError || motel.isError || membros.isError) {
    return (
      <ErroDeLeitura
        texto="Não foi possível ler os turnos."
        aoTentar={() => {
          void turnos.refetch()
          void motel.refetch()
          void membros.refetch()
        }}
      />
    )
  }
  const nomes = new Map(membros.data.map((m) => [m.usuarioId, m.nome]))

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Turnos</h1>
      {turnos.data.length === 0 ? (
        <Vazio texto="Nenhum turno fechado ainda." />
      ) : (
        <ul aria-label="Turnos fechados" className="flex flex-col gap-3">
          {turnos.data.map((t) => {
            const esperado = somaDasFormas(formasDoTurno(t.esperado))
            const declarado = somaDasFormas(formasDoTurno(t.declarado))
            return (
              <li key={t.id} className="flex flex-col gap-1 rounded-lg border border-border p-4">
                <p className="font-medium">{nomes.get(t.operadorId) ?? 'Operador desativado'}</p>
                <p className="text-sm text-muted-foreground">
                  {formatarDataHora(t.abertoEm, motel.data.fuso)} até{' '}
                  {t.fechadoEm ? formatarDataHora(t.fechadoEm, motel.data.fuso) : '—'}
                </p>
                <p>Esperado: {formatarCentavos(esperado)}</p>
                <p>Declarado: {formatarCentavos(declarado)}</p>
                <p>
                  Diferença: <Diferenca centavos={t.diferencaCentavos ?? declarado - esperado} />
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
