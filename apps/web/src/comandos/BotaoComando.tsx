import { Loader2 } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { useConexao } from '../dados/conexao.js'

type Props = Omit<ComponentProps<typeof Button>, 'disabled'> & {
  /** `enviando` de useComando. */
  enviando: boolean
  disabled?: boolean
}

/** Botão que envia comando: mostra progresso e fica desabilitado enquanto envia ou sem conexão. */
export function BotaoComando({ enviando, disabled, children, ...resto }: Props) {
  const semConexao = useConexao() === 'sem_conexao'
  return (
    <Button {...resto} disabled={disabled || enviando || semConexao} aria-busy={enviando}>
      {enviando && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  )
}
