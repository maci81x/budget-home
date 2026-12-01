// Test della logica di index.html. Solo dati inventati, nessuna rete.
// Uso: node --test test/*.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const HTML = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function pezzo(da, a) {
  const i = HTML.indexOf(da), j = HTML.indexOf(a, i);
  assert.ok(i >= 0 && j > i, `pezzo non trovato: ${da}`);
  return HTML.slice(i, j);
}
const piatto = x => JSON.parse(JSON.stringify(x));

// ---------- database simulato: rifiuta le stesse scritture di Postgres ----------
function dbFinto(tabelle = {}, {rifiuta = () => null} = {}) {
  const T = {}, log = [];
  const PK = {conti: 'k', casse: 'k', impostazioni: 'k', debiti: 'n', carte: 'n', patrimonio: 'n', variabili: 'v'};
  const righe = t => (T[t] = T[t] || piatto(tabelle[t] || []));
  let seq = 1000;
  function query(t) {
    const q = {op: 'select', filtri: []};
    const esegui = () => {
      if (q.op !== 'select') log.push({t, op: q.op, dati: piatto(q.dati ?? null)});
      const no = rifiuta(t, q.op, q.dati);
      if (no) return {data: null, error: {message: no}};
      const R = righe(t), pk = PK[t] || 'id', ok = r => q.filtri.every(([c, v]) => Array.isArray(v) ? v.includes(r[c]) : r[c] === v);
      if (q.op === 'select') return {data: piatto(R.filter(ok)), error: null};
      if (q.op === 'update') { const m = R.filter(ok); m.forEach(r => Object.assign(r, q.dati)); return {data: piatto(m), error: null}; }
      if (q.op === 'delete') { const m = R.filter(ok); T[t] = R.filter(r => !ok(r)); return {data: piatto(m), error: null}; }
      const identita = t === 'registro' || t === 'versamenti', out = [];
      for (const d of [].concat(q.dati)) {
        if (identita && 'id' in d) return {data: null, error: {code: '428C9', message: 'cannot insert a non-DEFAULT value into column "id"'}};
        const c = (q.opt && q.opt.onConflict) || pk;
        const v = q.op === 'upsert' && d[c] != null ? R.find(r => r[c] === d[c]) : null;
        if (v) { Object.assign(v, d); out.push(v); }
        else { const n = {...(identita ? {id: ++seq} : {}), ...d}; R.push(n); out.push(n); }
      }
      return {data: piatto(out), error: null};
    };
    const b = {
      select() { return b; }, order() { return b; }, range() { return b; },
      eq(c, v) { q.filtri.push([c, v]); return b; },
      in(c, vs) { q.filtri.push([c, vs]); return b; },
      insert(d) { q.op = 'insert'; q.dati = d; return b; },
      upsert(d, opt) { q.op = 'upsert'; q.dati = d; q.opt = opt; return b; },
      update(d) { q.op = 'update'; q.dati = d; return b; },
      delete() { q.op = 'delete'; return b; },
      single() { q.single = true; return b; },
      then(si, no) {
        return Promise.resolve().then(esegui).then(r => q.single && r.data ? {...r, data: r.data[0] ?? null} : r).then(si, no);
      },
    };
    return b;
  }
  return {from: query, righe, log};
}

function appSync(db, chi = 'roby', memoria = {}) {
  const ctx = vm.createContext({
    console: {...console, error() {}}, setTimeout: () => 0, clearTimeout() {}, crypto: globalThis.crypto,
    memoria, LS: k => memoria[k] ? JSON.parse(memoria[k]) : null,
    localStorage: {setItem: (k, v) => { memoria[k] = v; }, removeItem: k => { delete memoria[k]; }},
    sb: db, ME: {id: chi}, toasts: [], stati: [], rese: 0,
    CONTI: {}, FISSE: [], VARIABILI: [], ENTRATE: [], VERSAMENTI: [], OBIETTIVI: [], DEBITI: [], CARTE: [],
    PATRIMONIO: [], LEDGER: [], VERSCOM: [], CASSE: {}, REGOLA: {}, PIANO: {}, SOGLIE: {}, INCOME: {}, OPEN: {}, TODO: {},
    STORICO: {}, STORICO_VAR: {}, SALDI: {c39: {}}, CARDMOV: {}, TREND: {months: []}, MOV: [], SSI: [], F24: [], SCADENZE_FISCALI: [], CONTANTI: [],
    COMUNE12: {}, VERSCOM_INPS: {imp: 0}, SPIEGA: {}, STAG: {months: []}, ABBO: [], ABBO_STOP: [], INQUILINO: [], TIPS: {}, PROGETTI: [],
    BASE: Object.fromEntries([['conti', {}], ...['fisse', 'variabili', 'entrate', 'versamenti', 'obiettivi', 'debiti', 'carte', 'patrimonio', 'registro', 'versamenti_comune'].map(t => [t, []])]), state: {profile: chi}, scrollY: 0, scrollTo() {},
  });
  vm.runInContext(`
    const toast=m=>toasts.push(m), setSync=s=>stati.push(s), render=()=>{rese++};
    ${pezzo('function ripristinaBase()', '// ===== CRUSCOTTO v18')}
    ${pezzo('const pulisci=', 'const LS=')}
    ${pezzo('const num=x=>', 'function badge()')}
    ${HTML.includes('// ===== DATI PRIVATI') ? pezzo('// ===== DATI PRIVATI', '// ===== FINE DATI PRIVATI') : ''}
    ${pezzo('// --- lettura', '// --- realtime')}
    globalThis.A={...(typeof appPronta==='function'?{appPronta,dt,dn,...(typeof segnaPinCorto==='function'?{segnaPinCorto}:{})}:{}),pullAll,doPush,syncPush,addRow,delRow,...(typeof cambiaPersona==='function'?{cambiaPersona,salvaLedgerLocale}:{}),
      ...(typeof aggiornaRegistro==='function'?{aggiornaRegistro,addRows}:{})};`, ctx);
  return ctx;
}
const riga = (id, altro = {}) => ({id, d: '2026-11-20', tipo: 'spesa', chi: 'Roby', per: 'roby', imp: 10, voce: 'Amazon',
  cat: null, conto: 'MPS Roby', mezzo: null, carta: null, cassa: null, competenza: '2026-11', fam: false, manuale: true,
  prog: null, giro_da: null, giro_a: null, contoa: null, addebito: null, via: null, uid: null, gruppo: null, rimborso_di: null, ...altro});
const fissa = {id: 'f1', v: 'Luce', centro: 'famiglia', imp: 50, g: 10, f: 'mensile'};
const base = () => ({
  fisse: [fissa], registro: [riga(1), riga(2)],
  conti: [{k: 'mpsR', n: 'MPS Roby', ch: 'Roby', saldo: -100, fido: 1000, upd: '2026-12-01'}],
  versamenti: [{id: 7, da: 'Roby', destinazione: 'Comune', imp: 500, g: 16, note: null}],
});

// ---------- 0 · salvataggi ----------
test('0: la modifica di una spesa arriva al database e tocca solo quella riga', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  a.LEDGER.find(x => x._id === 2).fam = true;
  await a.A.doPush();
  assert.equal(db.righe('registro').find(r => r.id === 2).fam, true);
  assert.deepEqual(db.log.filter(l => l.t === 'registro').map(l => l.op), ['update']);
  assert.equal(a.stati.at(-1), 'live');
});

test('0: la modifica di un versamento arriva al database', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  a.VERSAMENTI[0].imp = 650;
  await a.A.doPush();
  assert.equal(db.righe('versamenti')[0].imp, 650);
});

test('0: senza modifiche non si riscrivono le tabelle', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  await a.A.doPush();
  assert.deepEqual(db.log, []);
});

test('0: un telefono con il saldo vecchio non sovrascrive quello nuovo', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  db.righe('conti')[0].saldo = 777;
  a.FISSE[0].imp = 60;
  await a.A.doPush();
  assert.equal(db.righe('conti')[0].saldo, 777);
  assert.equal(db.righe('fisse')[0].imp, 60);
});

test('0: un errore del database si vede e la modifica si può ritentare', async () => {
  let rotto = true;
  const db = dbFinto(base(), {rifiuta: (t, op) => rotto && t === 'registro' && op === 'update' ? 'permesso negato' : null});
  const a = appSync(db);
  await a.A.pullAll();
  a.LEDGER[0].imp = 99;
  await a.A.doPush();
  assert.equal(a.stati.at(-1), 'errore');
  assert.equal(a.toasts.length, 1);
  rotto = false;
  await a.A.doPush();
  assert.equal(a.stati.at(-1), 'live');
  assert.ok(db.righe('registro').some(r => r.imp === 99));
});

test('0: una riga cancellata altrove non passa per salvata', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  const x = a.LEDGER.find(r => r._id === 2);
  x.imp = 5;
  await db.from('registro').delete().eq('id', 2);
  await a.A.doPush();
  assert.equal(a.stati.at(-1), 'errore');
  assert.equal(a.toasts.length, 1);
});

test('0: se la lettura di una tabella fallisce, i dati di riserva non la sovrascrivono', async () => {
  const db = dbFinto(base(), {rifiuta: (t, op) => t === 'carte' && op === 'select' ? 'rete' : null});
  const a = appSync(db);
  a.CARTE.push({n: 'Carta di riserva', conto: 'mpsR', chi: 'Roby', centro: 'roby', g: 15, ciclo: 1});
  await a.A.pullAll();
  await a.A.doPush();
  assert.equal(db.log.filter(l => l.t === 'carte').length, 0);
  assert.equal(a.stati.at(-1), 'errore');
});

