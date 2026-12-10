import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { PAPEIS } from '@gestor/contratos'
import { Casca } from './casca/Casca.js'
import { ROTAS } from './casca/navegacao.js'
import { Vazio } from './componentes/EstadosDeTela.js'
import { ExigePapel } from './sessao/ExigePapel.js'
import { Entrar } from './telas/Entrar.js'
import { Inicio } from './telas/Inicio.js'
import { Equipe } from './telas/cadastros/Equipe.js'
import { Motivos } from './telas/cadastros/Motivos.js'
import { Produtos } from './telas/cadastros/Produtos.js'
import { Editor as EditorDeTarifas } from './telas/tarifas/Editor.js'
import { Suites } from './telas/cadastros/Suites.js'
import { Caixa } from './telas/Caixa.js'
import { Configuracoes } from './telas/Configuracoes.js'
import { Limpeza } from './telas/Limpeza.js'
import { Mapa } from './telas/Mapa.js'
import { MeuPin } from './telas/MeuPin.js'
import { Auditoria } from './telas/Auditoria.js'
import { Dia } from './telas/relatorios/Dia.js'
import { Turnos } from './telas/relatorios/Turnos.js'

// Telas ja construidas, por rota. As demais mostram "Em construcao" ate a sua tarefa.
const TELAS: Record<string, ReactNode> = {
  '/mapa': <Mapa />,
  '/limpeza': <Limpeza />,
  '/caixa': <Caixa />,
  '/cadastros/suites': <Suites />,
  '/cadastros/produtos': <Produtos />,
  '/cadastros/tarifas': <EditorDeTarifas />,
  '/cadastros/motivos': <Motivos />,
  '/cadastros/equipe': <Equipe />,
  '/meu-pin': <MeuPin />,
  '/relatorios/turnos': <Turnos />,
  '/relatorios/dia': <Dia />,
  '/auditoria': <Auditoria />,
  '/configuracoes': <Configuracoes />,
}

export function Rotas() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route
        element={
          <ExigePapel papeis={[...PAPEIS]}>
            <Casca />
          </ExigePapel>
        }
      >
        <Route path="/" element={<Inicio />} />
        {ROTAS.map((r) => (
          <Route
            key={r.rota}
            path={r.rota}
            element={
              <ExigePapel papeis={[...r.papeis]}>
                {TELAS[r.rota] ?? (
                  <section className="flex flex-col gap-2 p-6">
                    <h1 className="text-2xl font-semibold">{r.rotulo}</h1>
                    <Vazio texto="Em construção" />
                  </section>
                )}
              </ExigePapel>
            }
          />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
