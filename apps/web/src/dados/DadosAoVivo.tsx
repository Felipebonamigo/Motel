import { useEffect } from 'react'
import { useSessao } from '../sessao/SessaoProvider.js'
import { iniciarRelogio } from './relogio.js'
import { useTempoReal } from './tempo-real.js'

/** Liga o que vive enquanto ha sessao: relogio sincronizado e canal de tempo real do motel atual. */
export function DadosAoVivo() {
  const motelId = useSessao().motel?.id ?? null
  useEffect(() => iniciarRelogio(), [])
  useTempoReal(motelId)
  return null
}
