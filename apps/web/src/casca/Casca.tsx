import { LogOut } from 'lucide-react'
import { Outlet, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { DadosAoVivo } from '../dados/DadosAoVivo.js'
import { ROTULO_PAPEL } from '../formato/papel.js'
import { useSessao } from '../sessao/SessaoProvider.js'
import { FaixaConexao, IndicadorConexao } from './FaixaConexao.js'
import { Menu } from './Menu.js'

/** Layout das rotas autenticadas: cabecalho (motel, usuario, papel, conexao), faixa sem conexao, menu por papel. */
export function Casca() {
  const { usuario, motel, moteis, papel, escolherMotel, sair } = useSessao()
  const navegar = useNavigate()
  if (!papel) return null
  return (
    <div className="flex min-h-screen flex-col">
      <DadosAoVivo />
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2">
        {moteis.length > 1 ? (
          <select
            aria-label="Motel"
            value={motel?.id ?? ''}
            onChange={(e) => escolherMotel(e.target.value)}
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm font-semibold"
          >
            {moteis.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        ) : (
          <span className="font-semibold">{motel?.nome}</span>
        )}
        <span className="text-sm">{usuario?.nome}</span>
        <span className="text-sm text-muted-foreground">{ROTULO_PAPEL[papel]}</span>
        <span className="ml-auto flex items-center gap-4">
          <IndicadorConexao />
          <Button
            type="button"
            variant="outline"
            className="min-h-11 px-3"
            onClick={async () => {
              await sair()
              navegar('/entrar', { replace: true })
            }}
          >
            <LogOut aria-hidden />
            Sair
          </Button>
        </span>
      </header>
      <FaixaConexao />
      <div className="flex flex-1 flex-col md:flex-row">
        <Menu papel={papel} />
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
