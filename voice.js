// Gesprochenes in Darts übersetzen und Darts in Sprache. Kein Zugriff auf Seite oder Mikrofon.
const NUM = { null: 0, eins: 1, eine: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sex: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, 'zwölf': 12, dreizehn: 13, vierzehn: 14, 'fünfzehn': 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, 'fünfundzwanzig': 25, 'fünfzig': 50 };
const TIMES = { einmal: 1, zweimal: 2, dreimal: 3 };
const MUL = [[/^(doppel|doppelt|doppelte|doppelter|doppler|dobbel|toppel|double|dabbel|dabble|dubbel|d)$/, 'D'], [/^(triple|tripel|trippel|tripple|tripell|tribel|tribble|dribbel|dribble|dripel|treble|trip|tripp|triebel|dreifach|dreifache|t)$/, 'T'], [/^(einfach|einfache|single|singel|s)$/, 'S']];
const MISS = /^(daneben|vorbei|nichts|fehlwurf|miss|nix|kein|keiner|keine|0)$/, EYE = /^bullseye$/, BULL = /^(bull|bulls|bulli|bul|bulle|bullen|buhl|boule|pool)$/, FILL = /^(weiter|nächster|nächste|fertig)$/;
const UNDO = /^(zurück|rückgängig|korrektur|korrigieren|korrigiere|falsch|stopp|storno|rückwärts|löschen|lösche)$/, ASK = /^(rest|finish|checkout|stand|punktestand)$/, AGAIN = /^(revanche|nochmal)$/;
// So schreibt die Erkennung „Bullseye“ alles
const BULLSEYE = /\b(?:bulls?|bulles?|buls?|pulls?|puls|pools?|bowls?|boules?|wolfs?|balls?)[\s-]*(?:eyes?|ei|ai|sei|seil|seile|hai|high|eis|reif)(?![a-zäöü])/g;
// Knapp verhörte Schlüsselwörter; Zahlen nicht, sonst wird „Nacht“ zur Acht
const NEAR = ['doppel', 'triple', 'trippel', 'bullseye', 'daneben'];
const far = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
const known = w => /\d/.test(w) || w.length < 5 || SKIP.test(w) || MUL.some(([x]) => x.test(w)) || [MISS, EYE, BULL, FILL, UNDO, ASK, AGAIN].some(x => x.test(w)) || w in TIMES || Object.hasOwn(NUM, w);
const near = w => known(w) ? w : NEAR.find(n => Math.abs(n.length - w.length) < 3 && far(w, n) <= (w.length > 6 ? 2 : 1)) || w;
const PREFIX = /(doppel(?:te?r?(?![a-zäöü]))?|double|triple|tripel|trippel|tripple|tribel|tribble|dribbel|dribble|dobbel|toppel|dubbel|treble|dreifach(?:e(?![a-zäöü]))?)[\s-]*(?=[a-zäöü\d])/g;
const SKIP = /^(und|dann|die|der|das|den|hey|he|also|ok|okay|noch|äh|ähm|hm|ja|ich|habe|hab|geworfen|getroffen|punkt|punkte|oder|so|war|waren|mal|darts|dart|pfeil|pfeile|jetzt|erst|danach|eye|eyes|eine|einen|ein|treffer|ist|im|in|auf|bitte|mein|meine|wie|viel|was|brauche|steht|es|von|nein|nee)$/;

