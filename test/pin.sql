-- Prova dell'SQL dei PIN su un Postgres temporaneo, con PIN inventati. Mai sul database vero.
\set ON_ERROR_STOP on
create role anon; create role authenticated;
create schema auth; create schema extensions; create extension pgcrypto schema extensions;
create function auth.uid() returns uuid language sql stable as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{"session_id":"00000000-0000-0000-0000-0000000000a1"}'::jsonb $$;
create table auth.sessions(id uuid primary key, user_id uuid);
insert into auth.sessions values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000002');
create table auth.users(id uuid primary key, encrypted_password text, updated_at timestamptz);
create table persone(id text primary key, auth_uid uuid, pin_hash text, aggiornato timestamptz);
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into persone values ('roby','00000000-0000-0000-0000-000000000001',extensions.crypt('1111',extensions.gen_salt('bf'))),('franci','00000000-0000-0000-0000-000000000002','x');
create function imposta_pin(p text, codice text, pepe text) returns text language sql as $$ select 'vecchia' $$;
create function imposta_pin(p text, codice text) returns text language sql as $$ select 'vecchia' $$;
\i sql/2026-12-01_pin_6_cifre.sql
do $$ begin
  assert cambia_pin(null,'123456','x')='pin-errato', 'PIN attuale nullo';
  assert cambia_pin('1111','123456',null)='non-valido', 'pepe nullo';
  assert cambia_pin('1111','12345','x')='pin-corto', 'controllo 1';
  assert cambia_pin('9999','123456','x')='pin-errato', 'controllo 2';
  assert cambia_pin('1111','12345a','x')='pin-cifre', 'controllo 3';
  assert cambia_pin('1111','123456','x')='ok', 'controllo 4';
  assert cambia_pin('1111','654321','x')='pin-errato', 'controllo 5';
  assert (select encrypted_password=extensions.crypt('x123456',encrypted_password) from auth.users where id=auth.uid()), 'password di accesso';
  assert (select string_agg(right(id::text,2),',' order by id) from auth.sessions)='a1,b1', 'si chiudono solo le altre sessioni di chi cambia PIN';
  assert not has_function_privilege('anon','public.imposta_pin(text,text,text)','execute'), 'primo PIN chiuso ad anon';
  assert not has_function_privilege('authenticated','public.imposta_pin(text,text,text)','execute'), 'primo PIN chiuso';
  assert not has_function_privilege('authenticated','public.imposta_pin(text,text)','execute');
end $$;
select 'PIN OK';