test('0: le impostazioni personali hanno una chiave per persona', async () => {
  const db = dbFinto({...base(), impostazioni: [{k: 'REGOLA', v: {minPct: 60}, scope: 'famiglia'}]},
    {rifiuta: (t, op, d) => t === 'impostazioni' && op === 'upsert' && [].concat(d).some(r => r.k === 'TODO' || r.k === 'OPEN') ? 'RLS' : null});
  const a = appSync(db);
  await a.A.pullAll();
  a.TODO.prova = true; a.REGOLA.minPct = 70;
  await a.A.doPush();
  const I = db.righe('impostazioni');
  assert.equal(I.find(r => r.k === 'REGOLA').v.minPct, 70);
  assert.deepEqual(I.find(r => r.k === 'TODO:roby'), {k: 'TODO:roby', v: {prova: true}, scope: 'roby'});
  assert.equal(a.stati.at(-1), 'live');
});

test('0: una spesa nuova non salvata resta, si ritenta e non si duplica', async () => {
  let persa = true;
  const db = dbFinto(base()), vero = db.from;
  // la prima scrittura arriva al database, ma la risposta si perde
  db.from = t => {
    const b = vero(t);
    if (t === 'registro' && persa) {
      const then = b.then;
      b.then = (si, no) => then.call(b, r => {
        if (db.log.some(l => l.t === 'registro') && persa) { persa = false; return {data: null, error: {message: 'rete'}}; }
        return r;
      }).then(si, no);
    }
    return b;
  };
  const a = appSync(db);
  await a.A.pullAll();
  const x = {d: '2026-12-01', tipo: 'spesa', chi: 'Roby', per: 'roby', imp: 12, voce: 'Bar', user: true};
  a.LEDGER.push(x);
  assert.equal(await a.A.addRow('registro', x), null);
  assert.equal(a.stati.at(-1), 'errore');
  assert.ok(a.LEDGER.includes(x));
  await a.A.doPush();
  assert.ok(x._id);
  assert.equal(db.righe('registro').filter(r => r.voce === 'Bar').length, 1);
});

test('0: una rilettura non cancella la spesa in attesa né una modifica non ancora inviata', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  a.LEDGER.push({d: '2026-12-01', tipo: 'spesa', chi: 'Roby', per: 'roby', imp: 12, voce: 'Bar', user: true, uid: 'u1', autore: 'roby'});
  await a.A.pullAll();
  assert.ok(a.LEDGER.some(x => x.uid === 'u1'));
  a.LEDGER.find(x => x._id === 1).imp = 44;
  a.A.syncPush();
  await a.A.pullAll();
  assert.equal(a.LEDGER.find(x => x._id === 1).imp, 44);
});

test('0: la spesa in attesa di una persona non viene inviata da un altro profilo', async () => {
  const db = dbFinto(base()), a = appSync(db, 'franci');
  a.LEDGER.push({d: '2026-12-01', tipo: 'spesa', chi: 'Roby', per: 'roby', imp: 12, voce: 'Privata', user: true, uid: 'u1', autore: 'roby'});
  await a.A.pullAll();
  await a.A.doPush();
  assert.ok(!a.LEDGER.some(x => x.uid === 'u1'));
  assert.ok(!db.righe('registro').some(r => r.uid === 'u1'));
});

test('0: una tabella non letta non blocca le riletture successive', async () => {
  let rotto = true;
  const db = dbFinto({...base(), carte: [{n: 'Nexi', conto: 'mpsR', centro: 'roby', ciclo: 5}]},
    {rifiuta: (t, op) => rotto && t === 'carte' && op === 'select' ? 'rete' : null});
  const a = appSync(db);
  await a.A.pullAll();
  a.LEDGER[0].imp = 31;
  await a.A.doPush();
  assert.ok(db.righe('registro').some(r => r.imp === 31), 'le altre tabelle si salvano');
  rotto = false;
  assert.equal(await a.A.pullAll(), true);
  assert.equal(a.CARTE[0].n, 'Nexi');
  assert.equal(a.stati.at(-1), 'live');
});

test('0: lo script dell\'app è sintatticamente valido', () => {
  const S = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(S.length >= 3);
  S.forEach(s => new vm.Script(s));
});

// ---------- 0 · cambio di profilo ----------
test('profilo: con modifiche in sospeso i dati di Roby spariscono e si rilegge per Franci', async () => {
  const db = dbFinto(base()), a = appSync(db);
  await a.A.pullAll();
  a.TODO.privato = true; a.LEDGER[0].imp = 999;
  a.A.syncPush();
  a.A.cambiaPersona({id: 'franci'});
  assert.ok(!a.LEDGER.some(x => x._id), 'niente righe di Roby prima della rilettura');
  assert.deepEqual(piatto(a.TODO), {});
  db.righe('registro').length = 0;
  db.righe('registro').push(riga(50, {chi: 'Franci', per: 'franci'}));
  assert.equal(await a.A.pullAll(), true, 'la rilettura non viene bloccata');
  assert.deepEqual(a.LEDGER.map(x => x._id), [50]);
  await a.A.doPush();
  assert.ok(!db.righe('registro').some(r => r.imp === 999));
});

test('profilo: se la rete manca dopo l\'uscita non restano dati privati in memoria', async () => {
  let rotto = false;
  const db = dbFinto(base(), {rifiuta: (t, op) => rotto && op === 'select' ? 'rete' : null}), a = appSync(db);
  await a.A.pullAll();
  rotto = true;
  a.A.cambiaPersona(null);
  await a.A.pullAll();
  assert.equal(a.LEDGER.length, 0);
  assert.equal(a.CONTI.mpsR, undefined);
});

test('profilo: una lettura o un salvataggio di prima non toccano il profilo nuovo', async () => {
  const db = dbFinto(base(), {rifiuta: (t, op) => op === 'update' ? 'rete' : null}), a = appSync(db);
  await a.A.pullAll();
  a.LEDGER[0].imp = 999;
  const invio = a.A.doPush();
  a.A.cambiaPersona({id: 'franci'});
  await invio;
  assert.equal(a.toasts.length, 0);
  assert.equal(await a.A.pullAll(), true, 'il vecchio errore non blocca la rilettura');
  const lettura = a.A.pullAll();
  a.A.cambiaPersona(null);
  assert.equal(await lettura, false);
  assert.equal(a.LEDGER.length, 0);
});

test('profilo: la spesa in attesa di Roby resta sul telefono e torna solo a lui', async () => {
  const db = dbFinto(base()), memoria = {};
  const a = appSync(db, 'roby', memoria);
  await a.A.pullAll();
  a.LEDGER.push({d: '2026-12-01', tipo: 'spesa', chi: 'Roby', per: 'roby', imp: 12, voce: 'Bar', user: true, uid: 'u1', autore: 'roby'});
  a.A.salvaLedgerLocale();
  a.A.cambiaPersona({id: 'franci'});
  assert.ok(!a.LEDGER.some(x => x.uid === 'u1'));
  a.A.salvaLedgerLocale();
  a.A.salvaLedgerLocale();
  a.A.cambiaPersona({id: 'roby'});
  assert.equal(a.LEDGER.filter(x => x.uid === 'u1').length, 1);
});

// ---------- B, C, D, E ----------
function appLogica(dati = {}) {
  const ctx = vm.createContext({
    OGGI: '2026-12-01', MESE: '2026-12', LEDGER: [], CARTE: [], FISSE: [], ENTRATE: [], CONTI: {},
    CAT_FAM: ['Casa', 'Uscite e viaggi', 'Altre spese'], CAT_MIE: ['Acquisti Amazon', 'Altre spese'],
    CENTRI_DI: {roby: ['roby'], franci: ['franci', 'piva', 'aps', 'immobile']},
    num: x => x == null ? null : +x, catReg: x => x.cat || 'Da classificare', eur2: n => n.toFixed(2), ...dati});
  vm.runInContext(`
    ${pezzo('const dueIn=', 'const NEXT=')}
    ${pezzo('const updIso=', 'const updG=')}
    ${pezzo('function contoKeyDi', '// spese registrate con addebito diretto')}
    ${pezzo('const CHIUDE=', "// mese in cui esce l'estratto già chiuso")}
    ${pezzo('// ===== LOGICA DEI MOVIMENTI', '// ===== FINE LOGICA DEI MOVIMENTI')}
    globalThis.L={...(typeof daAssegnareDi==='function'?{daAssegnareDi,campiAssegna}:{}),cambioFamMio,calcolaRate,righeRate,contabili,dovutoCarta,avvisoFido,nomeCarta,saldoAl};`, ctx);
  return ctx.L;
}

test('B: un tocco cambia fam e per, non chi ha pagato', () => {
  const L = appLogica(), x = {tipo: 'spesa', chi: 'Roby', per: 'roby', fam: false, cat: 'Acquisti Amazon'};
  assert.deepEqual(piatto(L.cambioFamMio(x, 'roby')), {fam: true, per: 'famiglia', cat: 'Altre spese'});
  assert.deepEqual(piatto(L.cambioFamMio({...x, fam: true, per: 'famiglia', cat: 'Altre spese'}, 'roby')),
    {fam: false, per: 'roby', cat: 'Altre spese'});
});

test('B: niente "Mio" su ciò che ha pagato l\'altra persona, né dal profilo Famiglia', () => {
  const L = appLogica(), x = {tipo: 'spesa', chi: 'Franci', per: 'famiglia', fam: true, cat: 'Casa'};
  assert.equal(L.cambioFamMio(x, 'roby'), null);
  assert.equal(L.cambioFamMio(x, 'famiglia'), null);
  assert.equal(L.cambioFamMio({...x, chi: 'Comune'}, 'roby').per, 'roby');
  assert.equal(L.cambioFamMio({...x, fam: false, per: 'franci'}, 'roby'), null);
});

