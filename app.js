import { RING, CRICKET, parse, label, replay, change, average, mpr, checkout } from './engine.js';
import { key, clean, pid, played, people, pack, unpack } from './stats.js';
import { group, secret } from './gruppe.js';
import { understand, spoken, route, stream } from './voice.js';
const $ = i => document.getElementById(i), app = $('app');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem('dart.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dart.' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });

let cfg = { game: 'x01', start: 501, out: 'double', in: 'single', legs: 2, sets: 1, players: ['Spieler 1', 'Spieler 2'], ...mem.get('cfg', {}) };
let game = mem.get('game', null), view = 'start', mode = mem.get('mode', 'board'), voice = mem.get('voice', false), mul = 'S', pick = null, sure = null;
const keep = () => { mem.set('cfg', cfg); mem.set('game', game); };

/* ---------- Beendete Spiele: im Konto, bis dahin auf dem Gerät ---------- */
let cloud = null, table = null, pend = mem.get('pend', {}), busy = false, status = 'wait';
const games = () => { const m = new Map(cloud || []); for (const [id, g] of Object.entries(pend)) g ? m.set(id, g) : m.delete(id); return [...m].map(([id, g]) => ({ id, ...g })).filter(ok).sort((a, b) => b.at - a.at); };
const ok = g => g.cfg && Array.isArray(g.log) && Array.isArray(g.cfg.players);
async function flush() {
  if (!table || busy) return; busy = true;
  try { for (const id of Object.keys(pend)) { if (privat.includes(id)) continue; const g = pend[id]; if (g) await table.doc(id).set(g); else await table.doc(id).delete(); if (cloud) g ? cloud.set(id, g) : cloud.delete(id); if (pend[id] === g) delete pend[id]; mem.set('pend', pend); }
    if (team) for (const [id, n] of Object.entries(kader)) { await team.person(id, n); if (kader[id] === n) delete kader[id]; mem.set('kader', kader); } if (!team) status = 'cloud'; }
  catch { status = 'fail'; setTimeout(flush, 20000); }
  busy = false; if (view === 'stats') soft();
}
let full = false;
/* Gruppe: gemeinsame Spiele, nur auf der eigenen Webseite mit eingetragener Datenbank */
const DB = document.documentElement.dataset.db || '';
let team = null, kader = mem.get('kader', {});   // angelegte Spieler, noch nicht in der Gruppe: p-… -> Name, null heißt entfernt
const crew = () => { const m = new Map(team?.crew || []); for (const [id, n] of Object.entries(kader)) n ? m.set(id, n) : m.delete(id); return [...m.values()]; };
function enlist(n, on = true) { n = clean(n); if (!n) return; kader[pid(n)] = on ? n : null; mem.set('kader', kader); if (team) flush(); }
/** Link mit Spielern: …#p=Anna,Ben */
{ const m = location.hash.match(/[#&]p=([^&]+)/); if (m) { try { decodeURIComponent(m[1]).split(',').slice(0, 20).forEach(n => enlist(n)); } catch { /* unlesbar */ } history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/[#&]p=[^&]+/, '')); } }
let invite = null, privat = mem.get('privat', []), synced = 0;
function enter(k) {
  team = group(DB, k, { get: () => mem.get('gruppe', null), set: v => mem.set('gruppe', v) }); table = team; cloud = team.map; status = 'wait'; mem.set('gruppenlink', k); pull();
}
async function pull() {
  if (!team) return; const t = team;
  try { const neu = await t.sync(); if (team !== t) return; const was = status; synced = Date.now(); status = 'cloud'; flush(); if (neu || was !== status) { if (view === 'stats' || view === 'start') soft(); } }
  catch (e) { if (team !== t) return; status = e.denied ? 'denied' : 'fail'; if (view === 'stats') soft(); }
}
function join(share) {
  const k = invite; invite = null; msg = ''; for (const id of Object.keys(pend)) if (!pend[id]) delete pend[id]; for (const id of Object.keys(kader)) if (!kader[id]) delete kader[id];
  privat = share ? [] : Object.keys(pend); mem.set('privat', privat); mem.set('pend', pend); enter(k); go('stats');
}
function invited(text) {
  const k = DB && secret(text); if (!k) return false; if (k === mem.get('gruppenlink', '')) return true; invite = k; return true;
}
if (DB) {
  const k = mem.get('gruppenlink', ''); if (k) setTimeout(() => enter(k));
  // Der Schlüssel soll nicht in der Adresszeile stehen bleiben, sonst gibt man ihn versehentlich weiter
  const look = () => { if (location.hash.startsWith('#g=')) { invited(location.hash); history.replaceState(null, '', location.pathname + location.search); return true; } }; look();
  addEventListener('hashchange', () => { if (look() && view !== 'play') go('start'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - synced > 15000) pull(); }); addEventListener('online', () => { pull(); });
  setInterval(() => { if (!document.hidden && (view === 'stats' || view === 'start')) pull(); }, 60000);
}
function store(id, g) { if (!g && privat.includes(id)) { delete pend[id]; privat = privat.filter(x => x !== id); mem.set('privat', privat); } else pend[id] = g; full = !mem.set('pend', pend); flush(); if (document.documentElement.dataset.own !== undefined) navigator.storage?.persist?.().catch(() => {}); }
/** Angefangenes Spiel ablegen: Würfe zählen in der Statistik, Sieg oder Niederlage nicht */
function park() { if (game?.log.length >= 3) store('g' + game.at.toString(36) + Math.random().toString(36).slice(2, 6), { cfg: game.cfg, log: game.log, at: game.at, end: Date.now(), cut: true }); game = null; keep(); }
(async () => {
  const t = setTimeout(() => { if (status === 'wait' && !team) { status = 'local'; if (view === 'stats') draw(); } }, 10000);
  try {
    const use = globalThis.claude?.use; if (!use || DB) throw 0;
    const [db, user] = await Promise.all([use('db'), use('user')]), uid = await user.id(); if (!db || !uid) throw 0;
    table = db.collection(`data/users/${uid}/lists/games`);
    table.onSnapshot(s => { clearTimeout(t); cloud = new Map(s.docs.map(d => [d.id, d.data()])); status = 'cloud'; if (view === 'stats' || view === 'start') soft(); }, () => { status = 'fail'; });
    flush();
  } catch { clearTimeout(t); if (!team) status = 'local'; if (view === 'stats') draw(); }
})();
const soft = () => { if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && app.contains(document.activeElement)) return; if (!app.contains(document.activeElement) || view === 'stats') draw(); };

/* ---------- Scheibe: Doppel- und Triple-Ring sind breiter als in echt, damit man sie trifft ---------- */
const R = { bull: 15, ring: 32, t0: 84, t1: 110, d0: 134, d1: 162 };
const xy = (r, a) => [r * Math.sin(a), -r * Math.cos(a)], F = n => n.toFixed(2);
const bed = (r0, r1, i) => { const a = (i - .5) * Math.PI / 10, b = a + Math.PI / 10, p = (r, x) => xy(r, x).map(F).join(' '); return `M${p(r1, a)}A${r1} ${r1} 0 0 1 ${p(r1, b)}L${p(r0, b)}A${r0} ${r0} 0 0 0 ${p(r0, a)}Z`; };
const circle = r => `M0 ${-r}A${r} ${r} 0 1 1 -.01 ${-r}Z`;
function shape(d) { const { v } = parse(d); if (v === 25) return circle(d[0] === 'D' ? R.bull : R.ring); const i = RING.indexOf(v); return d[0] === 'T' ? bed(R.t0, R.t1, i) : d[0] === 'D' ? bed(R.d0, R.d1, i) : bed(R.t1, R.d0, i); }
function middle(d) { const { v } = parse(d); if (d === '0') return [0, -181]; if (v === 25) return d[0] === 'D' ? [0, 0] : [0, -23]; return xy({ T: 97, D: 148, S: 122 }[d[0]], RING.indexOf(v) * Math.PI / 10); }
function hit(x, y) { const r = Math.hypot(x, y); if (r > R.d1) return '0'; if (r <= R.bull) return 'D25'; if (r <= R.ring) return 'S25'; const v = RING[Math.round((Math.atan2(x, -y) / Math.PI * 10 + 20)) % 20]; return (r >= R.d0 ? 'D' : r >= R.t0 && r <= R.t1 ? 'T' : 'S') + v; }
function board(live, dim) {
  const c = [['#17110F', '#C9152B'], ['#F0DFBF', '#0B7A43']];
  return `<svg class="board" ${live ? 'id="board" role="img" aria-label="Dartscheibe. Antippen, wo der Dart steckt. Für die Tastatur gibt es unten Tasten."' : 'aria-hidden="true"'} viewBox="-200 -200 400 400"><circle r="198" fill="#1A1012"/><circle r="198" fill="none" stroke="#3B2A2C" stroke-width="3"/>`
    + RING.map((v, i) => { const [a, b] = c[i % 2], [x, y] = xy(181, i * Math.PI / 10); return `<g${dim && !CRICKET.includes(v) ? ' class="off"' : ''}><path d="${bed(R.ring, R.d0, i)}" fill="${a}"/><path d="${bed(R.t0, R.t1, i)}" fill="${b}"/><path d="${bed(R.d0, R.d1, i)}" fill="${b}"/><text x="${F(x)}" y="${F(y)}">${v}</text></g>`; }).join('')
    + `<circle r="${R.ring}" fill="#0B7A43"/><circle r="${R.bull}" fill="#C9152B"/><g fill="none" stroke="#C8BFB4" stroke-width="1.1">${[R.bull, R.ring, R.t0, R.t1, R.d0, R.d1].map(r => `<circle r="${r}"/>`).join('')}${RING.map((_, i) => { const a = (i + .5) * Math.PI / 10; return `<path d="M${xy(R.ring, a).map(F)}L${xy(R.d1, a).map(F)}"/>`; }).join('')}</g><g id="${live ? 'marks' : 'deko'}">${live ? '' : [[-6, -92], [9, -101], [-16, -103]].map(p => dart(p)).join('')}</g></svg>`;
}
const dart = ([x, y], old) => `<g class="dart${old ? ' old' : ''}" transform="translate(${F(x)} ${F(y)})"><path d="M3 5L24 30" stroke="#0006" stroke-width="6" stroke-linecap="round"/><path d="M0 0L9 14" stroke="#E9E4DD" stroke-width="2.4"/><path d="M8 12L15 23" stroke="#B9B2A8" stroke-width="6" stroke-linecap="round"/><path d="M15 23L18 28" stroke="#2A2022" stroke-width="3"/><path d="M16 25L30 28L33 41L20 38Z" fill="#fff" stroke="#1A1012" stroke-width="1.4"/><path d="M16 25L33 41" stroke="#1A1012" stroke-width="1.2"/></g>`;

/* ---------- Start ---------- */
const seg = (id, name, list, val) => `<fieldset><legend>${name}</legend><div class="seg">${list.map(([v, t]) => `<label><input type="radio" name="${id}" id="${id}-${v}" value="${v}"${String(val) === String(v) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
const step = (id, name, v) => `<div><span class="t" style="display:block;font-weight:700;margin-bottom:7px">${name}</span><div class="step"><button type="button" id="${id}-m" data-step="${id},-1" aria-label="${name}: weniger"${v < 2 ? ' disabled' : ''}>−</button><span class="num" aria-live="polite">${v}</span><button type="button" id="${id}-p" data-step="${id},1" aria-label="${name}: mehr"${v > 10 ? ' disabled' : ''}>+</button></div></div>`;
const rules = c => c.game === 'cricket' ? 'Cricket' : `${c.start}, ${{ double: 'Double Out', master: 'Master Out', single: 'Single Out' }[c.out]}${c.in === 'double' ? ', Double In' : ''}`;
function inviteCard() {
  const n = Object.values(pend).filter(Boolean).length;   // noch nicht geteilte Spiele
  return `<div class="banner" id="invite"><p>Du bist zu einer gemeinsamen Statistik eingeladen. Alle in der Gruppe sehen Namen und Ergebnisse.</p>${n ? `<button type="button" class="card" data-do="joinall">Beitreten und meine ${n === 1 ? 'Spiel' : n + ' Spiele'} teilen</button><button type="button" class="card" data-do="joinnew">Beitreten, nur neue Spiele teilen</button>` : '<button type="button" class="card" data-do="joinall">Beitreten</button>'}<button type="button" class="link" data-do="nojoin">Nicht beitreten</button></div>`.replace('meine Spiel ', 'mein Spiel ');
}
/** Bekannte Spieler, zuletzt aktive zuerst. „Spieler 1“ und so weiter sind Platzhalter. */
const fresh = list => crew().filter(n => !list.some(a => a.key === key(n))).sort((a, b) => a.localeCompare(b, 'de')).map(name => ({ name, key: key(name) }));
const roster = () => { const all = people(played(games())); return [...all.filter(a => !/^spieler \d+$/.test(a.key)).sort((a, b) => b.last - a.last).slice(0, 12), ...fresh(all)]; };
function start() {
  const x = cfg.game === 'x01', known = roster().filter(a => !cfg.players.some(p => key(p) === a.key)).map(a => a.name);
  const n = cfg.players.length;
  app.innerHTML = `<div class="start"><div class="poster">${board()}<h1>Dart-Zähler</h1></div>
  ${game ? `<div class="banner"><p>Ein Spiel läuft noch: ${rules(game.cfg)} mit ${esc(game.cfg.players.join(', '))}</p><button type="button" class="card go" data-do="resume" style="background:#fff;color:#1A1012">Weiterspielen</button></div>` : ''}
  ${invite ? inviteCard() : ''}
  <form class="form card" id="form" style="margin-top:16px">
  ${seg('game', 'Spiel', [['x01', 'Runterspielen'], ['cricket', 'Cricket']], cfg.game)}
  ${x ? seg('start', 'Startpunkte', [[301, '301'], [501, '501'], [701, '701']], cfg.start) + seg('out', 'Fertig machen mit', [['double', 'Doppel'], ['master', 'Doppel/Triple'], ['single', 'Beliebig']], cfg.out) + seg('in', 'Anfangen mit', [['single', 'Beliebig'], ['double', 'Doppel']], cfg.in) : '<p class="note">Triff 20 bis 15 und Bull je dreimal. Danach sammelst du dort Punkte, bis alle anderen das Feld auch zu haben.</p>'}
  <div class="two">${step('legs', 'Legs pro Satz', cfg.legs)}${step('sets', 'Sätze zum Sieg', cfg.sets)}</div>
  <fieldset><legend>Spieler, in Wurfreihenfolge</legend><ol class="pl">${cfg.players.map((p, i) => `<li><input type="text" id="name-${i}" data-name="${i}" value="${esc(p)}" maxlength="18" autocomplete="off" aria-label="Name von Spieler ${i + 1}"><button type="button" id="up-${i}" data-up="${i}" aria-label="${esc(p)} nach vorn"${i ? '' : ' disabled'}>↑</button><button type="button" id="del-${i}" data-del="${i}" aria-label="${esc(p)} entfernen"${n > 1 ? '' : ' disabled'}>×</button></li>`).join('')}</ol>
  <div class="names">${n < 6 ? '<button type="button" id="add" data-add="">+ Spieler</button>' + known.map(k => `<button type="button" data-add="${esc(k)}">+ ${esc(k)}</button>`).join('') : ''}</div></fieldset>
  <button class="go">Spiel starten</button></form>
  <div class="under"><button type="button" data-do="stats">Statistik und letzte Spiele</button></div></div>`;
}
app.addEventListener('submit', e => {
  e.preventDefault(); const seen = new Set(), old = new Map(people(played(games())).map(a => [a.key, a.name]));
  // gleiche Schreibweise wie bisher, und kein Name doppelt im selben Spiel
  cfg.players = cfg.players.map((p, i) => { let n = clean(p) || 'Spieler ' + (i + 1); n = old.get(key(n)) || n; const base = n.slice(0, 15); for (let k = 2; seen.has(key(n)); k++) n = base + ' ' + k; seen.add(key(n)); return n; });
  begin({ ...cfg, players: [...cfg.players] });
});
function begin(c) { park(); game = { cfg: c, log: [], at: Date.now() }; spots = []; pick = null; keep(); go('play'); }
app.addEventListener('input', e => { if (e.target.dataset.name) { cfg.players[+e.target.dataset.name] = e.target.value; mem.set('cfg', cfg); } });
app.addEventListener('change', e => { const t = e.target; if (t.type !== 'radio') return; cfg[t.name] = t.name === 'start' ? +t.value : t.value; mem.set('cfg', cfg); if (t.name === 'game') redraw(t.id); });
const redraw = id => { const y = scrollY; draw(); scrollTo(0, y); $(id)?.focus({ preventScroll: true }); };

/* ---------- Spiel ---------- */
let spots = [];   // wo getippt wurde, passend zu game.log
const mark = n => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">${n ? '<path d="M6 18L18 6"/>' : '<path d="M10 12h4" stroke-width="2" opacity=".5"/>'}${n > 1 ? '<path d="M6 6L18 18"/>' : ''}${n > 2 ? '<circle cx="12" cy="12" r="10" stroke-width="2.4"/>' : ''}</svg>`;
function play() {
  app.innerHTML = `<div class="play"><div class="head"><p id="info"></p><p id="heard" hidden></p><button type="button" id="mic" data-do="mic" aria-pressed="false">${MIC}<span>Sprechen</span></button><button type="button" data-do="menu" aria-haspopup="dialog">Menü</button><div id="bar" hidden></div></div><div id="ps"></div><div class="throw" id="throw"></div><div class="input" id="input"></div>
  <div class="foot"><button type="button" id="undo" data-do="undo">Rückgängig</button><button type="button" data-hit="0">Daneben</button><button type="button" id="mode" data-do="mode"></button></div></div>`;
  input(); paint(); bar();
}
function input() {
  const cr = game.cfg.game === 'cricket'; $('mode').textContent = mode === 'board' ? 'Tasten' : 'Scheibe';
  if (mode === 'board') $('input').innerHTML = board(true, cr);
  else { $('input').innerHTML = `<div class="keys"><div class="mul">${[['S', 'Einfach'], ['D', 'Doppel'], ['T', 'Triple']].map(([k, t]) => `<button type="button" id="mul-${k}" data-mul="${k}" aria-pressed="${mul === k}">${t}</button>`).join('')}</div>${Array.from({ length: 20 }, (_, i) => `<button type="button" data-num="${i + 1}" class="c${i % 5}${cr && i < 14 ? ' off' : ''}">${i + 1}</button>`).join('')}<button type="button" class="w3" data-hit="S25">Bull 25</button><button type="button" class="w2" data-hit="D25">Bullseye 50</button></div>`; }
}
function paint() {
  const c = game.cfg, s = replay(c, game.log), x = c.game === 'x01', n = c.players.length;
  const many = c.sets > 1 ? p => `${p.sets} S · ${p.legs} L` : p => `${p.legs} von ${c.legs}`;
  $('info').textContent = `${rules(c)} · ${c.sets > 1 ? `Satz ${s.set + 1}, ` : ''}Leg ${s.leg + 1}`;
  $('ps').className = `ps${x ? '' : ' cr'}${n > 2 ? ' many' : ''}`; $('ps').style.setProperty('--c', n > 4 ? 3 : Math.min(n, 2));
  $('ps').innerHTML = (x ? '' : `<div class="h"><span></span><span></span>${CRICKET.map(v => `<span>${v === 25 ? 'B' : v}</span>`).join('')}</div>`) + s.P.map((p, i) => {
    const on = i === s.turn;
    return x ? `<div class="p${on ? ' on' : ''}"${on ? ' aria-current="true"' : ''}><b>${esc(p.name)}</b><span class="legs" title="Gewonnene Legs">${many(p)}</span><span class="num">${p.left}</span><small>${n > 4 ? "Ø" : "Schnitt"} ${de(average(p))}${p.last ? `${n > 4 ? " · " : " · zuletzt "}${p.last.bust ? 'überworfen' : p.last.sum}` : ''}</small></div>`
      : `<div class="p${on ? ' on' : ''}"${on ? ' aria-current="true"' : ''}><b>${esc(p.name)}<i>${many(p)}</i></b><span class="num">${p.score}</span>${CRICKET.map(v => mark(p.marks[v] || 0)).join('')}</div>`;
  }).join('');
  const me = s.P[s.turn], free = 3 - s.cur.length, way = x && me.open ? checkout(me.left, free, c.out) : null, idle = !s.cur.length && s.visit;
  $('throw').innerHTML = [0, 1, 2].map(i => {
    const d = s.cur[i], h = way?.[i - s.cur.length];
    return d ? `<button type="button" class="slot full${pick === s.from + i ? ' pick' : ''}" data-pick="${s.from + i}" aria-label="Dart ${i + 1}: ${label(d)}. Antippen zum Ändern">${label(d)}</button>` : `<button type="button" class="slot${h ? ' hint' : ''}" disabled aria-label="${h ? 'Vorschlag: ' + label(h) : `Dart ${i + 1} offen`}">${h ? label(h) : ''}</button>`;
  }).join('') + `<div class="sum">${pick !== null ? 'Neu eingeben' : !me.open ? 'Doppel zum Start' : way && !s.cur.length ? 'Checkout<br>möglich' : `Aufnahme<span class="num">${s.sum}</span>`}</div>`;
  $('undo').disabled = !game.log.length;
  if ($('marks')) {
    const from = idle ? s.visit.from : s.from, list = game.log.slice(from);
    $('marks').innerHTML = (way ? `<path class="aim" d="${shape(way[0])}"/>${way[0][0] === 'S' && way[0] !== 'S25' ? `<path class="aim" d="${bed(R.ring, R.t0, RING.indexOf(parse(way[0]).v))}"/>` : ''}` : '') + list.map((d, i) => dart(spots[from + i] || middle(d), idle)).join('');
  }
  return s;
}
function add(d, at, quiet) {
  if (!game || view !== 'play') return; if (!quiet) batch = 0;
  const old = replay(game.cfg, game.log);
  if (pick !== null) { game.log = change(game.cfg, game.log, pick, d); spots[pick] = at; spots.length = game.log.length; pick = null; } else { spots[game.log.length] = at; game.log.push(d); }
  const s = replay(game.cfg, game.log); keep();
  if (s.winner !== null) { const id = 'g' + game.at.toString(36) + Math.random().toString(36).slice(2, 6); game.end = Date.now(); done = { ...game, id }; store(id, { cfg: game.cfg, log: game.log, at: game.at, end: game.end }); game = null; keep(); go('end'); return void speak(`Spiel für ${s.P[s.winner].name}! Glückwunsch.`, ['win']); }
  paint(); const turn = s.visits !== old.visits; if (turn) announce(s.visit); if (!quiet) tell(turn ? s.visit : null);
  return turn;
}
function announce(v) {
  const x = game.cfg.game === 'x01', name = game.cfg.players[v.p], c = $('call');
  const big = v.won ? (v.set ? 'Satz!' : 'Leg!') : v.bust ? 'Überworfen' : x ? v.sum : v.sum ? '+' + v.sum : ''; if (big === '') return;
  c.innerHTML = `${big}<small>${esc(name)}</small>`; c.style.fontSize = String(big).length > 5 ? 'clamp(40px,13vw,96px)' : ''; c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
}
/* Ansage: Ergebnis der Aufnahme, dann der Finish-Weg für den, der jetzt wirft */
function tell(v, always) {
  const c = game.cfg, s = replay(c, game.log), p = s.P[s.turn], x = c.game === 'x01', out = [], say = [];
  const num = (n, k) => n <= 180 ? [k + n] : [...(k === 'y' ? ['yr'] : []), ...(n % 100 ? ['h' + (n / 100 | 0), 's' + n % 100] : ['H' + n / 100])];   // Aufnahmen für den Caller
  if (v) out.push(v.won ? `${v.set ? 'Satz' : 'Leg'} für ${c.players[v.p]}` : v.bust ? 'Überworfen' : x || v.sum ? String(v.sum) : 'Keine Punkte');
  if (v) say.push(v.won ? v.set ? 'set' : 'leg' : v.bust ? 'bust' : 's' + (v.sum || 0));
  const way = x && p.open ? checkout(p.left, 3 - s.cur.length, c.out) : null;
  if (way) out.push(`${v || always ? p.name + ', ' : ''}Rest ${p.left}: ${route(way)}`); else if (always) out.push(x ? `${p.name}, Rest ${p.left}` : `${p.name}, ${p.score} Punkte`);
  if (way) { if (v || always) say.push('y' + p.left); say.push('w' + way.join('-')); } else if (always) say.push(...(x ? num(p.left, 'y') : [...num(p.score, 's'), 'pts']));
  if (out.length) speak(out.join('. ') + '.', say);
}
let tts = null, hushed = 0;   // hushed: bis dahin nicht zuhören, sonst hört die App sich selbst
let caller = null;   // nur auf der eigenen Webseite: aufgenommene Stimme (caller.js)
function speak(t, keys) {
  if (!voice) return; const synth = globalThis.speechSynthesis; clearInterval(speak.t); clearTimeout(soon); caller?.stop();
  const other = () => { if (tts && !listening) tts.speak(t, { language: 'de' }).catch(() => {}); };
  const rec = caller?.has(keys); if (!synth && !rec) return other();
  const mine = speak.id = { at: Date.now() }, end = ms => { if (speak.id !== mine) return; clearInterval(speak.t); speak.id = speak.u = null; hushed = Date.now() + ms; if (ear.want) { flow.reset(); setTimeout(ear.open, 120); } setTimeout(() => { if (!speak.id) own?.mute(false); }, ms); mood(); };
  hushed = Infinity; own?.mute(true); mood();
  ear.close().then(() => {
    if (speak.id !== mine) return;
    if (rec) { synth?.cancel(); caller.play(keys).then(s => { if (speak.id === mine) speak.t = setInterval(() => end(tail()), s * 1000); }).catch(() => { if (speak.id === mine) phone(); }); } else phone();
  });
  function phone() {
    if (!synth) { end(0); return other(); }
    try {
      synth.cancel(); const u = speak.u = new SpeechSynthesisUtterance(t), v = synth.getVoices().find(x => /^de/i.test(x.lang)); if (v) u.voice = v; u.lang = 'de-DE'; u.rate = 1.12;
      const t0 = Date.now(); let on = 0; u.onstart = () => { on ||= Date.now(); }; u.onend = u.onerror = () => end(tail()); synth.speak(u);
      // Safari meldet das Ende nicht immer: selbst nachsehen
      speak.t = setInterval(() => { const d = Date.now() - t0; if (synth.speaking) on ||= Date.now(); if (on && !synth.speaking && Date.now() - on > 250) end(tail()); else if (!on && d > 2500) { synth.cancel(); end(0); other(); } else if (d > 3000 + t.length * 110) { synth.cancel(); end(0); } }, 120);
    } catch { end(0); other(); }
  }
}

/* ---------- Zuhören ---------- */
// Auf der eigenen Webseite: eigenes Ohr, Mikrofon bleibt offen, Erkennung auf dem Gerät (ohr.js)
const OWN = document.documentElement.dataset.own !== undefined;
let own = null, lost = false, part = null; const tail = () => own?.on ? 250 : ear.want ? 0 : 1200;
if (document.documentElement.dataset.own !== undefined) import('./caller.js').then(({ createCaller }) => { caller = createCaller(import.meta.url); for (const e of ['pointerup', 'click', 'keydown']) addEventListener(e, () => caller.unlock(), { capture: true, passive: true }); }).catch(() => {});
if (document.documentElement.dataset.own !== undefined) import('./ohr.js').then(({ createEar }) => {
  own = createEar({
    free() { try { speechSynthesis?.cancel(); } catch { /* egal */ } caller?.free(); },
    state(st, info) { listening = own.on; note = { laden: `Sprachmodell wird geladen, nur beim ersten Mal: ${info ?? 0} %`, startet: 'Gleich geht es los …', wartet: 'Ich warte auf das Mikrofon. Erscheint eine Frage, tipp auf „Erlauben“. Sonst tipp zweimal auf den Mikrofon-Knopf.', stockt: 'Mikrofon war kurz weg, ich hole es zurück …', verboten: 'Mikrofon nicht erlaubt. In Safari: links in der Adressleiste, Website-Einstellungen, Mikrofon erlauben.', fehler: info + '.' }[st] || ''; const m = $('mic'); bar(); if (m && st === 'laden') m.lastElementChild.textContent = info + ' %'; if (st === 'hört') show('Sag jeden Dart, z. B. Doppel 8'); },
    level(x) { $('mic')?.style.setProperty('--lvl', x.toFixed(2)); },
    partial(t) { clearTimeout(soon); live(t); },
    // „Doppel“ … Pause … „8“ gehört zusammen
    text(w) { if (part && Date.now() - part.at < 4000) w = [...part.w, ...w]; part = null; if (understand(w).open && understand(w).ok) { part = { w, at: Date.now() }; return; } if (speak.id && speak.id.at < Date.now() - 900) return; obey(w); }
  }); note = ''; bar();
}).catch(() => { lost = true; note = 'Die Spracherkennung läuft in diesem Browser nicht.'; bar(); });

// Drei Wege: Diktat von Claude (Chrome, Edge), Erkennung des Browsers (Safari), sonst ein Feld für die Tastatur.
const MIC = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>';
let dict = null, listening = false, typed = false, note = '', batch = 0, soon = 0, all = '';
const flow = stream(w => obey(w)), field = stream(w => obey(w), 1000);
const hear = (st, text) => { if (Date.now() < hushed) return st.skip(text); if (st.feed(text)) { clearTimeout(soon); live(text); } };
const show = t => { const e = $('heard'); if (e) e.textContent = t; };
const live = t => show('„' + t.trim().split(/\s+/).slice(-8).join(' ') + '“');
const logbook = [];   // zuletzt Gehörtes, zum Nachsehen im Menü

const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const ear = {   // want bleibt an, bis man auf „Hört zu“ tippt. Nach jeder gesprochenen Angabe beginnt eine frische Runde, denn lange Runden schlafen in Safari ein.
  want: false, rec: null, on: false, worked: false, quick: 0, t: 0, closing: null,
  open() {
    clearTimeout(ear.t); if (!ear.want || ear.rec || ear.closing || speak.id || document.hidden) return;
    const rec = ear.rec = new SR(), t0 = Date.now(); let last = t0, got = false, gone = 0, noise = 0, closed = false, before = ''; flow.reset();
    rec.lang = 'de-DE'; rec.interimResults = true; rec.maxAlternatives = 5; rec.continuous = !/Android/i.test(navigator.userAgent);
    rec.onstart = rec.onaudiostart = () => { if (ear.rec !== rec || ear.on) return; ear.on = ear.worked = true; last = Date.now(); mem.set('micask', false); note = ''; bar(); };
    rec.onresult = e => { if (ear.rec !== rec) return; last = Date.now(); got = true; gone = noise = 0; ear.quick = 0;
      // War der Text schon abgeschlossen und kommt gleichlautend als neuer Anlauf, ist es derselbe Wurf noch einmal („20“, „20“)
      const t = Array.from(e.results, best).join(' '), fin = e.results[e.results.length - 1].isFinal; if (closed && !fin && t === before) { flow.flush(); flow.reset(); } closed = fin; before = t; hear(flow, t); };
    rec.onerror = e => {
      if (ear.rec !== rec) return;
      if (['not-allowed', 'service-not-allowed'].includes(e.error)) { ear.rec = null; if (ear.worked) return halt('Tipp einmal auf „Sprechen“, dann höre ich weiter zu.'); halt(''); typed = true; field.reset(); bar(); denied(); }
      else if (e.error === 'audio-capture') halt('Kein Mikrofon gefunden.'); else if (e.error === 'language-not-supported') halt('Dieser Browser versteht hier kein Deutsch.'); else rec.onaudioend();
    };
    // Safari hört manchmal auf, ohne das Ende zu melden: Aufnahme zu oder Fehler zählt dann als Ende
    rec.onaudioend = () => { if (ear.rec !== rec) return; gone ||= Date.now(); ear.on = false; mood(); };
    rec.onspeechstart = () => { noise ||= Date.now(); };
    rec.onend = () => { if (ear.rec !== rec) return; flow.flush(); if (ear.rec !== rec) return; ear.rec = null; ear.on = false; clearInterval(ear.w); again(Date.now() - t0 < 700); };
    const again = bad => { ear.quick = bad ? ear.quick + 1 : 0; if (ear.quick > 7) return halt('Die Spracherkennung bricht gerade ab. Versuch es gleich noch einmal.'); mood(); ear.t = setTimeout(ear.open, 120 + ear.quick * 350); };
    clearInterval(ear.w);
    ear.w = setInterval(() => { if (ear.rec !== rec) return clearInterval(ear.w); const t = Date.now(), idle = t - last;
      if (gone && t - gone > 500) { flow.flush(); if (ear.rec === rec) ear.close().then(ear.open); return; }
      // Nach einem Versprecher länger offen bleiben: gleich kommt die Wiederholung
      if (!gone && (!ear.on && idle > 3000 || got && !flow.busy() && idle > (flow.slipped() ? 5000 : 1800) || noise && t - noise > 5000 && idle > 5000 || idle > 12000)) { flow.flush(); if (ear.rec === rec) ear.close().then(ear.open); } }, 200);
    try { rec.start(); } catch { ear.rec = null; again(true); }
  },
  /** Schließt die Runde und wartet, bis das Mikrofon wirklich frei ist. Zu früh neu gestartet bliebe Safari stumm. */
  close() {
    flow.reset(); clearInterval(ear.w); ear.on = false; const rec = ear.rec; ear.rec = null; if (!rec) return ear.closing || Promise.resolve();
    let fin, t; const p = ear.closing = new Promise(done => { fin = () => { clearTimeout(t); if (ear.closing === p) ear.closing = null; done(); }; }); t = setTimeout(fin, 900); rec.onend = fin; rec.onerror = rec.onresult = rec.onaudioend = null; try { rec.abort(); } catch { fin(); } return p;
  }
};
// Wächter: Solange „Hört zu“ gewünscht ist, darf nie länger als drei Sekunden keine Runde laufen
let idleFor = 0;
setInterval(() => { idleFor = ear.want && !ear.rec && !speak.id && !document.hidden ? idleFor + 1 : 0; if (idleFor >= 3) { idleFor = 0; ear.closing = null; ear.open(); } }, 1000);
// Von mehreren Deutungen die erste nehmen, die Darts ergibt
function best(res) { for (let i = 0; i < res.length; i++) { const t = res[i].transcript, u = understand(t); if (u.ok && !u.open && (u.darts.length || u.undo || u.fill || u.ask)) return t; } return res[0].transcript; }
/** Beschriftung am Mikrofon: hört wirklich, oder gerade nicht */
function mood() { const m = $('mic'); if (!m) return; const deaf = listening && (speak.id || ear.want && !ear.on || own?.on && own.state !== 'hört'); m.classList.toggle('deaf', !!deaf); m.lastElementChild.textContent = listening ? speak.id ? 'Spricht' : deaf ? 'Moment' : 'Hört zu' : typed ? 'Zu' : 'Sprechen'; }
function halt(text) { ear.want = listening = false; clearTimeout(ear.t); ear.close(); note = text; bar(); }
function stopMic() { typed = false; if (own?.on) own.stop(); else if (ear.want) halt(''); else if (listening) dict?.stop().catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (!ear.want) return; if (document.hidden) ear.close(); else { clearTimeout(ear.t); ear.t = setTimeout(ear.open, 400); } });
(async () => { try { const use = globalThis.claude?.use; if (!use) return; use('tts').then(t => { tts = t; }, () => {}); const d = await use('dictation'); if (!d) return;
  d.onState(({ state, reason }) => { listening = state === 'starting' || state === 'listening'; if (state === 'listening') { note = ''; all = ''; flow.reset(); } if (state === 'idle') { flow.flush(); if (reason === 'unavailable') dict = null; if (reason && !['stopped', 'viewer_stopped'].includes(reason)) note = 'Zuhören wurde beendet. Tipp auf „Sprechen“, um weiterzumachen.'; } bar(); });
  d.onPartial(({ text }) => { if (text) hear(flow, all + ' ' + text); });
  d.onFinal(({ text }) => { all += text; if (all.length > 2000 && Date.now() < hushed) { all = ''; flow.reset(); } hear(flow, all); });
  dict = d;
} catch { /* dann eben anders */ } })();
function mic() {
  if (typed || listening) { stopMic(); return bar(); }
  voice = true; mem.set('voice', true); note = '';
  if (dict) { dict.start({ language: 'de' }).catch(e => { if (e?.code === 'not_granted' || e?.code === 'unavailable') { dict = null; note = 'Das Mikrofon ist hier nicht erlaubt. Tipp noch einmal für die Eingabe über die Tastatur.'; } else if (!['stopped', 'dismissed'].includes(e?.code)) note = 'Das Mikrofon ließ sich gerade nicht starten. Versuch es gleich noch einmal.'; bar(); }); return; }
  if (own) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* egal */ } own.start(); return; }
  // Eigene Seite: nie auf die Erkennung des Browsers ausweichen, die kann Ton an einen Server schicken
  if (OWN) { if (lost) return type(); note = 'Die Spracherkennung wird noch geladen. Tipp gleich noch einmal.'; return bar(); }
  if (SR) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* egal */ } ear.want = listening = true; ear.worked = false; ear.quick = 0; mem.set('micask', Date.now()); ear.open(); return bar(); }
  type();
}
function type() { typed = true; field.reset(); bar(); $('say')?.focus(); }
const denied = () => show('Hier darf ich nicht dauerhaft zuhören. Öffne den Link in Safari.');
function bar() {
  const b = $('bar'), m = $('mic'), h = $('heard'); if (!b) return; const on = listening || typed;
  m.setAttribute('aria-pressed', on); mood(); b.hidden = !typed; const was = !h.hidden; h.hidden = !on && !note; $('info').hidden = !h.hidden;
  if (typed) { if (!$('say')) { b.innerHTML = '<div class="say"><input type="text" id="say" autocomplete="off" autocapitalize="off" enterkeyhint="done" placeholder="Triple 20, Doppel 8, 16" aria-label="Darts sprechen oder tippen"><button type="button" data-do="say">Eintragen</button></div><button type="button" class="link" data-do="copy">Link für Safari kopieren (hört dauerhaft zu)</button>'; show('Tastatur-Mikrofon antippen und sprechen'); } }
  else { b.innerHTML = ''; if (note) show(note); else if (!was || !h.textContent) show('Sag jeden Dart, z. B. Doppel 8'); }
}
function said() { const f = $('say'); if (!f) return; field.feed(f.value); field.flush(); f.value = ''; field.reset(); }
/** Führt einen gesprochenen Satz aus. Fremde Wörter machen den ganzen Satz ungültig, damit Gespräche nichts eintragen. */
function obey(w) {
  const text = w.join(' '), u = understand(w), no = (t, loud) => { logbook[0] += ' → ' + t; show(`${t}: „${text}“`); if (loud) speak(t, ['many']); return false; };
  logbook.unshift(text); logbook.length = Math.min(logbook.length, 30);
  if (view === 'end') { if (u.again && u.ok) acts.again(); return; } if (view !== 'play' || !game) return;
  if (!u.ok || u.open) return no('Nicht verstanden', false);
  pick = null; if (u.undo) { for (let i = Math.max(1, batch); i > 0; i--) undo(); batch = 0; }
  const s = replay(game.cfg, game.log), free = 3 - s.cur.length, id = game.at;
  if (u.darts.length > free) return no(`Zu viele Darts, ${free === 1 ? 'nur noch einer' : `nur noch ${free}`} frei`, true), true;
  if (u.fill) while (u.darts.length < free) u.darts.push('0');
  if (!u.darts.length) { if (u.undo) { show('Zurückgenommen'); speak('Zurückgenommen', ['undo']); } else if (u.ask) tell(null, true); return; }
  pick = null; let turn = false, n = 0;
  for (const d of u.darts) { turn = add(d, undefined, true); n++; if (!game || game.at !== id) return; if (turn) break; }
  batch = n; logbook[0] += ' → ' + u.darts.slice(0, n).map(label).join(' '); show('Eingetragen: ' + u.darts.slice(0, n).map(spoken).join(', '));
  if (turn) tell(replay(game.cfg, game.log).visit); else { clearTimeout(soon); soon = setTimeout(() => { if (game && game.at === id && view === 'play') tell(null); }, 1600); }   // Finish erst ansagen, wenn gerade keiner spricht
}
app.addEventListener('input', e => { if (e.target.id === 'say') hear(field, e.target.value); });
app.addEventListener('keydown', e => { if (e.target.id === 'say' && e.key === 'Enter') { e.preventDefault(); said(); } });
function undo() { if (!$('undo')) return; if (!game?.log.length) return; if (pick !== null) pick = null; else { game.log.pop(); spots.length = game.log.length; } $('call').classList.remove('go'); keep(); paint(); }

