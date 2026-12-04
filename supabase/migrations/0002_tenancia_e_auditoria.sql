-- 0002 — tenancia e auditoria (docs/especificacao/02-modelo-de-dados.md §2, §3, §4)
-- Molde de toda tabela de motel (§3): RLS forcada, nada para anon, authenticated so le,
-- app_servidor le/escreve so no motel fixado por transacao (app.motel_atual()), nunca apaga.

-- Padroes do Supabase: sem isto, toda tabela, sequencia e funcao nova no public nasce com grant
-- para anon, authenticated e service_role. Desligado aqui; cada tabela concede so o que precisa.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;

-- ---------------------------------------------------------------- moteis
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

-- ---------------------------------------------------------------- perfis
create table perfis (
  usuario_id uuid primary key references auth.users on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- membros
create table membros (
  id uuid primary key default gen_random_uuid(),
  motel_id uuid not null references moteis,
  usuario_id uuid not null references auth.users,
  papel text not null check (papel in ('dono','gerente','recepcao','camareira')),
  pin_hash text,                                   -- extensions.crypt(pin, extensions.gen_salt('bf', 10)); nunca sai do banco
  tem_pin boolean generated always as (pin_hash is not null) stored,
  pin_tentativas integer not null default 0,
  pin_bloqueado_ate timestamptz,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (motel_id, usuario_id), unique (motel_id, id)
);

-- Funcoes que citam membros: logo depois da tabela, antes de qualquer politica (§2).
-- security definer para nao recursar na RLS de membros.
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

-- ---------------------------------------------------------------- RLS: moteis (coluna id, nao motel_id)
alter table moteis enable row level security;
alter table moteis force row level security;
revoke all on moteis from anon, authenticated, service_role, app_servidor;
grant select on moteis to authenticated;
create policy moteis_leitura on moteis for select to authenticated
  using (id in (select app.moteis_do_usuario()));
grant select, update on moteis to app_servidor;
create policy moteis_servidor on moteis for all to app_servidor
  using (id = (select app.motel_atual()))
  with check (id = (select app.motel_atual()));

-- ---------------------------------------------------------------- RLS: perfis
alter table perfis enable row level security;
alter table perfis force row level security;
revoke all on perfis from anon, authenticated, service_role, app_servidor;
grant select on perfis to authenticated;
-- o proprio perfil OU perfis de quem divide um motel comigo
create policy perfis_leitura on perfis for select to authenticated
  using (
    usuario_id = (select auth.uid())
    or usuario_id in (select m.usuario_id from public.membros m
                      where m.motel_id in (select app.moteis_do_usuario()))
  );
grant select, insert, update on perfis to app_servidor;
-- so quando existe membro no motel atual para aquele usuario_id
create policy perfis_servidor on perfis for all to app_servidor
  using (exists (select 1 from public.membros m
                 where m.usuario_id = perfis.usuario_id and m.motel_id = (select app.motel_atual())))
  with check (exists (select 1 from public.membros m
                      where m.usuario_id = perfis.usuario_id and m.motel_id = (select app.motel_atual())));

-- ---------------------------------------------------------------- RLS: membros (grant por coluna)
alter table membros enable row level security;
alter table membros force row level security;
revoke all on membros from anon, authenticated, service_role, app_servidor;
grant select (id, motel_id, usuario_id, papel, ativo, tem_pin, criado_em) on membros to authenticated;
create policy membros_leitura on membros for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on membros to app_servidor;
create policy membros_servidor on membros for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on membros (motel_id);
create index on membros (usuario_id);

-- ---------------------------------------------------------------- dispositivos
create table dispositivos (
  id uuid primary key, motel_id uuid not null references moteis,   -- id gerado e guardado pelo navegador
  tipo text not null default 'terminal_navegador' check (tipo in ('terminal_navegador')),
  nome text not null default 'Sem nome', status text not null default 'ativo' check (status in ('ativo','revogado')),
  ultimo_contato_em timestamptz not null default now(), criado_em timestamptz not null default now(),
  unique (motel_id, id)
);
alter table dispositivos enable row level security;
alter table dispositivos force row level security;
revoke all on dispositivos from anon, authenticated, service_role, app_servidor;
grant select on dispositivos to authenticated;
create policy dispositivos_leitura on dispositivos for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on dispositivos to app_servidor;
create policy dispositivos_servidor on dispositivos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on dispositivos (motel_id);

-- ---------------------------------------------------------------- eventos [acrescimo]
create table eventos (
  id bigint generated always as identity primary key,
  motel_id uuid not null references moteis,
  tipo text not null,
  entidade_tipo text not null, entidade_id uuid not null, suite_id uuid,
  ator_id uuid not null references auth.users, aprovador_id uuid references auth.users,
  dispositivo_id uuid, comando_id uuid not null,
  origem text not null default 'manual' check (origem in ('manual','automatico','hardware')),
  payload jsonb not null default '{}',             -- NUNCA placa, CPF ou nome de hospede
  ocorrido_em timestamptz not null, registrado_em timestamptz not null default now()
);
create index on eventos (motel_id, registrado_em desc);
create index on eventos (motel_id, entidade_tipo, entidade_id);
alter table eventos enable row level security;
alter table eventos force row level security;
revoke all on eventos from anon, authenticated, service_role, app_servidor;
grant select on eventos to authenticated;
-- leitura so para dono e gerente
create policy eventos_leitura on eventos for select to authenticated
  using (motel_id in (select app.moteis_com_papel(array['dono','gerente'])));
grant select, insert on eventos to app_servidor;
create policy eventos_servidor on eventos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create trigger eventos_somente_acrescimo before update or delete on eventos
  for each row execute function app.proibir_alteracao();
create trigger eventos_sem_truncate before truncate on eventos
  for each statement execute function app.proibir_alteracao();
revoke all on sequence eventos_id_seq from anon, authenticated, service_role;

-- ---------------------------------------------------------------- comandos [acrescimo]
create table comandos (
  id uuid primary key,                             -- gerado pelo cliente
  motel_id uuid not null references moteis, tipo text not null,
  ator_id uuid not null references auth.users, resultado jsonb not null,
  criado_em timestamptz not null default now()
);
create index on comandos (motel_id);
alter table comandos enable row level security;
alter table comandos force row level security;
revoke all on comandos from anon, authenticated, service_role, app_servidor;
-- sem leitura para authenticated
grant select, insert on comandos to app_servidor;
create policy comandos_servidor on comandos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create trigger comandos_somente_acrescimo before update or delete on comandos
  for each row execute function app.proibir_alteracao();
create trigger comandos_sem_truncate before truncate on comandos
  for each statement execute function app.proibir_alteracao();

-- ---------------------------------------------------------------- acessos [acrescimo]
-- Unica tabela em que app_servidor escreve SEM motel fixado: requisicao recusada (401, 400) tambem e registrada.
create table acessos (
  id bigint generated always as identity primary key,
  motel_id uuid references moteis, usuario_id uuid,
  ip inet, porta integer, metodo text not null, rota text not null, status integer not null,
  em timestamptz not null default now()
);
create index on acessos (motel_id, em desc);
alter table acessos enable row level security;
alter table acessos force row level security;
revoke all on acessos from anon, authenticated, service_role, app_servidor;
-- sem leitura para authenticated; app_servidor so insere
grant insert on acessos to app_servidor;
create policy acessos_servidor on acessos for insert to app_servidor
  with check (true);
create trigger acessos_somente_acrescimo before update or delete on acessos
  for each row execute function app.proibir_alteracao();
create trigger acessos_sem_truncate before truncate on acessos
  for each statement execute function app.proibir_alteracao();
revoke all on sequence acessos_id_seq from anon, authenticated, service_role;
