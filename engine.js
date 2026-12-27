// Spielregeln. Ein Spiel ist nur Einstellung + Liste der Darts; alles andere wird daraus berechnet.
// Darts: 'S20' 'D20' 'T20' 'S25' (Bull, 25) 'D25' (Bullseye, 50) oder '0' (daneben)
export const RING = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const CRICKET = [20, 19, 18, 17, 16, 15, 25];
export const parse = d => d === '0' ? { v: 0, m: 0, p: 0 } : { v: +d.slice(1), m: 'SDT'.indexOf(d[0]) + 1, p: +d.slice(1) * ('SDT'.indexOf(d[0]) + 1) };
export const label = d => d === '0' ? 'Daneben' : d === 'D25' ? '50' : d === 'S25' ? '25' : d[0] === 'S' ? d.slice(1) : d;

export function replay(cfg, log) {
  const x01 = cfg.game === 'x01', n = cfg.players.length;
  const P = cfg.players.map(name => ({ name, left: cfg.start, open: cfg.in !== 'double', marks: {}, score: 0, legs: 0, sets: 0, legsAll: 0, darts: 0, points: 0, hits: 0, best: 0, bestOut: 0, tries: 0, outs: 0, c60: 0, c100: 0, c140: 0, c180: 0, f9d: 0, f9p: 0, legV: 0, legD: 0, fast: 0, on: {}, last: null }));
  const s = { P, turn: 0, from: 0, cur: [], sum: 0, winner: null, leg: 0, set: 0, legNo: 1, visit: null, visits: 0 };
  let before = 0, wasOpen = true;
  const begin = (p, i) => { s.turn = p; s.from = i; s.cur = []; s.sum = 0; before = P[p].left; wasOpen = P[p].open; };
  const end = (i, bust, won) => {
    const p = P[s.turn], sum = bust ? 0 : s.sum;
    if (x01) { if (p.legV++ < 3) { p.f9p += sum; p.f9d += s.cur.length; } p.legD += s.cur.length; p.points += sum; p.best = Math.max(p.best, sum); if (sum === 180) p.c180++; else if (sum >= 140) p.c140++; else if (sum >= 100) p.c100++; else if (sum >= 60) p.c60++; }
    p.last = { sum, bust, darts: s.cur }; s.visits++;
    s.visit = { p: s.turn, sum, bust, won, darts: s.cur, from: s.from };
    if (!won) return begin((s.turn + 1) % n, i + 1);
    if (x01) { p.outs++; p.bestOut = Math.max(p.bestOut, before); p.fast = p.fast ? Math.min(p.fast, p.legD) : p.legD; const d = s.cur.at(-1); p.on[d] = (p.on[d] || 0) + 1; }
    p.legs++; p.legsAll++; s.leg++; s.legNo++;
    if (p.legs >= cfg.legs) { p.sets++; s.visit.set = true; if (p.sets >= cfg.sets) { s.winner = s.turn; s.from = i + 1; s.cur = []; s.sum = 0; return; } s.set++; s.leg = 0; P.forEach(q => { q.legs = 0; }); }
    P.forEach(q => { q.left = cfg.start; q.open = cfg.in !== 'double'; q.marks = {}; q.score = 0; q.legV = q.legD = 0; });
    begin((s.set + s.leg) % n, i + 1);
  };
  begin(0, 0);
  for (let i = 0; i < log.length && s.winner === null; i++) {
    const d = parse(log[i]), p = P[s.turn];
    p.darts++; s.cur = [...s.cur, log[i]];
    if (x01) {
      if (cfg.out === 'double' && p.open && oneDart(p.left)) p.tries++;
      if (!p.open && d.m === 2) p.open = true;
      if (p.open) { p.left -= d.p; s.sum += d.p; }
      const fin = cfg.out === 'single' || d.m === 2 || cfg.out === 'master' && d.m === 3;
      if (p.left < 0 || p.left === 0 && !fin || p.left === 1 && cfg.out !== 'single') { p.left = before; p.open = wasOpen; end(i, true); }
      else if (p.left === 0) end(i, false, true);
      else if (s.cur.length === 3) end(i);
    } else {
      if (CRICKET.includes(d.v)) {
        const had = p.marks[d.v] || 0, more = Math.max(0, had + d.m - 3), open = P.some(q => q !== p && (q.marks[d.v] || 0) < 3);
        const count = Math.min(3 - had, d.m) + (open ? more : 0);
        p.marks[d.v] = Math.min(3, had + d.m); p.hits += count;
        if (open) { p.score += more * d.v; s.sum += more * d.v; }
      }
      const done = CRICKET.every(v => (p.marks[v] || 0) >= 3) && P.every(q => q.score <= p.score);
      if (done) end(i, false, true); else if (s.cur.length === 3) end(i);
    }
  }
  return s;
}
/** Ersetzt Dart i. Endet die Aufnahme jetzt schon mit ihm (überworfen oder Leg gewonnen), fallen die Darts danach weg; sonst zählten sie für den Nächsten. */
export function change(cfg, log, i, d) {
  const before = replay(cfg, log.slice(0, i)).visits, head = [...log.slice(0, i), d], late = i + 1 < log.length && replay(cfg, log.slice(0, i + 1)).visits === before;
  return late && replay(cfg, head).visits !== before ? head : [...head, ...log.slice(i + 1)];
}
const oneDart = left => left === 50 || left <= 40 && left > 1 && left % 2 === 0;
export const average = p => p.darts ? p.points / p.darts * 3 : 0;
export const mpr = p => p.darts ? p.hits / p.darts * 3 : 0;

// Checkout-Vorschlag: wenigste Darts, dann der leichteste Weg zum liebsten Doppel
const LIKE = [20, 16, 18, 12, 10, 8, 14, 6, 4, 2, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1];
const BEDS = []; for (let v = 1; v <= 20; v++) BEDS.push(['S' + v, v, 1 + (20 - v) * .02], ['T' + v, v * 3, 2.6 + (20 - v) * .12], ['D' + v, v * 2, 4.4 + (20 - v) * .05]);
BEDS.push(['S25', 25, 3.4], ['D25', 50, 4.2]);
const memo = new Map();
export function checkout(left, darts, out) {
  const key = left + '|' + darts + '|' + out; if (memo.has(key)) return memo.get(key);
  const last = l => {
    let best = null; const put = (d, c) => { if (!best || c < best[1]) best = [[d], c]; };
    if (l === 50) put('D25', 5);
    if (l % 2 === 0 && l <= 40) put('D' + l / 2, 2 + LIKE.indexOf(l / 2) * .22);
    if (out !== 'double' && l % 3 === 0 && l <= 60) put('T' + l / 3, out === 'master' ? 3.5 : 3);
    if (out === 'single') { if (l <= 20) put('S' + l, 0); if (l === 25) put('S25', 1); }
    return best;
  };
  const go = (l, k) => {
    if (l <= 0) return null; if (k === 1) return last(l);
    let best = null;
    for (const [d, p, c] of BEDS) { if (p >= l) continue; const r = go(l - p, k - 1); if (r && (!best || c + r[1] < best[1])) best = [[d, ...r[0]], c + r[1]]; }
    return best;
  };
  let res = null; if (left > 1 || out === 'single') if (left <= darts * 60) for (let k = 1; k <= darts && !res; k++) res = go(left, k)?.[0] || null;
  if (res) res = [...res.slice(0, -1).sort((a, b) => parse(b).p - parse(a).p), res.at(-1)];
  memo.set(key, res); return res;
}
