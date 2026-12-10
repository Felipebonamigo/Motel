import type { TipoEvento } from '@gestor/contratos'
import type { Evento } from '../../dados/tipos.js'
import { formatarCentavos } from '../../formato/dinheiro.js'

type Payload = Record<string, unknown>
const centavos = (p: Payload, chave: string): string | null => {
  const v = p[chave]
  return typeof v === 'number' && Number.isInteger(v) ? formatarCentavos(v) : null
}
const com = (frase: string, valor: string | null, prefixo = 'valor') => (valor ? `${frase} (${prefixo} ${valor})` : frase)

const FRASES: Record<TipoEvento, (p: Payload) => string> = {
  'motel.configurado': () => 'Configurações do motel alteradas',
  'membro.criado': () => 'Membro da equipe cadastrado',
  'membro.alterado': () => 'Membro da equipe alterado',
  'membro.pin_definido': () => 'PIN de membro definido',
  'categoria.salva': () => 'Categoria salva',
  'suite.salva': () => 'Suíte salva',
  'produto.salvo': () => 'Produto salvo',
  'motivo.salvo': () => 'Motivo salvo',
  'tabela.rascunho_salvo': () => 'Rascunho da tabela de preços salvo',
  'tabela.publicada': () => 'Tabela de preços publicada',
  'turno.aberto': (p) => com('Turno aberto', centavos(p, 'fundoTrocoCentavos'), 'fundo de troco'),
  'turno.fechado': (p) => com('Turno fechado', centavos(p, 'diferencaCentavos'), 'diferença'),
  'caixa.movimentado': (p) => com('Movimento de caixa registrado', centavos(p, 'valorCentavos')),
  'estadia.aberta': () => 'Estadia aberta',
  'estadia.consumo_lancado': (p) => com('Consumo lançado', centavos(p, 'totalCentavos'), 'total'),
  'estadia.consumo_estornado': (p) => com('Consumo estornado', centavos(p, 'totalCentavos'), 'total'),
  'estadia.pessoas_alteradas': () => 'Número de pessoas da estadia alterado',
  'estadia.conta_solicitada': () => 'Conta solicitada',
  'estadia.prorrogada': () => 'Estadia prorrogada',
  'estadia.ajustada': (p) =>
    com(p.tipo === 'acrescimo' ? 'Acréscimo lançado na conta' : 'Desconto lançado na conta', centavos(p, 'valorCentavos')),
  'estadia.suite_trocada': () => 'Estadia trocada de suíte',
  'estadia.entrada_corrigida': () => 'Horário de entrada corrigido',
  'estadia.encerrada': (p) => com('Estadia encerrada', centavos(p, 'totalCentavos'), 'total'),
  'estadia.cancelada': () => 'Estadia cancelada',
  'suite.limpeza_iniciada': () => 'Limpeza iniciada',
  'suite.limpeza_concluida': () => 'Limpeza concluída',
  'suite.bloqueada': () => 'Suíte bloqueada',
  'suite.liberada': () => 'Suíte liberada',
  'aprovacao.pin_incorreto': () => 'PIN de aprovação incorreto',
}

/** Frase em português para o evento; nunca o código cru. `payload` so entra com valores (sem dado de hospede). */
export function descreverEvento(evento: Pick<Evento, 'tipo' | 'payload'>): string {
  const frase = FRASES[evento.tipo]
  return frase ? frase(evento.payload ?? {}) : 'Evento registrado'
}
