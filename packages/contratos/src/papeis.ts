export const PAPEIS = ['dono', 'gerente', 'recepcao', 'camareira'] as const

export type Papel = (typeof PAPEIS)[number]
