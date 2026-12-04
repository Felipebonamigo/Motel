# 02 — Modelo de dados (MVP)

> Postgres (Supabase). Toda regra que o banco consegue garantir sozinho fica **no banco**
> (constraint, índice único parcial, RLS, trigger), não em código de aplicação.
> Nomes em português sem acento. Dinheiro em centavos (`integer`). Instantes em `timestamptz`.
> Qualquer mudança neste arquivo é **architectural** (ver `CLAUDE.md`).

## 1. Três papéis de banco, três poderes

| Papel | Quem usa | Pode |
|---|---|---|
| `authenticated` | navegador, com o JWT do usuário (supabase-js) | **só `SELECT`**, e só nos motéis em que é membro |
| `app_servidor` | API de comandos (conexão direta via pooler, porta 6543) | ler e escrever **só no motel fixado na transação** |
| `postgres` | migrations, seed, scripts de plataforma | tudo (nunca usado em requisição de usuário) |

Consequências, que os testes da Fase 0 precisam provar:

1. O navegador **não escreve em tabela nenhuma**. Não existe política de `INSERT/UPDATE/DELETE` para `authenticated`. Toda escrita é um comando na API.
2. A API **não enxerga nada** se esquecer de fixar o motel: sem `app.motel_id` na transação, as políticas de `app_servidor` não casam com linha alguma (falha fechada).
3. Um motel nunca lê nem escreve dado de outro, mesmo com bug na aplicação.

### 1.1 Como a API fixa o motel

Toda transação da API começa por (nesta ordem, dentro do mesmo `BEGIN`):

```sql
select set_config('app.motel_id',  $1, true),   -- uuid do motel (texto)
       set_config('app.usuario_id', $2, true);  -- uuid do usuário autenticado
```

`true` = vale só nesta transação (compatível com o pooler em *transaction mode*). O único ponto do código que abre transação é `comTenant()` (ver `04-comandos-e-api.md`).

## 2. Migration 0001 — base, papéis e funções auxiliares

```sql
create schema if not exists app;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_servidor') then
    create role app_servidor login noinherit nobypassrls;   -- senha definida fora da migration
  end if;
end $$;
grant usage on schema public, app, extensions to app_servidor;   -- extensions: pgcrypto (crypt, gen_salt)

create function app.motel_atual() returns uuid language sql stable
  as $$ select nullif(current_setting('app.motel_id', true), '')::uuid $$;

create function app.usuario_atual() returns uuid language sql stable
  as $$ select nullif(current_setting('app.usuario_id', true), '')::uuid $$;

-- ATENÇÃO — as duas funções abaixo citam public.membros e função `language sql` é validada na criação.
-- Por isso elas (e o revoke/grant delas) NÃO ficam no arquivo 0001: vão no arquivo de migration
-- seguinte, logo depois de `create table membros` e antes de qualquer política que as use.
-- motéis do usuário do JWT; security definer para não recursar na RLS de membros
create function app.moteis_do_usuario() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select m.motel_id from public.membros m
        where m.usuario_id = (select auth.uid()) and m.ativo $$;

create function app.moteis_com_papel(papeis text[]) returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select m.motel_id from public.membros m
        where m.usuario_id = (select auth.uid()) and m.ativo and m.papel = any(papeis) $$;

revoke all on function app.moteis_do_usuario(), app.moteis_com_papel(text[]) from public, anon;
grant execute on function app.moteis_do_usuario(), app.moteis_com_papel(text[]) to authenticated;
grant execute on function app.motel_atual(), app.usuario_atual() to app_servidor, authenticated;

-- bloqueio genérico de alteração (tabelas somente-acréscimo)
create function app.proibir_alteracao() returns trigger language plpgsql as $$
begin raise exception 'tabela % e somente-acrescimo', tg_table_name using errcode = 'P0001'; end $$;
```

Senha do `app_servidor`: em desenvolvimento, `supabase/seed.sql` faz `alter role app_servidor with password 'dev-local-apenas';`. Em produção, o **humano** roda uma vez no SQL Editor `alter role app_servidor with password '<gerada>';` e grava a string de conexão como segredo da hospedagem. Nenhuma senha real entra no repositório.

## 3. Padrão obrigatório de toda tabela de motel

