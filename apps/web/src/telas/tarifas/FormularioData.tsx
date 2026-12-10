import type { ConteudoTabela } from '@gestor/contratos'
import { useId, useState } from 'react'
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
import { instanteLocal, valorLocal } from './datas.js'
import { NOMES_DOS_DIAS } from './faixas.js'

export type DataEspecial = ConteudoTabela['datasEspeciais'][number]

interface Props {
  titulo: string
  inicial: DataEspecial | null
  fuso: string
  aoAplicar: (data: DataEspecial) => void
  aoFechar: () => void
}

/** Data especial (05-telas-e-fluxos.md §6): início e fim na hora do motel, "cobrar como" um dia da semana. */
export function FormularioData({ titulo, inicial, fuso, aoAplicar, aoFechar }: Props) {
  const base = useId()
  const [nome, setNome] = useState(inicial?.nome ?? '')
  const [inicio, setInicio] = useState(inicial ? valorLocal(inicial.inicio, fuso) : '')
  const [fim, setFim] = useState(inicial ? valorLocal(inicial.fim, fuso) : '')
  const [dia, setDia] = useState(inicial?.tratarComoDiaSemana ?? 6)
  const [ruim, setRuim] = useState(false)

  function aplicar(ev: React.FormEvent) {
    ev.preventDefault()
    const i = instanteLocal(inicio, fuso)
    const f = instanteLocal(fim, fuso)
    if (!nome.trim() || !i || !f || f <= i) {
      setRuim(true)
      return
    }
    aoAplicar({ nome: nome.trim(), inicio: i, fim: f, tratarComoDiaSemana: dia as DataEspecial['tratarComoDiaSemana'] })
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={aplicar}>
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>Nesse período, a tabela cobra como o dia da semana escolhido.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={`${base}-nome`}>Nome</Label>
            <Input id={`${base}-nome`} className="h-11" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${base}-inicio`}>Início</Label>
            <Input id={`${base}-inicio`} type="datetime-local" className="h-11" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${base}-fim`}>Fim</Label>
            <Input id={`${base}-fim`} type="datetime-local" className="h-11" value={fim} onChange={(e) => setFim(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${base}-dia`}>Cobrar como</Label>
            <select
              id={`${base}-dia`}
              className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-base"
              value={dia}
              onChange={(e) => setDia(Number(e.target.value) as typeof dia)}
            >
              {NOMES_DOS_DIAS.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          {ruim && (
            <p role="alert" className="text-sm text-vermelho">
              Confira o nome e as datas: o fim precisa ser depois do início.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" className="min-h-11">
              Aplicar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
