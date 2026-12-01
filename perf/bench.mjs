// Load-time benchmark for the PWA on a slow phone network. No Supabase credentials needed: the app's own fake data layer (core/fake)
// answers behind a local HTTPS mock that stands in for the real Supabase host, and Chrome throttles the network (CDP).
//   node perf/bench.mjs <appDir> [--runs 3] [--roles guardian,student,teacher,admin] [--latency 400] [--kbps 1500] [--json out.json]
// Needs: playwright (require), openssl (a throwaway self-signed cert is made in the temp dir). Nothing here touches the live database.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Chrome must reach the local mock, not a corporate/sandbox proxy
for (const k of Object.keys(process.env)) if (/^(https?|all)_proxy$/i.test(k)) delete process.env[k];
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const appDir = path.resolve(args.find(a => !a.startsWith('--')) || '.');
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const RUNS = Number(opt('runs', 3)), LAT = Number(opt('latency', 400)), KBPS = Number(opt('kbps', 1500));
const ROLES = opt('roles', 'guardian,student,teacher,admin').split(',');
const HOST = 'uwbyxwxfhrffrrqvheft.supabase.co';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain' };
function staticServer(root) {
  return new Promise(res => {
    const s = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end('nf'); }
      const noCache = /\/(sw\.js|index\.html|manifest\.webmanifest)$/.test(p);   // like _headers
      rsp.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': noCache ? 'no-cache' : 'max-age=0, must-revalidate' });
      rsp.end(fs.readFileSync(f));
    }).listen(0, '127.0.0.1', () => res(s));
  });
}
async function mockSupabase(root, log) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'de-cert-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', tmp + '/k.pem', '-out', tmp + '/c.pem', '-days', '2', '-subj', '/CN=' + HOST, '-addext', 'subjectAltName=DNS:' + HOST], { stdio: 'ignore' });
  const { createFake } = await import(pathToFileURL(path.join(root, 'core/fake/server.js')).href);
  const fake = createFake(new URLSearchParams(''));
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Max-Age': '600' };
  const srv = https.createServer({ key: fs.readFileSync(tmp + '/k.pem'), cert: fs.readFileSync(tmp + '/c.pem') }, (req, rsp) => {
    if (req.method === 'OPTIONS') { rsp.writeHead(204, cors); return rsp.end(); }
    let raw = ''; req.on('data', c => raw += c); req.on('end', async () => {
      let body; try { body = raw ? JSON.parse(raw) : undefined; } catch { body = undefined; }
      const headers = {}; for (const [k, v] of Object.entries(req.headers)) headers[k.replace(/(^|-)./g, m => m.toUpperCase())] = v;
      log.push({ t: Date.now(), method: req.method, path: req.url }); if (process.env.DEBUG) console.error('  [mock]', req.method, req.url.slice(0, 70), (req.headers.authorization || '-').slice(0, 30));
      const r = await fake.transport(req.method, req.url, { headers, body });
      rsp.writeHead(r.status || 500, { ...cors, 'Content-Type': 'application/json' });
      rsp.end(r.data == null ? '' : JSON.stringify(r.data));
    });
  }).listen(0, '127.0.0.1');
  await new Promise(r => srv.on('listening', r));
  return { srv, port: srv.address().port, fake };
}

// "Real content" per role = the first moment the screen shows the person's own data (not the skeleton / loading text).
// (the page's CSP forbids eval, so the checks are real functions, injected by Playwright)
const checks = {
  guardian: () => { const b = document.getElementById('tg-child'), c = document.getElementById('tg-cards'); return !!b && !b.disabled && b.textContent.trim() !== 'লোড হচ্ছে…' && !!c && c.children.length > 0 && !c.querySelector('.de-skeleton'); },
  student: () => { const c = document.getElementById('st-cards'); return !!c && c.children.length > 0 && !c.querySelector('.de-skeleton, .de-states'); },
  teacher: () => { const c = document.querySelector('.staff-cards .datapage'); return !!c && c.children.length > 0 && !c.querySelector('.de-skeleton, .de-states'); },
  admin: () => !!document.querySelector('.staff-cards .todo-row'),
};
const ACC = { guardian: 'u-guardian', student: 'u-student', teacher: 'u-teacher', admin: 'u-admin' };
const median = a => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

