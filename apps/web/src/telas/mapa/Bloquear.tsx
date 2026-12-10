import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'

/** "Bloquear para manutenção" (`suite.bloquear`): pede a observação antes de enviar. Montado só enquanto o painel está aberto. */
export function Bloquear({ suiteId }: { suiteId: string }) {
  const [aberto, setAberto] = useState(false)
  const [observacao, setObservacao] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando('suite.bloquear')

  if (!aberto) {
    return (
      <Button type="button" variant="outline" className="min-h-11" onClick={() => setAberto(true)}>
        Bloquear para manutenção
      </Button>
    )
  }

  async function confirmar() {
    const r = ESQUEMAS_DADOS['suite.bloquear'].safeParse({ suiteId, observacao: observacao.trim() })
    if (!r.success) return setAviso('Descreva o motivo do bloqueio.')
    setAviso(null)
    await enviar(r.data)
  }

  return (
    <div className="grid gap-2 rounded-lg border border-border p-3">
      <Label htmlFor="bloqueio-obs">Observação do bloqueio</Label>
      <Input
        id="bloqueio-obs"
        maxLength={200}
        value={observacao}
        onChange={(e) => {
          limpar()
          setAviso(null)
          setObservacao(e.target.value)
        }}
      />
      {(aviso ?? erro) && (
        <p role="alert" className="text-sm text-vermelho">
          {aviso ?? mensagemDeErro(erro!.codigo)}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={() => setAberto(false)}>
          Cancelar
        </Button>
        <BotaoComando type="button" className="min-h-11" enviando={enviando} onClick={() => void confirmar()}>
          Confirmar bloqueio
        </BotaoComando>
      </div>
    </div>
  )
}
