import { resolverPermissao } from '@gestor/contratos'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { StatusSuite } from '../../componentes/StatusSuite.js'
import type { Estadia, Motel, Suite } from '../../dados/tipos.js'
import { useSessao } from '../../sessao/SessaoProvider.js'
import { PainelFora } from './PainelFora.js'
import { PainelLivre } from './PainelLivre.js'
import { PainelOcupada } from './PainelOcupada.js'

/** Painel da suíte (05 §3). Livre, ocupada, conta solicitada, suja, em limpeza e manutenção; trocar suíte, ajustes e cancelar chegam na tarefa 16. */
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
  const podeBloquear = papel !== null && resolverPermissao('suite.bloquear', papel, {}) === 'direto'
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Suíte {suite.nome}</DialogTitle>
          <DialogDescription className="flex items-center gap-3">
            {categoria}
            <StatusSuite status={suite.status} />
          </DialogDescription>
        </DialogHeader>
        {estadia && papel !== 'camareira' && <PainelOcupada estadia={estadia} motel={motel} agora={agora} />}
        {suite.status === 'livre' && (
          <PainelLivre
            suite={suite}
            motel={motel}
            agora={agora}
            turnoAberto={turnoAberto}
            podeAbrir={podeBloquear}
            aoRegistrar={aoFechar}
          />
        )}
        {(suite.status === 'suja' || suite.status === 'em_limpeza' || suite.status === 'manutencao') && (
          <PainelFora status={suite.status} suiteId={suite.id} podeBloquear={podeBloquear} />
        )}
      </DialogContent>
    </Dialog>
  )
}
