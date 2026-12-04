const CHAVE = 'dispositivoId'

/** Identificador deste navegador, criado na primeira execucao. */
export function obterDispositivoId(): string {
  let id = localStorage.getItem(CHAVE)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(CHAVE, id)
  }
  return id
}
