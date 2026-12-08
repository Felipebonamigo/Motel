# Deploy e operação

Passo a passo para subir o Gestor de Motel num ambiente remoto (piloto ou produção) e para o
backup diário. Repetir na ordem. Passos **[HUMANO]** envolvem conta, senha ou chave: quem executa
é o dono do projeto, e o valor vai direto para o gerenciador de senhas ou para o painel do serviço,
**nunca** para o chat, para o git ou para um arquivo do repositório.

O repositório é público. Nenhum valor real (ref do projeto, senha, chave, domínio do piloto) entra
neste arquivo: aqui só ficam os nomes das variáveis e os comandos.

## 1. Projeto Supabase [HUMANO]

1. Criar o projeto na região **South America (São Paulo)**, plano Free.
2. Guardar no gerenciador de senhas: *project ref*, URL, chave anônima, chave de serviço e a senha do
   banco (usuário `postgres`).
3. Desligar o cadastro aberto (a chave anônima é pública: com o cadastro aberto, qualquer um ocuparia o
   login de um funcionário antes de o dono criá-lo). Pela CLI, empurrando **só** essa chave, a partir de
   uma pasta temporária com `supabase/config.jsonc` = `{ "project_id": "x", "auth": { "enable_signup": false } }`:

   ```powershell
   npx supabase config diff --remote=<ref> --workdir <pasta-temporaria>   # só auth.enable_signup como "update"
   npx supabase config push --remote=<ref> --workdir <pasta-temporaria> --yes
   ```

   **Nunca** `config push` com o `config.jsonc` do repositório: ele é do ambiente local e trocaria
   `site_url`, confirmação de e-mail e MFA do projeto remoto. Usuários só nascem pela chave de serviço
   (`membro.criar`, `scripts/criar-motel.mjs`), que não depende dessa opção.

## 2. Migrations no projeto remoto

CLI v3 (3.5.0). O alvo remoto é `--remote=<ref>`; `--linked`/`--project-id` estão obsoletos.

```powershell
npx supabase login                                    # [HUMANO] abre o navegador para autorizar a CLI
npx supabase db push --remote=<ref> --dry-run          # confere: deve listar 0001_base.sql e 0002_tenancia_e_auditoria.sql
npx supabase db push --remote=<ref> --yes              # aplica
```

A CLI v3 entra por um papel de login temporário criado pela API de gerenciamento: não pede a senha do
banco. Sem `--yes`, recusa aplicar em projeto de produção quando roda sem terminal interativo.

O `seed.sql` **não** vai para o remoto (sem `--include-seed`): ele só define a senha de
desenvolvimento do `app_servidor`.

## 3. Senha do `app_servidor` e prova do pooler (decisão D6)

A API conecta como `app_servidor` pelo pooler em **modo transação** (porta 6543), com
`prepare: false` e `max: 1`. Antes de publicar, provar que `set_config(..., true)` fica preso à
transação. Um script faz as duas coisas sem que a senha passe pelo chat ou pelo git:

```powershell
node scripts/preparar-remoto.mjs <ref>      # padrão de saída: C:\segredos\motel-remoto.env
```

Ele gera a senha do `app_servidor` e a aplica com `supabase db query --remote` (sessão da CLI), acha o
host do pooler, roda `scripts/testar-pooler.mjs` (esperado: `POOLER OK`) e grava `DATABASE_URL`,
`SUPABASE_URL`, as chaves e as `VITE_*` no arquivo de saída, fora do repositório. Rodar de novo troca a
senha (o script recusa sobrescrever o arquivo). Depois de copiar os valores para a hospedagem e para o
gerenciador de senhas, apagar o arquivo.

Se a prova falhar: **parar** com `BLOCKED` e o erro exato. Não contornar (a hipótese sustenta o
isolamento entre motéis).

## 5. Servidor de produção

Um aplicativo Node só (design D14): `apps/api/src/servidor.ts` serve `/api/*` e a SPA de
`apps/web/dist`.

