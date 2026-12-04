import type { Papel } from '@gestor/contratos'
import type { Sql } from '../banco.js'

export interface EventoNovo {
  tipo: string
  entidadeTipo: string
  entidadeId: string
  suiteId?: string
  payload?: object
}

/** O que o pipeline entrega a cada manipulador (04-comandos-e-api.md §2). */
export interface Contexto {
  /** Transacao ja com o motel fixado. */
  tx: Sql
  motelId: string
  usuarioId: string
  papel: Papel
  aprovadorId: string | null
  dispositivoId: string
  comandoId: string
  /** Capturado uma vez no inicio do comando. Manipulador nunca usa now() nem new Date(). */
  agora: Date
  registrarEvento(e: EventoNovo): Promise<void>
  /** Lanca ErroPermissao('APROVACAO_NECESSARIA') se o papel e recepcao/camareira e nao ha aprovador. */
  exigirAprovacao(): void
}

export type Manipulador<D> = (ctx: Contexto, dados: D) => Promise<object>
