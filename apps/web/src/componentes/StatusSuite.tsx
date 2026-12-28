import { BedDouble, BrushCleaning, Circle, Droplet, Receipt, Wrench, type LucideIcon } from 'lucide-react'
import type { StatusSuite as Status } from '../dados/tipos.js'

// 01-glossario-e-estados.md §5: rotulo + icone + cor. Nunca so cor.
const VISUAL: Record<Status, { rotulo: string; Icone: LucideIcon; cor: string; cartao: string }> = {
  livre: { rotulo: 'Livre', Icone: Circle, cor: 'text-verde', cartao: 'border-verde/50 bg-verde/10 hover:bg-verde/20' },
  ocupada: { rotulo: 'Ocupada', Icone: BedDouble, cor: 'text-vermelho', cartao: 'border-vermelho/50 bg-vermelho/10 hover:bg-vermelho/20' },
  conta_solicitada: { rotulo: 'Conta', Icone: Receipt, cor: 'text-ambar', cartao: 'border-ambar/50 bg-ambar/10 hover:bg-ambar/20' },
  suja: { rotulo: 'Suja', Icone: Droplet, cor: 'text-marrom', cartao: 'border-marrom/50 bg-marrom/10 hover:bg-marrom/20' },
  em_limpeza: { rotulo: 'Limpando', Icone: BrushCleaning, cor: 'text-azul', cartao: 'border-azul/50 bg-azul/10 hover:bg-azul/20' },
  manutencao: { rotulo: 'Manutenção', Icone: Wrench, cor: 'text-cinza', cartao: 'border-cinza/50 bg-cinza/10 hover:bg-cinza/20' },
}

export function rotuloDoStatus(status: Status): string {
  return VISUAL[status].rotulo
}

/** Borda e fundo do cartao no mapa, para reconhecer o status de longe (o rotulo e o icone continuam). */
export function corDoCartao(status: Status): string {
  return VISUAL[status].cartao
}

export function StatusSuite({ status }: { status: Status }) {
  const { rotulo, Icone, cor } = VISUAL[status]
  return (
    <span data-status={status} className={`inline-flex items-center gap-1.5 font-medium ${cor}`}>
      <Icone className="size-4" aria-hidden />
      {rotulo}
    </span>
  )
}