| Rota | Resposta |
|---|---|
| `/api/saude`, `/api/comandos` | API |
| `/api/<qualquer outra>` | 404 JSON `{ ok: false, erro: { codigo: 'NAO_ENCONTRADO' } }`, nunca o `index.html` |
| `/assets/*` | arquivo com hash no nome, `Cache-Control: public, max-age=31536000, immutable`; inexistente = 404 |
| `/sw.js`, `/manifest.webmanifest`, ícones, `index.html` | `Cache-Control: no-cache` |
| qualquer outra (`/entrar`, `/mapa`...) | `index.html`, `no-cache` |

Toda resposta sai com `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` e
`Referrer-Policy: no-referrer` (`secureHeaders` do Hono).

Scripts da raiz:

```powershell
npm ci
npm run build     # build da SPA (apps/web/dist). As VITE_* precisam existir NESTE momento
npm start         # node + hook de tipos; escuta em $env:PORT (padrão 3000)
```

A API roda direto do TypeScript pelo *type stripping* do Node 24 (`scripts/ts-node-hook.mjs`), sem
etapa de build própria. `npm start` lê `.env.local` se existir (desenvolvimento); em produção as
variáveis vêm do painel da hospedagem.

Conferência local: `npm run build; npm start` e abrir `http://localhost:3000/entrar`.

## 6. Hostinger [HUMANO]

1. Confirmar que o plano roda **aplicativo Node.js** (ou é VPS) e, havendo escolha, em datacenter no
   Brasil. Se não roda Node.js: parar com `NEEDS_CONTEXT` (alternativas no design, D14).
