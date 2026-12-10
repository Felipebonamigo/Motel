import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './estilos.css'
import { DadosAoVivo } from './dados/DadosAoVivo.js'
import { AvisoAtualizacao } from './pwa/AvisoAtualizacao.js'
import { Rotas } from './rotas.js'
import { SessaoProvider } from './sessao/SessaoProvider.js'

const consultas = new QueryClient()

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={consultas}>
      <SessaoProvider>
        <DadosAoVivo />
        <Rotas />
        <AvisoAtualizacao />
      </SessaoProvider>
    </QueryClientProvider>
  </StrictMode>,
)
