import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useComando } from '../../comandos/useComando.js'
import type { Estadia, Motel } from '../../dados/tipos.js'
import { valorLocal } from '../tarifas/datas.js'
import { CampoMotivo, QuadroDeAcao } from './AcaoSensivel.js'
import { lerNovaEntrada } from './corrigir-horario.js'

/** Corrige a hora de entrada (`estadia.corrigir_entrada`), na hora do fuso do motel. `agora` é o relógio sincronizado. */
export function CorrigirHorario({ estadia, motel, agora, aoFechar }: { estadia: Estadia; motel: Motel; agora: Date; aoFechar: () => void }) {
  const [valor, setValor] = useState(() => valorLocal(estadia.entradaEm, motel.fuso))
  const [motivoId, setMotivoId] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.corrigir_entrada')
  const mudou = () => {
    limpar()
    setAviso(null)
  }

  async function aoEnviar() {
    const lida = lerNovaEntrada({ valor, fuso: motel.fuso, entradaAtualIso: estadia.entradaEm, agoraIso: agora.toISOString() })
    if ('erro' in lida) return setAviso(lida.erro)
    if (!motivoId) return setAviso('Escolha um motivo.')
    const r = ESQUEMAS_DADOS['estadia.corrigir_entrada'].safeParse({ estadiaId: estadia.id, novaEntradaEm: lida.iso, motivoId })
    if (!r.success) return setAviso('Confira a data e o motivo.')
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) aoFechar()
  }

  return (
    <QuadroDeAcao
      aviso={aviso}
      erroCodigo={erro?.codigo ?? null}
      confirmar="Corrigir entrada"
      enviando={enviando}
      aoEnviar={() => void aoEnviar()}
      aoFechar={aoFechar}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="nova-entrada">Nova entrada</Label>
        <Input
          id="nova-entrada"
          type="datetime-local"
          value={valor}
          onChange={(e) => {
            mudou()
            setValor(e.target.value)
          }}
        />
        <p className="text-sm text-muted-foreground">Hora do motel. A conta é recalculada com o novo horário.</p>
      </div>
      <CampoMotivo
        tipo="correcao_horario"
        valor={motivoId}
        aoMudar={(m) => {
          mudou()
          setMotivoId(m)
        }}
      />
    </QuadroDeAcao>
  )
}
