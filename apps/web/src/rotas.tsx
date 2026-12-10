import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { PAPEIS } from '@gestor/contratos'
import { ExigePapel } from './sessao/ExigePapel.js'
import { Entrar } from './telas/Entrar.js'
import { Inicio } from './telas/Inicio.js'
import { MapaProvisorio } from './telas/MapaProvisorio.js'

export function Rotas() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route
          path="/"
          element={
            <ExigePapel papeis={[...PAPEIS]}>
              <Inicio />
            </ExigePapel>
          }
        />
        <Route
          path="/mapa"
          element={
            <ExigePapel papeis={[...PAPEIS]}>
              <MapaProvisorio />
            </ExigePapel>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
