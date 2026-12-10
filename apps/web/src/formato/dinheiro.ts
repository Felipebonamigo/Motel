// Dinheiro é inteiro em centavos (CLAUDE.md). Formatação com aritmética inteira, sem Intl.

const TETO_CENTAVOS = 100_000_000

// Primeiro grupo de 1 a 3 dígitos quando há pontos de milhar; depois, grupos de 3.
const FORMATO_LEITURA = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/

function digito(caractere: string): number {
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

// Aceita "1.234,56", "12", "12,5", "R$ 0,05". Devolve null para o resto e para valores acima do teto.
export function lerCentavos(texto: string): number | null {
  const semPrefixo = texto.trim().replace(/^R\$\s*/, '')
  if (!FORMATO_LEITURA.test(semPrefixo)) return null
  const [inteiro = '', decimal = ''] = semPrefixo.split(',')
  let reais = 0
  for (const caractere of inteiro.replace(/\./g, '')) {
    reais = reais * 10 + digito(caractere)
  }
  const centavos = decimal.padEnd(2, '0')
  const total = reais * 100 + digito(centavos.charAt(0)) * 10 + digito(centavos.charAt(1))
  return total > TETO_CENTAVOS ? null : total
}

// Dígito entra pela direita; Backspace tira o último; outras teclas não mudam o valor.
export function digitarCentavos(atual: number, tecla: string): number {
  if (tecla === 'Backspace') return Math.floor(atual / 10)
  if (!/^\d$/.test(tecla)) return atual
  const novo = atual * 10 + digito(tecla)
  return novo > TETO_CENTAVOS ? atual : novo
}

// Traduz uma entrada nativa (InputEvent.inputType + data) para o novo valor em centavos.
export function aplicarEntrada(atual: number, inputType: string, data: string | null): number {
  if (inputType === 'insertText' && data !== null) {
    let novo = atual
    for (const caractere of data) novo = digitarCentavos(novo, caractere)
    return novo
  }
  if (inputType === 'deleteContentBackward') return digitarCentavos(atual, 'Backspace')
  if (inputType === 'insertFromPaste' && data !== null) {
    const lido = lerCentavos(data)
    return lido ?? atual
  }
  return atual
}