Toda tabela com dados de um motel tem `motel_id uuid not null`, `unique (motel_id, id)` e segue este molde (trocar `T`):

```sql
alter table T enable row level security;
alter table T force row level security;
revoke all on T from anon, authenticated, service_role, app_servidor;   -- service_role passa por cima da RLS: sem grant nenhum

grant select on T to authenticated;
create policy T_leitura on T for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));

grant select, insert, update on T to app_servidor;
create policy T_servidor on T for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));

create index on T (motel_id);
```

Antes da primeira tabela, a migration 0002 desliga os padrões do Supabase que dariam grant automático em todo objeto novo do `public` (revisão de 2026-12-04, aprovada pelo dono do projeto):

```sql
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
```

Variações (indicadas por tabela na seção 4):

- **[financeiro]** leitura restrita: a política de leitura usa `app.moteis_com_papel(array['dono','gerente','recepcao'])`.
- **[acrescimo]** somente-acréscimo: `grant select, insert` (sem `update`) e trigger `before update or delete on T for each row execute function app.proibir_alteracao()`. Por ser `for each row`, o trigger só dispara quando há linha atingida: teste de "não altera" precisa de pelo menos uma linha na tabela. Também trigger `before truncate on T for each statement execute function app.proibir_alteracao()` (sem ele, `truncate` apaga tudo sem disparar o trigger de linha) e, se a tabela tem `id` identity, `revoke all on sequence T_id_seq from anon, authenticated, service_role`.
- **Chave estrangeira entre tabelas de motel é sempre composta**: `foreign key (motel_id, x_id) references x (motel_id, id)`. Assim o banco recusa referência cruzada entre motéis.
- `delete` não é concedido a `app_servidor` em nenhuma tabela do MVP: nada é apagado, só desativado, cancelado ou estornado.

## 4. Migration 0002 — tabelas

Colunas `id uuid primary key default gen_random_uuid()` e `criado_em timestamptz not null default now()` existem em todas, salvo indicação. Os `id` de `estadias`, `consumos`, `pagamentos`, `ajustes`, `movimentos_caixa` e `limpezas` podem vir do cliente (uuid gerado no navegador), o que prepara a fila offline.

