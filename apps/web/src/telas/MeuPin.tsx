import { ESQUEMAS_DADOS } from '@gestor/contratos'
import { useState, type FormEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../comandos/BotaoComando.js'
import { mensagemDeErro } from '../comandos/mensagens.js'
import { useComando } from '../comandos/useComando.js'

/** Define ou troca o PIN do próprio usuário (05-telas-e-fluxos.md §1, `/meu-pin`). PIN só vive nos campos, nunca em estado global. */
export function MeuPin() {
  const [pin, setPin] = useState('')
  const [repeticao, setRepeticao] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  const { enviar, enviando, erro, limpar } = useComando('membro.definir_pin')

  function mudar(setar: (v: string) => void, valor: string) {
    limpar()
    setAviso(null)
    setSalvo(false)
    setar(valor)
  }

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    setSalvo(false)
    if (!ESQUEMAS_DADOS['membro.definir_pin'].safeParse({ pin }).success) {
      setAviso('O PIN deve ter de 4 a 8 dígitos.')
      return
    }
    if (pin !== repeticao) {
      setAviso('Os dois PINs não conferem.')
      return
    }
    setAviso(null)
    const resposta = await enviar({ pin })
    if (resposta !== undefined) {
      setPin('')
      setRepeticao('')
      setSalvo(true)
    }
  }

  return (
    <section className="mx-auto flex max-w-sm flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Meu PIN</h1>
      <p className="text-sm text-muted-foreground">
        O PIN autoriza ações que a recepção não faz sozinha. Use de 4 a 8 dígitos.
      </p>
      <form noValidate className="grid gap-4" onSubmit={(e) => void aoEnviar(e)}>
        <div className="grid gap-1.5">
          <Label htmlFor="pin-novo">Novo PIN</Label>
          <Input
            id="pin-novo"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            className="h-11"
            value={pin}
            onChange={(e) => mudar(setPin, e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pin-repeticao">Repita o PIN</Label>
          <Input
            id="pin-repeticao"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            className="h-11"
            value={repeticao}
            onChange={(e) => mudar(setRepeticao, e.target.value)}
          />
        </div>
        {(aviso ?? erro) && (
          <p role="alert" className="text-sm text-vermelho">
            {aviso ?? mensagemDeErro(erro!.codigo)}
          </p>
        )}
        {salvo && <p role="status">PIN salvo.</p>}
        <BotaoComando type="submit" enviando={enviando} className="min-h-11">
          Salvar PIN
        </BotaoComando>
      </form>
    </section>
  )
}
