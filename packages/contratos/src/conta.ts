// Composicao do total da conta: passo 4 de `estadia.encerrar` (04-comandos-e-api.md §5).
// Implementacao UNICA: a API (valor oficial) e a tela (previa) chamam esta funcao; duas copias
// divergiriam e o encerramento cairia em TOTAL_DIVERGENTE sem motivo.
export interface ParcelasConta {
  hospedagemCentavos: number
  consumosCentavos: number[]
  ajustes: Array<{ tipo: 'desconto' | 'acrescimo'; valorCentavos: number }>
}

export interface TotaisConta {
  totalHospedagemCentavos: number
  totalConsumoCentavos: number
  totalAjustesCentavos: number
  totalCentavos: number
}

export function somarConta(p: ParcelasConta): TotaisConta {
  const totalConsumoCentavos = p.consumosCentavos.reduce((s, v) => s + v, 0)
  let totalAjustesCentavos = p.ajustes.reduce((s, a) => s + (a.tipo === 'acrescimo' ? a.valorCentavos : -a.valorCentavos), 0)
  let totalCentavos = p.hospedagemCentavos + totalConsumoCentavos + totalAjustesCentavos
  if (totalCentavos < 0) {
    // conta nunca fica negativa: o desconto que sobra e cortado dos ajustes
    totalAjustesCentavos -= totalCentavos
    totalCentavos = 0
  }
  return { totalHospedagemCentavos: p.hospedagemCentavos, totalConsumoCentavos, totalAjustesCentavos, totalCentavos }
}
