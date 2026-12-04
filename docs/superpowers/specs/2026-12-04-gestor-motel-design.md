# Gestor de Motel — Design

> Documento-mãe. Os detalhes vivem em `docs/especificacao/`. Os planos de execução em `docs/superpowers/plans/`.
> Estado: **aprovado pelo dono do projeto em 2026-12-04**, incluindo as decisões propostas da seção 11. Nenhum código de produto existe. Mudança neste documento a partir de agora = decisão architectural (modelo forte + aprovação).
> Nome comercial: a definir (codinome do repositório: `gestor-motel`). Não usar nenhuma marca de concorrente.

## 1. Intenção

Um dono de motel paga cerca de R$ 400/mês por um sistema consolidado e acha caro. Vamos construir um sistema próprio, pilotar no motel dele e depois vender como assinatura para outros motéis, com ele recebendo comissão pelas indicações.

Quem faz: um desenvolvedor solo. O planejamento foi feito com o modelo mais capaz; a execução será feita por modelos mais simples seguindo os planos ao pé da letra. Por isso as decisões difíceis estão **fechadas aqui**, com testes já calculados.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**

1. Substituir o sistema atual do motel piloto na operação diária: mapa de suítes, entrada e saída com cobrança correta, consumo, pagamentos, turno e caixa, limpeza.
2. Dar ao dono o que os sistemas antigos entregam mal: ver e controlar pelo celular, e trilha de auditoria que ele consegue ler.
3. Ser vendável a outros motéis sem reescrever: multi-motel desde o primeiro dia, tabela de preços configurável por regras.
4. Custar pouco para operar e ser sustentável por uma pessoa.
5. **Controlar a automação do motel pelo sistema** (portão, energia das suítes, sensores de porta). Requisito do produto, decidido pelo dono do projeto em 2026-12-04. Fica fora do MVP (Fases 0–1C) e é a **primeira fase depois dele** (Fase 6, ver seção 6).

**Não objetivos (por enquanto)**

Reservas e marketplaces; fidelidade e cadastro de clientes; estoque; fiscal (Fase 3); cobrança de assinatura e onboarding self-service (Fase 4); operação offline real (Fase 5); câmeras, leitura de placa e totem; paridade com os "150 relatórios" do concorrente.

**Anti-objetivos (se acontecer, falhou mesmo funcionando)**

- Cobrar um valor errado de um cliente, ou dois valores diferentes para a mesma estadia.
- Um motel enxergar dado de outro.
- Guardar dado que identifique quem esteve no motel sem necessidade.
- Um funcionário conseguir apagar ou alterar registro sem deixar rastro.
- A recepção parar por causa de atualização automática ou de tela travada.
- Copiar tela, texto, marca ou código do concorrente.

## 3. Restrições

- Web/PWA único (decidido com o dono do projeto). Recepção em desktop/tablet; dono e camareira no celular.
- Dados no Brasil (região São Paulo). Nenhum identificador de hóspede enviado a serviço estrangeiro.
- Dinheiro em centavos inteiros; nunca ponto flutuante.
- TDD: teste escrito antes, visto falhar pelo motivo certo.
- Stack mainstream, para que modelos simples acertem.
- Máquina de desenvolvimento: Windows 11, Node 24. **Docker Desktop precisa ser instalado** (banco local para testes).

## 4. Abordagens consideradas

| | A. Next.js + Server Actions | B. **SPA Vite + API de comandos (escolhida)** | C. Local-first com motor de sincronização |
|---|---|---|---|
| Ideia | App Router; escrita por Server Actions | SPA estática + API Hono; leitura direta no banco sob RLS | Réplica local no navegador (PowerSync/Electric) |
| A favor | Menos peças; muito difundido | Shell abre sem rede; endpoint de comando estável (base da fila offline); regra de negócio em TypeScript testável; cliente sem poder de escrita | Offline de verdade desde o início |
| Contra | Guia oficial de PWA trata offline como experimental; Server Actions não rodam offline e seus identificadores mudam a cada deploy, o que inviabiliza reenviar comandos enfileirados | Duas aplicações (web + api) | Dependência paga e menos conhecida; preço calculado no cliente exigiria revalidação; arriscado para modelos simples |
| Veredito | Descartada pelo requisito "recepção não pode parar" | **Escolhida** | Adiada: a Fase 5 faz fila de comandos própria sobre a base de B |

