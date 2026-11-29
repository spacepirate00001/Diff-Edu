// Catches errors nobody expected (a broken button, a failed promise) so the person sees one warm line, never a blank page,
// and the office can see what broke. Reports go to the same list as the Android app's crashes (report_crash, app/supabase/crashes.sql),
// with android = "web". Same error on the same page is sent once; at most 6 per visit; the person's own data is never sent.
import { rpc } from './api.js';
import { store } from './store.js';
import { toast } from '../ui/toast.js';

const seen = new Set();
let lastToast = 0;
const deviceId = () => {
  let id = store.get('de.next.device');
  if (!id) { id = (globalThis.crypto?.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9-]/gi, '').slice(0, 40).padEnd(8, '0'); store.set('de.next.device', id); }
  return id;
};
function report(err, kind) {
  try {
    const e = err instanceof Error ? err : new Error(String(err?.message || err || 'unknown'));
    const where = (location.hash || '#/').slice(0, 80);
    const key = `${e.name}|${e.message}|${where}`;
    if (seen.has(key) || seen.size >= 6) return;
    seen.add(key);
    rpc('report_crash', {
      p_device: deviceId(), p_app_version: 'web-' + (globalThis.__deVersion || 'pwa'), p_version_code: 0, p_android: 'web',
      p_device_name: String(navigator.userAgent || '').slice(0, 80), p_screen: where,
      p_error: `[${kind}] ${e.name}: ${e.message}`.slice(0, 300), p_stack: String(e.stack || '-').slice(0, 8000), p_happened_at: new Date().toISOString(),
    }).catch(() => {});
  } catch { /* reporting must never fail loudly */ }
}
function friendly() {
  const now = Date.now();
  if (now - lastToast < 8000) return;
  lastToast = now;
  toast('ওহ্‌ হো, কিছু একটা গোলমাল হয়েছে। পাতাটা আবার খুলে দেখুন, না হলে অফিসে জানান।', { ms: 6000 });
}
export function installCrashWatch() {
  addEventListener('error', ev => {
    if (!ev.error && !ev.message) return;            // a picture or file that did not load is not an app error
    report(ev.error || ev.message, 'error'); friendly();
  });
  addEventListener('unhandledrejection', ev => { report(ev.reason, 'promise'); friendly(); });
}
