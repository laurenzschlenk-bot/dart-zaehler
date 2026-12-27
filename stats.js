// Aus beendeten und abgebrochenen Spielen werden Spielerprofile. Kein Zugriff auf Seite oder Speicher.
import { replay } from './engine.js';

/** „ Anna “, „anna“ und „ANNA“ sind dieselbe Person */
export const key = n => String(n).normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
export const clean = n => String(n).normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 18);

/** Fester Schlüssel je Person, damit zwei Geräte denselben Spieler nicht doppelt anlegen */
export const pid = n => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of key(n)) { const x = c.codePointAt(0); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); } return 'p-' + (a >>> 0).toString(36) + (b >>> 0).toString(36); };

const memo = new Map();
export function played(games) {
  return games.map(g => { const k = g.id + '|' + g.log.length + '|' + g.cfg.players.join('|'); let s = memo.get(k); if (!s) memo.set(k, s = replay(g.cfg, g.log)); return { g, s }; }).filter(({ g, s }) => s.winner !== null || g.cut && g.log.length);
}

/** list: neueste Spiele zuerst, wie sie played() liefert */
export function people(list) {
  const by = new Map();
  for (const { g, s } of list) s.P.forEach((p, i) => {
    const k = key(p.name); let a = by.get(k);
    if (!a) by.set(k, a = { key: k, name: p.name, n: 0, cut: 0, duel: 0, w: 0, darts: 0, points: 0, f9d: 0, f9p: 0, best: 0, out: 0, c60: 0, c100: 0, c140: 0, c180: 0, tries: 0, outs: 0, legs: 0, legsAll: 0, fast: {}, on: {}, cd: 0, ch: 0, run: [], vs: new Map(), last: g.end || g.at });
    const over = s.winner !== null, won = over && i === s.winner; over ? a.n++ : a.cut++;
    if (over && s.P.length > 1) { a.duel++; if (won) a.w++; s.P.forEach((q, j) => { if (j === i) return; const o = key(q.name), v = a.vs.get(o) || { name: q.name, n: 0, w: 0, l: 0 }; v.n++; if (won) v.w++; if (j === s.winner) v.l++; a.vs.set(o, v); }); }
    if (s.P.length > 1) { a.legs += p.legsAll; a.legsAll += s.P.reduce((n, q) => n + q.legsAll, 0); }
    if (g.cfg.game !== 'x01') { a.cd += p.darts; a.ch += p.hits; return; }
    for (const f of ['darts', 'points', 'f9d', 'f9p', 'c60', 'c100', 'c140', 'c180']) a[f] += p[f];
    a.best = Math.max(a.best, p.best); a.out = Math.max(a.out, p.bestOut);
    if (g.cfg.out === 'double') { a.tries += p.tries; a.outs += p.outs; }
    for (const [d, n] of Object.entries(p.on)) a.on[d] = (a.on[d] || 0) + n;
    if (p.fast) a.fast[g.cfg.start] = Math.min(a.fast[g.cfg.start] || 1e9, p.fast);
    if (p.darts >= 3) a.run.push({ at: g.end || g.at, avg: p.points / p.darts * 3, won, over });
  });
  return [...by.values()];
}

/* ---------- Sicherung ---------- */
const DART = /^(0|[SDT]([1-9]|1\d|20)|[SD]25)$/, int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
/** Prüft fremde Daten streng und gibt nur bekannte Felder zurück, sonst null */
export function check(g) {
  const c = g?.cfg; if (!c || !Array.isArray(g.log) || g.log.length > 6000 || !g.log.every(d => typeof d === 'string' && DART.test(d))) return null;
  if (!['x01', 'cricket'].includes(c.game) || !int(c.legs, 1, 11) || !int(c.sets, 1, 11) || !Array.isArray(c.players) || c.players.length < 1 || c.players.length > 6 || !c.players.every(p => typeof p === 'string' && clean(p))) return null;
  if (!int(c.start, 2, 1001) || !['double', 'master', 'single'].includes(c.out) || !['single', 'double'].includes(c.in) || !int(g.at, 1, 9e12)) return null;
  return { cfg: { game: c.game, start: c.start, out: c.out, in: c.in, legs: c.legs, sets: c.sets, players: c.players.map(clean) }, log: [...g.log], at: g.at, end: int(g.end, 1, 9e12) ? g.end : g.at, ...(g.cut === true ? { cut: true } : {}) };
}
export const pack = games => JSON.stringify({ app: 'dart-zaehler', v: 1, games: Object.fromEntries(games.map(({ id, cfg, log, at, end, cut }) => [id, { cfg, log, at, end, ...(cut ? { cut } : {}) }])) });
/** -> { neu: [[id, spiel]], schon, kaputt } oder null, wenn es keine Sicherung ist */
export function unpack(text, have) {
  let d; try { d = JSON.parse(text); } catch { return null; } if (d?.app !== 'dart-zaehler' || !d.games || typeof d.games !== 'object') return null;
  const r = { neu: [], schon: 0, kaputt: 0 };
  for (const [id, g] of Object.entries(d.games)) { if (have.has(id)) { r.schon++; continue; } const c = /^[\w-]{1,40}$/.test(id) && check(g); c ? r.neu.push([id, c]) : r.kaputt++; }
  return r;
}
