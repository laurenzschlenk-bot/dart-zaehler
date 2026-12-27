// Gemeinsame Spiele einer Gruppe in Firestore, ohne fremdes Programm. Der Gruppenschlüssel ist die Zugangsberechtigung.
import { check, clean } from './stats.js';
const KEY = /^[a-z0-9]{24,64}$/, ID = /^[\w-]{1,40}$/, PAGE = 300;

/** Schlüssel aus einem Gruppenlink oder dem Schlüssel selbst */
export function secret(text) { const t = String(text).trim(), k = (t.match(/#g=([a-z0-9]+)/) || [, t])[1]; return KEY.test(k) ? k : null; }

/** db: Projektname (oder Adresse zum Testen). memo: { get(), set(wert) } hält den letzten Stand für unterwegs. */
export function group(db, key, memo) {
  const root = /^https?:/.test(db) ? db : `https://firestore.googleapis.com/v1/projects/${db}/databases/(default)/documents`, path = root.slice(root.indexOf('projects/'));
  let kept = memo.get(); if (kept?.key !== key) kept = { key, cur: null, games: {} };
  const crew = new Map(Object.entries(kept.crew || {}));   // angelegte Spieler: p-… -> Name
  const map = new Map(Object.entries(kept.games)); let cur = kept.cur, seen = () => {}, run = null;
  const save = () => memo.set({ key, cur, games: Object.fromEntries(map), crew: Object.fromEntries(crew) });
  async function call(url, body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: stop.signal, referrerPolicy: 'no-referrer' });
      if (!r.ok) throw Object.assign(new Error('Firestore ' + r.status), { denied: r.status === 403 }); return await r.json();
    } finally { clearTimeout(t); }
  }
  async function pull() {
    let changed = false;
    // Etwas überlappen: ein gleichzeitig geschriebenes Spiel kann einen etwas älteren Zeitstempel tragen
    let from = cur ? new Date(Date.parse(cur) - 60000).toISOString() : null;
    for (;;) {
      const q = { from: [{ collectionId: 'games' }], orderBy: [{ field: { fieldPath: 'u' } }], limit: PAGE };
      if (from) q.where = { fieldFilter: { field: { fieldPath: 'u' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: from } } };
      const docs = (await call(`${root}/g/${key}:runQuery`, { structuredQuery: q })).map(x => x.document).filter(Boolean);
      for (const d of docs) {
        const id = d.name.split('/').pop(), f = d.fields; cur = from = f.u.timestampValue;
        if (id.startsWith('p-')) {
          let n = ''; try { n = f.d.booleanValue ? '' : clean(JSON.parse(f.j.stringValue).p || ''); } catch { /* unlesbar */ }
          if (n !== (crew.get(id) || '')) { n ? crew.set(id, n) : crew.delete(id); changed = true; } continue;
        }
        if (f.d?.booleanValue) { changed = map.delete(id) || changed; continue; }
        let g = null; try { g = check(JSON.parse(f.j.stringValue)); } catch { /* unlesbar */ }
        if (g && ID.test(id) && JSON.stringify(g) !== JSON.stringify(map.get(id))) { map.set(id, g); changed = true; }
      }
      if (docs.length < PAGE) break;
    }
    save(); return changed;
  }
  async function write(id, g) {
    await call(`${root}:commit`, { writes: [{ update: { name: `${path}/g/${key}/games/${id}`, fields: { j: { stringValue: g ? JSON.stringify(g) : '' }, d: { booleanValue: !g } } }, updateTransforms: [{ fieldPath: 'u', setToServerValue: 'REQUEST_TIME' }] }] });
    id.startsWith('p-') ? g ? crew.set(id, g.p) : crew.delete(id) : g ? map.set(id, g) : map.delete(id); save();
  }
  return {
    map, crew, person: (id, name) => write(id, name ? { p: name } : null),
    doc: id => ({ set: g => { const c = ID.test(id) && check(g); return c ? write(id, c) : Promise.resolve(); }, delete: () => write(id, null) }),
    /** Neues holen. Gleichzeitige Aufrufe teilen sich eine Abfrage. */
    sync: () => run ||= pull().finally(() => { run = null; })
  };
}
