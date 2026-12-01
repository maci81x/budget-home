-- Budget Home · sicurezza: per scrivere serve il PIN. La lettura di Famiglia NON cambia.
-- Da applicare dopo 2026-12-01_estratti_rate_rimborsi.sql. Non modifica né cancella righe.
begin;

do $$
declare t text;
begin
  foreach t in array array['conti','fisse','variabili','entrate','versamenti','obiettivi','debiti','carte',
    'patrimonio','registro','casse','cassa_movimenti','impostazioni','avvisi','versamenti_comune'] loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    -- "restrictive": si aggiunge alle regole che ci sono già, non le sostituisce
    execute format('create policy pin_ins on public.%I as restrictive for insert to authenticated with check ((select public.bh_persona()) is not null)', t);
    execute format('create policy pin_upd on public.%I as restrictive for update to authenticated using ((select public.bh_persona()) is not null) with check ((select public.bh_persona()) is not null)', t);
    execute format('create policy pin_del on public.%I as restrictive for delete to authenticated using ((select public.bh_persona()) is not null)', t);
  end loop;
end $$;

-- righe condivise: fam = true solo con per = 'famiglia'.
-- righe private: almeno uno tra "per" e "chi" dev'essere del profilo che scrive (o comune).
-- Non servono entrambi: ci sono giroconti tra i due profili e spese pagate da uno per l'altro.
drop policy reg_ins on public.registro;
create policy reg_ins on public.registro for insert to authenticated
  with check ((fam is true and per = 'famiglia')
    or (fam is not true and (per = any (public.bh_centri()) or chi = any (public.bh_chi()))));
drop policy reg_upd on public.registro;
create policy reg_upd on public.registro for update to authenticated
  using (fam or per = any (public.bh_centri()) or chi = any (public.bh_chi()))
  with check ((fam is true and per = 'famiglia')
    or (fam is not true and (per = any (public.bh_centri()) or chi = any (public.bh_chi()))));

-- storico e importi oggi scritti in index.html: si leggono solo dopo il PIN, dall'app non si scrivono
create table public.dati_privati (
  k text not null,
  chi text not null check (chi in ('Comune','Roby','Franci')),
  v jsonb not null,
  primary key (k, chi)
);
alter table public.dati_privati enable row level security;
revoke all on public.dati_privati from public, anon, authenticated;
grant select on public.dati_privati to authenticated;
create policy dati_privati_sel on public.dati_privati for select to authenticated
  using ((select public.bh_persona()) is not null and chi = any (public.bh_chi()));

commit;
