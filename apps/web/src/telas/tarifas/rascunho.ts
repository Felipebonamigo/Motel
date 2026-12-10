import type { ConteudoTabela } from '@gestor/contratos'

export type LinhaDaTabela = ConteudoTabela['linhas'][number]

export function novoRascunhoDe(conteudo: ConteudoTabela): ConteudoTabela {
  return structuredClone(conteudo)
}

function slug(texto: string): string {
  const s = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'linha'
}

/** Slug do nome, único entre os ids de linha do documento (`-2`, `-3`...). */
export function novoIdDeLinha(conteudo: ConteudoTabela, nome: string): string {
  const usados = new Set(conteudo.linhas.map((l) => l.id))
  const base = slug(nome).slice(0, 70)
  if (!usados.has(base)) return base
  for (let n = 2; ; n++) {
    const id = `${base}-${n}`
    if (!usados.has(id)) return id
  }
}

export function incluirLinha(c: ConteudoTabela, linha: LinhaDaTabela): ConteudoTabela {
  return { ...c, linhas: [...c.linhas, linha] }
}

export function trocarLinha(c: ConteudoTabela, id: string, linha: LinhaDaTabela): ConteudoTabela {
  return { ...c, linhas: c.linhas.map((l) => (l.id === id ? linha : l)) }
}

/** Remove a linha e a conversão que apontava para ela (senão a tabela ficaria inválida). */
export function removerLinha(c: ConteudoTabela, id: string): ConteudoTabela {
  return {
    ...c,
    linhas: c.linhas
      .filter((l) => l.id !== id)
      .map((l) => {
        if (l.conversao?.paraLinhaId !== id) return l
        const sem = { ...l }
        delete sem.conversao
        return sem
      }),
  }
}