Também descartado, com motivo: lógica em PL/pgSQL (difícil de testar e de modelos simples acertarem; não roda no navegador para a prévia); Supabase Edge Functions (limite de 2 s de CPU, desenvolvimento local preso a Docker+Deno, compartilhar código com o frontend não é coberto pela documentação); Firebase/Convex (sem SQL relacional para relatórios e constraints; região).

## 5. Arquitetura escolhida

```
 Navegador (PWA React/Vite)                      Servidor
 ┌───────────────────────────────┐   POST /api/comandos   ┌──────────────────────────────┐
 │ telas ─ enviarComando() ──────┼───────────────────────►│ API Hono (TypeScript)        │
 │ prévia: motor-tarifas (local) │                        │  valida → autentica →        │
 │ leitura: supabase-js ─────────┼──┐                     │  comTenant(tx) → manipulador │
 │ tempo real: canal motel:<id>  │  │ SELECT (RLS,        │  motor-tarifas (oficial)     │
 └───────────────────────────────┘  │ papel authenticated)└──────────────┬───────────────┘
                                    ▼                                    │ papel app_servidor
                          ┌──────────────────────────────────────────────▼───┐
                          │ Supabase: Postgres (São Paulo) + Auth + Realtime │
                          │ RLS falha-fechada · constraints · triggers       │
                          └──────────────────────────────────────────────────┘
```

Decisões (cada uma com o porquê em uma linha):

| # | Decisão | Por quê |
|---|---|---|
| D1 | Monorepo npm workspaces: `apps/web`, `apps/api`, `packages/motor-tarifas`, `packages/contratos`, `supabase/` | um repositório, um `npm test`; código compartilhado sem publicar pacote |
| D2 | Frontend: React + Vite + `vite-plugin-pwa`, React Router, TanStack Query, Tailwind + shadcn/ui, Zod | mainstream; PWA previsível |
| D3 | API: Hono (Node), um endpoint de comandos | código agnóstico de hospedagem; testável em memória com `app.request()` |
| D4 | Banco: Supabase Postgres (sa-east-1), Auth e Realtime | SQL relacional + RLS + Auth prontos; região no Brasil |
| D5 | Acesso da API ao banco: `postgres.js`, SQL explícito, uma transação por comando via `comTenant` | uma linguagem para a regra; trava de linha durante o cálculo; sem ORM para aprender |
| D6 | Três papéis de banco; navegador só lê; API falha-fechada sem motel fixado | isolamento garantido pelo banco, não pela disciplina do código |
| D7 | Motor de tarifas = função pura, compartilhada entre navegador (prévia) e servidor (oficial) | mesmo número nos dois lados; testável sem banco |
| D8 | Tabela de preços = documento JSON versionado e imutável; estadia guarda a versão da entrada | mudar preço nunca altera conta em andamento |
| D9 | Toda escrita é um comando com `id` do cliente (idempotente) e gera evento imutável | reenvio seguro; base da auditoria, dos alertas e da fila offline |
| D10 | Ações sensíveis da recepção exigem PIN de gerente/dono, conferido no banco | antifraude sem hardware |
| D11 | Tempo real por aviso sem dados + releitura; tela também relê a cada 30 s | nenhum dado sensível no canal; nada depende de a mensagem chegar |
| D12 | Sem cadastro de hóspede; estadia sem nome/CPF/placa no MVP | o dado mais perigoso do sistema é ligar uma pessoa a uma estadia |
| D13 | Identificadores de domínio em português sem acento | o vocabulário do setor não tem tradução precisa |
| D14 | Hospedagem: **Hostinger** (já contratada), um único aplicativo Node: a API Hono serve `/api/*` e também os arquivos estáticos da SPA. Plano B: Vercel ou Cloudflare Workers | custo zero a mais; um domínio só, sem CORS; processo Node persistente combina com conexão de banco; a API continua portável (D3). Decidido pelo dono do projeto em 2026-12-04 |
| D15 | Versões fixadas (sem `^`) a partir de `docs/pesquisa/06-07-stack.md` | executores simples não devem resolver conflito de versão |