/** Text -> einheitliche Wörter: Zahlwörter werden Ziffern, zusammengezogene Zahlen („8816“) getrennt. */
export function words(text) {
  return text.toLowerCase().normalize('NFC').replace(/ß/g, 'ss')
    .replace(/['’‘`´]/g, '').replace(BULLSEYE, ' bullseye ')
    .replace(/\brück ?gängig(?: machen| gemacht)?(?![a-zäöü])/g, 'rückgängig').replace(/\bda neben\b/g, 'daneben').replace(/\b(doppel|double) ?top\b/g, 'doppel 20').replace(/(\d)\s*(?:x|×)\s*(?=[a-zäöü\d])/g, '$1 mal ')
    .replace(PREFIX, '$1 ').replace(/\b([dts])(\d{1,2})\b/g, '$1 $2').split(/[^a-zäöü\d]+/).filter(Boolean)
    .flatMap(w => Object.hasOwn(NUM, w) && w !== 'eine' ? [String(NUM[w])] : /^\d{2,6}$/.test(w) ? split(w) : [near(w)]);
}
const fits = w => /^[1-9]\d?$/.test(w) && (+w <= 20 || +w === 25);
function split(w) {
  if (fits(w) || w === '50') return [w];
  let best = null;
  const go = (rest, got) => { if (!rest) { if (!best || got.length < best.length) best = got; return; } if (got.length === 3) return; for (const n of [2, 1]) if (rest.length >= n && fits(rest.slice(0, n))) go(rest.slice(n), [...got, rest.slice(0, n)]); };
  go(w, []); return best || [w];
}

/** -> {darts, undo, ask, fill, again, open, ok}. ok=false: darin steckte etwas, das nicht zum Dart gehört. open: endet mit „Triple“, die Zahl fehlt noch. */
export function understand(text) {
  const r = { darts: [], undo: false, ask: false, fill: false, again: false, open: false, keyword: false, ok: true };
  const list = Array.isArray(text) ? text : words(text);
  let mul = null, times = 1, odd = false; const strong = [];
  const put = d => { if (mul || d[1] === '2' && d.length === 3 && d.endsWith('25')) for (let i = 0; i < times; i++) strong.push(d); for (let i = 0; i < times; i++) r.darts.push(d); mul = null; times = 1; };
  const number = n => {
    if (n === 0) return put('0'); if (n === 50 && !mul) return put('D25');
    if (n === 25) return mul === 'T' ? void (r.ok = false, mul = null) : put((mul || 'S') + '25');
    if (n >= 1 && n <= 20) return put((mul || 'S') + n); r.ok = false; mul = null;
  };
  list.forEach((w, i) => {
    const next = list[i + 1], m = MUL.find(([x]) => x.test(w));
    if (w in TIMES) { times = TIMES[w]; return; }
    if (/^[23]$/.test(w) && next === 'mal') { times = +w; return; }
    if (m) { if (mul) r.ok = false; mul = m[1]; r.keyword = true; return; }
    // Bull = 25, Bullseye = 50. „Bull 25“ und „Bullseye 50“ sind jeweils ein Dart
    if (/^(25|50)$/.test(w) && /^bull/.test(list[i - 1] || '')) return;
    if (EYE.test(w)) { r.keyword = true; mul = null; return put('D25'); }
    if (BULL.test(w)) { r.keyword = true; const two = mul === 'D' || next === '50'; mul = null; return put(two ? 'D25' : 'S25'); }
    if (MISS.test(w)) { if (!(/^kein/.test(w) && MISS.test(next || ''))) put('0'); return; }
    if (UNDO.test(w)) { r.undo = true; r.darts = []; mul = null; return; }
    if (FILL.test(w)) { r.fill = true; return; }
    if (ASK.test(w)) { r.ask = true; return; } if (AGAIN.test(w)) { r.again = true; return; }
    if (w === 'ein' && mul) return number(1); if (w === 'eine') return;
    if (/^\d+$/.test(w)) return number(+w);
    if (!SKIP.test(w)) { odd = true; mul = null; times = 1; }
  });
  if (odd) { if (r.ok && strong.length) r.darts = strong; else { r.ok = false; } if (r.undo && !strong.length) r.ok = false; r.ask = r.fill = false; }
  r.open = mul !== null || times > 1; return r;
}
export const spoken = d => d === '0' ? 'daneben' : d === 'D25' ? 'Bullseye 50' : d === 'S25' ? 'Bull 25' : d[0] === 'T' ? 'Triple ' + d.slice(1) : d[0] === 'D' ? 'Doppel ' + d.slice(1) : d.slice(1);
export const route = way => way.map(spoken).join(', ');

/** Laufender Wortstrom: feed() bekommt immer den ganzen bisherigen Text, auch wenn die Erkennung ihn umschreibt.
    Bleibt er kurz unverändert, geht nur das Neue an onChunk. So zählt jeder Dart, sobald er gesagt ist. */
export function stream(onChunk, pause = 650, longer = 2500, quiet = 750) {
  let done = [], now = [], timer = 0, last = 0, slip = null;   // slip: Text bis zum letzten Versprecher
  const fresh = () => {
    // Nach einem Versprecher zählt nur, was danach kommt. Schreibt die Erkennung ihn um, wird die neue Fassung geprüft.
    if (slip && slip.every((w, i) => now[i] === w)) return now.slice(slip.length);
    let c = done.join(''), i = 0;
    while (c && i < now.length && c.startsWith(now[i])) c = c.slice(now[i++].length);
    if (!c) return now.slice(i);
    if (i < now.length && now[i].startsWith(c)) return [now[i].slice(c.length), ...now.slice(i + 1)];   // „8“ wurde zu „88“
    return now.slice(done.length);
  };
  const commit = force => {
    clearTimeout(timer); const f = fresh(); if (!f.length) return;
    if (!force && understand(f).open) { timer = setTimeout(commit, longer, true); return; }
    if (onChunk(f) === false) slip = now; else { done = now; slip = null; }
  };
  return {
    feed(text) { const w = words(text); if (w.join(' ') === now.join(' ')) return false; 
      // Safari beginnt nach einer Pause von vorn, statt anzuhängen: anderer Anfang nach einer Sekunde Ruhe ist etwas Neues
      const was = (slip || done).join(''), is = w.join('');
      if (was && is && !is.startsWith(was) && Date.now() - last > quiet && (w[0] !== (slip || done)[0] || was.startsWith(is))) { done = []; slip = null; }
      last = Date.now(); now = w; clearTimeout(timer); if (!w.length) { done = []; slip = null; return false; } if (fresh().length) timer = setTimeout(commit, pause); return true; },
    skip(text) { clearTimeout(timer); slip = null; done = now = words(text || ''); },
    flush() { commit(true); }, busy: () => fresh().length > 0, slipped: () => !!slip, reset() { clearTimeout(timer); slip = null; done = []; now = []; }
  };
}
