-- Tempo real: avisa o canal privado do motel que algo mudou. A mensagem nao carrega dados (02-modelo-de-dados.md §5).
-- Assinaturas conferidas na documentacao atual: realtime.send(payload jsonb, event text, topic text, private boolean default true);
-- realtime.topic() devolve o topico do canal que o cliente tenta assinar.

create function app.avisar_mudanca() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_motel uuid := coalesce(new.motel_id, old.motel_id);
begin
  perform realtime.send(jsonb_build_object('tabela', tg_table_name), 'mudou', 'motel:' || v_motel::text, true);
  return null;
end $$;

create trigger avisar_mudanca after insert or update on suites for each row execute function app.avisar_mudanca();
create trigger avisar_mudanca after insert or update on estadias for each row execute function app.avisar_mudanca();
create trigger avisar_mudanca after insert or update on consumos for each row execute function app.avisar_mudanca();
create trigger avisar_mudanca after insert or update on limpezas for each row execute function app.avisar_mudanca();
create trigger avisar_mudanca after insert or update on turnos for each row execute function app.avisar_mudanca();
create trigger avisar_mudanca after insert or update on tabelas_preco for each row execute function app.avisar_mudanca();

create policy motel_canal_leitura on realtime.messages for select to authenticated
  using (realtime.topic() in (select 'motel:' || m::text from app.moteis_do_usuario() m));
