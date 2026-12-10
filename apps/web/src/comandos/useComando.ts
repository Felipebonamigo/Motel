import type { TipoComando } from '@gestor/contratos'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState, useSyncExternalStore } from 'react'
import { useConexao } from '../dados/conexao.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import { useAprovacao } from './aprovacao.js'
import { criarControleComando } from './controle.js'
import { marcarEmCurso } from './em-curso.js'
import { enviarComando, type ErroComando } from './enviar.js'

/** Invólucro fino de `criarControleComando`: a lógica (trava, aprovação, conexão) é testada em controle.ts. */
export function useComando<T = unknown>(tipo: TipoComando): {
  enviar(dados: unknown): Promise<T | undefined>
  enviando: boolean
  erro: ErroComando | null
  limpar(): void
} {
  const aprovacao = useAprovacao()
  const consultas = useQueryClient()
  const conexao = useConexao()
  const motelId = useSessao().motel?.id ?? null
  const atual = useRef({ conexao, motelId })
  atual.current = { conexao, motelId }

  const reler = () => {
    const { motelId: id } = atual.current
    if (id) void consultas.invalidateQueries({ queryKey: ['motel', id] })
  }

  const [controle] = useState(() =>
    criarControleComando<T>(tipo, {
      enviar: (t, dados, a, id) => enviarComando<T>(t, dados, a, id),
      aprovacao,
      conexao: () => atual.current.conexao,
      // F5: o efeito aparece na hora na propria tela; o tempo real cobre os outros aparelhos
      aoSucesso: () => reler(),
      aoIncerto: () => reler(),
    }),
  )
  const { enviando, erro } = useSyncExternalStore(controle.assinar, controle.estado)
  async function enviar(dados: unknown): Promise<T | undefined> {
    const desmarcar = marcarEmCurso()
    try {
      return await controle.enviar(dados)
    } finally {
      desmarcar()
    }
  }
  return { enviar, enviando, erro, limpar: controle.limpar }
}
