-- Budget Home · la tabella dei profili non si legge e non si scrive dall'app.
-- Una sessione aperta non può più sostituire il PIN cifrato saltando cambia_pin.
-- bh_persona, pin_gia_scelto e cambia_pin continuano a funzionare. Non modifica righe.
begin;

revoke all on public.persone from anon, authenticated;
revoke all (id, nome, auth_uid, aggiornato, pin_hash, pin_impostato)
  on public.persone from anon, authenticated;

commit;
