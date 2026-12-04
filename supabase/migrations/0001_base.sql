-- 0001 — base, papeis e funcoes auxiliares (docs/especificacao/02-modelo-de-dados.md §2)
-- app.moteis_do_usuario() e app.moteis_com_papel(text[]) citam public.membros: nascem na 0002.

create extension if not exists pgcrypto with schema extensions;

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

grant execute on function app.motel_atual(), app.usuario_atual() to app_servidor, authenticated;

-- bloqueio generico de alteracao (tabelas somente-acrescimo)
create function app.proibir_alteracao() returns trigger language plpgsql as $$
begin raise exception 'tabela % e somente-acrescimo', tg_table_name using errcode = 'P0001'; end $$;
