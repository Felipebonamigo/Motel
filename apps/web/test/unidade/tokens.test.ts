import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const css = readFileSync(new URL('../../src/estilos/tokens.css', import.meta.url), 'utf8')
const NOMES = ['verde', 'vermelho', 'ambar', 'marrom', 'azul', 'cinza']

function bloco(seletor: string): string {
  const i = css.indexOf(seletor)
  return css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i))
}

function cores(texto: string): Record<string, string> {
  return Object.fromEntries([...texto.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1]!, m[2]!]))
}

function luminancia(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

describe('tokens de status (01-glossario §5): contraste AA (4,5:1) sobre o fundo do tema', () => {
  const temas = { claro: { bloco: bloco(':root'), fundo: '#ffffff' }, escuro: { bloco: bloco('.dark'), fundo: '#0a0a0a' } }

  for (const [tema, { bloco: b, fundo }] of Object.entries(temas)) {
    const c = cores(b)
    test.each(NOMES)(`${tema}: --%s`, (nome) => {
      expect(c[nome], `--${nome} ausente no tema ${tema}`).toBeDefined()
      expect(contraste(c[nome]!, fundo)).toBeGreaterThanOrEqual(4.5)
    })
  }
})
