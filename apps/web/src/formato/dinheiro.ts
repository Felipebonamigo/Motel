// Dinheiro é inteiro em centavos (CLAUDE.md). Formatação com aritmética inteira, sem Intl.

const TETO_CENTAVOS = 100_000_000

const SEMPRE_CENTAVOS = /^\d+(\.\d{3})*(,\d{1,2})?$/

function dígito(caractere: string): number {
  return caractere.charCodeAt(0) - 48
}

export function formatarCentavos(n: number): string {
  const sinal = n < 0 ? '-' : ''
  const absoluto = Math.abs(n)
  const reais = Math.floor(absoluto / 100)
  const centavos = absoluto % 100
  const grupos: string[] = []
  let restante = String(reais)
  while (restante.length > 3) {
    grupos.unshift(restante.slice(-3))
    restante = restante.slice(0, -3)
  }
  grupos.unshift(restante)
  const parteCentavos = centavos < 10 ? `0${centavos}` : String(centavos)
  return `${sinal}R$ ${grupos.join('.')},${parteCentavos}`
}

// Aceita "1.234,56", "12", "12,5", "R$ 0,05". Devolve null para o resto.
export function lerCentavos(texto: string): number | null {
  const semPrefixo = texto.trim().replace(/^R\$\s*/, '')
  if (!SEMPRE_CENTAVOS.test(semPrefixo)) return null
  const [inteiro = '', decimal = ''] = semPrefixo.split(',')
  let reais = 0
  for (const caractere of inteiro.replace(/\./g, '')) {
    reais = reais * 10 + dígito(caractere)
  }
  const centavos = decimal.padEnd(2, '0')
  return reais * 100 + dígito(centavos.charAt(0)) * 10 + dígito(centavos.charAt(1))
}

// Dígito entra pela direita; Backspace tira o último; outras teclas não mudam o valor.
export function digitarCentavos(atual: number, tecla: string): number {
  if (tecla === 'Backspace') return Math.floor(atual / 10)
  if (!/^\d$/.test(tecla)) return atual
  const novo = atual * 10 + dígito(tecla)
  return novo > TETO_CENTAVOS ? atual : novo
}