test('B: se il database rifiuta, la spesa resta com\'era; se accetta, non si rimanda', async () => {
  let rotto = true;
  const db = dbFinto(base(), {rifiuta: (t, op) => rotto && op === 'update' ? 'rete' : null}), a = appSync(db);
  await a.A.pullAll();
  const x = a.LEDGER.find(r => r._id === 1), c = {fam: true, per: 'famiglia', cat: 'Casa'};
  assert.equal(await a.A.aggiornaRegistro([x], c, c), false);
  assert.ok(!x.fam);
  rotto = false;
  assert.equal(await a.A.aggiornaRegistro([x], c, c), true);
  assert.equal(x.fam, true);
  const n = db.log.length;
  await a.A.doPush();
  assert.equal(db.log.length, n);
});

test('C: l\'ultima rata assorbe i centesimi e la data resta a fine mese', () => {
  const L = appLogica();
  assert.deepEqual(piatto(L.calcolaRate(100, 3, '2026-12-31')),
    [{d: '2026-12-31', imp: 33.33}, {d: '2027-01-31', imp: 33.33}, {d: '2027-02-28', imp: 33.34}]);
  assert.deepEqual(piatto(L.calcolaRate(210.50, 1, '2027-01-26')), [{d: '2027-01-26', imp: 210.50}]);
  assert.equal(L.calcolaRate(0.02, 3, '2026-12-01'), null);
  assert.equal(L.calcolaRate(100, 0, '2026-12-01'), null);
});

test('C: le righe hanno lo stesso gruppo e il mese di uscita della carta', () => {
  const carta = {n: 'Nexi (CR Volterra)', conto: 'crv', g: 16};
  const L = appLogica({CARTE: [carta]});
  const R = piatto(L.righeRate({voce: 'TV', tipo: 'spesa', carta: carta.n}, L.calcolaRate(200, 2, '2026-12-10'), 'g1'));
  assert.deepEqual(R.map(r => [r.voce, r.d, r.comp, r.gruppo, r.imp]), [
    ['TV · rata 1 di 2', '2026-12-10', '2027-01', 'g1', 100], ['TV · rata 2 di 2', '2027-01-10', '2027-02', 'g1', 100]]);
});

test('C: le rate partono in un solo invio; se fallisce restano in attesa e non si duplicano', async () => {
  let rotto = true;
  const db = dbFinto(base(), {rifiuta: (t, op) => rotto && t === 'registro' && op === 'upsert' ? 'rete' : null}), a = appSync(db);
  await a.A.pullAll();
  const R = [1, 2, 3].map(i => ({d: `2026-12-0${i}`, tipo: 'spesa', chi: 'Roby', per: 'roby', imp: i, voce: 'R' + i, user: true, gruppo: 'g1'}));
  assert.equal(await a.A.addRows(R), false);
  assert.equal(db.log.filter(l => l.op === 'upsert').length, 1);
  assert.equal(a.LEDGER.filter(x => x.gruppo === 'g1').length, 3);
  rotto = false;
  await a.A.doPush();
  assert.equal(db.righe('registro').filter(r => r.gruppo === 'g1').length, 3);
  assert.ok(R.every(x => x._id));
});

test('C: una rata futura non è ancora spesa', () => {
  const L = appLogica({LEDGER: [
    {_id: 1, tipo: 'spesa', d: '2026-12-01', imp: 10, gruppo: 'g'}, {_id: 2, tipo: 'spesa', d: '2026-12-20', imp: 10, gruppo: 'g'}]});
  assert.deepEqual(piatto(L.contabili().map(x => x._id)), [1]);
});

const biglietti = () => [
  {_id: 1, tipo: 'spesa', d: '2026-10-19', imp: 66.66, gruppo: 't', fam: true, per: 'famiglia', chi: 'Roby'},
  {_id: 2, tipo: 'spesa', d: '2026-11-19', imp: 66.67, gruppo: 't', fam: true, per: 'famiglia', chi: 'Roby'},
  {_id: 3, tipo: 'spesa', d: '2026-12-19', imp: 66.67, gruppo: 't', fam: true, per: 'famiglia', chi: 'Roby'},
  {_id: 4, tipo: 'entrata', d: '2026-11-23', imp: 90, chi: 'Roby', rimborsoDi: 1},
  {_id: 5, tipo: 'entrata', d: '2026-11-29', imp: 120, chi: 'Roby', rimborsoDi: 1}];

test('D: acquisto a rate, 200 meno 210: spesa a zero e 10 di entrata di famiglia', () => {
  const LEDGER = biglietti(), prima = piatto(LEDGER), L = appLogica({LEDGER});
  const C = piatto(L.contabili());
  assert.deepEqual(C.filter(x => x.tipo === 'spesa').map(x => x.imp), [0, 0]);
  const e = C.filter(x => x.tipo === 'entrata');
  assert.deepEqual(e.map(x => [x._id, x.imp, x.fam, x.per, x.eccedenza, x.d]), [[5, 10, true, 'famiglia', true, '2026-11-29']]);
  assert.deepEqual(piatto(LEDGER), prima, 'i movimenti originali non cambiano');
});

test('D: un rimborso parziale riduce la spesa; senza collegamento resta un\'entrata', () => {
  const L = appLogica({LEDGER: [
    {_id: 1, tipo: 'spesa', d: '2026-11-01', imp: 100.10, per: 'roby'},
    {_id: 2, tipo: 'entrata', d: '2026-12-01', imp: 30, rimborsoDi: 1}, {_id: 3, tipo: 'entrata', d: '2026-12-01', imp: 5},
    {_id: 4, tipo: 'entrata', d: '2026-12-01', imp: 7, rimborsoDi: 99}]});
  assert.deepEqual(piatto(L.contabili().map(x => [x._id, x.imp])), [[1, 70.1], [3, 5], [4, 7]]);
});

const contoCrv = (altro = {}) => ({crv: {n: 'CR Volterra Roby', ch: 'Roby', saldo: -9900, fido: 10000, upd: '2026-12-01', ...altro}});
const spesaFissa = (g, imp, altro = {}) => ({id: 'x' + g, v: 'Fissa', conto: 'crv', cat: 'Casa', f: 'mensile', g, imp, ...altro});

test('E: sforamento mercoledì 30/12 → gira entro lunedì 28/12', () => {
  const A = appLogica({CONTI: contoCrv(), FISSE: [spesaFissa(30, 243)]}).avvisoFido('crv');
  assert.equal(A.primo, '2026-12-30');
  assert.equal(A.entro, '2026-12-28');
  assert.equal(A.x, 150);
  assert.match(A.testo, /CR Volterra Roby supera il fido il 30\/12.*150.*entro il 28\/12/);
});

test('E: salta Natale, Santo Stefano e fine settimana', () => {
  const A = appLogica({CONTI: contoCrv(), FISSE: [spesaFissa(28, 200)]}).avvisoFido('crv');
  assert.equal(A.entro, '2026-12-23');
});

test('E: a fine dicembre vede gennaio, e X è lo scoperto massimo', () => {
  const A = appLogica({OGGI: '2026-12-28', MESE: '2026-12', CONTI: contoCrv({upd: '2026-12-28'}),
    FISSE: [spesaFissa(15, 150), spesaFissa(20, 100)]}).avvisoFido('crv');
  assert.equal(A.primo, '2027-01-15');
  assert.equal(A.x, 150);
});

test('E: se la scadenza è passata dice di girare oggi; dentro il fido non avvisa', () => {
  assert.match(appLogica({CONTI: contoCrv(), FISSE: [spesaFissa(2, 200)]}).avvisoFido('crv').testo, /oggi/);
  assert.equal(appLogica({CONTI: contoCrv(), FISSE: [spesaFissa(2, 100, {mesi: [12]})]}).avvisoFido('crv'), null);
  assert.equal(appLogica({CONTI: contoCrv({saldo: null}), FISSE: [spesaFissa(2, 900)]}).avvisoFido('crv'), null);
});

test('E: le entrate previste non coprono, e un saldo vecchio si segnala', () => {
  const A = appLogica({CONTI: contoCrv({upd: '2026-11-05'}), FISSE: [spesaFissa(20, 60)],
    ENTRATE: [{id: 'e', v: 'SSI', conto: 'crv', g: 10, imp: 5000}]}).avvisoFido('crv');
  // 20/11 e 20/12: 120 di uscite dopo il saldo del 5/11
  assert.equal(A.primo, '2026-12-20');
  assert.equal(A.x, 20);
  assert.equal(A.vecchio, true);
});

const nexi = (altro = {}) => ({n: 'Nexi (CR Volterra)', conto: 'crv', g: 16, ciclo: 400.40, ...altro});
const spesaNexi = (d, imp, altro = {}) => ({tipo: 'spesa', d, imp, carta: 'Nexi CRV', user: true, ...altro});

test('E: l\'estratto già addebitato non torna e le spese con il nome alternativo si contano', () => {
  const c = nexi({cicloMese: '2026-11'});
  const L = appLogica({CARTE: [c], LEDGER: [spesaNexi('2026-11-18', 100), spesaNexi('2026-11-29', 20.50), spesaNexi('2026-11-20', 9, {mezzo: 'bancomat'})]});
  assert.equal(L.dovutoCarta(c, '2026-12').imp, 120.50);
});

test('E: estratto chiuso e sue spese non si sommano', () => {
  const c = nexi({ciclo: 122.50, cicloMese: '2026-12'});
  const L = appLogica({CARTE: [c], LEDGER: [spesaNexi('2026-11-18', 120.50)]});
  assert.deepEqual(piatto(L.dovutoCarta(c, '2026-12')), {imp: 122.50, stima: false});
});

test('E: senza mese dell\'estratto né spese, il vecchio importo vale solo come stima del prossimo addebito', () => {
  const c = nexi(), L = appLogica({CARTE: [c]});
  assert.deepEqual(piatto(L.dovutoCarta(c, '2026-12')), {imp: 400.40, stima: true});
  assert.equal(L.dovutoCarta(c, '2027-01').imp, 0);
});

