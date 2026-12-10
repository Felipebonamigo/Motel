import { PERMISSOES } from './permissoes.js'

// Coluna "Evento" de 04-comandos-e-api.md §3 + o evento de PIN incorreto (§4).
type EventoDeComando = (typeof PERMISSOES)[keyof typeof PERMISSOES]['evento']
export type TipoEvento = EventoDeComando | 'aprovacao.pin_incorreto'

export const TIPOS_EVENTO = [
  ...Object.values(PERMISSOES).map((p) => p.evento),
  'aprovacao.pin_incorreto',
] as readonly TipoEvento[]
