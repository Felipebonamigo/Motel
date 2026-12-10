export { PAPEIS, type Papel } from './papeis.js'
export { CODIGOS_ERRO, ErroNegocio, ErroPermissao, type CodigoErro, type CodigoPermissao } from './erros.js'
export { TIPOS_EVENTO, type TipoEvento } from './eventos.js'
export {
  PERMISSOES,
  TIPOS_COMANDO,
  resolverPermissao,
  type DecisaoPermissao,
  type TipoComando,
} from './permissoes.js'
export { EnvelopeComando, type Envelope } from './envelope.js'
export { ESQUEMAS_DADOS, DadosMotelConfigurar, TIPOS_MOTIVO, type DadosDe } from './comandos/index.js'
export { EsquemaConteudoTabela, montarTabela, type ConteudoTabela } from './tabela-precos.js'
export { uuid, centavos, centavosPositivos, texto, instanteIso } from './primitivos.js'
export { somarConta, type ParcelasConta, type TotaisConta } from './conta.js'
