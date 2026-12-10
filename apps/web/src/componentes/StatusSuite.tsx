import { BedDouble, BrushCleaning, Circle, Droplet, Receipt, Wrench, type LucideIcon } from 'lucide-react'
import type { StatusSuite as Status } from '../dados/tipos.js'

// 01-glossario-e-estados.md §5: rotulo + icone + cor. Nunca so cor.
const VISUAL: Record<Status, { rotulo: string; Icone: LucideIcon; cor: string }> = {
  livre: { rotulo: 'Livre', Icone: Circle, cor: 'text-verde' },
  ocupada: { rotulo: 'Ocupada', Icone: BedDouble, cor: 'text-vermelho' },
  conta_solicitada: { rotulo: 'Conta', Icone: Receipt, cor: 'text-ambar' },
  suja: { rotulo: 'Suja', Icone: Droplet, cor: 'text-marrom' },
  em_limpeza: { rotulo: 'Limpando', Icone: BrushCleaning, cor: 'text-azul' },
  manutencao: { rotulo: 'Manutenção', Icone: Wrench, cor: 'text-cinza' },
}

export function rotuloDoStatus(status: Status): string {
  return VISUAL[status].rotulo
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
