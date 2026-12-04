# Gestor de Motel — regras do projeto

> Vale para qualquer sessão neste repositório. Complementa as regras globais do dono; onde os dois falam do mesmo assunto, este vence.

## O que é

SaaS multi-motel de gestão de motéis (PWA). Design: `docs/superpowers/specs/2026-12-04-gestor-motel-design.md`.
Especificação: `docs/especificacao/`. Planos: `docs/superpowers/plans/`. Índice e ordem: `docs/PLANO.md`.

## Como trabalhar aqui

1. **Você executa um plano, não inventa um.** Leia a tarefa inteira e a seção da especificação que ela cita. A especificação manda; o plano é o argumento dela.
2. **TDD sempre.** Escreva o teste, rode, veja falhar pelo motivo certo ("não existe", "resultado errado"), implemente o mínimo, veja passar, commit.
3. **Não mude o que é architectural por conta própria** (lista abaixo). Se a tarefa parece exigir isso, pare com `NEEDS_CONTEXT` e diga o que encontrou.
4. **Três tentativas falhando na mesma tarefa: pare** com `BLOCKED`. Não tente a quarta; a próxima sessão deve ser de um modelo mais forte.
5. Sem dependência nova fora das listadas no plano. Sem `^` em versão.
6. Termine cada bloco com `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT` ou `BLOCKED`.

## O que é architectural neste projeto (design aprovado antes de código, modelo forte)

- Qualquer arquivo em `supabase/migrations/` além dos que o plano dita; qualquer política RLS, `grant`, papel de banco ou trigger.
- `packages/motor-tarifas`: algoritmo, tipos públicos, `docs/especificacao/vetores-tarifa.json`.
- `packages/contratos`: lista de comandos, schemas de `dados`, tabela `PERMISSOES`, códigos de erro.
- `apps/api/src/executar-comando.ts` e `apps/api/src/banco.ts` (`comTenant`).
- Qualquer coisa que guarde identificador de pessoa (placa, CPF, nome, imagem).
- Papel de acesso novo; rota de API nova; integração externa nova (fiscal, pagamento, hardware).

Todo o resto (telas, componentes, textos, relatórios que só leem) é **bounded**.

## Regras que não se discutem

- **Dinheiro é inteiro em centavos.** Nunca `number` com casas decimais, nunca `parseFloat`. Formatar só na interface (`formatarCentavos`).
- **O navegador não escreve no banco.** Escrita = `enviarComando`. Não crie política de `insert/update/delete` para `authenticated`.
- **A API só toca o banco dentro de `comTenant`.** Não importe o cliente `postgres` fora de `apps/api/src/banco.ts`.
- **O motor de tarifas é puro.** Sem `Date.now()`, sem `new Date()` sem argumento, sem rede, sem banco.
- **Nada de dado de hóspede.** Sem nome, CPF, telefone ou placa em tabela, log, evento, teste ou exemplo. Dados de teste são fictícios.
- **Nada é apagado.** Desativa, cancela ou estorna. Tabelas somente-acréscimo continuam assim.
- **`vetores-tarifa.json` não é editado** para fazer teste passar.
- Segredos só em variável de ambiente; `.env*` fora do git (exceto `.env.example`).
- Nenhum material de concorrente entra no repositório (tela, texto, nome, código).
- **O repositório é público.** Nada de segredo, nada de dado real do motel piloto (contrato, faturamento, respostas do questionário), nada de dump de banco. `docs/pesquisa/` e `docs/descoberta/respostas/` ficam fora do git. Workflow do GitHub Actions neste repositório não usa segredo e nunca usa `pull_request_target`.

## Vocabulário

`docs/especificacao/01-glossario-e-estados.md`. Identificadores em português sem acento; textos de tela em português com acento. Palavra nova entra no glossário antes do código.

## Comandos

```powershell
npm test              # tudo (unidade + integração; exige `npx supabase start`)
npm run test:unidade  # sem banco
npm run lint
npm run typecheck
npm run dev           # web + api
npx supabase start    # banco local (Docker Desktop aberto)
npx supabase db reset # recria o banco local com migrations + seed
```

## Commits

Português, imperativo, prefixo convencional (`feat:`, `fix:`, `test:`, `chore:`, `docs:`). Um commit por passo de commit do plano. Push ao fim de cada tarefa.
