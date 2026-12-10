import type { Papel } from '@gestor/contratos'
import { NavLink } from 'react-router'
import { itensDoMenu } from './navegacao.js'

export function Menu({ papel }: { papel: Papel }) {
  return (
    <nav aria-label="Menu principal" className="border-b border-border md:w-56 md:shrink-0 md:border-r md:border-b-0">
      <ul className="flex gap-1 overflow-x-auto p-2 md:flex-col md:overflow-visible">
        {itensDoMenu(papel).map((item) => (
          <li key={item.rota}>
            <NavLink
              to={item.rota}
              className={({ isActive }) =>
                `flex min-h-11 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                  isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`
              }
            >
              {item.rotulo}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
