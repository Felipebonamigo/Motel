import { describe, expect, it } from 'vitest'
import { mensagemDeErro } from '../../src/comandos/mensagens.js'

describe('mensagemDeErro', () => {
  it('traduz codigo conhecido', () => {
    expect(mensagemDeErro('SEM_PERMISSAO')).toBe('Você não tem permissão para isso.')
  })
  it('limite de tentativas da API pede para aguardar', () => {
    expect(mensagemDeErro('MUITAS_TENTATIVAS')).toBe('Muitas tentativas com erro. Aguarde alguns minutos.')
  })
  it('codigo sem mapa mostra o codigo', () => {
    expect(mensagemDeErro('CODIGO_NOVO')).toBe('Não foi possível concluir (CODIGO_NOVO)')
  })
})
