// Eigenes Ohr: Das Mikrofon bleibt offen, die Erkennung (Vosk) läuft auf dem Gerät. Kein Ton verlässt das Handy.
import { createVoskClient } from './vendor/vosk.wasm.js';
import { words, understand } from './voice.js';

const url = p => new URL(p, import.meta.url).href, MODEL = url('model/de.tar.gz');
const ZEHN = { drei: 'dreizehn', vier: 'vierzehn', fünf: 'fünfzehn', sechs: 'sechzehn', sieben: 'siebzehn', acht: 'achtzehn', neun: 'neunzehn' };
const MUL = /^(triple|trippel|tripel|doppel|double)$/, EYE = /^(ei|eye|zwei|zeit|hai|sei|seite|bei|frei|drei|eis)$/;

const SOFT = new Set('äh hm ah oh ach und dann also ja das war ist die der eine so okay hey moment ich glaube na hier jetzt'.split(' '));
const dart = w => { const u = understand(words(w)); return u.open || u.ok && (u.darts.length > 0 || u.undo || u.fill || u.ask || u.again); };

/** Erkennung -> Wortliste für understand() */
export function tidy(result) {
  const r = (result || []).map(w => ({ ...w })), out = [];
  for (let i = 0; i < r.length; i++) {
    const w = r[i], next = r[i + 1], prev = out[out.length - 1];
    if (next?.word === 'zehn' && ZEHN[w.word] && next.start - w.end < .08) { out.push(ZEHN[w.word]); i++; continue; }   // „fünf zehn“ in einem Atemzug
    if (w.word === 'bull' && next && EYE.test(next.word) && next.start - w.end < .15) { out.push('bull'); i++; continue; }
    if (w.conf < .45 && !MUL.test(w.word) && !MUL.test(prev || '')) { out.push('unklar'); continue; }
    out.push(w.word === '[unk]' ? 'unklar' : w.word);
  }
  const chat = out.some(w => !SOFT.has(w) && !dart(w));
  // Mitten im Gerede zählt nur Eindeutiges wie „Triple 20“. „Noch zwei Bier“ trägt nichts ein.
  return words((chat ? out.map((w, i) => dart(w) && !MUL.test(w) && !MUL.test(out[i - 1] || '') ? 'unklar' : w) : out).join(' '));
}

async function fetchModel(progress) {
  if (!globalThis.caches) return; const c = await caches.open('dart-modell'); if (await c.match(MODEL)) return;
  const res = await fetch(MODEL); if (!res.ok) throw Error('Modell'); const size = +res.headers.get('content-length') || 45e6; let n = 0; const parts = [], rd = res.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; progress(Math.min(99, Math.round(n / size * 100))); }
  await c.put(MODEL, new Response(new Blob(parts), { headers: { 'content-type': 'application/gzip' } }));
}

/** on: { state(name, percent), text(list), partial(text), level(0..1) }. state: laden, startet, hört, stockt, aus, verboten, fehler */
export function createEar(on) {
  let want = false, state = 'aus', ctx = null, media = null, node = null, src = null, rec = null, model = null, muted = false, last = 0, tried = 0, sent = 0, back = 0, dog = 0, lock = null, building = null, again = 0;
  const set = (s, p) => { state = s; on.state(s, p); };
  const load = () => model ||= (async () => {
    await fetchModel(p => want && set('laden', p)); if (want) set('startet');
    const [m, g] = await Promise.all([createVoskClient({ modelUrl: MODEL, workerUrl: url('vendor/vosk.worker.js'), wasmUrl: url('vendor/vosk.wasm'), logLevel: -2 }), fetch(url('model/grammar.json')).then(r => r.text())]);
    return { m, g };
  })().catch(e => { model = null; throw e; });
  const screen = async () => { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* Bildschirm darf ausgehen */ } };

  async function openMic() {
    media?.getTracks().forEach(t => t.stop());
    media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!want) return drop(); media.getTracks()[0].onended = () => { last = Math.min(last, Date.now() - 2500); };
    if (!ctx || ctx.state === 'closed') { ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)(); node = null; }
    if (!node) {
      await ctx.audioWorklet.addModule(url('pcm.js')); node = new AudioWorkletNode(ctx, 'pcm', { numberOfOutputs: 1 });
      const mute = ctx.createGain(); mute.gain.value = 0; node.connect(mute).connect(ctx.destination);
      node.port.onmessage = e => chunk(e.data);
    }
    src?.disconnect(); src = ctx.createMediaStreamSource(media); src.connect(node); ctx.resume().catch(() => {});
  }
  function chunk(b) {
    if (!want) return; let s = 0; for (let i = 0; i < b.length; i += 8) s += b[i] * b[i];
    // Ein totes Mikrofon liefert reine Nullen, ein offenes immer ein wenig Rauschen
    if (s > 0) { last = Date.now(); tried = 0; } on.level(muted ? 0 : Math.min(1, Math.sqrt(s / (b.length / 8)) * 9));
    if (!rec) return; if (state === 'stockt' && s > 0) set('hört');
    if (sent - back > 40) return;   // Gerät kommt nicht nach: lieber Ton auslassen als immer später antworten
    sent++; rec.acceptWaveformFloat(muted ? new Float32Array(b.length) : b, ctx.sampleRate);
  }
  function drop() { media?.getTracks().forEach(t => t.stop()); media = null; src?.disconnect(); src = null; }
  async function ready() {
    const { m, g } = await load(); if (!want || rec) return; sent = back = 0;
    const r = new m.KaldiRecognizer(ctx.sampleRate, g); r.setWords(true);
    r.on('partialresult', e => { back++; if (e.result?.partial && !muted) on.partial(e.result.partial.replaceAll('[unk]', '…')); });
    r.on('result', e => { back++; const w = tidy(e.result?.result); if (w.length && want) on.text(w); });
    r.on('error', () => { back++; }); rec = r;
  }
  // Wächter: Kommt zwei Sekunden kein Ton an, ist das Mikrofon weg. Dann neu öffnen, ohne dass jemand tippen muss.
  async function watch() {
    if (!want || building || document.hidden || !rec) return; const gap = Date.now() - last; if (gap < 2000) return;
    if (state !== 'stockt') set('stockt'); if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (gap > 2500 && Date.now() - again > 3000) { again = Date.now(); tried++; if (tried > 1) { ctx.close().catch(() => {}); ctx = null; } building = openMic().catch(() => {}).finally(() => { building = null; }); }
  }
  document.addEventListener('visibilitychange', () => { if (want && !document.hidden) { screen(); setTimeout(watch, 300); } });
  return {
    get on() { return want; }, get state() { return state; },
    async start() {   // direkt aus dem Tipp aufrufen
      want = true; tried = 0; set('startet');
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { /* nur Safari */ }
      ctx ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); ctx.resume().catch(() => {}); screen();
      try { await openMic(); } catch (e) { want = false; drop(); return set(e.name === 'NotAllowedError' ? 'verboten' : 'fehler', e.name === 'NotFoundError' ? 'Kein Mikrofon gefunden' : 'Mikrofon ließ sich nicht öffnen'); }
      try { await ready(); } catch { want = false; drop(); return set('fehler', 'Spracherkennung ließ sich nicht laden. Prüf das Internet und tipp noch einmal'); }
      if (want) { last = Date.now(); set('hört'); clearInterval(dog); dog = setInterval(watch, 500); }
    },
    stop() { want = false; clearInterval(dog); drop(); rec?.remove(); rec = null; ctx?.suspend().catch(() => {}); lock?.release?.().catch(() => {}); lock = null; on.level(0); set('aus'); },
    mute(m) { muted = m; }
  };
}
