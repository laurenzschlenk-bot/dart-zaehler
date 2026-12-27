// Der Caller: vorab aufgenommene Ansagen aus einer Datei. Läuft ohne Netz und ohne die Stimme des Handys.
export function createCaller(base) {
  let ctx = null, idx = null, data = null, live = [], run = 0; const clips = new Map();
  const load = async () => {
    const get = async f => { const r = await fetch(new URL(f, base)); if (!r.ok) throw Error(f); return r; };
    const [i, d] = await Promise.all([get('caller.json').then(r => r.json()), get('caller.bin').then(r => r.arrayBuffer())]); data = d; idx = i;
  };
  const again = n => load().catch(() => { if (n) setTimeout(again, 5000, n - 1); }); setTimeout(again, 600, 5);
  const clip = k => { if (!clips.has(k)) { const [a, n] = idx[k]; const p = ctx.decodeAudioData(data.slice(a, a + n)); p.catch(() => clips.delete(k)); clips.set(k, p); } return clips.get(k); };
  const stop = () => { run++; for (const s of live) try { s.onended = null; s.stop(); } catch { /* schon vorbei */ } live = []; };
  return {
    get ready() { return !!idx; }, stop,
    /** Aus einem Tipp heraus aufrufen, sonst bleibt Safari stumm */
    unlock() { try { ctx ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch { /* dann spricht das Handy */ } },
    /** Ton-Gerät abgeben, damit das Mikrofon aufgehen kann */
    free() { stop(); clips.clear(); try { ctx?.close().catch(() => {}); } catch { /* schon zu */ } ctx = null; },
    has: keys => !!(idx && keys?.length && keys.every(k => idx[k])),
    /** -> Dauer in Sekunden, sobald es läuft. Wirft, wenn kein Ton möglich ist. */
    async play(keys) {
      stop(); this.unlock(); const me = run;
      if (ctx.state !== 'running') { await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 400))]); if (ctx.state !== 'running') throw Error('stumm'); }
      const bufs = await Promise.all(keys.map(clip)); if (me !== run) return 0;
      const t0 = ctx.currentTime + .03; let at = t0;
      bufs.forEach((b, i) => { const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(at); live.push(s); at += b.duration + (/^[hy]r?\d*$/.test(keys[i]) ? 0 : .08); });
      return at - ctx.currentTime;
    }
  };
}
