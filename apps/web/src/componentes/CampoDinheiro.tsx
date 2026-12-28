import { useEffect, useId, useRef } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { aplicarEntrada, formatarCentavos } from '../formato/dinheiro'

type Props = {
  valor: number
  aoMudar: (n: number) => void
  rotulo: string
}

// Sem texto livre: o valor em centavos é a única fonte; o input só mostra formatarCentavos(valor).
// A entrada vem de `beforeinput` (nativo): teclado virtual (Android) manda keyCode 229 no keydown,
// mas sempre dispara beforeinput com inputType e data. Um caminho só, sem duplicar com keydown.
export function CampoDinheiro({ valor, aoMudar, rotulo }: Props) {
  const id = useId()
  const campo = useRef<HTMLInputElement>(null)
  const ultimo = useRef({ valor, aoMudar })

  useEffect(() => {
    ultimo.current = { valor, aoMudar }
  })

  useEffect(() => {
    const el = campo.current
    if (!el) return
    const aoEntrar = (evento: InputEvent) => {
      evento.preventDefault()
      const dados = evento.data ?? evento.dataTransfer?.getData('text/plain') ?? null
      const { valor: atual, aoMudar: mudar } = ultimo.current
      const novo = aplicarEntrada(atual, evento.inputType, dados)
      if (novo !== atual) mudar(novo)
    }
    el.addEventListener('beforeinput', aoEntrar)
    return () => el.removeEventListener('beforeinput', aoEntrar)
  }, [])

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        className="h-11 text-base font-medium tabular-nums md:text-base"
        id={id}
        ref={campo}
        inputMode="numeric"
        autoComplete="off"
        value={formatarCentavos(valor)}
        onChange={() => undefined}
      />
    </div>
  )
}
