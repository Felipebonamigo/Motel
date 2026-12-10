import { useState } from 'react'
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
import { useSessao } from '../../sessao/SessaoProvider.js'

/** Publicar o rascunho: só o dono (04 `tabela.publicar`). `bloqueio` = motivo para o botão ficar desabilitado. */
export function Publicar({
  rascunhoId,
  versao,
  bloqueio,
}: {
  rascunhoId: string
  versao: number
  bloqueio: string | null
}) {
  const { papel } = useSessao()
  const publicar = useComando('tabela.publicar')
  const [confirmando, setConfirmando] = useState(false)
  if (papel !== 'dono') return null

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        className="min-h-11"
        disabled={bloqueio !== null}
        onClick={() => setConfirmando(true)}
      >
        Publicar
      </Button>
      {bloqueio && <p className="text-sm text-muted-foreground">{bloqueio}</p>}
      {confirmando && (
        <Dialog
          open
          onOpenChange={(aberto) => {
            if (aberto) return
            setConfirmando(false)
            publicar.limpar()
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Publicar a versão {versao}?</DialogTitle>
              <DialogDescription>
                A tabela publicada passa a valer para novas estadias. Estadias em andamento
                continuam na tabela antiga.
              </DialogDescription>
            </DialogHeader>
            {publicar.erro && (
              <p role="alert" className="text-sm text-vermelho">
                {mensagemDeErro(publicar.erro.codigo)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setConfirmando(false)}
              >
                Cancelar
              </Button>
              <BotaoComando
                type="button"
                className="min-h-11"
                enviando={publicar.enviando}
                onClick={() => void publicar.enviar({ id: rascunhoId })}
              >
                Confirmar publicação
              </BotaoComando>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
