-- Budget Home · un PIN nuovo o cambiato deve avere almeno 6 cifre, anche per il database.
-- I PIN attuali continuano a funzionare per entrare e cambiarli. Applicarlo non modifica righe.
-- Da usare solo se i due profili hanno già un PIN: il primo PIN non si crea più dall'app.
begin;

create or replace function public.cambia_pin(vecchio text, nuovo text, pepe text)
returns text language plpgsql security definer
set search_path to 'public', 'extensions', 'auth'
as $function$
declare r record;
begin
  select * into r from public.persone where auth_uid = auth.uid();
  if r is null then return 'non-autenticato'; end if;
  if pepe is null then return 'non-valido'; end if;
  -- un valore nullo non deve mai superare il controllo
  if r.pin_hash is null or vecchio is null or extensions.crypt(vecchio, r.pin_hash) is distinct from r.pin_hash then return 'pin-errato'; end if;
  if nuovo is null or length(nuovo) < 6 then return 'pin-corto'; end if;
  if nuovo !~ '^[0-9]+$' then return 'pin-cifre'; end if;
  update public.persone set pin_hash = extensions.crypt(nuovo, extensions.gen_salt('bf')), aggiornato = now() where id = r.id;
  update auth.users set encrypted_password = extensions.crypt(pepe || nuovo, extensions.gen_salt('bf')), updated_at = now() where id = r.auth_uid;
  -- gli altri dispositivi devono rientrare con il PIN nuovo
  delete from auth.sessions where user_id = r.auth_uid and id is distinct from (auth.jwt()->>'session_id')::uuid;
  return 'ok';
end $function$;

-- il primo PIN non si crea più dall'app: i due profili ne hanno già uno
do $$ begin
  if exists (select 1 from public.persone where pin_hash is null) then
    raise exception 'un profilo non ha ancora il PIN: fermarsi';
  end if;
end $$;
revoke all on function public.imposta_pin(text, text, text) from public, anon, authenticated;
revoke all on function public.imposta_pin(text, text) from public, anon, authenticated;

commit;
