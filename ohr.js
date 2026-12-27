// Eigenes Ohr: Das Mikrofon bleibt offen, die Erkennung (Vosk) läuft auf dem Gerät. Kein Ton verlässt das Handy.
import { VoskClient } from './vendor/vosk.wasm.js';
import { Meter, Gate, tidy } from './filter.js';

const url = p => new URL(p, import.meta.url).href, MODEL = url('model/de.tar.gz');
async function fetchModel(progress) {
  // Lässt sich nichts speichern, lädt die Erkennung das Modell selbst
  const c = await globalThis.caches?.open('dart-modell').catch(() => null); if (!c || await c.match(MODEL)) return;
  const res = await fetch(MODEL); if (!res.ok) throw Error('Modell'); const size = +res.headers.get('content-length') || 45e6; let n = 0; const parts = [], rd = res.body.getReader();
  for (;;) { const { done, value } = await within(rd.read(), 25000, 'Netz'); if (done) break; parts.push(value); n += value.length; progress(Math.min(99, Math.round(n / size * 100))); }
  await c.put(MODEL, new Response(new Blob(parts), { headers: { 'content-type': 'application/gzip' } })).catch(() => {});
}
const within = (p, ms, why) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Error(why)), ms); })]).finally(() => clearTimeout(t)); };
/** Startet die Erkennung. Meldet sich der Prozess nicht oder mit einem Fehler, gilt sie als gescheitert statt ewig zu laden. */
function client() {
  const c = new VoskClient({ modelUrl: MODEL, workerUrl: url('vendor/vosk.worker.js'), wasmUrl: url('vendor/vosk.wasm'), logLevel: -2 });
  return within(new Promise((ok, no) => {
    c.on('load', m => m.result ? ok(c) : no(Error('Modell'))); c.on('error', m => no(Error(m.error || 'Modell'))); c.worker.addEventListener('error', () => no(Error('Prozess')));
  }), 30000, 'Zeit').catch(e => { c.worker.terminate(); throw e; });
}
/** Gespeichertes Modell verwerfen, es kann beschädigt sein */
const forget = () => Promise.all([globalThis.caches?.delete('dart-modell').catch(() => {}), new Promise(ok => { try { const q = indexedDB.deleteDatabase('/vosk'); q.onsuccess = q.onerror = q.onblocked = ok; } catch { ok(); } })]);

