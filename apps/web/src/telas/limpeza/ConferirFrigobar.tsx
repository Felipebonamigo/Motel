import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LancarConsumo } from '../mapa/LancarConsumo.js'

/** Conferir frigobar (05 §4): lista de produtos sem preço; lança consumo na estadia aberta com a conta pedida. */
export function ConferirFrigobar({
  suiteNome,
  estadiaId,
}: {
  suiteNome: string
  estadiaId: string
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <Button type="button" className="min-h-11 px-4" onClick={() => setAberto(true)}>
        Conferir frigobar
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Frigobar da suíte {suiteNome}</DialogTitle>
            <DialogDescription>Toque nos produtos que faltam no frigobar.</DialogDescription>
          </DialogHeader>
          <LancarConsumo semPreco estadiaId={estadiaId} aoFechar={() => setAberto(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}