async function visit(browser, base, role, { throttle, cold, ctxHolder }) {
  let ctx = ctxHolder.ctx;
  if (!ctx) {
    ctx = ctxHolder.ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: 'allow', viewport: { width: 390, height: 800 } });
    await ctx.addInitScript(([uid]) => { try { if (!localStorage.getItem('diffedu-next-auth') && !sessionStorage.getItem('de-noseed')) localStorage.setItem('de.next.prefs', JSON.stringify({ text: 'normal', theme: 'light', sizeAsked: true })); localStorage.setItem('diffedu-next-auth', JSON.stringify({ access: 'fake-access-' + uid, refresh: 'fake-refresh-' + uid, uid })); } catch { /* */ } }, [ACC[role]]);
  }
  const page = await ctx.newPage();
  const reqs = [];
  page.on('request', r => { if (r.url().includes(HOST)) reqs.push({ t: Date.now(), m: r.method(), u: r.url().replace('https://' + HOST, '') }); });
  if (process.env.DEBUG) { page.on('console', m => console.error('  [console]', m.text().slice(0, 200))); page.on('pageerror', e => console.error('  [pageerror]', e.message.slice(0, 200))); page.on('requestfailed', r => console.error('  [reqfailed]', r.url().slice(0, 100), r.failure()?.errorText)); }
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  if (throttle) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LAT, downloadThroughput: KBPS * 1000 / 8, uploadThroughput: KBPS * 1000 / 8 / 2 });
  await page.addInitScript(`(() => { const check = ${checks[role].toString()}; window.__ttc = null; const tick = () => { try { if (window.__ttc == null && check()) { window.__ttc = performance.now(); return; } } catch (e) {} requestAnimationFrame(tick); }; document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(tick)); })()`);
  const t0 = Date.now();
  await page.goto(base + '/', { waitUntil: 'commit' });
  const ok = await page.waitForFunction(() => window.__ttc != null, null, { timeout: Number(process.env.TTC_TIMEOUT || 40000) }).then(() => true).catch(() => false);
  const ttc = ok ? await page.evaluate(() => window.__ttc) : null;
  const fcp = await page.evaluate(() => (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || null).catch(() => null);
  // when the last server answer for this visit has landed (fresh data on screen)
  await page.waitForTimeout(throttle ? 6000 : 1500);
  const lastReq = reqs.length ? Math.max(...reqs.map(r => r.t)) - t0 : 0;
  const sw = await page.evaluate(() => navigator.serviceWorker?.controller ? 1 : 0).catch(() => 0);
  const shot = process.env.SHOT ? await page.screenshot({ path: `${process.env.SHOT}-${role}-${throttle ? 't' : 'p'}.png` }).catch(() => null) : null;
  const out = { ttc, fcp, nReq: reqs.length, reqs: reqs.map(r => `${r.t - t0}ms ${r.m} ${r.u.slice(0, 90)}`), sw, lastReq };
  await page.close();
  return out;
}

const web = await staticServer(appDir);
const log = [];
const mock = await mockSupabase(appDir, log);
const base = 'http://localhost:' + web.address().port;
const browser = await chromium.launch({ args: ['--no-proxy-server', `--host-resolver-rules=MAP ${HOST} 127.0.0.1:${mock.port}`, '--unsafely-treat-insecure-origin-as-secure=' + base] });
const result = {};
for (const role of ROLES) {
  const rows = { repeat: [], first: [] };
  let detail = null;
  for (let i = 0; i < RUNS; i++) {
    // repeat open: service worker installed and the last visit's data saved on the phone (primed on a fast network), then reopened on the slow one
    const h = {};
    await visit(browser, base, role, { throttle: false, ctxHolder: h });   // visit 1 installs the worker + saves data
    await visit(browser, base, role, { throttle: false, ctxHolder: h });   // visit 2: the worker controls the page, the data copy is saved
    const r = await visit(browser, base, role, { throttle: true, ctxHolder: h });
    rows.repeat.push(r); if (!detail) detail = r;
    await h.ctx.close();
    // first open after sign-in: worker installed, nothing of the person's data saved yet
    const h2 = {};
    await visit(browser, base, role, { throttle: false, ctxHolder: h2 });   // installs the worker
    const clr = await h2.ctx.newPage(); await clr.goto(base + '/', { waitUntil: 'commit' });
    await clr.evaluate(() => { Object.keys(localStorage).filter(k => k.startsWith('de.next.') && k !== 'de.next.prefs').forEach(k => localStorage.removeItem(k)); }); await clr.close();
    const f = await visit(browser, base, role, { throttle: true, ctxHolder: h2 });
    rows.first.push(f);
    await h2.ctx.close();
  }
  result[role] = { repeatTTC: median(rows.repeat.map(r => r.ttc ?? 60000)), repeatFCP: median(rows.repeat.map(r => r.fcp ?? 0)), repeatLastReq: median(rows.repeat.map(r => r.lastReq)), repeatReqs: rows.repeat[0].nReq,
    firstTTC: median(rows.first.map(r => r.ttc ?? 60000)), firstLastReq: median(rows.first.map(r => r.lastReq)), firstReqs: rows.first[0].nReq, sw: detail.sw, repeatWaterfall: detail.reqs, firstWaterfall: rows.first[0].reqs };
  console.error(role, 'done', JSON.stringify({ ...result[role], repeatWaterfall: undefined, firstWaterfall: undefined }));
}
console.log(JSON.stringify({ app: appDir, latencyMs: LAT, kbps: KBPS, runs: RUNS, result }, null, 1));
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ app: appDir, latencyMs: LAT, kbps: KBPS, runs: RUNS, result }, null, 1));
await browser.close(); web.close(); mock.srv.close();
process.exit(0);
