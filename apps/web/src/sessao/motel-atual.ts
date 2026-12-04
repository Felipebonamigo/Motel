const CHAVE = 'motelAtual'

export function lerMotelAtual(): string | null {
  return localStorage.getItem(CHAVE)
}

export function gravarMotelAtual(id: string | null): void {
  if (id) localStorage.setItem(CHAVE, id)
  else localStorage.removeItem(CHAVE)
}
