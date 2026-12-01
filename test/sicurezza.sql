-- Prova degli SQL di sicurezza su un Postgres temporaneo. Mai sul database vero.
\set ON_ERROR_STOP on
\i test/migrazione.sql
reset role;
create table fisse(id text primary key, imp numeric, mesi int[]);
insert into registro(id,d,tipo,chi,per,fam,imp) overriding system value values (9001,'2026-11-19','spesa','Roby','famiglia',true,10);
do $$ declare t text; begin foreach t in array array['variabili','entrate','versamenti','obiettivi','debiti','patrimonio','casse','cassa_movimenti','impostazioni','avvisi','versamenti_comune'] loop execute format('create table %I(x int)',t); end loop;
 foreach t in array array['fisse','carte','variabili','entrate','versamenti','obiettivi','debiti','patrimonio','casse','cassa_movimenti','impostazioni','avvisi','versamenti_comune'] loop
 execute format('alter table %I enable row level security',t); execute format('grant all on %I to anon,authenticated',t); execute format('create policy tutti on %I for all to anon,authenticated using(true) with check(true)',t); end loop; end $$;
\i sql/2026-12-01_sicurezza.sql
insert into dati_privati values('x','Roby','1'),('x','Franci','2'),('x','Comune','3');
set role anon;
do $$ begin assert (select count(*) from registro where fam)>0, 'Famiglia resta leggibile'; end $$;
select pg_temp.atteso('insert into public.casse values(1)','42501');
select pg_temp.atteso('update public.registro set imp=0','42501');
select pg_temp.atteso('delete from public.registro','42501');
select pg_temp.atteso('select * from public.dati_privati','42501');
set role authenticated; set app.uid='';
select pg_temp.atteso('insert into public.casse values(1)','42501');
do $$ declare n int; begin update registro set imp=0 where fam; get diagnostics n=row_count; assert n=0; assert (select count(*) from dati_privati)=0; end $$;
set app.uid='00000000-0000-0000-0000-000000000001';
insert into casse values(1);
do $$ declare n int; begin update registro set voce='ok' where id=9001; get diagnostics n=row_count; assert n=1; assert (select count(*) from dati_privati)=2; end $$;
select pg_temp.atteso($q$update public.registro set fam=false, per='franci', chi='Franci' where id=9001$q$,'42501');
select pg_temp.atteso($q$insert into public.dati_privati values('y','Roby','1')$q$,'42501');
-- nessuna riga può finire tutta nel profilo dell'altra persona, nemmeno con fam=true
do $$ declare r record; id0 bigint; riuscita boolean; begin
  for r in select * from (values
    (true,'famiglia','Roby',true),(true,'famiglia','Franci',true),(true,'famiglia','Comune',true),
    (true,'franci','Franci',false),(true,'franci','Roby',false),(true,'roby','Roby',false),(true,'piva','Comune',false),
    (false,'roby','Roby',true),(false,'franci','Roby',true),(false,'roby','Franci',true),(false,'franci','Comune',true),
    (false,'franci','Franci',false),(false,'immobile','Franci',false),(null,'franci','Franci',false),(null,'roby','Roby',true)
  ) t(f,p,c,ok) loop
    begin insert into registro(d,tipo,imp,fam,per,chi) values('2026-12-01','spesa',1,r.f,r.p,r.c); riuscita:=true;
    exception when insufficient_privilege then riuscita:=false; end;
    assert riuscita=r.ok, format('insert fam=%s per=%s chi=%s',r.f,r.p,r.c);
    insert into registro(d,tipo,imp,fam,per,chi) values('2026-12-01','spesa',1,false,'roby','Roby') returning id into id0;
    begin update registro set fam=r.f,per=r.p,chi=r.c where id=id0; riuscita:=true;
    exception when insufficient_privilege then riuscita:=false; end;
    assert riuscita=r.ok, format('update fam=%s per=%s chi=%s',r.f,r.p,r.c);
  end loop; end $$;
-- lettura: solo con il PIN, in tutte le tabelle
reset role;
alter table persone enable row level security; grant select on persone to anon, authenticated;
create policy persone_elenco on persone for select to authenticated using (true);
insert into fisse values('prova',1,null);
\i sql/2026-12-01_lettura_con_pin.sql
do $$ declare t text; n int; begin
  foreach t in array array['conti','fisse','variabili','entrate','versamenti','obiettivi','debiti','carte','patrimonio','registro','casse','cassa_movimenti','impostazioni','avvisi','versamenti_comune','persone','importati','dati_privati'] loop
    assert not has_table_privilege('anon','public.'||t,'select'), 'anon legge '||t;
    assert (select relrowsecurity from pg_class where oid=('public.'||t)::regclass), 'RLS '||t;
  end loop;
  set local role authenticated; perform set_config('app.uid','',true);
  foreach t in array array['conti','fisse','carte','registro','casse','persone','importati','dati_privati'] loop
    execute format('select count(*) from public.%I',t) into n; assert n=0, 'senza PIN si legge '||t;
  end loop;
  perform set_config('app.uid','00000000-0000-0000-0000-000000000001',true);
  foreach t in array array['conti','fisse','carte','registro','casse','persone','dati_privati'] loop
    execute format('select count(*) from public.%I',t) into n; assert n>0, 'con il PIN non si legge '||t;
  end loop;
end $$;
reset role;
select 'SICUREZZA OK';
