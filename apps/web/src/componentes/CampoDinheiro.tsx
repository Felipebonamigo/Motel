import { useId } from 'react'
import { digitarCentavos, formatarCentavos } from '../formato/dinheiro'

type Props = {
  valor: number
  aoMudar: (n: number) => void
  rotulo: string
}

// Sem texto livre: o valor em centavos é a única fonte; o input só mostra formatarCentavos(valor).
export function CampoDinheiro({ valor, aoMudar, rotulo }: Props) {
  const id = useId()

  return (
    <div>
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        inputMode="numeric"
        value={formatarCentavos(valor)}
        onChange={() => undefined}
        onKeyDown={(evento) => {
          const ehDigito = /^\d$/.test(evento.key)
          if (!ehDigito && evento.key !== 'Backspace') return
          evento.preventDefault()
          const novo = digitarCentavos(valor, evento.key)
          if (novo !== valor) aoMudar(novo)
        }}
      />
    </div>
  )
}
