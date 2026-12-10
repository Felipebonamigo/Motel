import { AlertTriangle, Inbox, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** Estados obrigatorios de tela (05-telas-e-fluxos.md §7). O "sem conexao" e a faixa global da casca. */
export function Carregando() {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2 p-6 text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      <span>Carregando…</span>
    </div>
  )
}

export function Vazio({ texto, acao }: { texto: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 p-6 text-muted-foreground">
      <p className="flex items-center gap-2">
        <Inbox className="size-4" aria-hidden />
        {texto}
      </p>
      {acao}
    </div>
  )
}

export function ErroDeLeitura({ aoTentar, texto = 'Não foi possível carregar os dados.' }: { aoTentar: () => void; texto?: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-6">
      <p className="flex items-center gap-2">
        <AlertTriangle className="size-4 text-vermelho" aria-hidden />
        {texto}
      </p>
      <Button type="button" variant="outline" className="min-h-11 px-4" onClick={aoTentar}>
        Tentar de novo
      </Button>
    </div>
  )
}