Detalhe em: [`01-glossario-e-estados`](../../especificacao/01-glossario-e-estados.md) · [`02-modelo-de-dados`](../../especificacao/02-modelo-de-dados.md) · [`03-motor-de-tarifas`](../../especificacao/03-motor-de-tarifas.md) · [`04-comandos-e-api`](../../especificacao/04-comandos-e-api.md) · [`05-telas-e-fluxos`](../../especificacao/05-telas-e-fluxos.md).

## 6. Fases

| Fase | Entrega | Plano |
|---|---|---|
| 0 | Fundação: repositório, CI, banco local, isolamento entre motéis provado por teste, login, deploy | detalhado |
| 1A | Motor de tarifas + contratos (pacotes puros) | detalhado |
| 1B | Banco do MVP + API de comandos | detalhado |
| 1C | Telas: mapa, estadia, consumo, recebimento, limpeza, caixa, cadastros, relatórios mínimos, PWA | detalhado |
| — | **Piloto em paralelo** com o sistema atual por 30 dias | roteiro |
| 6 | Agente local e automação (impressora, portão, energia, sensores). **Primeira fase depois do MVP**: o sistema atual do piloto só pode ser desligado quando esta fase cobrir a automação que ele usa | roteiro |
| 2 | Painel do dono, alertas, antifraude (limpeza × estadia), placa opcional cifrada, impressão por fila, MFA | roteiro |
| 3 | Fiscal por API (NFS-e / NFC-e) | roteiro |
| 4 | SaaS: onboarding, assinatura (preço inicial R$ 299,90/mês), comissão de indicação, termos e DPA | roteiro |
| 5 | Contingência offline (fila de comandos no navegador) | roteiro |

Os números das fases são nomes, não ordem: a ordem é a da tabela. Fases 2 a 6 estão em nível de roteiro em [`docs/roteiro/fases-2-a-6.md`](../../roteiro/fases-2-a-6.md): dependem do que o piloto ensinar e de respostas do motel. Cada uma começa com uma sessão de modelo forte que transforma o roteiro em plano detalhado.

## 7. Custos mensais estimados (fonte: `docs/pesquisa/06-07-stack.md`, `04-08-fiscal-e-pagamentos.md`)

| Momento | Itens | Total aproximado |
|---|---|---|
| Desenvolvimento e piloto em paralelo | Supabase Free + Hostinger já contratada | R$ 0 a mais |
| Motel dependendo só deste sistema, ou segundo cliente | Supabase Pro US$ 25 + Hostinger | US$ 25 |
| Com fiscal (Fase 3) | + API fiscal: R$ 94,90 (1 CNPJ, 100 documentos) até R$ 572 (CNPJs ilimitados, 4.000 documentos; R$ 0,125 por documento extra) | variável |
| Automação (Fase 6) | placas de relé, fonte, instalação por eletricista, por motel | a orçar depois do levantamento do equipamento |

**Supabase Free serve para começar**, com três ressalvas (decisão do dono do projeto em 2026-12-04):

1. *Pausa após 1 semana sem uso:* não atinge um motel em operação (há uso todo dia). Atinge o projeto parado em desenvolvimento; basta reativar.
2. *Sem backup:* é o problema real. Enquanto estiver no Free, um backup diário próprio (tarefa na Fase 0) é obrigatório, com restauração testada uma vez.
3. *Limite de projetos ativos por organização no Free* (conferir no painel quantos os outros projetos já ocupam) e 500 MB de banco (folgado para um motel).

Gatilho para o Pro (backup diário nativo, sem pausa, suporte): **o dia em que o motel piloto desligar o sistema antigo, ou o segundo cliente pagante, o que vier primeiro.** Com mensalidade de R$ 299,90, um cliente paga o Pro.

## 8. Riscos e o que fazemos com cada um

