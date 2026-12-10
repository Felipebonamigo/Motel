import { useState } from 'react'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import type { StatusSuite } from '../../dados/tipos.js'
import { Bloquear } from './Bloquear.js'

function ErroDoComando({ codigo }: { codigo: string }) {
  return (
    <p role="alert" className="text-sm text-vermelho">
      {mensagemDeErro(codigo)}
    </p>
  )
}

function IniciarLimpeza({ suiteId }: { suiteId: string }) {
  const [id] = useState(() => crypto.randomUUID())
  const { enviar, enviando, erro } = useComando('suite.iniciar_limpeza')
  return (
    <>
      <BotaoComando className="min-h-11" enviando={enviando} onClick={() => void enviar({ id, suiteId })}>
        Iniciar limpeza
      </BotaoComando>
      {erro && <ErroDoComando codigo={erro.codigo} />}
    </>
  )
}

function ConcluirLimpeza({ suiteId }: { suiteId: string }) {
  const { enviar, enviando, erro } = useComando('suite.concluir_limpeza')
  return (
    <>
      <BotaoComando className="min-h-11" enviando={enviando} onClick={() => void enviar({ suiteId })}>
        Concluir limpeza
      </BotaoComando>
      {erro && <ErroDoComando codigo={erro.codigo} />}
    </>
  )
}

function Liberar({ suiteId }: { suiteId: string }) {
  const { enviar, enviando, erro } = useComando('suite.liberar')
  return (
    <>
      <BotaoComando className="min-h-11" enviando={enviando} onClick={() => void enviar({ suiteId })}>
        Liberar
      </BotaoComando>
      {erro && <ErroDoComando codigo={erro.codigo} />}
    </>
  )
}

/**
 * Painel de suíte sem estadia e fora de `livre` (05 §3): suja, em limpeza e manutenção.
 * `podeLimpar`: todos os papéis; `podeBloquear`: dono, gerente e recepção.
 */
export function PainelFora({
  status,
  suiteId,
  podeBloquear,
}: {
  status: Extract<StatusSuite, 'suja' | 'em_limpeza' | 'manutencao'>
  suiteId: string
  podeBloquear: boolean
}) {
  return (
    <div className="flex flex-col gap-3">
      {status === 'suja' && (
        <>
          <IniciarLimpeza suiteId={suiteId} />
          {podeBloquear && <Bloquear suiteId={suiteId} />}
        </>
      )}
      {status === 'em_limpeza' && <ConcluirLimpeza suiteId={suiteId} />}
      {status === 'manutencao' && (
        <>
          <p className="text-muted-foreground">Suíte bloqueada para manutenção. Ao liberar, ela volta como Suja e passa pela limpeza.</p>
          {podeBloquear && <Liberar suiteId={suiteId} />}
        </>
      )}
    </div>
  )
}
