import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './estilos.css'
import { ProvedorAprovacao } from './comandos/aprovacao.js'
import { AvisoAtualizacao } from './pwa/AvisoAtualizacao.js'
import { Rotas } from './rotas.js'
import { SessaoProvider } from './sessao/SessaoProvider.js'

const consultas = new QueryClient()

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      <SessaoProvider>
        <BrowserRouter>
          <ProvedorAprovacao>
            <Rotas />
            <AvisoAtualizacao />
          </ProvedorAprovacao>
        </BrowserRouter>
      </SessaoProvider>
    </QueryClientProvider>
  </StrictMode>,
)
