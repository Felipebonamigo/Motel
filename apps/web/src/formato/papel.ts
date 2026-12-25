import type { Papel } from '@gestor/contratos'

/** Nome do papel como aparece na tela. */
export const ROTULO_PAPEL: Record<Papel, string> = {
  dono: 'Dono',
  gerente: 'Gerente',
  recepcao: 'Recepção',
  camareira: 'Camareira',
}
