import { useConexao, type EstadoConexao } from '../dados/conexao.js'

const ROTULO: Record<EstadoConexao, string> = { conectado: 'Conectado', reconectando: 'Reconectando', sem_conexao: 'Sem conexão' }
const PONTO: Record<EstadoConexao, string> = { conectado: 'bg-verde', reconectando: 'bg-ambar', sem_conexao: 'bg-vermelho' }

/** Ponto + rotulo no cabecalho (verde/ambar/vermelho), 05-telas-e-fluxos.md §3. */
export function IndicadorConexao() {
  const estado = useConexao()
  return (
    <span role="status" aria-label="Conexão" className="inline-flex items-center gap-2 text-sm">
      <span className={`size-2.5 rounded-full ${PONTO[estado]}`} aria-hidden />
      {ROTULO[estado]}
    </span>
  )
}

/** Faixa fixa so quando nao ha conexao; com ela os botoes de comando ficam desabilitados (BotaoComando). */
export function FaixaConexao() {
  if (useConexao() !== 'sem_conexao') return null
  return (
    <div role="alert" className="border-b border-vermelho bg-vermelho/15 px-4 py-2 text-sm font-medium">
      Sem conexão: os dados podem estar desatualizados
    </div>
  )
}
