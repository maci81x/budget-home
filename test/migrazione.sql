-- Prova della migrazione su un Postgres temporaneo, con dati inventati. Mai sul database vero.
\set ON_ERROR_STOP on
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create table persone(id text primary key, auth_uid uuid unique);
insert into persone values ('roby','00000000-0000-0000-0000-000000000001'),('franci','00000000-0000-0000-0000-000000000002');
create function bh_persona() returns text language sql stable security definer set search_path=public as $$ select id from persone where auth_uid=auth.uid() limit 1 $$;
create function bh_chi() returns text[] language sql stable security definer set search_path=public as $$
 select case when p.id='roby' then array['Comune','Roby','roby','famiglia'] when p.id='franci' then array['Comune','Franci','franci','famiglia'] else array['Comune','famiglia'] end
 from (select id from persone where auth_uid=auth.uid()) p right join (select 1) x on true $$;
create function bh_centri() returns text[] language sql stable security definer set search_path=public as $$
 select case when p.id='roby' then array['famiglia','roby'] when p.id='franci' then array['famiglia','franci','piva','aps','immobile'] else array['famiglia'] end
 from (select id from persone where auth_uid=auth.uid()) p right join (select 1) x on true $$;
create table conti(k text primary key,n text not null,ch text,saldo numeric,fido numeric default 0,upd text,note text,aggiornato timestamptz not null default now());
create table registro(id bigint generated always as identity primary key,d date not null,tipo text not null,chi text,per text not null default 'famiglia',imp numeric not null default 0,voce text,cat text,conto text,mezzo text,carta text,cassa text,competenza text,fam boolean default false,manuale boolean default true,creato timestamptz not null default now(),prog text,giro_da text,giro_a text,contoa text,addebito text,via text);
create table carte(n text primary key,ciclo numeric);
create table importati(id bigint generated always as identity primary key,k text,d date,descr text,imp numeric,fonte text,cat text,chiave text unique,creato timestamptz not null default now());
alter table conti enable row level security; alter table registro enable row level security; alter table importati enable row level security;
grant all on conti,registro,importati to anon,authenticated;
create policy a on conti for select to anon,authenticated using (ch=any(bh_chi()));
create policy b on conti for update to anon,authenticated using (ch=any(bh_chi())) with check (ch=any(bh_chi()));
create policy reg_sel on registro for select to anon,authenticated using (fam or per=any(bh_centri()) or chi=any(bh_chi()));
create policy reg_ins on registro for insert to anon,authenticated with check (fam or per=any(bh_centri()) or chi=any(bh_chi()));
create policy reg_upd on registro for update to anon,authenticated using (fam or per=any(bh_centri()) or chi=any(bh_chi())) with check (true);
create policy imp_all on importati for all to anon,authenticated using (true) with check (true);
insert into conti(k,n,ch,saldo,upd) values ('mpsR','MPS Roby','Roby',-100.00,'2026-11-30');

\i sql/2026-12-01_estratti_rate_rimborsi.sql

create function pg_temp.atteso(sql text, stato text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if sqlstate=stato then return; end if; raise exception 'atteso %, ricevuto % %',stato,sqlstate,sqlerrm; end;
  raise exception 'doveva fallire con %: %',stato,sql;
end $$;
create function pg_temp.dati(chiave text, prima numeric, al text) returns jsonb language sql as $$
 select jsonb_build_object('chi','Roby','righe',jsonb_build_array(jsonb_build_object('chiave',chiave,'k','mpsR','d','2026-12-01','descr','BAR','imp',-1.30,'esito','nuovo',
  'registro',jsonb_build_object('d','2026-12-01','tipo','spesa','chi','Roby','per','roby','imp',1.30,'voce','BAR','uid','u-'||chiave))),
  'saldo',jsonb_build_object('k','mpsR','valore',-101.30,'al',al,'prima',prima,'prima_upd','2026-11-30')) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- anonimo: niente lettura, niente funzione
set role anon;
select pg_temp.atteso('select * from public.importati','42501');
select pg_temp.atteso($q$select public.conferma_import('{}')$q$,'42501');
-- collegato ma senza PIN
set role authenticated;
select pg_temp.atteso($q$select public.conferma_import('{"righe":[]}')$q$,'42501');
-- Roby: se il saldo è cambiato non resta nulla
set app.uid='00000000-0000-0000-0000-000000000001';
select pg_temp.atteso(format('select public.conferma_import(%L::jsonb)',pg_temp.dati('c1',-999,'2026-12-01')),'40001');
select pg_temp.atteso(format('select public.conferma_import(%L::jsonb)',pg_temp.dati('c1',-100,'2026-11-01')),'40001');
do $$ begin assert (select count(*) from registro)=0 and (select count(*) from importati)=0, 'annullamento totale'; end $$;
-- importo giusto, e la seconda volta la riga viene saltata
do $$ declare e jsonb; begin
  e:=public.conferma_import(pg_temp.dati('c1',-100,'2026-12-01')); assert e='{"nuovi":1,"saltati":0}'::jsonb, e::text;
  e:=public.conferma_import(pg_temp.dati('c1',-100,'2026-12-01')-'saldo'); assert e='{"nuovi":0,"saltati":1}'::jsonb, e::text;
  assert (select saldo=-101.30 and upd='2026-12-01' from conti where k='mpsR');
  assert (select count(*) from registro)=1;
  assert (select registro_id is not null from importati);
end $$;
select pg_temp.atteso('update public.importati set imp=0','42501');
select pg_temp.atteso('delete from public.importati','42501');
-- salvataggio dell'app: upsert su uid senza id
insert into registro(d,tipo,per,imp,uid) values('2026-12-01','spesa','roby',5,'z') on conflict(uid) do update set imp=excluded.imp;
insert into registro(d,tipo,per,imp,uid) values('2026-12-01','spesa','roby',6,'z') on conflict(uid) do update set imp=excluded.imp;
do $$ begin assert (select count(*)=1 and max(imp)=6 from registro where uid='z'); end $$;
-- solo un'entrata può essere un rimborso
select pg_temp.atteso($q$insert into public.registro(d,tipo,per,imp,rimborso_di) select '2026-12-01','spesa','roby',1,min(id) from public.registro$q$,'23514');
-- Franci non vede né scrive i movimenti di Roby
set app.uid='00000000-0000-0000-0000-000000000002';
do $$ begin assert (select count(*) from importati)=0; end $$;
select pg_temp.atteso($q$insert into public.importati(chiave,chi,esito) values('x','Roby','ignorato')$q$,'42501');
reset role;
insert into carte values('a',1,null),('b',1,'2026-12');
select pg_temp.atteso($q$insert into public.carte values('c',1,'dicembre')$q$,'23514');
select 'MIGRAZIONE OK' as esito;
