-- 0003 — cadastros (docs/especificacao/02-modelo-de-dados.md §3, §4): categorias, suites, tabelas_preco, motivos, produtos
-- SQL copiado da spec; molde de RLS do §3. Nenhuma destas tabelas e [financeiro] nem [acrescimo].

-- ---------------------------------------------------------------- categorias
create table categorias (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  nome text not null, ordem integer not null default 0, ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (motel_id, nome), unique (motel_id, id)
);
alter table categorias enable row level security;
alter table categorias force row level security;
revoke all on categorias from anon, authenticated, service_role, app_servidor;
grant select on categorias to authenticated;
create policy categorias_leitura on categorias for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on categorias to app_servidor;
create policy categorias_servidor on categorias for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on categorias (motel_id);

-- ---------------------------------------------------------------- suites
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
alter table suites enable row level security;
alter table suites force row level security;
revoke all on suites from anon, authenticated, service_role, app_servidor;
grant select on suites to authenticated;
create policy suites_leitura on suites for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on suites to app_servidor;
create policy suites_servidor on suites for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on suites (motel_id);

-- ---------------------------------------------------------------- tabelas_preco
-- Tabela de precos = documento versionado e imutavel depois de publicado.
-- `conteudo` segue o tipo TabelaPrecos de 03-motor-de-tarifas.md SEM `fuso` e `congelamentoMin`
-- (esses dois vem de `moteis` na hora de montar a entrada do motor).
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

-- before update: se OLD.status <> 'rascunho', so permite mudar `status` de 'publicada' para 'arquivada';
-- qualquer outra alteracao (inclusive em `conteudo`) e excecao.
create function app.proteger_tabela_publicada() returns trigger language plpgsql as $$
begin
  if old.status <> 'rascunho' then
    if old.status = 'publicada' and new.status = 'arquivada'
       and (to_jsonb(new) - 'status') = (to_jsonb(old) - 'status') then
      return new;
    end if;
    raise exception 'tabela de precos % e imutavel depois de publicada', old.id using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger tabelas_preco_proteger before update on tabelas_preco
  for each row execute function app.proteger_tabela_publicada();

alter table tabelas_preco enable row level security;
alter table tabelas_preco force row level security;
revoke all on tabelas_preco from anon, authenticated, service_role, app_servidor;
grant select on tabelas_preco to authenticated;
create policy tabelas_preco_leitura on tabelas_preco for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on tabelas_preco to app_servidor;
create policy tabelas_preco_servidor on tabelas_preco for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on tabelas_preco (motel_id);

-- ---------------------------------------------------------------- motivos
-- A chave estrangeira estadias.motivo_cancelamento_id -> motivos (spec §4) fica com a migration de estadias.
create table motivos (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  tipo text not null check (tipo in ('desconto','acrescimo','cancelamento','estorno','sangria','despesa','troca_suite','correcao_horario')),
  descricao text not null, ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (motel_id, tipo, descricao), unique (motel_id, id)
);
alter table motivos enable row level security;
alter table motivos force row level security;
revoke all on motivos from anon, authenticated, service_role, app_servidor;
grant select on motivos to authenticated;
create policy motivos_leitura on motivos for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on motivos to app_servidor;
create policy motivos_servidor on motivos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on motivos (motel_id);

-- ---------------------------------------------------------------- produtos
create table produtos (
  id uuid primary key default gen_random_uuid(), motel_id uuid not null references moteis,
  nome text not null, grupo text not null default 'geral',
  preco_centavos integer not null check (preco_centavos >= 0),
  tipo_fiscal text not null default 'mercadoria' check (tipo_fiscal in ('mercadoria','servico')),
  ativo boolean not null default true, criado_em timestamptz not null default now(),
  unique (motel_id, nome), unique (motel_id, id)
);
alter table produtos enable row level security;
alter table produtos force row level security;
revoke all on produtos from anon, authenticated, service_role, app_servidor;
grant select on produtos to authenticated;
create policy produtos_leitura on produtos for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on produtos to app_servidor;
create policy produtos_servidor on produtos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on produtos (motel_id);
