-- 0004 — operacao (docs/especificacao/02-modelo-de-dados.md §3, §4): turnos, estadias, consumos, ajustes, pagamentos, movimentos_caixa, limpezas
-- SQL copiado da spec; molde de RLS do §3 com as variacoes [financeiro] e [acrescimo].

-- ---------------------------------------------------------------- turnos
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
alter table turnos enable row level security;
alter table turnos force row level security;
revoke all on turnos from anon, authenticated, service_role, app_servidor;
grant select on turnos to authenticated;
create policy turnos_leitura on turnos for select to authenticated
  using (motel_id in (select app.moteis_com_papel(array['dono','gerente','recepcao'])));
grant select, insert, update on turnos to app_servidor;
create policy turnos_servidor on turnos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on turnos (motel_id);

-- ---------------------------------------------------------------- estadias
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
-- FK deixada pela 0003 (motivos nasce antes de estadias): spec §4
alter table estadias add foreign key (motel_id, motivo_cancelamento_id) references motivos (motel_id, id);
alter table estadias enable row level security;
alter table estadias force row level security;
revoke all on estadias from anon, authenticated, service_role, app_servidor;
grant select on estadias to authenticated;
create policy estadias_leitura on estadias for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on estadias to app_servidor;
create policy estadias_servidor on estadias for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on estadias (motel_id);

-- ---------------------------------------------------------------- consumos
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
alter table consumos enable row level security;
alter table consumos force row level security;
revoke all on consumos from anon, authenticated, service_role, app_servidor;
grant select on consumos to authenticated;
create policy consumos_leitura on consumos for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on consumos to app_servidor;
create policy consumos_servidor on consumos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on consumos (motel_id);

-- ---------------------------------------------------------------- ajustes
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
alter table ajustes enable row level security;
alter table ajustes force row level security;
revoke all on ajustes from anon, authenticated, service_role, app_servidor;
grant select on ajustes to authenticated;
create policy ajustes_leitura on ajustes for select to authenticated
  using (motel_id in (select app.moteis_com_papel(array['dono','gerente','recepcao'])));
grant select, insert on ajustes to app_servidor;
create policy ajustes_servidor on ajustes for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create trigger ajustes_somente_acrescimo before update or delete on ajustes
  for each row execute function app.proibir_alteracao();
create trigger ajustes_sem_truncate before truncate on ajustes
  for each statement execute function app.proibir_alteracao();
create index on ajustes (motel_id);

-- ---------------------------------------------------------------- pagamentos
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
alter table pagamentos enable row level security;
alter table pagamentos force row level security;
revoke all on pagamentos from anon, authenticated, service_role, app_servidor;
grant select on pagamentos to authenticated;
create policy pagamentos_leitura on pagamentos for select to authenticated
  using (motel_id in (select app.moteis_com_papel(array['dono','gerente','recepcao'])));
grant select, insert on pagamentos to app_servidor;
create policy pagamentos_servidor on pagamentos for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create trigger pagamentos_somente_acrescimo before update or delete on pagamentos
  for each row execute function app.proibir_alteracao();
create trigger pagamentos_sem_truncate before truncate on pagamentos
  for each statement execute function app.proibir_alteracao();
create index on pagamentos (motel_id);

-- ---------------------------------------------------------------- movimentos_caixa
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
alter table movimentos_caixa enable row level security;
alter table movimentos_caixa force row level security;
revoke all on movimentos_caixa from anon, authenticated, service_role, app_servidor;
grant select on movimentos_caixa to authenticated;
create policy movimentos_caixa_leitura on movimentos_caixa for select to authenticated
  using (motel_id in (select app.moteis_com_papel(array['dono','gerente','recepcao'])));
grant select, insert on movimentos_caixa to app_servidor;
create policy movimentos_caixa_servidor on movimentos_caixa for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create trigger movimentos_caixa_somente_acrescimo before update or delete on movimentos_caixa
  for each row execute function app.proibir_alteracao();
create trigger movimentos_caixa_sem_truncate before truncate on movimentos_caixa
  for each statement execute function app.proibir_alteracao();
create index on movimentos_caixa (motel_id);

-- ---------------------------------------------------------------- limpezas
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
alter table limpezas enable row level security;
alter table limpezas force row level security;
revoke all on limpezas from anon, authenticated, service_role, app_servidor;
grant select on limpezas to authenticated;
create policy limpezas_leitura on limpezas for select to authenticated
  using (motel_id in (select app.moteis_do_usuario()));
grant select, insert, update on limpezas to app_servidor;
create policy limpezas_servidor on limpezas for all to app_servidor
  using (motel_id = (select app.motel_atual()))
  with check (motel_id = (select app.motel_atual()));
create index on limpezas (motel_id);

