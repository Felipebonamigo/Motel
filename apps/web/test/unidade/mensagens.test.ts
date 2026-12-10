import { CODIGOS_ERRO } from '@gestor/contratos'
import { describe, expect, it } from 'vitest'
import { CODIGOS_CLIENTE, mensagemDeErro } from '../../src/comandos/mensagens.js'

describe('mensagemDeErro', () => {
  it('traduz codigo conhecido', () => {
    expect(mensagemDeErro('SEM_PERMISSAO')).toBe('Você não tem permissão para isso.')
  })
  it('limite de tentativas da API pede para aguardar', () => {
    expect(mensagemDeErro('MUITAS_TENTATIVAS')).toBe('Muitas tentativas com erro. Aguarde alguns minutos.')
  })
  it('ID_REUTILIZADO nao manda repetir o lancamento', () => {
    expect(mensagemDeErro('ID_REUTILIZADO')).toBe('Este lançamento já pode ter sido registrado. Confira antes de lançar de novo.')
  })
  it('codigo sem mapa mostra o codigo', () => {
    expect(mensagemDeErro('CODIGO_NOVO')).toBe('Não foi possível concluir (CODIGO_NOVO)')
    expect(mensagemDeErro('XYZ')).toBe('Não foi possível concluir (XYZ)')
  })
  it.each([...CODIGOS_ERRO, ...CODIGOS_CLIENTE])('%s tem texto para o operador, sem o codigo', (c) => {
    const texto = mensagemDeErro(c)
    expect(texto.trim()).not.toBe('')
    expect(texto).not.toContain(c)
  })
  it('codigos de cliente nao entram em CODIGOS_ERRO', () => {
    for (const c of CODIGOS_CLIENTE) expect((CODIGOS_ERRO as readonly string[]).includes(c)).toBe(false)
  })
})
