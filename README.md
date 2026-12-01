# Budget Home

App di budget familiare. Pagina unica: i dati stanno su Supabase, l'accesso è con PIN verificato dal database.

- `index.html` — l'app
- `manifest.json`, `icona.png`, `icona-192.png` — per installarla sul telefono
- `sw.js` — apre l'app anche senza rete, in sola lettura
- `sql/` — modifiche al database, senza dati
- `test/` — prove con dati inventati: `node --test test/*.test.mjs`