test('E: rate future e giroconti registrati entrano, i contanti no', () => {
  const x = {tipo: 'spesa', conto: 'CR Volterra Roby', user: true};
  const A = appLogica({CONTI: contoCrv(), LEDGER: [
    {...x, d: '2026-12-10', imp: 300, gruppo: 'g', mezzo: 'conto'}, {...x, d: '2026-12-11', imp: 500, mezzo: 'contanti'},
    {tipo: 'giroconto', d: '2026-12-05', imp: 50, gda: 'mpsR', ga: 'crv'}]}).avvisoFido('crv');
  assert.equal(A.x, 150);
});

test('profilo: promemoria e cache di un\'altra persona, o di proprietario ignoto, non passano a chi entra', () => {
  for (const chi of ['"franci"', undefined]) {
    const memoria = {'bh-saldi': '{}', 'bh-patr': '{}', 'bh-todo': '{"x":1}', 'bh-cash': '[1]'};
    if (chi) memoria['bh-chi'] = chi;
    const a = appSync(dbFinto(base()), 'roby', memoria);
    vm.runInContext('ME=null', a);
    a.TODO.x = 1;
    a.A.cambiaPersona({id: 'roby'});
    assert.deepEqual(piatto(a.TODO), {});
    assert.deepEqual(Object.keys(memoria).sort(), ['bh-cash', 'bh-chi']);
    assert.equal(memoria['bh-chi'], '"roby"');
  }
});

test('profilo: alla riapertura con la stessa sessione i promemoria restano', () => {
  for (const chi of ['"roby"', undefined]) {
    const a = appSync(dbFinto(base()), 'roby', chi ? {'bh-chi': chi} : {});
    vm.runInContext('ME=null', a);
    a.TODO.x = 1;
    a.A.cambiaPersona({id: 'roby'}, true);
    assert.deepEqual(piatto(a.TODO), {x: 1});
  }
});

test('profilo: i dati di riserva non si sporcano con le modifiche', () => {
  const a = appSync(dbFinto(base()));
  a.BASE.fisse.push({id: 'f', imp: 1, centro: 'famiglia'});
  a.A.cambiaPersona(null);
  a.FISSE[0].imp = 999;
  a.A.cambiaPersona(null);
  assert.equal(a.FISSE[0].imp, 1);
});

// ---------- A · estratti ----------
function appEstratti(dati = {}) {
  const ctx = vm.createContext({
    crypto: globalThis.crypto, OGGI: '2026-12-01', MESE: '2026-12', STORICO_DA: '2026-10', LEDGER: [], CARTE: [], FISSE: [], ENTRATE: [],
    CONTI: {mpsR: {n: 'MPS Roby', ch: 'Roby', saldo: -100, fido: 1000, upd: '2026-11-28'}}, state: {profile: 'roby'},
    TODO: {}, MIEICHI: () => ['Comune', 'Roby'], CAT_FAM: [], CAT_MIE: [], CENTRI_DI: {roby: ['roby'], franci: ['franci']},
    num: x => x == null ? null : +x, catReg: x => x.cat || 'Da classificare', eur2: n => n.toFixed(2), ...dati});
  vm.runInContext(`
    ${pezzo('const pulisci=', 'const LS=')}
    ${pezzo('const dueIn=', 'const NEXT=')}
    ${pezzo('const updIso=', 'const updG=')}
    ${pezzo('function contoKeyDi', '// spese registrate con addebito diretto')}
    ${pezzo('const CHIUDE=', "// mese in cui esce l'estratto già chiuso")}
    ${pezzo('// ===== LOGICA DEI MOVIMENTI', '// ===== FINE LOGICA DEI MOVIMENTI')}
    ${pezzo('const fonteNota=', 'function openImport()')}
    globalThis.L={...(typeof contoProprio==='function'?{contoProprio}:{}),...(typeof parsePdf==='function'?{parsePdf}:{}),importoCent,parseSheet,completaEstratto,confrontaMovimenti,quadraEstratto,preparaImport};`, ctx);
  return ctx.L;
}
const estratto = (mov, altro = {}) => ({banca: 'MPS', k: 'mpsR', saldo: null, al: mov.length ? mov.map(m => m[0]).sort().at(-1) : null,
  mov: mov.map(([d, desc, cent]) => ({d, desc, cent})), ...altro});

test('A: gli importi si leggono in centesimi in tutti i formati, e quelli dubbi si rifiutano', () => {
  const L = appEstratti();
  const casi = {'-12.50': -1250, '-12,50': -1250, '1.234,56': 123456, '1,234.56': 123456, '1.234': 123400, '12': 1200,
    '−3,5 €': -350, '(7,00)': -700, '8,10-': -810, '1.234.567,89': 123456789, 'abc': null, '': null, '1.2.3': null, '1,234,56': null};
  for (const [k, v] of Object.entries(casi)) assert.equal(L.importoCent(k), v, k);
  assert.equal(L.importoCent(-0.29), -29);
});

test('A: il CSV Revolut con il punto non moltiplica più per cento, e per Franci chiede il conto', () => {
  const righe = [['Type', 'Started Date', 'Description', 'Amount'], ['CARD', '2026-11-30 10:00:00', 'Bar', '-12.50']];
  const E = piatto(appEstratti().completaEstratto(appEstratti().parseSheet(righe, 'x'), 'x.csv'));
  assert.deepEqual([E.k, E.al, E.mov], ['revR', '2026-11-30', [{d: '2026-11-30', desc: 'Bar', cent: -1250}]]);
  const F = appEstratti({state: {profile: 'franci'}});
  assert.equal(F.completaEstratto(F.parseSheet(righe, 'x'), 'x.csv').k, null);
});

test('A: due caffè uguali restano due; ricaricando il file non c\'è nulla di nuovo', () => {
  const L = appEstratti(), E = estratto([['2026-11-30', 'BAR ROMA', -130], ['2026-11-30', 'BAR  roma', -130]]);
  const R = L.confrontaMovimenti(E, new Map());
  assert.deepEqual(piatto(R.map(r => r.stato)), ['nuovo', 'nuovo']);
  assert.notEqual(R[0].chiave, R[1].chiave);
  const note = new Map(R.map(r => [r.chiave, null]));
  assert.deepEqual(piatto(L.confrontaMovimenti(E, note).map(r => r.stato)), ['gia', 'gia']);
  const tre = estratto([...E.mov, {}].slice(0, 2).map(m => [m.d, m.desc, m.cent]).concat([['2026-11-30', 'BAR ROMA', -130]]));
  assert.deepEqual(piatto(L.confrontaMovimenti(tre, note).map(r => r.stato)), ['gia', 'gia', 'nuovo']);
});

test('A: una riga del registro copre un solo movimento; a date diverse serve un nome in comune', () => {
  const x = {tipo: 'spesa', conto: 'MPS Roby', imp: 10};
  const L = appEstratti({LEDGER: [{...x, _id: 1, d: '2026-11-30', voce: 'Pranzo'}, {...x, _id: 2, d: '2026-11-20', voce: 'Farmacia Rossi', imp: 20},
    {...x, _id: 3, d: '2026-11-10', voce: 'Regalo', imp: 30}, {...x, _id: 4, d: '2026-11-01', voce: 'Lontana', imp: 40}]});
  const R = L.confrontaMovimenti(estratto([['2026-11-30', 'POS A', -1000], ['2026-11-30', 'POS B', -1000],
    ['2026-11-22', 'FARMACIA ROSSI SIENA', -2000], ['2026-11-12', 'POS XYZ', -3000], ['2026-11-06', 'LONTANA', -4000], ['2026-11-30', 'ACCREDITO', 1000]]), new Map());
  assert.deepEqual(piatto(R.map(r => [r.stato, r.registroId ?? null])),
    [['controllare', 1], ['controllare', 1], ['abbinato', 2], ['controllare', 3], ['nuovo', null], ['nuovo', null]]);
});

test('A: carte con nome alternativo, giroconti e fisse si abbinano e non diventano spese', () => {
  const carta = {n: 'Nexi (CR Volterra)', conto: 'crv', chi: 'Roby', g: 16};
  const L = appEstratti({CARTE: [carta],
    LEDGER: [{_id: 1, tipo: 'spesa', d: '2026-11-18', imp: 9, carta: 'Nexi CRV', conto: 'CR Volterra Roby', voce: 'Coop'},
      {_id: 2, tipo: 'giroconto', d: '2026-11-20', imp: 50, gda: 'mpsR', ga: 'crv', voce: 'Giro'}],
    FISSE: [{id: 'timf', v: 'TIM', conto: 'mpsR', cat: 'Utenze', f: 'mensile', g: 5, imp: 30},
      {id: 'cartar', v: 'Estratto carta', conto: 'mpsR', cat: 'Carte', canale: true, f: 'mensile', g: 16, imp: 1000},
      {id: 'paypal', v: 'PayPal', conto: 'mpsR', cat: 'Abbonamenti', canale: true, f: 'mensile', g: 16, imp: 300}]});
  assert.equal(L.confrontaMovimenti(estratto([['2026-11-18', 'COOP', -900]], {k: carta.n}), new Map())[0].registroId, 1);
  const R = L.confrontaMovimenti(estratto([['2026-11-20', 'BONIFICO', -5000], ['2026-11-05', 'TIM SPA', -3100], ['2026-11-06', 'TIM SPA', -3100],
    ['2026-11-16', 'ADDEBITO CARTA MONTEPASCHI', -100000], ['2026-11-17', 'PAYPAL EUROPE', -2500], ['2026-11-21', 'GIROCONTO', -700]]), new Map());
  assert.deepEqual(piatto(R.map(r => r.stato)), ['abbinato', 'abbinato', 'controllare', 'abbinato', 'controllare', 'controllare']);
});

