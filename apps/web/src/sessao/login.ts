/**
 * Converte o que a pessoa digitou no campo "Usuário ou e-mail" no e-mail do Supabase Auth.
 * Funcionario sem e-mail proprio entra com um login curto, que vira `login.slug@login.dominio`.
 */
export function normalizarLogin(texto: string, slugMotel: string, dominio: string): string {
  const login = texto.trim().toLowerCase()
  if (login.includes('@')) return login
  return `${login}.${slugMotel.trim().toLowerCase()}@login.${dominio}`
}
