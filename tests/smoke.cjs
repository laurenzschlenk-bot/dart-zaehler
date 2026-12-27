// Kurzer Rauchtest im Handyformat: node tests/smoke.cjs (braucht playwright mit Chromium)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const origin = `http://127.0.0.1:${server.address().port}`, errors = [], missing = [];
  let browser;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'de-DE', serviceWorkers: 'block' });
    await context.route(u => u.origin !== origin && /^(https?|wss?):$/.test(u.protocol), r => r.abort());
    const page = await context.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.stack || String(e)));
    page.on('response', r => { if (r.status() >= 400) missing.push(r.url()); });
    const fits = async where => { const [w, max] = await page.evaluate(() => [Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), document.documentElement.clientWidth]); assert.ok(w <= max, `${where}: ${w}px breit, Platz für ${max}px`); };
    const left = async want => assert.equal(await page.locator('#ps .p .num').first().textContent(), want);

    await page.goto(origin + '/', { waitUntil: 'load' });
    await page.getByRole('button', { name: 'Spiel starten' }).waitFor(); await page.evaluate(() => document.fonts.ready); await fits('Start');
    await page.getByRole('button', { name: 'Spiel starten' }).click(); await page.locator('#board').waitFor(); await fits('Scheibe');
    await page.locator('#mode').click(); await fits('Tasten');
    for (let i = 0; i < 3; i++) { await page.locator('#mul-T').click(); await page.locator('[data-num="20"]').click(); }
    await left('321'); await page.locator('#undo').click(); await left('381');
    await page.getByRole('button', { name: 'Menü' }).click(); await page.locator('#menu [data-do=home]').click();
    await page.getByRole('button', { name: 'Statistik und letzte Spiele' }).click(); await page.getByRole('heading', { name: 'Statistik', exact: true }).waitFor(); await fits('Statistik');
    await page.waitForTimeout(1200);   // Der Caller lädt etwas verzögert
    // Ohne ohr.js nie die Erkennung des Browsers nehmen: die kann Ton an einen Server schicken
    const mute = await context.newPage(); mute.setDefaultTimeout(8000);
    await mute.addInitScript(() => { globalThis.srStarts = 0; class SR { start() { globalThis.srStarts++; } abort() {} } globalThis.SpeechRecognition = globalThis.webkitSpeechRecognition = SR; });
    let free; const held = new Promise(ok => { free = ok; });
    await mute.route('**/ohr.js', async r => { await held; await r.abort(); });
    await mute.goto(origin + '/', { waitUntil: 'commit' }); await mute.getByRole('button', { name: 'Spiel starten' }).click();
    await mute.locator('#mic').click(); await mute.getByText('wird noch geladen').waitFor();
    free(); await mute.getByText('läuft in diesem Browser nicht').waitFor();
    await mute.locator('#mic').click(); await mute.locator('#say').waitFor();
    assert.equal(await mute.evaluate(() => globalThis.srStarts), 0, 'Browser-Erkennung wurde gestartet');
    assert.deepEqual(errors, [], 'Fehler auf der Seite'); assert.deepEqual(missing, [], 'Dateien fehlen');
    console.log('Rauchtest bestanden');
  } finally { await browser?.close(); server.close(); server.closeAllConnections(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
