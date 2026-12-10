import { expect, test } from 'vitest'
import { somarConta, type ParcelasConta } from '../src/index.js'

const d = (v: number) => ({ tipo: 'desconto' as const, valorCentavos: v })
const a = (v: number) => ({ tipo: 'acrescimo' as const, valorCentavos: v })

test.each<[ParcelasConta, [number, number, number, number]]>([
  [{ hospedagemCentavos: 6000, consumosCentavos: [], ajustes: [] }, [6000, 0, 0, 6000]],
  [{ hospedagemCentavos: 6000, consumosCentavos: [1500, 800], ajustes: [] }, [6000, 2300, 0, 8300]],
  [{ hospedagemCentavos: 6000, consumosCentavos: [1500, 800], ajustes: [d(1000)] }, [6000, 2300, -1000, 7300]],
  [{ hospedagemCentavos: 6000, consumosCentavos: [1500, 800], ajustes: [a(500), d(200)] }, [6000, 2300, 300, 8600]],
  [{ hospedagemCentavos: 6000, consumosCentavos: [1500, 800], ajustes: [d(99999)] }, [6000, 2300, -8300, 0]],
  [{ hospedagemCentavos: 0, consumosCentavos: [], ajustes: [] }, [0, 0, 0, 0]],
])('%o', (parcelas, [hosp, cons, ajus, total]) => {
  expect(somarConta(parcelas)).toEqual({
    totalHospedagemCentavos: hosp,
    totalConsumoCentavos: cons,
    totalAjustesCentavos: ajus,
    totalCentavos: total,
  })
})
