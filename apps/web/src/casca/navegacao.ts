import type { Papel } from '@gestor/contratos'

export interface RotaDoApp {
  rota: string
  rotulo: string
  papeis: readonly Papel[]
  /** Aparece no menu? (rotas sem item: so por link, como /meu-pin pelo menu da conta) */
  menu: boolean
}

const TODOS = ['dono', 'gerente', 'recepcao', 'camareira'] as const
const FRENTE = ['dono', 'gerente', 'recepcao'] as const
const GESTAO = ['dono', 'gerente'] as const

/** Fonte unica das rotas (05-telas-e-fluxos.md §1): menu, <Route>s e redirecionamentos saem daqui. */
export const ROTAS: readonly RotaDoApp[] = [
  { rota: '/mapa', rotulo: 'Mapa', papeis: FRENTE, menu: true },
  { rota: '/limpeza', rotulo: 'Limpeza', papeis: TODOS, menu: true },
  { rota: '/caixa', rotulo: 'Caixa', papeis: FRENTE, menu: true },
  { rota: '/cadastros/suites', rotulo: 'Suítes', papeis: GESTAO, menu: true },
  { rota: '/cadastros/produtos', rotulo: 'Produtos', papeis: GESTAO, menu: true },
  { rota: '/cadastros/tarifas', rotulo: 'Tarifas', papeis: GESTAO, menu: true },
  { rota: '/cadastros/equipe', rotulo: 'Equipe', papeis: GESTAO, menu: true },
  { rota: '/cadastros/motivos', rotulo: 'Motivos', papeis: GESTAO, menu: true },
  { rota: '/meu-pin', rotulo: 'Meu PIN', papeis: GESTAO, menu: true },
  { rota: '/relatorios/turnos', rotulo: 'Turnos', papeis: GESTAO, menu: true },
  { rota: '/relatorios/dia', rotulo: 'Dia', papeis: GESTAO, menu: true },
  { rota: '/auditoria', rotulo: 'Auditoria', papeis: GESTAO, menu: true },
  { rota: '/configuracoes', rotulo: 'Configurações', papeis: ['dono'], menu: true },
]

export function itensDoMenu(papel: Papel): Array<{ rota: string; rotulo: string }> {
  return ROTAS.filter((r) => r.menu && r.papeis.includes(papel)).map(({ rota, rotulo }) => ({ rota, rotulo }))
}

/** `/` redireciona por aqui: camareira para a fila de limpeza, o resto para o mapa. */
export function rotaInicial(papel: Papel): string {
  return papel === 'camareira' ? '/limpeza' : '/mapa'
}

export function papeisDaRota(rota: string): readonly Papel[] {
  return ROTAS.find((r) => r.rota === rota)?.papeis ?? []
}