```sql
create table moteis (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  fuso text not null default 'America/Sao_Paulo',
  modo_cobranca text not null default 'ambos' check (modo_cobranca in ('contratado','automatico','ambos')),
  congelamento_min integer not null default 15 check (congelamento_min between 0 and 120),
  exigir_maioridade boolean not null default true,
  fechamento_cego boolean not null default false,
  criado_em timestamptz not null default now()
);
-- RLS de moteis: mesma ideia, mas a coluna é `id` (não há motel_id). app_servidor: select, update.

create table perfis (
  usuario_id uuid primary key references auth.users on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  criado_em timestamptz not null default now()
);
-- leitura (authenticated): o próprio perfil OU perfis de quem divide um motel comigo.
-- app_servidor: select/insert/update quando existe membro no motel atual para aquele usuario_id.

create table membros (
  id uuid primary key default gen_random_uuid(),
  motel_id uuid not null references moteis,
  usuario_id uuid not null references auth.users,
  papel text not null check (papel in ('dono','gerente','recepcao','camareira')),
  pin_hash text,                                   -- extensions.crypt(pin, extensions.gen_salt('bf', 10)); nunca sai do banco
  tem_pin boolean generated always as (pin_hash is not null) stored,  -- a tela lista só aprovadores com PIN
  pin_tentativas integer not null default 0,
  pin_bloqueado_ate timestamptz,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (motel_id, usuario_id), unique (motel_id, id)
);
-- ATENÇÃO: authenticated recebe grant de coluna, não de tabela:
--   grant select (id, motel_id, usuario_id, papel, ativo, tem_pin, criado_em) on membros to authenticated;
-- Por isso o navegador NUNCA faz select('*') em membros: lista as colunas. O nome da pessoa está em perfis
-- (não há chave estrangeira membros → perfis; são duas consultas, unidas por usuario_id no navegador).

create table categorias (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  nome text not null, ordem integer not null default 0, ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (motel_id, nome), unique (motel_id, id)
);

create table suites (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  categoria_id uuid not null,
  nome text not null, ordem integer not null default 0, ativa boolean not null default true,
  status text not null default 'livre'
    check (status in ('livre','ocupada','conta_solicitada','suja','em_limpeza','manutencao')),
  status_desde timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (motel_id, nome), unique (motel_id, id),
  foreign key (motel_id, categoria_id) references categorias (motel_id, id)
);

-- Tabela de preços = documento versionado e imutável depois de publicado.
-- `conteudo` segue o tipo TabelaPrecos de 03-motor-de-tarifas.md SEM `fuso` e `congelamentoMin`
-- (esses dois vêm de `moteis` na hora de montar a entrada do motor).
create table tabelas_preco (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  versao integer not null check (versao >= 1),
  status text not null default 'rascunho' check (status in ('rascunho','publicada','arquivada')),
  conteudo jsonb not null,
  publicada_em timestamptz, publicada_por uuid references auth.users,
  criado_em timestamptz not null default now(),
  unique (motel_id, versao), unique (motel_id, id),
  check ((status = 'rascunho') = (publicada_em is null))
);
create unique index tabelas_preco_uma_publicada on tabelas_preco (motel_id) where status = 'publicada';
-- trigger before update: se OLD.status <> 'rascunho', só permite mudar `status` de 'publicada' para 'arquivada';
-- qualquer outra alteração (inclusive em `conteudo`) → exceção.

create table turnos (                                             -- [financeiro]
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  operador_id uuid not null references auth.users,
  status text not null default 'aberto' check (status in ('aberto','fechado')),
  aberto_em timestamptz not null default now(), fechado_em timestamptz,
  fundo_troco_centavos integer not null check (fundo_troco_centavos >= 0),
  declarado jsonb, esperado jsonb, diferenca_centavos integer,     -- preenchidos no fechamento
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  check ((status = 'fechado') = (fechado_em is not null and declarado is not null and esperado is not null))
);
create unique index turnos_um_aberto_por_operador on turnos (motel_id, operador_id) where status = 'aberto';

create table estadias (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  suite_id uuid not null, categoria_id uuid not null,              -- categoria de COBRANÇA
  tabela_preco_id uuid not null, linha_id text,                    -- linha_id nulo = modo automático
  turno_entrada_id uuid not null,
  status text not null default 'aberta' check (status in ('aberta','encerrada','cancelada')),
  entrada_em timestamptz not null, conta_solicitada_em timestamptz, saida_em timestamptz,
  pessoas integer not null default 2 check (pessoas between 1 and 20),
  tipo_chegada text not null default 'carro' check (tipo_chegada in ('carro','moto','pedestre','app')),
  maioridade_conferida boolean not null default false,
  aberta_por uuid not null references auth.users, encerrada_por uuid references auth.users,
  calculo jsonb,                                                   -- ResultadoCalculo congelado no encerramento
  total_hospedagem_centavos integer, total_consumo_centavos integer,
  total_ajustes_centavos integer, total_centavos integer,
  motivo_cancelamento_id uuid,
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  foreign key (motel_id, suite_id) references suites (motel_id, id),
  foreign key (motel_id, categoria_id) references categorias (motel_id, id),
  foreign key (motel_id, tabela_preco_id) references tabelas_preco (motel_id, id),
  foreign key (motel_id, turno_entrada_id) references turnos (motel_id, id),
  check (saida_em is null or saida_em >= entrada_em),
  check ((status = 'aberta') = (saida_em is null)),
  check (status <> 'encerrada' or (calculo is not null and total_centavos is not null and total_centavos >= 0
         and total_centavos = total_hospedagem_centavos + total_consumo_centavos + total_ajustes_centavos))
);
create unique index estadias_uma_aberta_por_suite on estadias (suite_id) where status = 'aberta';
create index on estadias (motel_id, entrada_em desc);

create table motivos (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  tipo text not null check (tipo in ('desconto','acrescimo','cancelamento','estorno','sangria','despesa','troca_suite','correcao_horario')),
  descricao text not null, ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (motel_id, tipo, descricao), unique (motel_id, id)
);
alter table estadias add foreign key (motel_id, motivo_cancelamento_id) references motivos (motel_id, id);

create table produtos (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  nome text not null, grupo text not null default 'geral',
  preco_centavos integer not null check (preco_centavos >= 0),
  tipo_fiscal text not null default 'mercadoria' check (tipo_fiscal in ('mercadoria','servico')),
  ativo boolean not null default true, criado_em timestamptz not null default now(),
  unique (motel_id, nome), unique (motel_id, id)
);

create table consumos (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  estadia_id uuid not null, produto_id uuid not null,
  descricao text not null,                                         -- nome do produto copiado no lançamento
  quantidade integer not null check (quantidade between 1 and 99),
  preco_unit_centavos integer not null check (preco_unit_centavos >= 0),  -- preço copiado no lançamento
  total_centavos integer generated always as (quantidade * preco_unit_centavos) stored,
  origem text not null check (origem in ('recepcao','camareira')),
  lancado_por uuid not null references auth.users, lancado_em timestamptz not null default now(),
  estornado_em timestamptz, estornado_por uuid references auth.users, motivo_estorno_id uuid,
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  foreign key (motel_id, estadia_id) references estadias (motel_id, id),
  foreign key (motel_id, produto_id) references produtos (motel_id, id),
  foreign key (motel_id, motivo_estorno_id) references motivos (motel_id, id),
  check ((estornado_em is null) = (estornado_por is null))
);

create table ajustes (                                             -- [financeiro] [acrescimo]
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  estadia_id uuid not null,
  tipo text not null check (tipo in ('desconto','acrescimo')),
  valor_centavos integer not null check (valor_centavos > 0),      -- sempre positivo; o sinal vem do tipo
  motivo_id uuid not null, observacao text,
  criado_por uuid not null references auth.users, aprovado_por uuid references auth.users,
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  foreign key (motel_id, estadia_id) references estadias (motel_id, id),
  foreign key (motel_id, motivo_id) references motivos (motel_id, id)
);

create table pagamentos (                                          -- [financeiro] [acrescimo]
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  estadia_id uuid not null, turno_id uuid not null,
  forma text not null check (forma in ('dinheiro','pix','debito','credito')),
  valor_centavos integer not null check (valor_centavos > 0),      -- valor que fica no caixa (já sem troco)
  recebido_centavos integer not null check (recebido_centavos >= valor_centavos),
  troco_centavos integer generated always as (recebido_centavos - valor_centavos) stored,
  recebido_por uuid not null references auth.users, recebido_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  foreign key (motel_id, estadia_id) references estadias (motel_id, id),
  foreign key (motel_id, turno_id) references turnos (motel_id, id),
  check (forma = 'dinheiro' or recebido_centavos = valor_centavos)  -- troco só em dinheiro
);

create table movimentos_caixa (                                    -- [financeiro] [acrescimo]
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  turno_id uuid not null,
  tipo text not null check (tipo in ('sangria','suprimento','despesa')),
  valor_centavos integer not null check (valor_centavos > 0),
  motivo_id uuid, observacao text,
  criado_por uuid not null references auth.users, aprovado_por uuid references auth.users,
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  foreign key (motel_id, turno_id) references turnos (motel_id, id),
  foreign key (motel_id, motivo_id) references motivos (motel_id, id)
);

create table limpezas (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  suite_id uuid not null, estadia_id uuid,                         -- estadia que sujou a suíte; nulo = limpeza sem estadia (vira alerta na Fase 2)
  camareira_id uuid not null references auth.users,
  iniciada_em timestamptz not null default now(), concluida_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (motel_id, id),
  foreign key (motel_id, suite_id) references suites (motel_id, id),
  foreign key (motel_id, estadia_id) references estadias (motel_id, id)
);
create unique index limpezas_uma_aberta_por_suite on limpezas (suite_id) where concluida_em is null;

create table dispositivos (
  id uuid primary key, motel_id uuid not null references moteis,   -- id gerado e guardado pelo navegador
  tipo text not null default 'terminal_navegador' check (tipo in ('terminal_navegador')),
  nome text not null default 'Sem nome', status text not null default 'ativo' check (status in ('ativo','revogado')),
  ultimo_contato_em timestamptz not null default now(), criado_em timestamptz not null default now(),
  unique (motel_id, id)
);

-- Trilha de auditoria de negócio.                                 [acrescimo]
create table eventos (
  id bigint generated always as identity primary key,
  motel_id uuid not null references moteis,
  tipo text not null,                                              -- ex.: 'estadia.aberta' (lista em 04-comandos-e-api.md)
  entidade_tipo text not null, entidade_id uuid not null, suite_id uuid,
  ator_id uuid not null references auth.users, aprovador_id uuid references auth.users,
  dispositivo_id uuid, comando_id uuid not null,
  origem text not null default 'manual' check (origem in ('manual','automatico','hardware')),
  payload jsonb not null default '{}',                             -- valores anterior/novo; NUNCA placa, CPF ou nome de hóspede
  ocorrido_em timestamptz not null, registrado_em timestamptz not null default now()
);
create index on eventos (motel_id, registrado_em desc);
create index on eventos (motel_id, entidade_tipo, entidade_id);
-- leitura de eventos (authenticated): só dono e gerente.

-- Idempotência de comandos.                                       [acrescimo]
create table comandos (
  id uuid primary key,                                             -- gerado pelo cliente
  motel_id uuid not null references moteis, tipo text not null,
  ator_id uuid not null references auth.users, resultado jsonb not null,
  criado_em timestamptz not null default now()
);
-- sem leitura para authenticated.

-- Registro de acesso (Marco Civil: guardar 6 meses).              [acrescimo]
create table acessos (
  id bigint generated always as identity primary key,
  motel_id uuid references moteis, usuario_id uuid,
  ip inet, porta integer, metodo text not null, rota text not null, status integer not null,
  em timestamptz not null default now()
);
-- sem leitura para authenticated; app_servidor só insere (política with check (true), sem select).
-- É a única tabela em que app_servidor escreve SEM motel fixado: requisição recusada (401, 400) também é registrada.
```

