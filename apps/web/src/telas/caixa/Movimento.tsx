import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { CampoDinheiro } from '../../componentes/CampoDinheiro.js'
import { useMotivos } from '../../dados/consultas.js'
import type { MovimentoCaixa } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'

export type TipoMovimento = MovimentoCaixa['tipo']

export const ROTULO_MOVIMENTO: Record<TipoMovimento, string> = {
  sangria: 'Sangria',
  suprimento: 'Suprimento',
  despesa: 'Despesa',
}

/**
 * Sangria, suprimento ou despesa (`caixa.movimentar`). Sangria e despesa exigem motivo do mesmo tipo;
 * suprimento nao tem tipo de motivo. A aprovacao por PIN (recepcao) vem do `useComando`.
 * Monte-o so enquanto aberto: o id do movimento nasce com ele.
 */
export function Movimento({ tipo, aoFechar }: { tipo: TipoMovimento; aoFechar: () => void }) {
  const [id] = useState(() => crypto.randomUUID())
  const motivos = useMotivos(tipo === 'suprimento' ? undefined : tipo)
  const [valor, setValor] = useState(0)
  const [motivoId, setMotivoId] = useState('')
  const [observacao, setObservacao] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('caixa.movimentar')
  const rotulo = ROTULO_MOVIMENTO[tipo]
  const exigeMotivo = tipo !== 'suprimento'
  const opcoes = (motivos.data ?? []).filter((m) => m.ativo)

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    const obs = observacao.trim()
    const r = ESQUEMAS_DADOS['caixa.movimentar'].safeParse({
      id,
      tipo,
      valorCentavos: valor,
      ...(motivoId ? { motivoId } : {}),
      ...(obs ? { observacao: obs } : {}),
    })
    if (!r.success) return setAviso('Informe um valor maior que zero.')
    if (exigeMotivo && !motivoId) return setAviso('Escolha um motivo.')
    setAviso(null)
    const resposta = await enviar(r.data)
    if (resposta !== undefined) aoFechar()
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={(e) => void aoEnviar(e)}>
          <DialogHeader>
            <DialogTitle>{rotulo}</DialogTitle>
            <DialogDescription>
              {valor > 0
                ? `${rotulo} de ${formatarCentavos(valor)} no caixa.`
                : `Informe o valor do ${rotulo.toLowerCase()}.`}
            </DialogDescription>
          </DialogHeader>
          <CampoDinheiro
            rotulo="Valor"
            valor={valor}
            aoMudar={(n) => {
              limpar()
              setAviso(null)
              setValor(n)
            }}
          />
          {(exigeMotivo || opcoes.length > 0) && (
            <div className="grid gap-1.5">
              <Label htmlFor="mov-motivo">Motivo</Label>
              <select
                id="mov-motivo"
                className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm"
                value={motivoId}
                onChange={(e) => {
                  limpar()
                  setAviso(null)
                  setMotivoId(e.target.value)
                }}
              >
                <option value="" className="text-black">
                  {exigeMotivo ? 'Escolha um motivo' : 'Sem motivo'}
                </option>
                {opcoes.map((m) => (
                  <option key={m.id} value={m.id} className="text-black">
                    {m.descricao}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="mov-obs">Observação (opcional)</Label>
            <Input
              id="mov-obs"
              maxLength={200}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
            />
          </div>
          {(aviso ?? erro) && (
            <p role="alert" className="text-sm text-vermelho">
              {aviso ?? mensagemDeErro(erro!.codigo)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
              Cancelar
            </Button>
            <BotaoComando type="submit" className="min-h-11" enviando={enviando}>
              Registrar {rotulo.toLowerCase()}
            </BotaoComando>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
