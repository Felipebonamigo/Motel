import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState } from 'react'
import { Label } from '@/components/ui/label'
import { useComando } from '../../comandos/useComando.js'
import { Carregando, ErroDeLeitura } from '../../componentes/EstadosDeTela.js'
import { useSuites } from '../../dados/consultas.js'
import type { Estadia, Motel } from '../../dados/tipos.js'
import { CampoMotivo, QuadroDeAcao } from './AcaoSensivel.js'
import { suitesParaTroca } from './troca.js'

/**
 * Troca de suíte (`estadia.trocar_suite`). Mesma categoria passa direto; outra categoria pede aprovação
 * (a API devolve `APROVACAO_NECESSARIA` e o `useComando` abre o PIN) e a tela pergunta da tarifa.
 */
export function TrocarSuite({ estadia, motel, aoFechar, aoTrocar }: { estadia: Estadia; motel: Motel; aoFechar: () => void; aoTrocar: () => void }) {
  const suites = useSuites()
  const [destinoId, setDestinoId] = useState('')
  const [manter, setManter] = useState(true)
  const [motivoId, setMotivoId] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('estadia.trocar_suite')
  const mudou = () => {
    limpar()
    setAviso(null)
  }

  if (suites.isError) return <ErroDeLeitura texto="Não foi possível ler as suítes." aoTentar={() => void suites.refetch()} />
  if (suites.isPending) return <Carregando />
  const atual = suites.data.find((s) => s.id === estadia.suiteId)
  if (!atual) return <p role="alert">Não encontramos a suíte da estadia. Atualize a tela.</p>
  const opcoes = suitesParaTroca(suites.data, atual)
  const escolhida = opcoes.find((o) => o.suite.id === destinoId)
  // modo "contratado" nunca recalcula (a API recusa com TROCA_EXIGE_MANTER_TARIFA)
  const podeRecalcular = motel.modoCobranca !== 'contratado'

  async function aoEnviar() {
    if (!escolhida) return setAviso('Escolha a suíte de destino.')
    if (!motivoId) return setAviso('Escolha um motivo.')
    const r = ESQUEMAS_DADOS['estadia.trocar_suite'].safeParse({
      estadiaId: estadia.id,
      novaSuiteId: escolhida.suite.id,
      manterTarifa: escolhida.outraCategoria ? manter || !podeRecalcular : true,
      motivoId,
    })
    if (!r.success) return setAviso('Confira a suíte e o motivo.')
    setAviso(null)
    if ((await enviar(r.data)) !== undefined) aoTrocar()
  }

  return (
    <QuadroDeAcao
      aviso={aviso}
      erroCodigo={erro?.codigo ?? null}
      confirmar="Confirmar troca"
      enviando={enviando}
      aoEnviar={() => void aoEnviar()}
      aoFechar={aoFechar}
    >
      {opcoes.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma suíte livre para receber a estadia.</p>
      ) : (
        <div className="grid gap-1.5">
          <Label htmlFor="troca-destino">Nova suíte</Label>
          <select
            id="troca-destino"
            className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm"
            value={destinoId}
            onChange={(e) => {
              mudou()
              setDestinoId(e.target.value)
            }}
          >
            <option value="" className="text-black">
              Escolha a suíte
            </option>
            {opcoes.map((o) => (
              <option key={o.suite.id} value={o.suite.id} className="text-black">
                {o.suite.nome}
              </option>
            ))}
          </select>
          {escolhida?.outraCategoria && (
            <p className="text-sm text-muted-foreground">Outra categoria: a troca precisa da aprovação de um gerente.</p>
          )}
        </div>
      )}
      {escolhida?.outraCategoria && (
        <fieldset className="grid gap-1">
          <legend className="mb-1 font-medium">Manter a tarifa atual ou recalcular pela nova categoria?</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name="troca-tarifa"
              checked={manter || !podeRecalcular}
              onChange={() => {
                mudou()
                setManter(true)
              }}
            />
            Manter a tarifa atual
          </label>
          {podeRecalcular && (
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="troca-tarifa"
                checked={!manter}
                onChange={() => {
                  mudou()
                  setManter(false)
                }}
              />
              Recalcular pela nova categoria
            </label>
          )}
        </fieldset>
      )}
      <CampoMotivo
        tipo="troca_suite"
        valor={motivoId}
        aoMudar={(m) => {
          mudou()
          setMotivoId(m)
        }}
      />
    </QuadroDeAcao>
  )
}