## 5. Migration 0003 — tempo real

Um gatilho genérico avisa o canal privado do motel que algo mudou. A mensagem **não carrega dados**: o navegador só invalida o cache e relê pela RLS.

```sql
create function app.avisar_mudanca() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_motel uuid := coalesce(new.motel_id, old.motel_id);
begin
  perform realtime.send(jsonb_build_object('tabela', tg_table_name), 'mudou', 'motel:' || v_motel::text, true);
  return null;
end $$;
-- after insert or update, for each row, em: suites, estadias, consumos, limpezas, turnos, tabelas_preco.

create policy motel_canal_leitura on realtime.messages for select to authenticated
  using (realtime.topic() in (select 'motel:' || m::text from app.moteis_do_usuario() m));
```

> Conferir a assinatura atual de `realtime.send` e de `realtime.topic()` na documentação do Supabase (context7) ao executar a tarefa. Se mudou, ajustar **só** esta migration e registrar no ledger.
> O tempo real é otimização: a tela também relê a cada 30 s e ao voltar o foco. Nenhuma regra depende de a mensagem chegar.

## 6. Invariantes que o banco garante (cada uma tem teste na Fase 1B)

| # | Invariante | Mecanismo |
|---|---|---|
| I1 | Uma suíte tem no máximo uma estadia aberta | índice único parcial `estadias_uma_aberta_por_suite` |
| I2 | Um operador tem no máximo um turno aberto por motel | índice único parcial |
| I3 | Um motel tem no máximo uma tabela publicada | índice único parcial |
| I4 | Tabela publicada não muda | trigger |
| I5 | Estadia encerrada tem total coerente com as parcelas | `check` |
| I6 | Troco só em dinheiro; pagamento nunca negativo | `check` + coluna gerada |
| I7 | Evento, pagamento, ajuste, movimento de caixa e comando não são alterados nem apagados | sem `grant update/delete` + trigger |
| I8 | Referência entre tabelas nunca cruza motéis | chave estrangeira composta |
| I9 | Usuário de um motel não lê outro motel | RLS `authenticated` |
| I10 | API sem motel fixado não lê nem escreve | RLS `app_servidor` (falha fechada) |
| I11 | Navegador não escreve | ausência de política/grant de escrita |
| I12 | `pin_hash` nunca chega ao navegador | grant por coluna |
| I13 | Camareira não lê pagamentos, turnos, ajustes nem movimentos | política [financeiro] |

## 7. Fora do MVP (não criar agora)

`estadia_identificadores` (placa cifrada, Fase 2), `alertas` (Fase 2), `trabalhos_impressao` (Fase 2), `notas_fiscais` (Fase 3), `assinaturas`, `indicacoes`, `aceites_termos` (Fase 4), `comandos_dispositivo`, `eventos_dispositivo` (Fase 6), estoque, reservas.
