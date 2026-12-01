-- Budget Home · estratti, rate e rimborsi
-- Aggiunge colonne e una funzione, chiude l'accesso a "importati". Non modifica né cancella righe.
begin;

-- 0) si ferma se "importati" non è più vuota (era vuota il 01/12/2026)
do $$ begin
  if exists (select 1 from public.importati) then
    raise exception 'importati non è vuota: fermarsi e controllare';
  end if;
end $$;

-- 1) registro: id dell'app (contro i doppi invii), gruppo di rate, rimborso collegato a una spesa
alter table public.registro
  add column uid text,
  add column gruppo text,
  add column rimborso_di bigint,
  add constraint registro_uid_key unique (uid),
  add constraint registro_rimborso_fk foreign key (rimborso_di)
    references public.registro(id) on delete set null,
  add constraint registro_rimborso_entrata check (rimborso_di is null or tipo = 'entrata');

-- 1b) carte: mese in cui esce l'estratto scritto in "ciclo" (AAAA-MM). Vuoto = non si sa
alter table public.carte
  add column ciclo_mese text,
  add constraint carte_ciclo_mese_ok check (ciclo_mese ~ '^\d{4}-(0[1-9]|1[0-2])$');

-- 2) importati: di chi è il conto, che fine ha fatto il movimento, riga del registro
alter table public.importati
  alter column chiave set not null,
  add column chi text not null,
  add column esito text not null,
  add column registro_id bigint references public.registro(id) on delete set null,
  add constraint importati_esito_ok check (esito in ('nuovo','abbinato','ignorato'));

-- 3) importati: solo dopo il PIN, solo i propri conti e quello comune.
--    Si può leggere e aggiungere; nessuno può modificare o cancellare dall'app.
alter table public.importati enable row level security;
drop policy imp_all on public.importati;
revoke all on public.importati from public, anon, authenticated;
grant select, insert on public.importati to authenticated;
create policy importati_sel on public.importati for select to authenticated
  using ((select public.bh_persona()) is not null and chi = any (public.bh_chi()));
create policy importati_ins on public.importati for insert to authenticated
  with check ((select public.bh_persona()) is not null and chi = any (public.bh_chi()));

-- 4) conferma di un estratto: movimenti, registro e saldo insieme, o niente.
--    SECURITY INVOKER: valgono i permessi di chi la usa.
--    p = { chi, righe:[{chiave,k,d,descr,imp,fonte,cat,esito,registro_id,registro:{…}|null}],
--          saldo: {k, valore, al, prima, prima_upd} | null }
create function public.conferma_import(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  rid bigint;
  nuovi int := 0;
  saltati int := 0;
  s jsonb := p->'saldo';
begin
  if public.bh_persona() is null then
    raise exception 'accesso richiesto' using errcode = '42501';
  end if;

  for r in select value from jsonb_array_elements(p->'righe') loop
    if exists (select 1 from public.importati i where i.chiave = r->>'chiave') then
      saltati := saltati + 1;
      continue;
    end if;
    rid := (r->>'registro_id')::bigint;

    if r->>'esito' = 'nuovo' then
      if jsonb_typeof(r->'registro') is distinct from 'object' then
        raise exception 'movimento nuovo senza riga di registro';
      end if;
      insert into public.registro
        (d, tipo, chi, per, imp, voce, cat, conto, mezzo, carta, competenza, fam, manuale,
         giro_da, giro_a, contoa, addebito, via, uid)
      select x.d, x.tipo, x.chi, coalesce(x.per, 'famiglia'), x.imp, x.voce, x.cat, x.conto, x.mezzo,
             x.carta, x.competenza, coalesce(x.fam, false), true,
             x.giro_da, x.giro_a, x.contoa, x.addebito, x.via, x.uid
      from jsonb_to_record(r->'registro') as x(
        d date, tipo text, chi text, per text, imp numeric, voce text, cat text, conto text, mezzo text,
        carta text, competenza text, fam boolean, giro_da text, giro_a text, contoa text,
        addebito text, via text, uid text)
      returning id into rid;
      nuovi := nuovi + 1;
    end if;

    -- se la stessa riga arriva insieme da un altro telefono, "chiave" è unica e si annulla tutto
    insert into public.importati (k, d, descr, imp, fonte, cat, chiave, chi, esito, registro_id)
    values (r->>'k', (r->>'d')::date, r->>'descr', (r->>'imp')::numeric, r->>'fonte', r->>'cat',
            r->>'chiave', p->>'chi', r->>'esito', rid);
  end loop;

  if jsonb_typeof(s) = 'object' then
    if (s->>'valore') is null or (s->>'al') is null or (s->>'al') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'saldo o data non validi';
    end if;
    -- si aggiorna solo se nessuno l'ha cambiato nel frattempo e se l'estratto non è più vecchio
    update public.conti c
       set saldo = (s->>'valore')::numeric, upd = s->>'al', aggiornato = now()
     where c.k = s->>'k'
       and c.saldo is not distinct from (s->>'prima')::numeric
       and c.upd is not distinct from s->>'prima_upd'
       and (c.upd is null or c.upd !~ '^\d{4}-\d{2}-\d{2}$' or c.upd <= s->>'al');
    if not found then
      raise exception 'saldo cambiato nel frattempo o estratto più vecchio' using errcode = '40001';
    end if;
  end if;

  return jsonb_build_object('nuovi', nuovi, 'saltati', saltati);
end
$$;
revoke all on function public.conferma_import(jsonb) from public, anon, authenticated;
grant execute on function public.conferma_import(jsonb) to authenticated;

commit;