2. Apontar domínio/subdomínio com HTTPS.
3. Cadastrar as variáveis (painel da hospedagem):

   | Variável | Uso | Quando |
   |---|---|---|
   | `DATABASE_URL` | `postgres://app_servidor.<ref>:<senha>@<pooler>:6543/postgres?sslmode=require` | execução |
   | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | validar o token do usuário | execução |
   | `SUPABASE_SERVICE_ROLE_KEY` | só `membro.criar` | execução |
   | `DOMINIO_APP` | sufixo do e-mail sintético | execução |
   | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DOMINIO_APP` | entram no bundle da SPA (valores públicos) | **build** |
   | `PORT` | porta do processo (a hospedagem costuma definir) | execução |

4. Comando de build `npm ci && npm run build`; comando de início `npm start`; Node 24.
5. Autorizar o conector da Hostinger na sessão do executor, que publica com a skill
   `hostinger:hosting-deploy-nodejs-app`.

O IP gravado em `acessos` é o **último** valor de `x-forwarded-for` (o que o proxy da hospedagem
acrescenta; os anteriores vêm do cliente e podem ser inventados). Depois do primeiro deploy, conferir
numa linha de `acessos` que o IP é o do aparelho de teste e não o do proxy. O limite de falhas (30 respostas
400/401 por IP em 10 minutos, depois 429) conta por esse mesmo IP: se ele sair igual para todo mundo, o
limite vira global e um intruso bloqueia o motel inteiro. A porta de origem fica
nula atrás do proxy, a menos que a Hostinger repasse um cabeçalho com ela (verificar).

## 7. Depois do deploy

```powershell
curl https://<dominio>/api/saude        # {"ok":true,"agora":"..."}
```

Motel piloto e dono, com o script de plataforma. As variáveis vão num arquivo **fora do
repositório** (ex.: `C:\segredos\motel-remoto.env`, apagado depois):

```text
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
DATABASE_URL_ADMIN=postgres://postgres.<ref>:<senha>@<pooler>:5432/postgres?sslmode=require
SENHA_INICIAL_DONO=<senha temporária, 12+ caracteres>
```

```powershell
node --env-file=C:\segredos\motel-remoto.env scripts/criar-motel.mjs <slug> "<nome do motel>" <email-do-dono> "<nome do dono>"
```

O script recusa slug já existente e desfaz o usuário do Auth se a gravação do motel falhar. O dono
entra pelo domínio publicado com o código `<slug>`, o e-mail e a senha temporária.

`scripts/semear.mjs` (motel `demo`) **só** roda no banco local: recusa qualquer `SUPABASE_URL` que
não seja `127.0.0.1`/`localhost`.

## 8. Backup diário (obrigatório enquanto o banco estiver no plano Free)

Artefato de repositório público é baixável por terceiros, então o backup roda num **repositório
privado separado**.

1. **[HUMANO]** Criar o repositório privado (sugestão: `motel-backup`). Cadastrar os segredos:
   - `BACKUP_DATABASE_URL`: usuário `postgres`, conexão de **sessão** do pooler (porta 5432),
     `?sslmode=require`. A senha do `postgres` só se troca pelo painel (*Settings → Database → Reset
     database password*; por SQL dá `Only superusers can alter privileged roles`). Quem tem a senha
     roda, no PowerShell (a senha é digitada escondida):

     ```powershell
     $env:SENHA_POSTGRES = [Net.NetworkCredential]::new('', (Read-Host 'senha postgres' -AsSecureString)).Password; node scripts/cadastrar-admin-remoto.mjs <ref> <dono>/motel-backup; Remove-Item Env:SENHA_POSTGRES
     ```

     O script testa a conexão, grava o segredo do backup e acrescenta `DATABASE_URL_ADMIN` ao
     arquivo de segredos (usado por `criar-motel.mjs`).
   - `BACKUP_PASSPHRASE`: frase longa. Guardar também no gerenciador de senhas: sem ela, o backup
     não abre.
2. Copiar `docs/operacao/backup/backup.yml` para `.github/workflows/backup.yml` do repositório
   privado. **Nunca** colocar esse workflow no repositório do código. Se o repositório de backup
   não existir ou estiver público: parar com `NEEDS_CONTEXT`.
3. Conferir `PG_MAJOR` no workflow contra `select version();` do projeto (hoje 17). O workflow falha
   se as versões principais diferirem.

O que o backup guarda: **só dados** dos schemas `public`, `app` e `auth` (o esquema vem das
migrations). Do `auth` ficam de fora sessões, tokens, desafios de MFA, log de auditoria e o
histórico de migrations do Auth: o backup não carrega sessão viva e, depois de restaurar, todo mundo
entra de novo com a própria senha. Rodada diária às 06:00 UTC e manual; artefato cifrado
(`gpg --symmetric`, AES256) com retenção de 30 dias.

### Restauração (testar uma vez por mês; backup nunca restaurado não conta)

```powershell
gh run list -R <dono>/motel-backup --workflow backup --limit 1
gh run download <run-id> -R <dono>/motel-backup -D C:\temp\restauro
```

No Git Bash (gpg, gunzip e docker vêm com Git for Windows e Docker Desktop):

```bash
npx supabase db reset --yes          # banco LOCAL vazio, com as migrations
gpg --decrypt C:/temp/restauro/<arquivo>.sql.gz.gpg | gunzip \
  | docker exec -i -e PGPASSWORD=postgres supabase_db_Motel \
      psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -q -1
docker exec -e PGPASSWORD=postgres supabase_db_Motel \
  psql -h 127.0.0.1 -U postgres -d postgres -tAc "select slug, nome from moteis"
```

Esperado: o motel piloto aparece, e o login com um usuário dele funciona no app local
(`npm run dev`). Apagar `C:\temp\restauro` depois: o arquivo decifrado tem dados reais.

Para um desastre real, o mesmo procedimento vale contra um projeto Supabase novo: `db push` das
migrations (seção 2) e depois o `psql` acima apontado para a conexão de sessão do projeto novo.

Prova local feita em 2026-12-04: dump do banco local com o `pg_dump` 17 do container, cifra,
`db reset`, restauração em transação única e E2E de login passando (3/3) contra o banco restaurado.
A prova com o projeto remoto fica para depois do passo 8.1.
