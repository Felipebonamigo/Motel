import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CampoDinheiro } from '../../componentes/CampoDinheiro.js'
import { useComando } from '../../comandos/useComando.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { CampoMotivo, QuadroDeAcao } from './AcaoSensivel.js'

/**
 * Desconto ou acréscimo em dinheiro (`estadia.ajustar`; o contrato só tem valor em centavos, sem percentual).
 * Monte-o só enquanto aberto: o id do ajuste nasce com ele.
 */
export function Ajuste({ estadiaId, aoFechar }: { estadiaId: string; aoFechar: () => void }) {
  const [id] = useState(() => crypto.randomUUID())
  const [tipo, setTipo] = useState<'desconto' | 'acrescimo'>('desconto')
  const [valor, setValor] = useState(0)
  const [motivoId, setMotivoId] = useState('')
  const [observacao, setObservacao] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.ajustar')
  const mudou = () => {
    limpar()
    setAviso(null)
  }

  async function aoEnviar() {
    if (valor <= 0) return setAviso('Informe um valor maior que zero.')
    if (!motivoId) return setAviso('Escolha um motivo.')
    const obs = observacao.trim()
    const r = ESQUEMAS_DADOS['estadia.ajustar'].safeParse({
      id,
      estadiaId,
      tipo,
      valorCentavos: valor,
      motivoId,
      ...(obs ? { observacao: obs } : {}),
    })
    if (!r.success) return setAviso('Confira o valor e a observação.')
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) aoFechar()
  }

  const nome = tipo === 'desconto' ? 'desconto' : 'acréscimo'
  return (
    <QuadroDeAcao
      aviso={aviso}
      erroCodigo={erro?.codigo ?? null}
      confirmar={`Aplicar ${nome}`}
      enviando={enviando}
      aoEnviar={() => void aoEnviar()}
      aoFechar={aoFechar}
    >
      <fieldset className="flex gap-4">
        <legend className="mb-1 font-medium">Tipo de ajuste</legend>
        {(
          [
            ['desconto', 'Desconto'],
            ['acrescimo', 'Acréscimo'],
          ] as const
        ).map(([valorTipo, rotulo]) => (
          <label key={valorTipo} className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name="tipo-ajuste"
              checked={tipo === valorTipo}
              onChange={() => {
                mudou()
                setTipo(valorTipo)
                setMotivoId('')
              }}
            />
            {rotulo}
          </label>
        ))}
      </fieldset>
      <CampoDinheiro
        rotulo="Valor"
        valor={valor}
        aoMudar={(n) => {
          mudou()
          setValor(n)
        }}
      />
      <CampoMotivo
        tipo={tipo}
        valor={motivoId}
        aoMudar={(m) => {
          mudou()
          setMotivoId(m)
        }}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="ajuste-obs">Observação (opcional)</Label>
        <Input id="ajuste-obs" maxLength={200} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
      </div>
      {valor > 0 && (
        <p className="text-sm text-muted-foreground">
          {tipo === 'desconto' ? 'Tira' : 'Soma'} {formatarCentavos(valor)} {tipo === 'desconto' ? 'da' : 'à'} conta.
        </p>
      )}
    </QuadroDeAcao>
  )
}
