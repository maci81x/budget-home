-- Prova di persone_chiusa su un Postgres temporaneo, con PIN inventati. Mai sul database vero.
\set ON_ERROR_STOP on
create role anon; create role authenticated;
create schema auth; create schema extensions; create extension pgcrypto schema extensions;
grant usage on schema auth, extensions to authenticated;
create function auth.uid() returns uuid language sql stable as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{"session_id":"00000000-0000-0000-0000-0000000000a1"}'::jsonb $$;
create table auth.sessions(id uuid primary key, user_id uuid);
create table auth.users(id uuid primary key, encrypted_password text, updated_at timestamptz);
create table persone(id text primary key, nome text, auth_uid uuid unique, aggiornato timestamptz, pin_hash text, pin_impostato boolean);
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
insert into persone values ('roby','Roby','00000000-0000-0000-0000-000000000001',now(),extensions.crypt('111111',extensions.gen_salt('bf')),true);
create function imposta_pin(p text, codice text, pepe text) returns text language sql as $$ select 'vecchia' $$;
create function imposta_pin(p text, codice text) returns text language sql as $$ select 'vecchia' $$;
\i sql/2026-12-01_pin_6_cifre.sql
create function bh_persona() returns text language sql stable security definer set search_path to 'public' as $$ select id from persone where auth_uid = auth.uid() limit 1 $$;
-- stessi permessi del database vero: tabella e singole colonne
alter table persone enable row level security;
create policy persone_elenco on persone for select to authenticated using (true);
create policy persone_mio on persone for update to authenticated using (auth_uid = auth.uid()) with check (auth_uid = auth.uid());
grant insert, update, delete, truncate, references, trigger on persone to authenticated;
grant select (id, nome, auth_uid, aggiornato, pin_impostato) on persone to authenticated;
grant update (pin_hash) on persone to authenticated;
-- prima: il problema esiste davvero
begin; set local role authenticated; update persone set pin_hash = 'x' where id = 'roby';
do $$ begin assert has_column_privilege('authenticated','public.persone','pin_hash','update'), 'il test deve partire dal permesso aperto'; end $$;
rollback;
\i sql/2026-12-01_persone_chiusa.sql
do $$ declare r text; p text; c text; begin
  foreach r in array array['anon','authenticated'] loop
    foreach p in array array['select','insert','update','delete','truncate','references','trigger'] loop
      assert not has_table_privilege(r,'public.persone',p), r||' '||p; end loop;
    foreach p in array array['select','insert','update','references'] loop
      assert not has_any_column_privilege(r,'public.persone',p), r||' colonne '||p; end loop;
  end loop; end $$;
set role authenticated;
do $$ begin
  begin update public.persone set pin_hash='x'; raise exception 'scrittura riuscita'; exception when insufficient_privilege then null; end;
  assert bh_persona()='roby', 'bh_persona';
  assert cambia_pin('999999','222222','x')='pin-errato', 'PIN attuale sbagliato';
  assert cambia_pin('111111','222222','x')='ok', 'cambio PIN';
end $$;
reset role;
select 'PERSONE OK';
