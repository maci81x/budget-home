-- Budget Home · sicurezza: anche per leggere serve il PIN, Famiglia compresa.
-- Da applicare dopo 2026-12-01_sicurezza.sql. Non modifica né cancella righe.
begin;

do $$
declare t text;
begin
  foreach t in array array['conti','fisse','variabili','entrate','versamenti','obiettivi','debiti','carte',
    'patrimonio','registro','casse','cassa_movimenti','impostazioni','avvisi','versamenti_comune','persone'] loop
    execute format('revoke all on public.%I from anon', t);
    -- "restrictive": si aggiunge alle regole che ci sono già (proprietario e famiglia restano)
    execute format('create policy pin_sel on public.%I as restrictive for select to authenticated using ((select public.bh_persona()) is not null)', t);
  end loop;
end $$;

commit;
