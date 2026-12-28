import { resolverPermissao } from '@gestor/contratos'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useHaComandoEmCurso } from '../../comandos/em-curso.js'
import { StatusSuite } from '../../componentes/StatusSuite.js'
import type { Estadia, Motel, Suite } from '../../dados/tipos.js'
import { agoraSincronizado } from '../../dados/relogio.js'
import { formatarCentavos } from '../../formato/dinheiro.js'
import { montarRecibo } from '../../impressao/documentos.js'
import { imprimir } from '../../impressao/imprimir.js'
import { useSessao } from '../../sessao/SessaoProvider.js'
import { PainelFora } from './PainelFora.js'
import { PainelLivre } from './PainelLivre.js'
import { PainelOcupada } from './PainelOcupada.js'
import type { LinhaDaConta } from './linhas-da-conta.js'
import type { Encerramento } from './Receber.js'

/** Painel da suíte (05 §3). Livre, ocupada, conta solicitada, suja, em limpeza e manutenção; a estadia ocupada traz ajustes, estorno, troca, correção de horário e cancelamento. */
export function PainelDaSuite({
  suite,
  categoria,
  estadia,
  motel,
  agora,
  turnoAberto,
  aoFechar,
}: {
  suite: Suite
  categoria: string
  estadia: Estadia | undefined
  motel: Motel
  agora: Date
  turnoAberto: boolean
  aoFechar: () => void
}) {
  const papel = useSessao().papel
  // Esc, toque fora ou X com envio em voo desmontaria o painel e perderia o resultado (troco do encerramento).
  const enviando = useHaComandoEmCurso()
  // A estadia some da lista ao encerrar: o recibo (troco em destaque) vive aqui, não no painel dela.
  const [recibo, setRecibo] = useState<{ encerramento: Encerramento; linhas: LinhaDaConta[] } | null>(null)
  const encerramento = recibo?.encerramento ?? null
  const podeBloquear = papel !== null && resolverPermissao('suite.bloquear', papel, {}) === 'direto'
  const podeAbrir = papel !== null && resolverPermissao('estadia.abrir', papel, {}) === 'direto'
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !enviando && aoFechar()}>
      {/* 05 §3: lateral no computador, tela cheia no celular */}
      <DialogContent className="inset-y-0 right-0 left-auto h-dvh max-w-full translate-x-0 translate-y-0 content-start overflow-y-auto rounded-none data-open:slide-in-from-right-8 data-open:zoom-in-100 data-closed:zoom-out-100 sm:max-w-full md:max-w-md">
        <DialogHeader>
          <DialogTitle>Suíte {suite.nome}</DialogTitle>
          <DialogDescription className="flex items-center gap-3">
            {categoria}
            <StatusSuite status={suite.status} />
          </DialogDescription>
        </DialogHeader>
        {encerramento && (
          <div role="status" className="flex flex-col gap-3">
            <p className="text-lg font-semibold">Estadia encerrada</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt>Total da conta</dt>
              <dd className="text-right tabular-nums">{formatarCentavos(encerramento.totalCentavos)}</dd>
              <dt>Troco</dt>
              <dd data-testid="troco-recibo" className="text-right text-2xl font-bold tabular-nums">
                {formatarCentavos(encerramento.trocoCentavos)}
              </dd>
            </dl>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() =>
                imprimir(
                  montarRecibo({
                    motel,
                    suiteNome: suite.nome,
                    agora: agoraSincronizado(),
                    linhas: recibo!.linhas,
                    totalCentavos: encerramento.totalCentavos,
                    pagamentos: encerramento.pagamentos,
                    trocoCentavos: encerramento.trocoCentavos,
                  }),
                )
              }
            >
              Imprimir recibo
            </Button>
            <Button type="button" className="min-h-11" onClick={aoFechar}>
              Fechar painel
            </Button>
          </div>
        )}
        {!encerramento && estadia && papel !== 'camareira' && (
          <PainelOcupada
            estadia={estadia}
            suiteNome={suite.nome}
            motel={motel}
            agora={agora}
            turnoAberto={turnoAberto}
            aoEncerrar={(encerramento, linhas) => setRecibo({ encerramento, linhas })}
            aoSair={aoFechar}
          />
        )}
        {!encerramento && suite.status === 'livre' && (
          <PainelLivre
            suite={suite}
            motel={motel}
            agora={agora}
            turnoAberto={turnoAberto}
            podeAbrir={podeAbrir}
            aoRegistrar={aoFechar}
          />
        )}
        {!encerramento && (suite.status === 'suja' || suite.status === 'em_limpeza' || suite.status === 'manutencao') && (
          <PainelFora status={suite.status} suiteId={suite.id} podeBloquear={podeBloquear} />
        )}
      </DialogContent>
    </Dialog>
  )
}
