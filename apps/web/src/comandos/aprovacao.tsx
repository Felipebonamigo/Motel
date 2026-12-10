import { Link } from 'react-router'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useMembros } from '../dados/consultas.js'
import type { PontoDeAprovacao } from './controle.js'
import type { Aprovacao } from './enviar.js'
import { criarPontoDeAprovacao, type PedidoAprovacao } from './ponto-aprovacao.js'

const Contexto = createContext<PontoDeAprovacao | null>(null)

export function useAprovacao(): PontoDeAprovacao {
  const c = useContext(Contexto)
  if (!c) throw new Error('useAprovacao fora de <ProvedorAprovacao>')
  return c
}

/**
 * Dono do dialogo "Aprovação do gerente". O PIN vive so no estado local do formulario e na chamada que o
 * entrega ao envio: nunca em contexto, log ou armazenamento do navegador.
 */
export function ProvedorAprovacao({ children }: { children: ReactNode }) {
  const [pedido, setPedido] = useState<PedidoAprovacao | null>(null)
  const [ponto] = useState(() => criarPontoDeAprovacao(setPedido))
  return (
    <Contexto.Provider value={ponto}>
      {children}
      {pedido && <DialogoAprovacao key={pedido.rodada} pedido={pedido} aoResponder={ponto.responder} />}
    </Contexto.Provider>
  )
}

function DialogoAprovacao({ pedido, aoResponder }: { pedido: PedidoAprovacao; aoResponder: (a: Aprovacao | null) => void }) {
  const membros = useMembros()
  const aprovadores = (membros.data ?? []).filter((m) => m.ativo && (m.papel === 'dono' || m.papel === 'gerente') && m.temPin)
  const [escolhido, setEscolhido] = useState<string>(pedido.aprovadorInicial ?? '')
  const [pin, setPin] = useState('')
  const [formato, setFormato] = useState(false)
  const aprovadorId = escolhido || aprovadores[0]?.usuarioId || ''
  const semPin = !membros.isPending && aprovadores.length === 0

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoResponder(null)}>
      <DialogContent>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!aprovadorId) return
            if (!/^\d{4,8}$/.test(pin)) return setFormato(true)
            aoResponder({ aprovadorId, pin })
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
              Nenhum gerente definiu PIN. Peça a um gerente para definir em <Link to="/meu-pin" className="underline">/meu-pin</Link>.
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
                  pattern="\d{4,8}"
                  maxLength={8}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value)
                    setFormato(false)
                  }}
                />
                {formato && <p role="alert" className="text-destructive">O PIN tem de 4 a 8 números.</p>}
              </div>
            </>
          )}
          {pedido.erro && !formato && (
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
