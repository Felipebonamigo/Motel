import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState } from 'react'
import { useComando } from '../../comandos/useComando.js'
import type { Consumo } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { CampoMotivo, QuadroDeAcao } from './AcaoSensivel.js'

/** Estorno de um consumo (`estadia.estornar_consumo`): o item continua na conta, riscado, e o valor sai do total. */
export function EstornarConsumo({ consumo, aoFechar }: { consumo: Consumo; aoFechar: () => void }) {
  const [motivoId, setMotivoId] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.estornar_consumo')

  async function aoEnviar() {
    if (!motivoId) return setAviso('Escolha um motivo.')
    const r = ESQUEMAS_DADOS['estadia.estornar_consumo'].safeParse({ consumoId: consumo.id, motivoId })
    if (!r.success) return setAviso('Confira o motivo.')
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) aoFechar()
  }

  return (
    <QuadroDeAcao
      aviso={aviso}
      erroCodigo={erro?.codigo ?? null}
      confirmar="Confirmar estorno"
      enviando={enviando}
      aoEnviar={() => void aoEnviar()}
      aoFechar={aoFechar}
    >
      <p className="font-medium">
        Estornar {consumo.descricao} × {consumo.quantidade} ({formatarCentavos(consumo.totalCentavos)})? O valor sai da conta.
      </p>
      <CampoMotivo
        tipo="estorno"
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