test('A: quadratura al centesimo: torna, differenza, base, estratto vecchio, carta', () => {
  const L = appEstratti(), conto = {saldo: -100, upd: '2026-11-28'};
  const E = (saldo, altro) => estratto([['2026-11-27', 'A', -999], ['2026-11-29', 'B', -10], ['2026-11-30', 'C', -20]], {saldo, ...altro});
  const q = (e, c = conto, primo = true) => { const r = L.quadraEstratto(e, L.confrontaMovimenti(e, new Map()), c, primo); return [r.stato, r.diffCent ?? null, r.aggiorna]; };
  assert.deepEqual(piatto(q(E(-100.30))), ['torna', 0, true]);
  assert.deepEqual(piatto(q(E(-100.31), conto, false)), ['differenza', -1, false]);
  assert.deepEqual(piatto(q(E(-100.31))), ['non verificabile', null, true]);
  assert.deepEqual(piatto(q(E(null))), ['non verificabile', null, false]);
  assert.deepEqual(piatto(q(E(-100.30), {saldo: -100, upd: '2026-12-01'})), ['estratto vecchio', null, false]);
  assert.deepEqual(piatto(q(E(null, {totale: 10.29}))), ['torna', 0, false]);
  assert.deepEqual(piatto(q(E(null, {totale: 10.30}))), ['differenza', -1, false]);
});

test('A: senza tutte le scelte non si conferma; con le scelte si prepara un solo invio', () => {
  const L = appEstratti(), E = estratto([['2026-11-29', 'BAR', -130], ['2026-11-30', 'BONIFICO', 5000]], {saldo: -51.30});
  const righe = L.confrontaMovimenti(E, new Map());
  const ant = {estratto: E, k: 'mpsR', chi: 'Roby', righe, prima: {saldo: -100, upd: '2026-11-28'}, quadratura: {aggiorna: true}};
  assert.throws(() => L.preparaImport(ant, {[righe[0].chiave]: 'famiglia'}, 'roby'), /1 movimento/);
  const P = piatto(L.preparaImport(ant, {[righe[0].chiave]: 'famiglia', [righe[1].chiave]: 'ignora'}, 'roby'));
  assert.deepEqual(P.righe.map(r => [r.esito, r.imp]), [['nuovo', -1.3], ['ignorato', 50]]);
  const g = P.righe[0].registro;
  assert.deepEqual([g.tipo, g.imp, g.fam, g.per, g.chi, g.conto, g.competenza], ['spesa', 1.3, true, 'famiglia', 'Roby', 'MPS Roby', '2026-11']);
  assert.equal(P.righe[1].registro, null);
  assert.deepEqual(P.saldo, {k: 'mpsR', valore: -51.3, al: '2026-11-30', prima: -100, prima_upd: '2026-11-28'});
});

test('A: lo storno su una carta riduce l\'estratto invece di sembrare un\'entrata', () => {
  const carta = {n: 'Nexi (CR Volterra)', conto: 'crv', chi: 'Roby', g: 16};
  const L = appEstratti({CARTE: [carta], CONTI: {crv: {n: 'CR Volterra Roby', ch: 'Roby'}}});
  const E = estratto([['2026-11-18', 'STORNO', 500]], {k: carta.n}), righe = L.confrontaMovimenti(E, new Map());
  const g = L.preparaImport({estratto: E, k: carta.n, chi: 'Roby', righe, quadratura: {aggiorna: false}}, {[righe[0].chiave]: 'mio'}, 'roby').righe[0].registro;
  assert.deepEqual([g.tipo, g.imp, g.carta, g.mezzo, g.competenza, g.per], ['spesa', -5, carta.n, 'carta', '2026-12', 'roby']);
});

test('archivio: una data per fonte, e "carte aggiornate al" è quella più vecchia', () => {
  const ctx = vm.createContext({LEDGER: [{carta: 'Nexi CRV', chi: 'Roby', d: '2026-11-29'}], OGGI: '2026-12-01'});
  vm.runInContext(`${pezzo('const ESTRATTI=', '// ===== ARCHIVIO per profilo')}${pezzo('function ultimaCarta', 'function cardSpeso')}
    globalThis.R={ESTRATTI,u:ultimaCarta('roby'),f:ultimaCarta('franci')};`, ctx);
  const E = piatto(ctx.R.ESTRATTI);
  assert.deepEqual([E.mpsC, E.mpsR, E.mpsF, E.mpsL, E.revR], Array(5).fill('2026-12-01'));
  assert.deepEqual([E.cartaR, E.nexi, E.amexP, E.amexB, E.paypal, E.crv],
    ['2026-11-27', '2026-11-11', '2026-11-11', '2026-11-02', '2026-11-29', '2026-11-30']);
  assert.equal(ctx.R.u, '2026-11-02');
  assert.match(ctx.R.f, /^\d{4}-\d{2}-\d{2}$/);
});

