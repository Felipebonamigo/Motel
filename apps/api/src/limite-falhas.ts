// Limite de falhas (400/401) por IP em /api/comandos. Cada requisicao grava uma linha em `acessos`, que e
// somente-acrescimo: sem limite, um script anonimo encheria o banco. Requisicao autenticada e valida nao conta,
// entao varios aparelhos do mesmo motel atras de um IP so nao se bloqueiam.
// atalho: contagem em memoria de um processo so (design D14). Com mais de uma instancia da API, mover para
// um armazenamento compartilhado.

export interface LimiteFalhas {
  bloqueado(ip: string, agora: Date): boolean
  registrarFalha(ip: string, agora: Date): void
  /** IPs com janela aberta (para teste). */
  tamanho(): number
}

export function criarLimiteFalhas(opcoes: { maximo: number; janelaMs: number }): LimiteFalhas {
  const { maximo, janelaMs } = opcoes
  const janelas = new Map<string, { inicio: number; falhas: number }>()
  let ultimaVarredura = -Infinity

  function aberta(ip: string, agora: number) {
    const j = janelas.get(ip)
    return j && agora - j.inicio < janelaMs ? j : undefined
  }

  return {
    bloqueado(ip, agora) {
      return (aberta(ip, agora.getTime())?.falhas ?? 0) >= maximo
    },
    registrarFalha(ip, agora) {
      const t = agora.getTime()
      if (t - ultimaVarredura >= janelaMs) {
        for (const [chave, j] of janelas) if (t - j.inicio >= janelaMs) janelas.delete(chave)
        ultimaVarredura = t
      }
      const j = aberta(ip, t)
      if (j) j.falhas++
      else janelas.set(ip, { inicio: t, falhas: 1 })
    },
    tamanho: () => janelas.size,
  }
}