/* ---------- Ergebnis und Statistik ---------- */
let done = null;
function facts(c) {
  return c.game === 'x01' ? [['Schnitt', p => de(average(p)), average], ['Höchste Aufnahme', p => p.best, p => p.best], ['Bester Checkout', p => p.bestOut || '–', p => p.bestOut], ...(c.out === 'double' ? [['Doppelquote', p => p.tries ? Math.round(p.outs / p.tries * 100) + ' %' : '–', p => p.tries ? p.outs / p.tries : 0]] : []), ['180er', p => p.c180, p => p.c180], ['140 und mehr', p => p.c140, p => p.c140], ['100 und mehr', p => p.c100, p => p.c100], ['Gewonnene Legs', p => p.legsAll, p => p.legsAll], ['Darts', p => p.darts, null]]
    : [['Treffer je Aufnahme', p => de(mpr(p), 2), mpr], ['Gewonnene Legs', p => p.legsAll, p => p.legsAll], ['Darts', p => p.darts, null]];
}
const sheet = (g, s) => `<div class="card scroll"><table><thead><tr><th></th>${s.P.map(p => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${facts(g.cfg).map(([t, f, r]) => { const m = r && s.P.length > 1 ? Math.max(...s.P.map(r)) : 0; return `<tr><th scope="row">${t}</th>${s.P.map(p => `<td${m > 0 && r(p) === m ? ' class="top"' : ''}>${f(p)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
function end() {
  const s = replay(done.cfg, done.log), w = s.P[s.winner], last = s.visit;
  app.innerHTML = `<div class="page"><div class="win"><p>${rules(done.cfg)}</p><h1 class="big">${esc(w.name)}</h1><p>${s.P.length > 1 ? 'gewinnt' : 'ist fertig'}${done.cfg.game === 'x01' ? ` mit ${last.darts.map(label).join(', ')}` : ` mit ${w.score} Punkten`}</p></div>${sheet(done, s)}
  <div class="row"><button type="button" class="go" data-do="again">Revanche</button><button type="button" data-do="home">Neues Spiel</button></div><div class="row"><button type="button" class="link" data-do="unend">Letzten Dart zurücknehmen</button><button type="button" class="link" data-do="stats">Statistik</button></div></div>`;
}
const day = t => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
let open = null, who = null, msg = '';
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';
const rows = list => `<ul class="games">${list.slice(0, 50).map(({ g, s }) => { const names = s.P.map(p => p.name), w = s.winner; return `<li><div><b>${w === null ? 'Abgebrochen' : esc(names[w])}</b>${w === null ? ': ' + esc(names.join(', ')) : names.length > 1 ? ` gegen ${esc(names.filter((_, i) => i !== w).join(', '))}` : ', Training'}<small>${rules(g.cfg)} · ${day(g.end || g.at)}</small></div><button type="button" data-open="${esc(g.id)}" aria-expanded="${open === g.id}">${open === g.id ? 'Zu' : 'Details'}</button></li>${open === g.id ? `<li style="grid-template-columns:minmax(0,1fr)">${sheet(g, s).replace('card scroll', 'scroll')}<button type="button" data-kill="${esc(g.id)}">${sure === g.id ? 'Wirklich löschen?' : 'Spiel löschen'}</button></li>` : ''}`; }).join('')}</ul>`;
/** Schnitt je Spiel als Linie, ältestes links */
function curve(run) {
  const r = run.slice(0, 20).reverse(), v = r.map(x => x.avg), lo = Math.max(0, Math.floor((Math.min(...v) - 4) / 10) * 10), hi = Math.max(lo + 10, Math.ceil((Math.max(...v) + 2) / 10) * 10), X = i => 34 + i * 272 / (r.length - 1), Y = a => 122 - (a - lo) / (hi - lo) * 104, mid = (lo + hi) / 2;
  return `<svg class="curve" viewBox="0 0 320 132" role="img" aria-label="Schnitt der letzten ${r.length} Spiele, zuletzt ${de(v.at(-1))}" data-run="${esc(JSON.stringify(r.map(x => [day(x.at), de(x.avg), x.over ? x.won ? 'gewonnen' : 'verloren' : 'abgebrochen'])))}">${[lo, mid, hi].map(t => `<path class="grid" d="M34 ${Y(t)}H306"/><text x="28" y="${Y(t) + 4}" text-anchor="end">${t}</text>`).join('')}<path class="line" d="M${v.map((a, i) => F(X(i)) + ' ' + F(Y(a))).join('L')}"/>${v.map((a, i) => `<circle cx="${F(X(i))}" cy="${F(Y(a))}" r="4.5"/>`).join('')}</svg><p class="note" id="read">Letztes Spiel: ${de(v.at(-1))}. Tipp auf einen Punkt für Details.</p>`;
}
function person(a, all) {
  const mine = all.filter(({ s }) => s.P.some(p => key(p.name) === a.key)), doubles = Object.entries(a.on).sort((x, y) => y[1] - x[1]).slice(0, 3), vs = [...a.vs.values()].sort((x, y) => y.n - x.n), fast = Object.entries(a.fast).sort((x, y) => y[0] - x[0]);
  const t = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`, x = a.darts > 0;
  return `<div class="page"><div class="row" style="align-items:center"><h1 style="overflow-wrap:anywhere">${esc(a.name)}</h1><button type="button" data-do="everyone" style="flex:none">Alle Spieler</button></div>
  <section class="card"><dl class="tiles">${t('Spiele', a.n)}${a.duel ? t('Gewonnen', `${a.w} <small>${pct(a.w, a.duel)}</small>`) : ''}${a.legsAll ? t('Legs gewonnen', `${a.legs} <small>${pct(a.legs, a.legsAll)}</small>`) : ''}${x ? t('Schnitt', de(average(a))) + t('Erste 9 Darts', a.f9d ? de(a.f9p / a.f9d * 3) : '–') + t('Doppelquote', pct(a.outs, a.tries)) + t('Höchste Aufnahme', a.best || '–') + t('Bester Checkout', a.out || '–') + t('180er', a.c180) + t('140 bis 179', a.c140) + t('100 bis 139', a.c100) + t('60 bis 99', a.c60) : ''}${fast.map(([s, d]) => t(`Schnellstes ${s}`, `${d} <small>Darts</small>`)).join('')}${a.cd ? t('Cricket, Treffer je Aufnahme', de(a.ch / a.cd * 3, 2)) : ''}${a.cut ? t('Abgebrochen', a.cut) : ''}</dl></section>
  ${a.run.length > 1 ? `<section class="card"><h2>Schnitt je Spiel</h2>${curve(a.run)}</section>` : ''}
  ${doubles.length ? `<section class="card"><h2>Macht am liebsten aus mit</h2><p class="pills">${doubles.map(([d, n]) => `<span><b>${d === 'D25' ? 'Bullseye' : label(d)}</b> ${n}-mal</span>`).join('')}</p></section>` : ''}
  ${vs.length ? `<section class="card scroll"><h2>Gegen andere</h2><table><thead><tr><th></th><th scope="col">Spiele</th><th scope="col">Siege</th><th scope="col">Niederlagen</th></tr></thead><tbody>${vs.map(v => `<tr><th scope="row">${esc(v.name)}</th><td>${v.n}</td><td>${v.w}</td><td>${v.n - v.w}</td></tr>`).join('')}</tbody></table></section>` : ''}
  <section class="card"><h2>Spiele</h2>${rows(mine)}</section>
  <section class="card"><h2>Name ändern</h2><p class="note" style="margin:6px 0 10px">Gilt für alle bisherigen Spiele. Gibst du einen Namen ein, den es schon gibt, werden beide zusammengelegt.</p><div class="say"><input type="text" id="newname" maxlength="18" autocomplete="off" value="${esc(a.name)}" aria-label="Neuer Name"><button type="button" data-do="rename">${sure === 'merge' ? 'Zusammenlegen?' : 'Ändern'}</button></div><p class="note" role="status">${esc(msg)}</p></section></div>`;
}
function stats() {
  const all = played(games()), list = people(all).sort((a, b) => average(b) - average(a) || b.n - a.n), top = Math.max(1, ...list.map(average)), own = document.documentElement.dataset.own !== undefined;
  const me = who && list.find(a => a.key === who); if (me) { app.innerHTML = person(me, all); return; } who = null;
  const where = full ? 'Der Speicher des Browsers ist voll. Sichere deine Spiele und lösche alte.' : team ? { cloud: `Gemeinsam mit deiner Gruppe. Abgeglichen um ${new Date(synced).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.`, wait: 'Gemeinsame Spiele werden geladen …', denied: 'Der Gruppenlink gilt nicht. Lass dir den aktuellen schicken.', fail: 'Gruppe gerade nicht erreichbar. Neue Spiele werden nachgetragen.' }[status] : { cloud: 'Gespeichert in deinem Konto, auf allen Geräten.', local: 'Nur auf diesem Gerät gespeichert.', fail: 'Konto gerade nicht erreichbar. Neue Spiele bleiben auf diesem Gerät und werden nachgetragen.', wait: 'Spiele werden geladen …' }[status];
  app.innerHTML = `<div class="page"><div class="row" style="align-items:center"><h1>Statistik</h1><button type="button" data-do="home" style="flex:none">Zurück</button></div><p class="note">${where}</p>
  ${all.length ? `<section class="card"><h2>Spieler</h2><p class="note">Schnitt pro Aufnahme. Tipp auf einen Namen für das ganze Profil.</p>${list.map(a => `<button type="button" class="person" data-who="${esc(a.key)}"><span class="top"><b>${esc(a.name)}</b><span class="num">${a.darts ? de(average(a)) : '–'}</span></span><span class="bar"><i style="width:${average(a) / top * 100}%"></i></span><span class="facts"><span><b>${a.n}</b> ${a.n === 1 ? 'Spiel' : 'Spiele'}</span>${a.duel ? `<span><b>${a.w}</b> gewonnen</span>` : ''}${a.darts ? `<span>Höchste <b>${a.best || '–'}</b></span><span>Checkout <b>${a.out || '–'}</b></span><span>180er <b>${a.c180}</b></span>` : ''}${a.tries ? `<span>Doppel <b>${pct(a.outs, a.tries)}</b></span>` : ''}</span></button>`).join('')}</section>
  <section class="card"><h2>Letzte Spiele</h2>${rows(all)}</section>` : `<section class="card"><h2>${status === 'wait' ? 'Einen Moment' : 'Noch kein Spiel gespeichert'}</h2>${status === 'wait' ? '' : '<p style="margin:8px 0 14px">Nach dem ersten Spiel bekommt jeder Spieler hier sein Profil: Schnitt, Siege, höchste Aufnahme, bester Checkout und mehr.</p><button type="button" class="go" data-do="home" style="width:100%">Spiel starten</button>'}</section>`}
  ${crewCard(list)}
  ${DB ? teamCard() : ''}
  <section class="card" id="save"><h2>Sicherung</h2><p class="note" style="margin:6px 0 10px">${team ? 'Eine Kopie aller Spiele als Datei. Eingelesene Spiele landen in der Gruppe.' : own ? 'Die Spiele liegen nur in diesem Browser. Mit einer Sicherung bringst du sie auf ein anderes Handy oder holst sie zurück.' : 'Kopier deine Spiele und füg sie auf der Webseite unter Statistik, Sicherung ein.'}</p><div class="row">${all.length ? `<button type="button" data-do="backup">${own ? 'Datei sichern' : 'Spiele kopieren'}</button>` : ''}${own ? '<button type="button" data-do="pickfile">Datei einlesen</button><input type="file" id="file" accept=".json,application/json,text/plain" hidden>' : ''}</div><div class="say" style="margin-top:8px"><input type="text" id="paste" autocomplete="off" placeholder="Kopierte Spiele hier einfügen" aria-label="Kopierte Spiele"><button type="button" data-do="paste">Einlesen</button></div><p class="note" id="saved" role="status">${esc(msg)}</p></section></div>`;
}
function crewCard(list) {
  const f = fresh(list);
  return `<section class="card" id="crew"><h2>Spieler anlegen</h2><p class="note" style="margin:6px 0 10px">Angelegte Spieler kannst du beim Start direkt antippen.</p><div class="say"><input type="text" id="newp" maxlength="18" autocomplete="off" placeholder="Name" aria-label="Name des neuen Spielers"><button type="button" data-do="enlist">Anlegen</button></div>${f.length ? `<p class="note" style="margin:12px 0 6px">Noch ohne Spiel. Antippen entfernt den Namen.</p><div class="names">${f.map(a => `<button type="button" data-off="${esc(a.name)}" aria-label="${esc(a.name)} entfernen">${esc(a.name)} ×</button>`).join('')}</div>` : ''}</section>`;
}
const teamMsg = () => `<p class="note" id="teamsg" role="status">${esc(teamNote)}</p>`; let teamNote = '';
function teamCard() {
  const n = privat.filter(id => pend[id]).length;
  return `<section class="card" id="team"><h2>Gemeinsame Statistik</h2>` + (team ? `<p class="note" style="margin:6px 0 10px">Wer den Gruppenlink hat, sieht alle Spiele und trägt neue ein. Gib ihn nur an Mitspieler.</p><div class="row"><button type="button" data-do="invitelink">Gruppenlink teilen</button><button type="button" data-do="leave">${sure === 'leave' ? 'Wirklich verlassen?' : 'Gruppe verlassen'}</button></div>${n ? `<div class="row" style="margin-top:8px"><button type="button" data-do="shareall">${n === 1 ? 'Ein Spiel liegt' : n + ' Spiele liegen'} nur auf diesem Gerät. Auch teilen</button></div>` : ''}`
    : `<p class="note" style="margin:6px 0 10px">Mit einem Gruppenlink sehen alle dieselben Spieler und Spiele.</p><div class="say"><input type="text" id="glink" autocomplete="off" autocapitalize="none" placeholder="Gruppenlink einfügen" aria-label="Gruppenlink"><button type="button" data-do="enterlink">Beitreten</button></div>`) + teamMsg() + '</section>';
}
function restore(text) {
  const r = unpack(text, new Set(games().map(g => g.id))); if (!r) msg = 'Das ist keine Sicherung aus dem Dart-Zähler.';
  else { for (const [id, g] of r.neu) pend[id] = g; full = !mem.set('pend', pend); flush(); msg = full ? 'Der Speicher des Browsers ist voll, nicht alles wurde gesichert.' : `${r.neu.length} ${r.neu.length === 1 ? 'Spiel' : 'Spiele'} eingelesen${r.schon ? `, ${r.schon} waren schon da` : ''}${r.kaputt ? `, ${r.kaputt} unlesbar` : ''}.`; }
  draw(); $('save')?.scrollIntoView({ block: 'nearest' });
}
app.addEventListener('change', async e => { if (e.target.id === 'file' && e.target.files[0]) { const f = e.target.files[0]; restore(f.size < 2e7 ? await f.text() : ''); } });
app.addEventListener('click', e => { const c = e.target.closest?.('.curve'); if (c) touch(c, e); }); app.addEventListener('pointermove', e => { const c = e.target.closest?.('.curve'); if (c) touch(c, e); });
function touch(c, e) { const r = JSON.parse(c.dataset.run), b = c.getBoundingClientRect(), i = Math.max(0, Math.min(r.length - 1, Math.round(((e.clientX - b.left) / b.width * 320 - 34) / 272 * (r.length - 1)))); c.querySelectorAll('circle').forEach((o, k) => o.classList.toggle('on', k === i)); $('read').textContent = `${r[i][0]}: Schnitt ${r[i][1]}, ${r[i][2]}`; }
function menu() {
  const m = $('menu'); m.innerHTML = `<h2>Menü</h2><div class="list">${'speechSynthesis' in window || tts ? `<button type="button" data-do="voice" aria-pressed="${voice}">Punkte und Finish ansagen: ${voice ? 'an' : 'aus'}</button>` : ''}${logbook.length ? `<details><summary>Zuletzt gehört</summary><p id="logs">${logbook.slice(0, 12).map(esc).join('<br>')}</p><button type="button" data-do="copylog">Kopieren</button></details>` : ''}<button type="button" data-do="home">Zur Startseite (Spiel bleibt offen)</button>${game?.log.length >= 3 ? '<button type="button" data-do="stopgame">Spiel abbrechen, Würfe zählen</button>' : ''}<button type="button" class="warn" data-do="quit">${sure === 'quit' ? 'Wirklich verwerfen?' : 'Spiel verwerfen, nichts zählen'}</button><button type="button" data-do="close">Weiterspielen</button></div>`;
  if (!m.open) m.showModal();
}

/* ---------- Steuerung ---------- */
const draw = () => ({ start, play, end, stats })[view]();
function go(v) { view = v; sure = null; if ($('menu').open) $('menu').close(); $('call').classList.remove('go'); if (v !== 'play' && v !== 'end') stopMic(); draw(); scrollTo(0, 0); }
const acts = {
  resume: () => go('play'), stats: () => { who = null; msg = ''; go('stats'); }, everyone() { who = open = null; msg = ''; go('stats'); }, stopgame() { park(); go('start'); }, pickfile: () => $('file').click(), paste: () => restore($('paste').value), async backup() {
    const text = pack(games()), own = document.documentElement.dataset.own !== undefined, tell = t => { msg = t; const e = $('saved'); if (e) e.textContent = t; };
    if (!own) return navigator.clipboard.writeText(text).then(() => tell('Kopiert. Jetzt auf der Webseite einfügen.'), () => tell('Kopieren ging hier nicht.'));
    const name = `dart-sicherung-${new Date().toISOString().slice(0, 10)}.json`, file = new File([text], name, { type: 'application/json' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); tell('Sicherung weitergegeben.'); } catch (e) { if (e.name !== 'AbortError') tell('Teilen ging hier nicht.'); } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); tell('Datei gesichert.');
  },
  enlist() { enlist($('newp').value); redraw('newp'); },
  joinall: () => join(true), joinnew: () => join(false), nojoin() { invite = null; draw(); },
  enterlink() { if (invited($('glink').value)) { teamNote = ''; go('start'); } else { const e = $('teamsg'); e.textContent = 'Das ist kein Gruppenlink. Kopier ihn vollständig.'; } },
  shareall() { privat = []; mem.set('privat', privat); flush(); draw(); },
  leave() { if (sure !== 'leave') { sure = 'leave'; return draw(); } sure = null; team = table = cloud = null; status = 'local'; for (const k of ['gruppe', 'gruppenlink', 'privat']) try { localStorage.removeItem('dart.' + k); } catch { /* egal */ } privat = []; teamNote = 'Du hast die Gruppe verlassen.'; draw(); },
  async invitelink() {
    const url = location.origin + location.pathname + '#g=' + mem.get('gruppenlink', ''), tell = t => { teamNote = t; const e = $('teamsg'); if (e) e.textContent = t; };
    if (matchMedia('(pointer:coarse)').matches && navigator.share) { try { await navigator.share({ title: 'Dart-Zähler', text: 'Unsere Dart-Statistik', url }); } catch (e) { if (e.name !== 'AbortError') tell('Teilen ging hier nicht.'); } return; }
    navigator.clipboard.writeText(url).then(() => tell('Gruppenlink kopiert.'), () => tell('Kopieren ging hier nicht.'));
  },
  rename() {
    const n = clean($('newname').value), k = key(n), all = games().filter(g => g.cfg.players.some(p => key(p) === who)); if (!n) { msg = 'Bitte einen Namen eingeben.'; return redraw('newname'); }
    if (k !== who && all.some(g => g.cfg.players.some(p => key(p) === k))) { msg = `${n} hat schon gegen diesen Spieler gespielt. Zusammenlegen geht deshalb nicht.`; sure = null; return redraw('newname'); }
    if (k !== who && games().some(g => g.cfg.players.some(p => key(p) === k)) && sure !== 'merge') { sure = 'merge'; msg = `${n} gibt es schon. Noch einmal tippen legt beide zusammen.`; const v = n; redraw('newname'); $('newname').value = v; return; }
    const swap = c => ({ ...c, players: c.players.map(p => key(p) === who ? n : p) });
    for (const { id, ...g } of all) pend[id] = { ...g, cfg: swap(g.cfg) }; if (k !== who) for (const { id, ...g } of games().filter(g => g.cfg.players.some(p => key(p) === k && p !== n))) pend[id] = { ...g, cfg: { ...g.cfg, players: g.cfg.players.map(p => key(p) === k ? n : p) } };
    if (crew().some(p => key(p) === who)) { if (k !== who) enlist(who, false); enlist(n); }
    full = !mem.set('pend', pend); flush(); cfg = swap(cfg); if (game) game.cfg = swap(game.cfg); keep(); who = k; sure = null; msg = 'Geändert.'; draw();
  }, home: () => go('start'), menu: () => { sure = null; menu(); }, close: () => $('menu').close(), undo() { batch = 0; undo(); }, mic, say: said, copylog() { navigator.clipboard.writeText(logbook.join('\n')).then(() => { $('menu').querySelector('[data-do=copylog]').textContent = 'Kopiert'; }, () => {}); }, copy() { navigator.clipboard.writeText(OWN ? location.origin + location.pathname : 'https://claude.ai/artifact/5dyGk18sWZB9hcf4biuPLE').then(() => show('Link kopiert. In Safari einfügen.'), () => show(OWN ? location.host + location.pathname : 'claude.ai/artifact/5dyGk18sWZB9hcf4biuPLE')); },
  mode() { mode = mode === 'board' ? 'keys' : 'board'; mem.set('mode', mode); input(); paint(); },
  voice() { voice = !voice; mem.set('voice', voice); menu(); if (voice) speak('Ansage an', ['on']); else { caller?.stop(); globalThis.speechSynthesis?.cancel(); tts?.stop().catch(() => {}); } },
  quit() { if (sure !== 'quit') { sure = 'quit'; return menu(); } game = null; keep(); go('start'); },
  again() { const p = done.cfg.players; begin({ ...done.cfg, players: [...p.slice(1), p[0]] }); },
  unend() { store(done.id, null); game = { cfg: done.cfg, log: done.log.slice(0, -1), at: done.at }; spots = []; keep(); go('play'); }
};
addEventListener('click', e => {
  const b = e.target.closest('button,#board'); if (!b || b.disabled) return; const d = b.dataset;
  if (b.id === 'board') { const m = b.getScreenCTM(), x = (e.clientX - m.e) / m.a, y = (e.clientY - m.f) / m.d; if (Math.hypot(x, y) < 200) { const h = hit(x, y); add(h, [x, y]); } return; }
  if (d.off) { enlist(d.off, false); const y = scrollY; draw(); return scrollTo(0, y); }
  if (d.who) { who = d.who; open = null; msg = ''; return go('stats'); }
  if (d.do) return acts[d.do]();
  if (d.hit) return add(d.hit);
  if (d.num) { const h = mul + d.num; mul = 'S'; document.querySelectorAll('[data-mul]').forEach(k => k.setAttribute('aria-pressed', k.dataset.mul === 'S')); return add(h); }
  if (d.mul) { mul = mul === d.mul ? 'S' : d.mul; document.querySelectorAll('[data-mul]').forEach(k => k.setAttribute('aria-pressed', k.dataset.mul === mul)); return; }
  if (d.pick) { pick = pick === +d.pick ? null : +d.pick; return void paint(); }
  if (d.step) { const [k, v] = d.step.split(','); cfg[k] = Math.min(11, Math.max(1, cfg[k] + +v)); mem.set('cfg', cfg); return redraw(b.id); }
  if (d.add !== undefined) { let i = 1; while (cfg.players.includes('Spieler ' + i)) i++; cfg.players.push(d.add || 'Spieler ' + i); { const e = cfg.players.findIndex(p => /^Spieler \d+$/.test(p)); if (d.add && e >= 0) { cfg.players.splice(e, 1, cfg.players.pop()); } } mem.set('cfg', cfg); redraw(d.add ? 'add' : 'name-' + (cfg.players.length - 1)); return; }
  if (d.del) { cfg.players.splice(+d.del, 1); mem.set('cfg', cfg); return redraw('add'); }
  if (d.up) { const i = +d.up; cfg.players.splice(i - 1, 0, cfg.players.splice(i, 1)[0]); mem.set('cfg', cfg); return redraw(i > 1 ? 'up-' + (i - 1) : 'name-0'); }
  if (d.open) { open = open === d.open ? null : d.open; sure = null; const y = scrollY; draw(); scrollTo(0, y); return; }
  if (d.kill) { const y = scrollY; if (sure === d.kill) { store(d.kill, null); sure = open = null; } else sure = d.kill; draw(); scrollTo(0, y); }
});
addEventListener('keydown', e => { if (view !== 'play' || $('menu').open || e.ctrlKey || e.metaKey || e.target.id === 'say') return; if (e.key === 'Backspace') { e.preventDefault(); undo(); } });
const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => ({ cfg, game, spots, view, done, mode }));
const boot = d => { if (d?.cfg) { ({ cfg, game, view, mode } = d); spots = d.spots || []; done = d.done || null; } 
  // Nach der Mikrofon-Erlaubnis lädt Claude die Seite neu: zurück ins Spiel
  const ask = mem.get('micask', false); if (game && ask && Date.now() - ask < 120000) { view = 'play'; note = 'Mikrofon erlaubt? Dann tipp jetzt noch einmal auf „Sprechen“.'; } mem.set('micask', false);
  if (view === 'play' && !game || view === 'end' && !done) view = 'start'; draw(); };
hot?.ready ? hot.ready(boot) : boot(hot?.data);