| Risco | Tratamento |
|---|---|
| Tabela de preços real do piloto não cabe no motor v1 | Questionário de descoberta antes da Fase 1C; validador e simulador; mudança no motor é architectural (modelo forte) |
| Motel piloto depende da automação do fornecedor atual (portão/energia) | Automação é requisito (objetivo 5). Levantar o equipamento **antes de tudo** (questionário, blocos A e D). O piloto roda em paralelo até a Fase 6 cobrir o que ele usa |
| As placas de automação instaladas são do fornecedor atual (comodato) ou falam protocolo fechado | Não tentar decifrar protocolo de terceiro (risco jurídico e de "sala limpa"). Caminho: placas de relé comuns de mercado, instaladas por eletricista; custo por motel entra no preço de implantação |
| Automação com defeito tranca cliente ou corta energia de suíte ocupada | Regra de projeto da Fase 6: falha de agente, rede ou servidor leva ao estado seguro (portão abre por botão físico, energia ligada); todo acionamento é evento auditado |
| Banco no plano grátis sem backup | Backup diário próprio na Fase 0; migração para o Pro no gatilho da seção 7 |
| Custo fiscal por documento pode igualar a mensalidade | Medir volume no piloto; decidir repasse na Fase 3 |
| Concorrentes novos já vendem web por R$ 199/299/449 e anunciam offline | Preço não é diferencial sozinho; apostar em painel do dono, antifraude sem hardware e simplicidade |
| Enquadramento como dado sensível (LGPD) | Não coletar identificadores no MVP; advogado antes do primeiro contrato pago |
| Dev solo de plantão 24 h | Roteador com 4G de reserva no cliente; atualização nunca automática; página de status; Fase 5 |
| Contrato do amigo com o fornecedor atual (sigilo, fidelidade, multa) | Ler antes de usar qualquer material; desenvolvimento em "sala limpa" |
| Versões muito recentes (TypeScript 7, ESLint 10, Vitest 5, React Router 8) conflitarem | Tarefa 1 da Fase 0 prova que o conjunto instala e roda; se não, recua uma major e registra |
| `set_config` por transação via pooler é inferência da documentação | Tarefa da Fase 0 testa contra o pooler real antes de qualquer outra coisa depender disso |

## 9. O que precisa do dono do projeto (humano)

1. Aprovar este design.
2. Levar [`docs/descoberta/questionario-do-motel.md`](../../descoberta/questionario-do-motel.md) ao amigo. As respostas marcadas **bloqueante** travam o início da Fase 1C.
3. Instalar Docker Desktop; criar o projeto Supabase; confirmar que o plano da Hostinger roda aplicativo Node.js; repositório no GitHub **público** (decisão do dono do projeto em 2026-12-04). Consequências aceitas e regras que decorrem dela: o desenho de segurança e a estratégia de preço ficam legíveis por qualquer um, então a segurança não pode depender de segredo de desenho, só de chaves; a pesquisa (`docs/pesquisa/`) e as respostas do motel piloto ficam **fora do git**; o backup do banco roda num repositório privado separado; *secret scanning* e *push protection* ligados; sem arquivo de licença, o código continua com todos os direitos reservados.
4. Advogado e contador nos pontos listados em `docs/pesquisa/05-lgpd-e-juridico.md` e `04-08-fiscal-e-pagamentos.md` antes de cobrar o primeiro cliente.
5. Combinar por escrito a comissão do amigo (sugestão da pesquisa: crédito na mensalidade dele + pagamento a pessoa jurídica contra nota; contrato de indicação não exclusivo).

## 10. Deixado ao executor

Layout fino das telas dentro do que `05-telas-e-fluxos.md` fixa; nomes de componentes internos; organização de arquivos de teste; textos de interface não citados (em português, sem jargão técnico).

## 11. Decisões minhas que merecem um olhar (não foram combinadas, são propostas)

- Dinheiro como **inteiro em centavos** em vez de tipo decimal: em JavaScript é a única forma sem ponto flutuante de ponta a ponta. Cumpre a intenção da regra global ("nunca float").
- Identificadores em português.
- ~~Vercel em vez de hospedagem mais barata.~~ Resolvido em 2026-12-04: Hostinger (D14).
- Docker Desktop como pré-requisito.
- Login de funcionário sem e-mail real (e-mail sintético).
- Estadia encerrada não reabre no MVP.
