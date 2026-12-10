import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMembros } from '../dados/consultas.js'
import type { Aprovacao } from './enviar.js'
import type { PontoDeAprovacao } from './controle.js'

const Contexto = createContext<PontoDeAprovacao | null>(null)

export function useAprovacao(): PontoDeAprovacao {
  const c = useContext(Contexto)
  if (!c) throw new Error('useAprovacao fora de <ProvedorAprovacao>')
  return c
}

interface Pedido {
  rodada: number
  erro: string | null
  enviado: boolean
}

/**
 * Dono do dialogo "Aprovação do gerente". O PIN vive so no estado local do formulario e na chamada que o
 * entrega ao envio: nunca em contexto, log ou armazenamento do navegador.
 */
export function ProvedorAprovacao({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<Pedido | null>(null)
  const resolver = useRef<((a: Aprovacao | null) => void) | null>(null)
  const rodada = useRef(0)

  const pedir = useCallback((erro: string | null) => {
    resolver.current?.(null)
    return new Promise<Aprovacao | null>((resolve) => {
      resolver.current = resolve
      rodada.current += 1
      setPedido({ rodada: rodada.current, erro, enviado: false })
    })
  }, [])

  const fechar = useCallback(() => {
    resolver.current = null
    setPedido(null)
  }, [])

  const ponto = useMemo(() => ({ pedir, fechar }), [pedir, fechar])

  const responder = (a: Aprovacao | null) => {
    const r = resolver.current
    resolver.current = null
    if (a) setPedido((p) => (p ? { ...p, enviado: true } : p))
    else setPedido(null)
    r?.(a)
  }

  return (
    <Contexto.Provider value={ponto}>
      {children}
      {pedido && <DialogoAprovacao key={pedido.rodada} pedido={pedido} aoResponder={responder} />}
    </Contexto.Provider>
  )
}

function DialogoAprovacao({ pedido, aoResponder }: { pedido: Pedido; aoResponder: (a: Aprovacao | null) => void }) {
  const membros = useMembros()
  const aprovadores = (membros.data ?? []).filter((m) => m.ativo && (m.papel === 'dono' || m.papel === 'gerente') && m.temPin)
  const [escolhido, setEscolhido] = useState<string>('')
  const [pin, setPin] = useState('')
  const aprovadorId = escolhido || aprovadores[0]?.usuarioId || ''
  const semPin = !membros.isPending && aprovadores.length === 0

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoResponder(null)}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (aprovadorId && pin) aoResponder({ aprovadorId, pin })
          }}
        >
          <DialogHeader>
            <DialogTitle>Aprovação do gerente</DialogTitle>
            <DialogDescription>Esta ação precisa do PIN de um gerente ou do dono.</DialogDescription>
          </DialogHeader>
          {membros.isPending && <p>Carregando…</p>}
          {membros.isError && <p role="alert">Não foi possível carregar os gerentes.</p>}
          {semPin && (
            <p role="alert">
              Nenhum gerente definiu PIN. Peça a um gerente para definir em <a href="/meu-pin" className="underline">/meu-pin</a>.
            </p>
          )}
          {aprovadores.length > 0 && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="aprovador">Quem aprova</Label>
                <select
                  id="aprovador"
                  className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm"
                  value={aprovadorId}
                  onChange={(e) => setEscolhido(e.target.value)}
                >
                  {aprovadores.map((m) => (
                    <option key={m.usuarioId} value={m.usuarioId} className="text-black">
                      {m.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="pin">PIN</Label>
                <Input
                  id="pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                />
              </div>
            </>
          )}
          {pedido.erro && (
            <p role="alert" className="text-destructive">
              {pedido.erro}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => aoResponder(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!aprovadorId || !pin || pedido.enviado}>
              {pedido.enviado ? 'Verificando…' : 'Aprovar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