/** on: { state(name, percent), text(list), partial(text), level(0..1) }. state: laden, startet, wartet, hört, stockt, aus, verboten, fehler */
export function createEar(on) {
  let rate = 48000, want = false, state = 'aus', ctx = null, media = null, node = null, src = null, rec = null, model = null, muted = false, last = 0, tried = 0, sent = 0, meter = null, gate = null, back = 0, dog = 0, lock = null, building = null, again = 0, turn = 0, alive = 0, run = 0, plain = false, step = '';
  const set = (s, p) => { state = s; on.state(s, p); };
  const load = () => model ||= (async () => {
    await fetchModel(p => want && set('laden', p)); if (want) set('startet');
    const g = await fetch(url('model/grammar.json')).then(r => r.text()); let m;
    try { m = await client(); } catch { await forget(); await fetchModel(p => want && set('laden', p)); if (want) set('startet'); m = await client(); }
    return { m, g };
  })().catch(e => { model = null; throw e; });
  const screen = async () => { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* Bildschirm darf ausgehen */ } };

  // Safari lässt die Anfrage manchmal unbeantwortet. Ist das Mikrofon schon erlaubt, noch einmal fragen, sonst um Erlaubnis bitten.
  function askMic(mine) {
    const ask = () => navigator.mediaDevices.getUserMedia({ audio: plain || { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    return new Promise((ok, no) => {
      let open = true; const done = f => v => { if (open) { open = false; clearTimeout(t); f(v); } else v?.getTracks?.().forEach(x => x.stop()); };
      ask().then(done(ok), done(no));
      const t = setTimeout(async () => {
        const p = await navigator.permissions?.query({ name: 'microphone' }).catch(() => null); if (!open || mine !== turn) return;
        if (p?.state === 'granted') ask().then(done(ok), done(no)); else if (want && state === 'startet') set('wartet');
      }, 5000);
    });
  }
  async function openMic() {
    media?.getTracks().forEach(t => t.stop()); const mine = ++turn; step = 'Mikrofon'; const m = await askMic(mine);
    if (!want || mine !== turn) { m.getTracks().forEach(t => t.stop()); return; } media = m; media.getTracks()[0].onended = () => { last = Math.min(last, Date.now() - 2500); };
    step = 'Ton'; if (!ctx || ctx.state === 'closed') { ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)(); node = null; }
    if (!node) {
      const c = ctx; let n;
      try { await within(c.audioWorklet.addModule(url('pcm.js')), 6000, 'Worklet'); n = new AudioWorkletNode(c, 'pcm', { numberOfOutputs: 1 }); n.port.onmessage = e => chunk(e.data); }
      catch { n = c.createScriptProcessor(4096, 1, 1); n.onaudioprocess = e => chunk(e.inputBuffer.getChannelData(0).slice()); }   // älterer Weg, falls der neue nicht geht
      if (c !== ctx) return; node = n; const mute = ctx.createGain(); mute.gain.value = 0; node.connect(mute).connect(ctx.destination);
    }
    if (mine !== turn) return;
    src?.disconnect(); src = ctx.createMediaStreamSource(media); src.connect(node); ctx.resume().catch(() => {});
    if (rec && ctx.sampleRate !== rate) { rec.remove(); rec = null; await ready(); }   // z. B. Bluetooth-Kopfhörer
  }
  function discard() { try { ctx?.close().catch(() => {}); } catch { /* schon zu */ } ctx = node = src = null; }
  function chunk(b) {
    if (!want) return; let s = 0; for (let i = 0; i < b.length; i += 8) s += b[i] * b[i];
    // Ein totes Mikrofon liefert reine Nullen, ein offenes immer ein wenig Rauschen
    if (s > 0) { last = Date.now(); tried = 0; } on.level(muted ? 0 : Math.min(1, Math.sqrt(s / (b.length / 8)) * 9));
    if (!rec) return; if (state === 'stockt' && s > 0) set('hört');
    if (sent - back > 40) { if (Date.now() - alive > 8000) revive(); return; }   // Gerät kommt nicht nach: lieber Ton auslassen als immer später antworten
    const [clean, raw] = gate.process(muted ? new Float32Array(b.length) : b, meter.voice); if (!clean.length) return;
    meter.push(raw); meter.busy = gate.busy; sent++; rec.acceptWaveformFloat(clean, rate);
  }
  function drop() { media?.getTracks().forEach(t => t.stop()); media = null; src?.disconnect(); src = null; }
  async function ready() {
    const { m, g } = await load(); if (!want || rec) return; sent = back = 0; alive = Date.now(); rate = ctx.sampleRate; meter = new Meter(rate); gate = new Gate(rate);
    const r = new m.KaldiRecognizer(ctx.sampleRate, g); r.setWords(true);
    r.on('partialresult', e => { back++; alive = Date.now(); if (e.result?.partial && !muted) on.partial(e.result.partial.replaceAll('[unk]', '…')); });
    r.on('result', e => { back++; alive = Date.now(); const w = tidy(e.result?.result, meter); if (w.length && want) on.text(w); });
    r.on('error', () => { back++; alive = Date.now(); }); rec = r;
  }
  // Das Handy kann die Erkennung bei Speichermangel beenden. Dann antwortet sie nicht mehr und wird neu gestartet.
  function revive() {
    const old = model; rec = null; model = null; set('stockt'); old?.then(x => x.m.worker.terminate(), () => {});
    ready().then(() => { if (want) { last = Date.now(); set('hört'); } }, e => { if (want) broken(e); });
  }
  const broken = e => { want = false; drop(); discard(); set('fehler', `Spracherkennung ließ sich nicht laden (${String(e?.message || e).slice(0, 40)}). Prüf das Internet und tipp noch einmal`); };
  // Wächter: Kommt zwei Sekunden kein Ton an, ist das Mikrofon weg. Dann neu öffnen, ohne dass jemand tippen muss.
  async function watch() {
    if (!want || building || document.hidden || !rec) return; const gap = Date.now() - last; if (gap < 2000) return;
    if (state !== 'stockt') set('stockt'); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    if (gap > 2500 && Date.now() - again > 3000) { again = Date.now(); tried++; if (tried > 1) discard(); building = within(openMic(), 12000, 'Mikrofon').catch(() => {}).finally(() => { building = null; }); }
  }
  // Safari weckt den Ton manchmal nur nach einer Berührung
  document.addEventListener('pointerdown', () => { if (want && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });
  document.addEventListener('visibilitychange', () => { if (want && !document.hidden) { screen(); setTimeout(watch, 300); } });
  return {
    get on() { return want; }, get state() { return state; },
    async start() {   // direkt aus dem Tipp aufrufen
      const me = ++run, old = () => !want || me !== run; want = true; tried = 0; set('startet');
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { /* nur Safari */ }
      ctx ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); ctx.resume().catch(() => {}); screen();
      if (!navigator.mediaDevices?.getUserMedia) { want = false; return set('fehler', 'Dieser Browser gibt das Mikrofon nicht frei. Öffne die Seite direkt in Safari oder Chrome, nicht in einer anderen App'); }
      // Ablehnung heißt oft nur, dass etwas anderes den Ton noch festhält: alles loslassen und einfacher fragen
      for (let n = 0; ; n++) {
        try { await openMic(); if (old()) return; break; } catch (e) {
          if (old()) return; const no = e.name === 'NotAllowedError', none = e.name === 'NotFoundError';
          if (n < 3 && !no) {
            drop(); discard(); on.free?.(); plain = n > 0;
            try { if (navigator.audioSession) navigator.audioSession.type = n === 1 ? 'auto' : 'play-and-record'; } catch { /* nur Safari */ }
            await new Promise(ok => setTimeout(ok, [150, 500, 1200][n])); if (old()) return; continue;
          }
          want = false; drop(); discard(); if (no) return set('verboten');
          return set('fehler', none ? 'Kein Mikrofon gefunden' : `Mikrofon lässt sich nicht öffnen. Schließ andere Apps und Tabs, die es benutzen (Anruf, Sprachnachricht, zweiter Dart-Tab), und tipp noch einmal. Grund: ${step}, ${e.name}, ${String(e.message).slice(0, 80)}`);
        }
      }
      try { await ready(); } catch (e) { return old() ? undefined : broken(e); }
      if (!old() && media && rec) { last = Date.now(); set('hört'); clearInterval(dog); dog = setInterval(watch, 500); }
    },
    stop() { want = false; run++; turn++; clearInterval(dog); drop(); rec?.remove(); rec = null; ctx?.suspend().catch(() => {}); lock?.release?.().catch(() => {}); lock = null; on.level(0); set('aus'); },
    mute(m) { muted = m; }
  };
}
