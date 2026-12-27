// Aus dem, was die Erkennung liefert, wird eine saubere Wortliste. Hintergrund fliegt vorher raus.
import { words, understand } from './voice.js';

const ZEHN = { drei: 'dreizehn', vier: 'vierzehn', fünf: 'fünfzehn', sechs: 'sechzehn', sieben: 'siebzehn', acht: 'achtzehn', neun: 'neunzehn' };
const MUL = /^(triple|trippel|tripel|doppel|double)$/, EYE = /^(ei|eye|zwei|zeit|hai|sei|seite|bei|frei|eis|auge)$/;
const SOFT = new Set('äh hm ah oh ach und dann also ja das war ist die der eine so okay hey moment ich glaube na hier jetzt'.split(' '));
const dart = w => { const u = understand(words(w)); return u.open || u.ok && (u.darts.length > 0 || u.undo || u.fill || u.ask || u.again); };

const STEP = .02, dB = x => 20 * Math.log10(x + 1e-6), at = (a, q) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : -120;
/** Pegelschreiber: kennt zu jedem Zeitpunkt der Aufnahme die Lautstärke und lernt, wie laut die Spieler sprechen */
export class Meter {
  constructor(rate) { this.size = Math.round(rate * STEP); this.step = this.size / rate; this.v = []; this.first = 0; this.sum = 0; this.n = 0; this.loud = []; this.out = 0; this.busy = false; }
  push(b) {
    for (let i = 0; i < b.length; i++) { this.sum += b[i] * b[i]; if (++this.n === this.size) { this.v.push(dB(Math.sqrt(this.sum / this.n))); this.sum = this.n = 0; } }
    if (this.v.length > 4000) { this.v.splice(0, 1500); this.first += 1500; }
  }
  part(a, b) { return this.v.slice(Math.max(0, Math.floor(a / this.step) - this.first), Math.max(0, Math.ceil(b / this.step) - this.first)); }
  word(w) { return at(this.part(w.start, w.end), .8); }
  floor(t) { return at(this.part(t - 6, t), .3); }
  get voice() { return this.loud.length < 3 ? null : at(this.loud, .25); }
  learn(l) { this.loud.push(l); if (this.loud.length > 12) this.loud.shift(); this.out = 0; }
}

/** Lautstärke-Tor: Was deutlich leiser ist als die Spieler, wird vor der Erkennung stumm. So endet ein Satz auch dann, wenn nebenbei geredet wird.
    Arbeitet mit kurzem Vorlauf, damit kein Wortanfang fehlt. process() gibt gleich lange Stücke zurück, um `delay` verzögert. */
export class Gate {
  constructor(rate, min = 3, over = 4, need = 6, win = 600, q = .6) { this.f = Math.round(rate * .01); this.ahead = 16; this.hold = 28; this.min = min; this.over = over; this.need = need; this.win = win; this.q0 = q; this.limit = -200; this.q = []; this.rest = new Float32Array(0); this.open = 0; this.g = 1; this.out = []; this.raw = []; this.past = []; this.busy = false; this.c = 0; }
  process(b, voice) {
    const a = new Float32Array(this.rest.length + b.length); a.set(this.rest); a.set(b, this.rest.length); let i = 0;
    for (; i + this.f <= a.length; i += this.f) { const x = a.slice(i, i + this.f); let s = 0; for (const y of x) s += y * y; this.q.push([x, dB(Math.sqrt(s / this.f))]); if (this.q.length > this.ahead) this.frame(voice); }
    this.rest = a.slice(i); return [join(this.out.splice(0)), join(this.raw.splice(0))];
  }
  frame(voice) {
    // laut heißt: mehrere Rahmen in Folge, ein einzelner Knall öffnet nicht
    // Nur in lauter Umgebung dicht machen. Im stillen Raum bleibt es offen, damit auch leisere Mitspieler gehört werden.
    this.past.push(this.q[0][1]); if (this.past.length > this.win) this.past.shift();
    if (++this.c % 20 === 0) {
      this.busy = voice !== null && this.past.length > 150 && at(this.past, this.q0) > voice - 24;
      // Schwelle knapp über dem Gerede, aber nie so hoch, dass die Spieler selbst wegfallen
      this.limit = this.busy ? Math.max(voice - 6, Math.min(voice - this.min, at(this.past, .8) + this.over)) : -200;
    }
    let loud = 0; for (const [, l] of this.q) if (l > this.limit) loud++;
    if (loud >= this.need) this.open = this.hold; else if (this.open) this.open--;
    const [x] = this.q.shift(), to = this.open ? 1 : .02, y = new Float32Array(x.length), k = (to - this.g) / x.length;
    for (let i = 0; i < x.length; i++) y[i] = x[i] * (this.g + k * i); this.g = to; this.out.push(y); this.raw.push(x);
  }
}
const join = l => { const r = new Float32Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; };

