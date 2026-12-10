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
import { BotaoComando } from '../../comandos/BotaoComando.js'
import { mensagemDeErro } from '../../comandos/mensagens.js'
import { useComando } from '../../comandos/useComando.js'
import { CampoDinheiro } from '../../componentes/CampoDinheiro.js'
import type { FormaPagamento } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { FORMAS } from './resumo.js'

export type PorForma = Record<FormaPagamento, number>

export const ROTULO_FORMA: Record<FormaPagamento, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Débito',
  credito: 'Crédito',
}

export const somaFormas = (v: PorForma) => FORMAS.reduce((s, f) => s + v[f], 0)

export interface ResultadoFechamento {
  esperado: PorForma
  declarado: PorForma
  diferencaCentavos: number
}

/** Contagem por forma e `turno.fechar`. O esperado so aparece na tela de resultado (fechamento cego). */
export function Fechamento({
  aoFechar,
  aoConcluir,
}: {
  aoFechar: () => void
  aoConcluir: (r: ResultadoFechamento) => void
}) {
  const [declarado, setDeclarado] = useState<PorForma>({
    dinheiro: 0,
    pix: 0,
    debito: 0,
    credito: 0,
  })
  const [aviso, setAviso] = useState<string | null>(null)
  const { enviar, enviando, erro, limpar } = useComando<{
    esperado: PorForma
    diferencaCentavos: number
  }>('turno.fechar')

  async function aoEnviar(e: FormEvent) {
    e.preventDefault()
    const r = ESQUEMAS_DADOS['turno.fechar'].safeParse({ declarado })
    if (!r.success) return setAviso('Confira os valores contados.')
    setAviso(null)
    const resposta = await enviar(r.data)
    if (resposta !== undefined) {
      aoConcluir({
        esperado: resposta.esperado,
        declarado,
        diferencaCentavos: resposta.diferencaCentavos,
      })
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={(e) => void aoEnviar(e)}>
          <DialogHeader>
            <DialogTitle>Fechar turno</DialogTitle>
            <DialogDescription>
              Conte e digite o valor por forma de pagamento. A diferença aparece depois de fechar.
            </DialogDescription>
          </DialogHeader>
          {FORMAS.map((f) => (
            <CampoDinheiro
              key={f}
              rotulo={`${ROTULO_FORMA[f]} contado`}
              valor={declarado[f]}
              aoMudar={(n) => {
                limpar()
                setAviso(null)
                setDeclarado((d) => ({ ...d, [f]: n }))
              }}
            />
          ))}
          <p className="text-sm text-muted-foreground">
            Total contado: {formatarCentavos(somaFormas(declarado))}
          </p>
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
              Fechar turno
            </BotaoComando>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
