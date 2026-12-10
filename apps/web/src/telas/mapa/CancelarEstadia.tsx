import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState } from 'react'
import { useComando } from '../../comandos/useComando.js'
import { CampoMotivo, QuadroDeAcao } from './AcaoSensivel.js'

/**
 * Cancelamento (`estadia.cancelar`): só sem consumo lançado (a API recusa com `CANCELAMENTO_COM_CONSUMO`;
 * aqui a tela já trava). A suíte vai para Suja.
 */
export function CancelarEstadia({
  estadiaId,
  suiteNome,
  temConsumo,
  aoFechar,
  aoCancelar,
}: {
  estadiaId: string
  suiteNome: string
  temConsumo: boolean
  aoFechar: () => void
  aoCancelar: () => void
}) {
  const [motivoId, setMotivoId] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.cancelar')

  async function aoEnviar() {
    if (!motivoId) return setAviso('Escolha um motivo.')
    const r = ESQUEMAS_DADOS['estadia.cancelar'].safeParse({ estadiaId, motivoId })
    if (!r.success) return setAviso('Confira o motivo.')
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) aoCancelar()
  }

  return (
    <QuadroDeAcao
      aviso={aviso}
      erroCodigo={erro?.codigo ?? null}
      confirmar="Confirmar cancelamento"
      enviando={enviando}
      travado={temConsumo}
      aoEnviar={() => void aoEnviar()}
      aoFechar={aoFechar}
    >
      <p className="font-medium">Cancelar a estadia da suíte {suiteNome}? A suíte vai para Suja. Não dá para desfazer.</p>
      {temConsumo && <p className="text-sm text-vermelho">Estorne os consumos antes de cancelar a estadia.</p>}
      <CampoMotivo
        tipo="cancelamento"
        valor={motivoId}
        aoMudar={(m) => {
          limpar()
          setAviso(null)
          setMotivoId(m)
        }}
      />
    </QuadroDeAcao>
  )
}