/** Gehört das Wort zu jemandem am Gerät? */
function near(w, m) {
  if (!m) return true; const l = w.level, v = m.voice; if (l < -119) return true;
  if (l < m.floor(w.start) + 5) return false;             // hebt sich nicht vom Raum ab
  return v === null || l > v - (m.busy ? 6 : 11);                        // viel leiser als die Spieler: jemand weiter weg, Fernseher
}

/** Erkennung -> Wortliste für understand(). meter ist freiwillig. */
export function tidy(result, meter) {
  // Nach jeder Sprechpause neu urteilen: Gerede davor oder danach soll einen klaren Dart nicht mitreißen
  const parts = []; let last = -9;
  for (const w of result || []) { if (w.start - last > .6) parts.push([]); parts.at(-1).push({ ...w }); last = w.end; }
  const all = parts.map(p => phrase(p, meter)).filter(p => p.list.length), good = all.filter(p => { const u = understand(p.list); return u.ok && (u.open || u.darts.length || u.undo || u.fill || u.ask || u.again); });
  const used = all.flatMap(p => p.used), list = (good.length ? good : all).flatMap(p => p.list);
  if (meter) {
    if (used.length && good.length) { const u = understand(list); if (u.darts.length || u.undo) meter.learn(at(used.map(w => w.level), .5)); }
    // Dreimal nacheinander nur wegen der Lautstärke verworfen: Da spricht wohl jemand Neues oder das Gerät liegt weiter weg. Neu lernen.
    if (meter.far) { meter.far = false; if (!used.length && !meter.busy && ++meter.out >= 3) { meter.loud = []; meter.out = 0; } }
  }
  return list;
}
// Was zusammen ein Wort ist, wird vor dem Messen verbunden: „fünf zehn“ in einem Atemzug, „bull sei“
function join2(r) {
  const o = []; for (let i = 0; i < r.length; i++) {
    const w = r[i], n = r[i + 1], gap = n ? n.start - w.end : 9, word = n?.word === 'zehn' && ZEHN[w.word] && gap < .08 ? ZEHN[w.word] : w.word === 'bull' && n && EYE.test(n.word) && gap < .15 ? 'bullseye' : '';
    if (word) { o.push({ word, start: w.start, end: n.end, conf: Math.max(w.conf, n.conf) }); i++; } else o.push(w);
  } return o;
}
function phrase(r, meter) {
  r = join2(r); if (meter) for (const w of r) w.level = meter.word(w);
  // „Triple“ und seine Zahl zählen gemeinsam: das lautere der beiden gilt
  r.forEach((w, i) => { const n = r[i + 1]; if (meter && MUL.test(w.word) && n && n.start - w.end < .3 && dart(n.word)) w.level = n.level = Math.max(w.level, n.level); });
  const out = [], used = [];
  for (let i = 0; i < r.length; i++) {
    const w = r[i], prev = out[out.length - 1], len = w.end - w.start, mul = MUL.test(w.word), after = MUL.test(prev || ''), aim = mul || dart(w.word);
    if (w.word === '[unk]' && len < .12) continue;
    if (!aim && meter?.busy && meter.voice !== null && w.level < meter.voice - 4) continue;   // leises Wort von nebenan
    if (aim && (!near(w, meter) || len < .11)) { if (meter) meter.far = true; if (!meter?.busy) out.push('unklar'); continue; }
    // Einzelne Zahlen müssen sicher erkannt sein, „Triple 20“ trägt sich gegenseitig
    if (!mul && !after && w.conf < (aim ? .6 : .45) || after && w.conf < .3) { out.push('unklar'); continue; }
    out.push(w.word === '[unk]' ? 'unklar' : w.word); if (aim) used.push(w);
  }
  // Mitten im Gerede zählt nur Eindeutiges wie „Triple 20“. „Noch zwei Bier“ trägt nichts ein.
  const chat = out.some(w => !SOFT.has(w) && !dart(w));
  return { used, list: words((chat ? out.map((w, i) => dart(w) && !MUL.test(w) && !MUL.test(out[i - 1] || '') ? 'unklar' : w) : out).join(' ')) };
}