// ---------- sicurezza dei testi ----------
const CATTIVO = '<img src=x onerror=alert(1)>" autofocus onfocus="x';
test('testi: ciò che arriva dal database non può diventare HTML, e non viene riscritto', async () => {
  const db = dbFinto({...base(), fisse: [{...fissa, note: CATTIVO}], registro: [riga(1, {voce: CATTIVO})],
    impostazioni: [{k: 'TODO:roby', v: {a: [CATTIVO]}, scope: 'roby'}]}), a = appSync(db);
  await a.A.pullAll();
  assert.doesNotMatch(JSON.stringify([a.LEDGER[0].voce, a.FISSE[0].note, a.TODO.a[0]]).replace(/^\["|"\]$|","/g, ''), /[<>"`]/);
  await a.A.doPush();
  assert.equal(db.righe('registro')[0].voce, CATTIVO);
});

test('testi: descrizione e nome del file di un estratto vengono puliti', () => {
  const L = appEstratti();
  const E = L.completaEstratto({tipo: 'MPS', k: 'mpsR', saldo: null, mov: [{d: '2026-11-30', desc: CATTIVO, imp: -1}]}, CATTIVO);
  assert.doesNotMatch(E.mov[0].desc + E.file, /[<>"`]/);
});

test('testi: nel registro non finiscono la chiave dell\'estratto, IBAN o numeri lunghi', () => {
  const L = appEstratti(), E = estratto([['2026-11-30', 'BONIFICO IT60X0542811101000000123456 ROSSI RIF 123456789 CARTA 4000 1234 5678 9010', -5000]]);
  const righe = L.confrontaMovimenti(E, new Map()), ant = {estratto: E, k: 'mpsR', chi: 'Roby', righe, quadratura: {aggiorna: false}};
  const invio = () => L.preparaImport(ant, {[righe[0].chiave]: 'famiglia'}, 'roby').righe[0];
  const g = invio().registro;
  assert.match(g.uid, /^[0-9a-f-]{36}$/);
  assert.equal(invio().registro.uid, g.uid, 'se si ritenta, l\'id resta lo stesso');
  assert.match(g.voce, /ROSSI/);
  assert.doesNotMatch(g.voce, /IT60|\d{6}|4000 1234|9010/);
  const spazi = estratto([['2026-11-30', 'BONIFICO IT60 X054 2811 1010 0000 0123 456 ROSSI', -1]]), R = L.confrontaMovimenti(spazi, new Map());
  assert.equal(L.preparaImport({...ant, righe: R}, {[R[0].chiave]: 'mio'}, 'roby').righe[0].registro.voce, 'BONIFICO ROSSI');
});

test('A: una riga di registro già collegata a un import non copre un altro movimento', () => {
  const L = appEstratti({LEDGER: [{_id: 7, tipo: 'spesa', conto: 'MPS Roby', imp: 1.3, d: '2026-11-30', voce: 'Bar Roma'}]});
  const R = L.confrontaMovimenti(estratto([['2026-11-30', 'BAR ROMA', -130]]), new Map([['altra chiave', 7]]));
  assert.equal(R[0].stato, 'nuovo');
});

// ---------- A · formati veri, dati inventati ----------
const leggi = (righe, dati) => { const L = appEstratti(dati); return piatto(L.completaEstratto(L.parseSheet(righe, 'x'), 'x')); };
const mps = (finale = -80) => [['', '', '', '', '', 'Dati al 01/12/26 alle 14:10'], ['IBAN', '', 'IT00X0000000000000000001234', 'Periodo', '', ''],
  ['Saldo contabile (€)', '', finale, '', '', ''], ['Saldo Iniziale (€)', '', -100, '', '', ''],
  ['DATA CONT.', 'DATA VAL.', 'CAUSALE', 'DESCRIZIONE', '', 'IMPORTO(€)'], ['29/11/2026', '', '', 'BAR', '', -10], ['28/11/2026', '', '', 'BONIFICO', '', 30],
  ['', '', '', 'Totale (€)', '', 20]];

test('formati: MPS usa la data del file, controlla il saldo e impara il conto la prima volta', () => {
  const E = leggi(mps());
  assert.deepEqual([E.k, E.impronta, E.al, E.saldo, E.internaCent, E.mov.length], [null, 'MPS:1234', '2026-12-01', -80, 0, 2]);
  assert.equal(leggi(mps(), {TODO: {fonti: {'MPS:1234': 'mpsR'}}}).k, 'mpsR');
  assert.equal(leggi(mps(-81)).internaCent, 100);
});

test('formati: con il controllo interno il primo import torna; se non torna il saldo non cambia', () => {
  const L = appEstratti(), q = (f, conto) => { const E = {...leggi(mps(f)), k: 'mpsR'};
    const r = L.quadraEstratto(E, L.confrontaMovimenti(E, new Map()), conto, true); return [r.stato, r.aggiorna]; };
  assert.deepEqual(q(-80, {saldo: -999, upd: '2026-11-01'}), ['torna', true]);
  assert.deepEqual(q(-80, {saldo: -80, upd: '2026-12-01'}), ['torna', true]);
  assert.deepEqual(q(-81, {saldo: -80, upd: '2026-11-01'}), ['differenza', false]);
});

test('formati: Amex Excel e CSV hanno date mese/giorno e danno gli stessi movimenti', () => {
  const righe = [['11/02/2026', 'AMAZON  MILANO', 29.99], ['11/20/2026', 'ADDEBITO IN C/C SALVO BUON FINE', -50]];
  const X = leggi([['Dettagli transazione', 'Carta Amazon Business Prime American Express / 03 Nov'], ['Numero di Carta'], ['XXXX-00000'],
    ['Data', 'Descrizione', 'Importo', 'Dettagli completi'], ...righe]);
  const C = leggi([['Data', 'Descrizione', 'Importo'], ...righe.map(r => [r[0], r[1], String(r[2]).replace('.', ',')])]);
  assert.deepEqual([X.banca, X.k, C.banca, C.k], ['Amex', 'Amex Amazon Business', 'Amex', null]);
  assert.deepEqual(X.mov.map(m => [m.d, m.cent, !!m.passaggio]), [['2026-11-02', -2999, false], ['2026-11-20', 5000, true]]);
  assert.deepEqual(C.mov, X.mov);
});

test('formati: carta MPS in Excel, con gli storni', () => {
  const E = leggi([['Dati al 01/12/2026 alle 14:11'], ['Movimenti Carta **** **** **** 4321'],
    ['Mese', 'Data', 'Riferimento', 'Categorie', 'Descrizione', 'Stato', 'Importo originale in Divisa', 'Divisa', 'Importo (€)'],
    ['Novembre', '27/11/2026', '1', 'X', 'OSTERIA', '', '', '', 40], ['Novembre', '26/11/2026', '2', 'X', 'NEGOZIO', '', '', '', -3.10]],
    {TODO: {fonti: {'Carta MPS:4321': 'Carta Montepaschi Roby'}}});
  assert.deepEqual([E.banca, E.k, E.mov.map(m => m.cent)], ['Carta MPS', 'Carta Montepaschi Roby', [-4000, 310]]);
});

test('formati: PDF della carta MPS, anche con la descrizione sulla riga sopra, e totale controllato', () => {
  const L = appEstratti(), testo = ['CARTA MONTEPASCHI NUMERO **** **** **** 4321 A SALDO', '30/09/2026 Debito residuo 0,00',
    '01/10/26   Bar Roma I     1.052,00', '           Negozio Estero F', '18/10/26      6,20     7,00 USD    0,900000',
    'Commissione di conversione applicata dalla Banca: 0,15 Euro', '21/10/26   Shop Internet I     - 3,10', 'TOTALE SPESE   1.055,10'];
  const E = L.completaEstratto(L.parsePdf(testo), 'x.pdf');
  assert.deepEqual(piatto([E.impronta, E.totale, E.mov.map(m => [m.d, m.desc, m.cent])]),
    ['Carta MPS:4321', 1055.1, [['2026-10-01', 'Bar Roma I', -105200], ['2026-10-18', 'Negozio Estero F', -620], ['2026-10-21', 'Shop Internet I', 310]]]);
  assert.equal(L.quadraEstratto({...E, k: 'x'}, E.mov, null, true).stato, 'torna');
  assert.equal(L.parsePdf(['Un altro documento']).tipo, '?');
});

test('formati: PayPal tiene solo le operazioni vere e degli acquisti a rate conta le rate', () => {
  const r = (d, nome, tipo, tot, stato = 'Completata', val = 'EUR') => [d, '', '', nome, tipo, stato, val, tot, '0,00', tot, '', '', '0,00', 'ID', ''];
  const E = leggi([['Data', 'Orario', 'Fuso orario', 'Nome', 'Tipo', 'Stato', 'Valuta', 'Importo', 'Tariffe', 'Totale', 'Tasso di cambio', 'Codice ricevuta', 'Saldo', 'Codice transazione', 'Descrizione'],
    r('26/11/2026', 'Netflix', 'Pagamento preautorizzato utenza', '-11,50'), r('26/11/2026', '', 'Bonifico bancario sul conto PayPal ', '11,50', 'In sospeso'),
    r('19/11/2026', '', 'Versamento generico con carta', '66,67'), r('19/11/2026', 'PayPal', 'Autorizzazione generica', '-66,67'),
    r('19/11/2026', 'Biglietti', 'Pagamento Express Checkout', '-200,00'), r('19/11/2026', '', 'Pagamento con credito acquirenti PayPal', '200,00'),
    r('19/11/2026', 'PayPal', 'Pagamento generico', '-66,67'), r('18/11/2026', 'USA', 'Pagamento da cellulare', '-8,00', 'Completata', 'USD')]);
  assert.deepEqual(E.mov.filter(m => !m.passaggio).map(m => [m.desc, m.cent]), [['Netflix', -1150], ['PayPal', -6667]]);
  assert.equal(E.mov.filter(m => m.passaggio).length, 2);
});

test('formati: Revolut consolidato legge solo il conto in euro e controlla la catena dei saldi', () => {
  const T = ['Data', 'Descrizione', 'Categoria', 'Denaro in entrata/uscita', 'Saldo', 'Costi'];
  const f = ultimo => [['Conti correnti Riepiloghi'], ['Conto personale (EUR)'], ['---------'], ['Conti correnti Estratti conto delle operazioni'],
    ['Conto personale (EUR)'], ['Riepilogo delle transazioni'], T, ['30 nov 2026', 'ETF', 'Altri', '-20,00€', '1.150,50€', ''],
    ['1 dic 2026', 'Robo', 'Altri', '-10,00€', ultimo, ''], ['Totale', '', '', '-30,00€'], ['---------'],
    ['Conto personale (USD)'], ['Riepilogo delle transazioni'], T, ['1 dic 2026', 'NO', 'Altri', '-99,00€', '0,00€', '']];
  const E = leggi(f('1.140,50€'));
  assert.deepEqual([E.k, E.al, E.saldo, E.internaCent, E.mov.length], ['revR', '2026-12-01', 1140.5, 0, 2]);
  assert.notEqual(leggi(f('1.140,49€')).internaCent, 0);
});

test('formati: in Satispay i risparmi sono passaggi e contano solo le operazioni approvate', () => {
  const E = leggi([['id', 'name', 'state', 'kind', 'date', 'amount', 'currency', 'extra info'],
    ['1', '"Tasse"', 'APPROVED', 'SAVING_DEPOSIT', '31 gen 2026. 05:05:26', '-1,50 ', 'EUR', ''],
    ['2', 'Anna', 'APPROVED', 'P2P', '1 feb 2026. 05:05:26', '-9,00 ', 'EUR', ''], ['3', 'No', 'CANCELED', 'P2P', '1 feb 2026. 05:05:26', '-7,00 ', 'EUR', '']]);
  assert.deepEqual([E.k, E.mov.map(m => [m.d, m.cent, !!m.passaggio])], ['sat', [['2026-01-31', -150, true], ['2026-02-01', -900, false]]]);
});

// ---------- A · righe inserite a mano in un'altra sessione ----------
test('doppioni: un addebito diviso in due righe del registro è già presente', () => {
  const carta = {n: 'Amex Amazon Business', conto: 'mpsC', chi: 'Roby', g: 23}, x = {tipo: 'spesa', d: '2026-11-21', carta: 'Amex Business', voce: 'Amazon'};
  const L = appEstratti({CARTE: [carta], LEDGER: [{...x, _id: 1, imp: 12.50}, {...x, _id: 2, imp: 20.37}, {...x, _id: 3, imp: 15.40}]});
  const R = L.confrontaMovimenti(estratto([['2026-11-21', 'AMAZON', -1540], ['2026-11-21', 'AMAZON', -3287], ['2026-11-21', 'AMAZON', -500]], {k: carta.n}), new Map());
  assert.deepEqual(piatto(R.map(r => r.stato)), ['abbinato', 'abbinato', 'nuovo']);
});

test('doppioni: tre movimenti riuniti in una riga del registro sono già presenti, gli altri no', () => {
  const CONTI = {revR: {n: 'Revolut Roby', ch: 'Roby'}};
  const L = appEstratti({CONTI, LEDGER: [{_id: 1, tipo: 'spesa', d: '2026-11-09', imp: 40, conto: 'Revolut Roby', mezzo: 'altro', voce: 'Investimenti settimanali'}]});
  const R = L.confrontaMovimenti(estratto([['2026-11-09', 'ETF', -2000], ['2026-11-10', 'Cripto', -1000], ['2026-11-10', 'Robo', -1000], ['2026-11-12', 'Canone', -100]], {k: 'revR'}), new Map());
  assert.deepEqual(piatto(R.map(r => [r.stato, r.registroId ?? null])), [['abbinato', 1], ['abbinato', 1], ['abbinato', 1], ['nuovo', null]]);
});

test('doppioni: giroconto con carta, versamento sul comune e commissione PayPal di 0,60', () => {
  const carta = {n: 'Carta Montepaschi Roby', conto: 'mpsR', chi: 'Roby', g: 16};
  const L = appEstratti({CARTE: [carta], LEDGER: [
    {_id: 1, tipo: 'giroconto', d: '2026-11-17', imp: 200, carta: 'Carta MPS Roby', gda: 'mpsR', ga: 'revR', voce: 'Ricarica Revolut'},
    {_id: 2, tipo: 'versamento', d: '2026-11-15', imp: 500, conto: 'MPS Roby', voce: 'Giroconto'},
    {_id: 3, tipo: 'spesa', d: '2026-11-26', imp: 12.10, conto: 'MPS Roby', mezzo: 'altro', addebito: 'mpsR', voce: 'Netflix (PayPal)'}]});
  const id = (k, ...m) => L.confrontaMovimenti(estratto([m], {k}), new Map())[0].registroId ?? null;
  assert.equal(id(carta.n, '2026-11-17', 'Revolut 0030', -20000), 1);
  assert.equal(id('revR', '2026-11-17', 'Ricarica', 20000), 1);
  assert.equal(id('mpsR', '2026-11-17', 'Altro', -20000), null, 'dal conto esce solo il saldo della carta');
  assert.equal(id('mpsR', '2026-11-15', 'Bonifico', -50000), 2);
  assert.equal(id('mpsC', '2026-11-15', 'Bonifico', 50000), 2);
  assert.equal(id('paypal', '2026-11-26', 'NETFLIX SERVICES', -1150), 3);
});

test('passaggi: non chiedono una scelta e non diventano spese', () => {
  const L = appEstratti(), E = {...estratto([['2026-11-20', 'ADDEBITO IN C/C', 5000]])};
  E.mov[0].passaggio = 'pagamento della carta';
  const righe = L.confrontaMovimenti(E, new Map());
  assert.deepEqual([righe[0].stato, righe[0].motivo], ['abbinato', 'pagamento della carta']);
});

test('codice pubblico: niente IBAN', () => assert.doesNotMatch(HTML, /\b[A-Z]{2}\d{2}[A-Z]\d{10}[A-Z0-9]{12}\b/));

test('doppioni: a date vicine, un giroconto o un addebito PayPal con un solo candidato è certo', () => {
  const x = {conto: 'MPS Roby'};
  const L = appEstratti({LEDGER: [{...x, _id: 1, tipo: 'versamento', d: '2026-11-15', imp: 500, voce: 'Giroconto sul comune'},
    {...x, _id: 2, tipo: 'spesa', d: '2026-11-26', imp: 12.10, mezzo: 'altro', addebito: 'mpsR', voce: 'Netflix (PayPal)'}]});
  const R = L.confrontaMovimenti(estratto([['2026-11-16', 'BONIFICO', -50000], ['2026-11-28', 'SDD PAYPAL EUROPE', -1210]]), new Map());
  assert.deepEqual(piatto(R.map(r => [r.stato, r.registroId])), [['abbinato', 1], ['abbinato', 2]]);
  const due = L.confrontaMovimenti(estratto([['2026-11-16', 'BONIFICO', -50000], ['2026-11-17', 'BONIFICO', -50000]]), new Map());
  assert.deepEqual(piatto(due.map(r => r.stato)), ['controllare', 'controllare']);
});

test('quadratura: per carte e PayPal non chiede un saldo che non esiste', () => {
  const carta = {n: 'Nexi (CR Volterra)', conto: 'crv', chi: 'Roby', g: 16}, L = appEstratti({CARTE: [carta]});
  const q = k => L.quadraEstratto(estratto([['2026-11-18', 'X', -1]], {k}), [], null, true);
  assert.match(q(carta.n).motivo, /totale/);
  assert.match(q('paypal').motivo, /non ha un saldo/);
});

test('doppioni: rate e fisse senza regola si abbinano per importo e giorno, anche con 0,60 di PayPal', () => {
  const f = {f: 'mensile', conto: 'mpsR', cat: 'Rate', mesi: [11]};
  const L = appEstratti({FISSE: [{...f, id: 'r1', v: 'Rata PayPal van', g: 27, imp: 310.43}, {...f, id: 'r2', v: 'Rata PayPal volo', g: 20, imp: 30.60},
    {...f, id: 'p', v: 'Polizza', cat: 'Assicurazioni', g: 23, imp: 44.40}]});
  const stati = (k, ...m) => piatto(L.confrontaMovimenti(estratto(m, {k}), new Map()).map(r => r.stato));
  assert.deepEqual(stati('mpsR', ['2026-11-26', 'SDD PAYPAL', -31043], ['2026-11-20', 'SDD X', -4440], ['2026-11-20', 'ALTRO', -4440], ['2026-11-02', 'LONTANA', -3060]),
    ['abbinato', 'abbinato', 'nuovo', 'nuovo']);
  assert.deepEqual(stati('paypal', ['2026-11-25', 'PayPal', -30983], ['2026-11-19', 'PayPal', -3000], ['2026-11-19', 'Negozio', -4380]), ['abbinato', 'abbinato', 'nuovo']);
});

test('profilo: un file senza intestatario o di un conto altrui non va in automatico su nessun conto', () => {
  const F = {state: {profile: 'franci'}, MIEICHI: () => ['Comune', 'Franci'], CARTE: [{n: 'Nexi (CR Volterra)', conto: 'crv', chi: 'Roby', g: 16}],
    CONTI: {crv: {n: 'CR', ch: 'Roby'}, mpsC: {n: 'MPS Comune', ch: 'Comune'}, sat: {n: 'Satispay Roby', ch: 'Roby'}}};
  const f = appEstratti(F), r = appEstratti({CONTI: F.CONTI});
  assert.deepEqual([['Satispay', 'sat'], ['PayPal', 'paypal'], ['CR Volterra', 'crv'], ['Amex', 'Nexi (CR Volterra)'], ['MPS', 'mpsC']]
    .map(([tipo, k]) => f.contoProprio({tipo, k})), [null, null, null, null, 'mpsC']);
  assert.deepEqual([['Satispay', 'sat'], ['PayPal', 'paypal']].map(([tipo, k]) => r.contoProprio({tipo, k})), ['sat', 'paypal']);
  assert.match(pezzo('function openImport()', 'function importati()'), /res\.k=contoProprio\(res\)/);
});

// ---------- "Decido dopo" (contratto con la finestra grafica) ----------
const sospesa = (altro = {}) => ({_id: 1, tipo: 'spesa', d: '2026-11-29', imp: 12.5, voce: 'Bar', chi: 'Roby', per: 'da_assegnare', fam: false, ...altro});

test('dopo: la spesa si salva senza Famiglia né Mio; per le entrate "dopo" non vale', () => {
  const L = appEstratti(), E = estratto([['2026-11-29', 'BAR', -130], ['2026-11-30', 'ACCREDITO', 5000]]), righe = L.confrontaMovimenti(E, new Map());
  const ant = {estratto: E, k: 'mpsR', chi: 'Roby', righe, quadratura: {aggiorna: false}}, [a, b] = righe.map(r => r.chiave);
  const g = L.preparaImport(ant, {[a]: 'dopo', [b]: 'ignora'}, 'roby').righe[0];
  assert.deepEqual([g.esito, g.registro.per, g.registro.fam], ['nuovo', 'da_assegnare', false]);
  assert.throws(() => L.preparaImport(ant, {[a]: 'dopo', [b]: 'dopo'}, 'roby'), /1 movimento/);
});

test('dopo: non entra nei totali, ma la carta la addebita comunque', () => {
  const c = nexi({cicloMese: '2026-11'});
  const L = appLogica({CARTE: [c], LEDGER: [sospesa({carta: 'Nexi CRV'}), sospesa({_id: 2, per: 'roby'})]});
  assert.deepEqual(piatto(L.contabili().map(x => x._id)), [2]);
  assert.equal(L.dovutoCarta(c, '2026-12').imp, 12.5);
});

test('dopo: ognuno vede le proprie e quelle del comune, non quelle dell\'altra persona', () => {
  const L = appLogica({LEDGER: [sospesa(), sospesa({_id: 2, chi: 'Comune'}), sospesa({_id: 3, chi: 'Franci'}), sospesa({_id: 4, per: 'roby'})]});
  assert.deepEqual(piatto(L.daAssegnareDi('roby')), [{id: 1, d: '2026-11-29', voce: 'Bar', imp: 12.5}, {id: 2, d: '2026-11-29', voce: 'Bar', imp: 12.5}]);
  assert.deepEqual(piatto(L.daAssegnareDi('franci').map(x => x.id)), [2, 3]);
  assert.deepEqual(piatto(L.daAssegnareDi('famiglia')), []);
});

test('dopo: assegnare cambia fam e per; su scelte o righe non valide si ferma', () => {
  const L = appLogica();
  assert.deepEqual(piatto(L.campiAssegna(sospesa(), 'famiglia', 'roby')), {fam: true, per: 'famiglia', cat: 'Altre spese'});
  assert.deepEqual(piatto(L.campiAssegna(sospesa({cat: 'Acquisti Amazon'}), 'mio', 'roby')), {fam: false, per: 'roby', cat: 'Acquisti Amazon'});
  assert.equal(L.campiAssegna(sospesa(), 'altro', 'roby'), null);
  assert.equal(L.campiAssegna(sospesa({chi: 'Franci'}), 'mio', 'roby'), null);
  assert.equal(L.campiAssegna(sospesa({per: 'roby'}), 'famiglia', 'roby'), null);
});

test('testi: la vecchia schermata mostra file, descrizioni ed errori solo con textContent', () => {
  const imp = pezzo('function openImport()', 'function importati()'), lista = pezzo('function importati()', '// ===== APPARTAMENTO');
  assert.doesNotMatch(imp, /\$\{(pulisci\()?(f\.name|e\.message)/);
  assert.match(imp, /textContent/);
  assert.doesNotMatch(lista, />\$\{m\.desc|data-impc="\$\{key/);
  assert.match(lista, /data-testo=/);
});

// ---------- dati privati e ingresso con il PIN ----------
const privati = () => ({...base(), dati_privati: [
  {k: 'testi', chi: 'Roby', v: {t1: 'privato di Roby'}}, {k: 'numeri', chi: 'Roby', v: {n1: 4500}},
  {k: 'SSI', chi: 'Comune', v: [{m: '01', inc: 1}]}, {k: 'SALDI', chi: 'Comune', v: {c39: {'2026-01': -5}}}, {k: 'SALDI', chi: 'Roby', v: {c36: {'2026-01': -9}}},
  {k: 'ABBO', chi: 'Roby', v: [['x', 'X', {re: 'abc|def'}, 1, 1, false, 'Roby', {}]]}, {k: 'CHS', chi: 'Comune', v: {Vestiti: {amexcrv: 11.11}}}],
  variabili: [{v: 'Vestiti', centro: 'famiglia', budget: 1}]});

test('privati: si caricano dopo il PIN, si uniscono tra proprietari e non si riscrivono', async () => {
  const db = dbFinto(privati()), a = appSync(db);
  assert.equal(a.A.appPronta(), false);
  await a.A.pullAll();
  assert.equal(a.A.appPronta(), true);
  assert.deepEqual([a.A.dt(1), a.A.dn(1), a.A.dt(99), a.A.dn(99)], ['privato di Roby', 4500, '', 0]);
  assert.deepEqual(piatto([a.SSI.length, Object.keys(a.SALDI)]), [1, ['c39', 'c36']]);
  assert.ok(a.ABBO[0][2].test('DEF'));
  await a.A.pullAll();
  assert.equal(a.SSI.length, 1, 'una seconda lettura non duplica');
  assert.deepEqual(piatto(a.VARIABILI[0].chs), {amexcrv: 11.11}, 'e non perde i collegamenti');
  await a.A.doPush();
  assert.deepEqual(db.log, []);
});

test('privati: cambiando profilo spariscono subito', async () => {
  const a = appSync(dbFinto(privati()));
  await a.A.pullAll();
  a.A.cambiaPersona({id: 'franci'});
  assert.equal(a.A.appPronta(), false);
  assert.deepEqual(piatto([a.A.dt(1), a.A.dn(1), a.SSI, a.SALDI, a.ABBO]), ['', 0, [], {c39: {}}, []]);
});

test('privati: se la lettura fallisce o è vuota l\'app non si apre; senza PIN non legge nulla', async () => {
  let rotto = true;
  const db = dbFinto(privati(), {rifiuta: (t, op) => rotto && t === 'dati_privati' ? 'rete' : null}), a = appSync(db);
  await a.A.pullAll();
  assert.deepEqual([a.A.appPronta(), a.stati.at(-1)], [false, 'errore']);
  rotto = false;
  await a.A.pullAll();
  assert.equal(a.A.appPronta(), true);
  const vuota = appSync(dbFinto(base()));
  await vuota.A.pullAll();
  assert.equal(vuota.A.appPronta(), false);
  a.A.cambiaPersona(null);
  assert.equal(await a.A.pullAll(), false);
  assert.equal(a.LEDGER.length, 0);
});

test('ingresso: render controlla l\'accesso prima di disegnare qualsiasi pagina', () => {
  const r = pezzo('function render(){', 'function rendiComprimibili');
  assert.ok(r.indexOf('appPronta()') > 0 && r.indexOf('appPronta()') < r.indexOf('PAGES[p]()'));
  assert.doesNotMatch(HTML, /seed_iniziale/);
});

test('codice pubblico: le costanti con i dati sono vuote', () => {
  for (const n of ['FISSE', 'STORICO', 'STORICO_VAR', 'CARDMOV', 'ENTRATE', 'VERSAMENTI', 'VARIABILI', 'DEBITI', 'PATRIMONIO', 'CARTE', 'MOV', 'SSI', 'F24', 'OBIETTIVI', 'LEDGER', 'VERSCOM', 'ABBO', 'INQUILINO', 'TIPS', 'SPIEGA', 'PROGETTI'])
    assert.match(HTML, new RegExp(`const ${n} ?= ?(\\[\\]|\\{\\})[;,]`), n);
  assert.doesNotMatch(HTML.slice(HTML.indexOf('const CONTI='), HTML.indexOf('const CONTI=') + 900), /saldo:-?\d/);
});

test('ingresso: senza sessione si può inserire il PIN; con la sessione un errore di rete non fa uscire', async () => {
  const prova = async (session, rpc) => {
    const ctx = vm.createContext({ME: null, state: {}, NOMI: {}, letture: 0,
      sb: {auth: {getSession: async () => ({data: {session}})}, rpc: async () => rpc}});
    vm.runInContext(`const cambiaPersona=p=>{ME=p}, pullAll=async()=>{letture++}, subscribe=()=>{}, inAttesa=()=>[], syncPush=()=>{};
      ${pezzo('async function dopoLogin', 'async function pinGiaScelto')} globalThis.D=dopoLogin;`, ctx);
    await ctx.D();
    return ctx;
  };
  const negato = {data: null, error: {message: 'permission denied for function bh_persona'}};
  assert.equal((await prova(null, negato)).ME, null);
  assert.equal((await prova({}, {data: 'roby', error: null})).ME.id, 'roby');
  await assert.rejects(prova({}, {data: null, error: {message: 'rete'}}), /rete/);
});

// ---------- PIN di almeno 6 cifre ----------
test('PIN: quello nuovo deve avere almeno 6 cifre, solo numeri', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${pezzo('const PIN_MIN=', 'async function openPin')} globalThis.e=errorePin`, ctx);
  assert.deepEqual(['', '1234', '12345', '12345a'].map(v => !!ctx.e(v)), [true, true, true, true]);
  assert.deepEqual(['123456', '123456789012'].map(v => ctx.e(v)), ['', '']);
  assert.match(pezzo("if(t.id==='cambiapin'){", "sb.rpc('cambia_pin'"), /errorePin\(nn\)/);
  assert.match(pezzo('async function openPin', "sb.rpc('imposta_pin'"), /nuovo\?errorePin\(v\)/);
});

test('PIN: con quello vecchio corto non si legge e non si apre nulla, anche dopo una ricarica', async () => {
  const memoria = {'bh-pin-corto': '"roby"'}, db = dbFinto(privati()), a = appSync(db, 'roby', memoria);
  assert.equal(await a.A.pullAll(), false);
  assert.deepEqual([a.A.appPronta(), a.LEDGER.length], [false, 0]);
  a.A.segnaPinCorto(null);
  assert.equal(memoria['bh-pin-corto'], undefined);
  assert.equal(await a.A.pullAll(), true);
  assert.equal(a.A.appPronta(), true);
  a.A.segnaPinCorto('roby');
  assert.equal(a.A.appPronta(), false);
  assert.equal(memoria['bh-pin-corto'], '"roby"');
});

// ---------- H · offline in sola lettura ----------
function cacheFinta() {
  const C = {};
  return {C, caches: {open: async n => ({put: async (k, r) => { (C[n] = C[n] || {})[k] = await r.text(); },
    match: async k => C[n] && C[n][k] ? new Response(C[n][k]) : undefined}), delete: async n => delete C[n]}};
}
function appOffline(db, memoria) {
  const a = appSync(db, 'roby', memoria), f = cacheFinta();
  Object.assign(a, {caches: f.caches, Response, navigator: {}, badge() {}, MAIL: id => id + '@budget.home', NOMI: {}, online: true, boot: async () => {}});
  a.localStorage = new Proxy(a.localStorage, {ownKeys: () => Object.keys(memoria), getOwnPropertyDescriptor: (o, k) => ({value: memoria[k], enumerable: true, configurable: true}),
    get: (o, k) => k === 'getItem' ? x => memoria[x] : o[k]});
  vm.runInContext('globalThis.dopoLogin={_letto:true};globalThis.H={apriOffline,riconnetti,coda:()=>codaFoto,sola:v=>v===undefined?soloLettura:soloLettura=v,sporco:()=>sporco,foto:()=>fotoDel}', a);
  return {a, C: f.C};
}

test('offline: la copia si salva dopo una lettura riuscita, si riapre senza rete e non si può scrivere', async () => {
  const sessione = {'bh-chi': '"roby"', 'sb-x-auth-token': '{"user":{"email":"roby@budget.home"}}'};
  const {a, C} = appOffline(dbFinto(privati()), sessione);
  assert.equal(await a.A.pullAll(), true); await a.H.coda();
  const copia = C['bh-dati']['./dati-offline'];
  assert.equal(JSON.parse(copia).id, 'roby');
  // nuova apertura senza rete: stessa copia, nessuna lettura dal database
  const db2 = dbFinto({}), b = appOffline(db2, {...sessione});
  b.C['bh-dati'] = {'./dati-offline': copia};
  vm.runInContext('ME=null', b.a);
  assert.equal(await b.a.H.apriOffline(), true);
  assert.deepEqual([b.a.A.appPronta(), b.a.H.sola(), b.a.FISSE.length], [true, true, a.FISSE.length]);
  assert.ok(b.a.H.foto() > 0);
  b.a.FISSE[0].imp = 1; b.a.A.syncPush();
  assert.equal(b.a.H.sporco(), false);
  await b.a.A.doPush();
  assert.equal((db2.log || []).length, 0);
});

test('offline: la copia di un altro profilo o senza sessione non si apre, e uscendo si cancella', async () => {
  const sessione = {'bh-chi': '"roby"', 'sb-x-auth-token': '{"user":{"email":"roby@budget.home"}}'};
  const {a, C} = appOffline(dbFinto(privati()), sessione);
  await a.A.pullAll(); await a.H.coda();
  const copia = C['bh-dati']['./dati-offline'];
  for (const m of [{'bh-chi': '"roby"'}, {...sessione, 'bh-chi': '"franci"'}, {'bh-chi': '"roby"', 'sb-x-auth-token': '{"user":{"email":"franci@budget.home"}}'}]) {
    const b = appOffline(dbFinto({}), {...m}); b.C['bh-dati'] = {'./dati-offline': copia};
    vm.runInContext('ME=null', b.a);
    assert.equal(await b.a.H.apriOffline(), false, JSON.stringify(m));
    assert.equal(b.a.A.appPronta(), false);
  }
  a.A.cambiaPersona(null); await a.H.coda();
  assert.equal(C['bh-dati'], undefined);
});

test('offline: una lettura non riuscita non tocca i dati mostrati; quando la rete torna si scrive di nuovo', async () => {
  let giu = false;
  const db = dbFinto(privati(), {rifiuta: () => giu ? 'Failed to fetch' : null});
  const {a} = appOffline(db, {'bh-chi': '"roby"'});
  await a.A.pullAll();
  const n = a.FISSE.length;
  giu = true; a.H.sola(true);
  assert.equal(await a.A.pullAll(), false);
  assert.deepEqual([a.H.sola(), a.FISSE.length], [true, n]);
  giu = false; await a.H.riconnetti();
  assert.equal(a.H.sola(), false);
});
