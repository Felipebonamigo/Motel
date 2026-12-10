import { useId, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useMotivos } from '../../dados/consultas.js'
import type { TipoMotivo } from '../../dados/tipos.js'

/** Lista de motivos ativos do tipo certo (04 §5: o servidor recusa motivo de outro tipo). Exigir a escolha é de quem usa. */
export function CampoMotivo({ tipo, valor, aoMudar }: { tipo: TipoMotivo; valor: string; aoMudar: (id: string) => void }) {
  const id = useId()
  const motivos = useMotivos(tipo)
  const opcoes = (motivos.data ?? []).filter((m) => m.ativo)
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Motivo</Label>
      <select
        id={id}
        className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
      >
        <option value="" className="text-black">
          Escolha um motivo
        </option>
        {opcoes.map((m) => (
          <option key={m.id} value={m.id} className="text-black">
            {m.descricao}
          </option>
        ))}
      </select>
      {motivos.isError && (
        <p role="alert" className="text-sm text-vermelho">
          Não foi possível carregar os motivos.
        </p>
      )}
      {motivos.isSuccess && opcoes.length === 0 && (
        <p className="text-sm text-muted-foreground">Não há motivo cadastrado para esta ação. Peça a um gerente para cadastrar.</p>
      )}
    </div>
  )
}

/**
 * Moldura comum das ações sensíveis da estadia: campos, aviso de campo ou erro do comando, e o botão que
 * confirma. A aprovação por PIN, quando a API a exige, vem do `useComando` de quem monta o formulário.
 */
export function QuadroDeAcao({
  children,
  aviso,
  erroCodigo,
  confirmar,
  enviando,
  travado = false,
  aoEnviar,
  aoFechar,
}: {
  children: ReactNode
  aviso: string | null
  erroCodigo: string | null
  confirmar: string
  enviando: boolean
  travado?: boolean
  aoEnviar: () => void
  aoFechar: () => void
}) {
  const mensagem = aviso ?? (erroCodigo ? mensagemDeErro(erroCodigo) : null)
  return (
    <form
      noValidate
      className="grid gap-3 rounded-lg border border-border p-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        aoEnviar()
      }}
    >
      {children}
      {mensagem && (
        <p role="alert" className="text-sm text-vermelho">
          {mensagem}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
          Voltar
        </Button>
        <BotaoComando type="submit" className="min-h-11" enviando={enviando} disabled={travado}>
          {confirmar}
        </BotaoComando>
      </div>
    </form>
  )
}
