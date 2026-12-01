// Server calls with the session attached. Never throws: always { status, data, kind }.
// A 401 triggers one quiet refresh and one retry (spec 2.2).
import { CFG } from './config.js';
import { http } from './http.js';
import { session } from './session.js';
import { kindOf } from './errors.js';
import { cache } from './cache.js';

// ---- what a call changes (for the saved copies, core/cache.js) ----
// Reads that go through POST (rpc) and small logs never hide a saved copy; every other rpc may change anything, a table write changes that table.
const READ_RPC = /^(today_|my_features$|class_mates$|chat_classmates$|chat_thread$|open_chat_thread$|weekly_tournament_board$|students_presence$|attendance_today$|automation_status$|merit_list$|class_leaderboard$|memes_(feed|review_list|waiting_count)$|meme_mine$|practice_(subjects|outline|questions|pick)$|shop_wallet$|log_|ping_presence$|report_crash$|mark_report_seen$|mark_\w+_read$)/;
const rpcName = path => (/^\/rest\/v1\/rpc\/([\w]+)/.exec(path) || [])[1] || null;
export const isReadRpc = path => { const n = rpcName(path); return !!n && READ_RPC.test(n); };
function writeTarget(method, path) {
  if (method === 'GET') return null;
  const n = rpcName(path);
  if (n) return READ_RPC.test(n) ? null : '*';
  const t = /^\/rest\/v1\/([\w]+)/.exec(path);
  return t ? t[1] : null;
}
// The same read asked twice at once (two screens, a retry, or the start-up read and the screen that opens a moment later) is one trip to the server;
// each asker gets its own copy of the answer. The answer is shared for 2.5 s at most, and a write of any kind ends the sharing at once.
const inflight = new Map();
const SHARE_MS = 2500;
const clone = v => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

export async function request(method, path, body, o = {}) {
  const share = (method === 'GET' || (method === 'POST' && isReadRpc(path))) && o.auth !== false && !o.retried && !o.headers;
  if (!share) return send(method, path, body, o);
  const key = method + ' ' + path + ' ' + (body ? JSON.stringify(body) : '') + ' ' + (session.token() || '');
  const mine = inflight.get(key);
  if (mine) { const r = await mine; return { ...r, data: r.data == null || typeof r.data !== 'object' ? r.data : clone(r.data) }; }
  const p = send(method, path, body, o);
  inflight.set(key, p);
  const drop = () => { if (inflight.get(key) === p) inflight.delete(key); };
  p.then(r => { if (r.kind === 'ok') setTimeout(drop, SHARE_MS); else drop(); }, drop);
  return p;
}
async function send(method, path, body, { auth = true, prefer, retried = false, contentType, headers: more } = {}) {
  const wt = writeTarget(method, path), uid = session.uid();
  if (wt) { cache.note(uid, wt); inflight.clear(); }          // a copy saved before this write must not be drawn again, nor an answer asked before it be shared
  if (auth && !retried) await session.ensureFresh();
  const headers = { apikey: CFG.key, 'Content-Type': contentType || 'application/json', ...more };
  const tok = session.token();
  if (auth && tok) headers.Authorization = 'Bearer ' + tok;
  if (prefer) headers.Prefer = prefer;
  const res = await http(method, path, { headers, body });
  if (wt) cache.note(uid, wt);
  if (res.status === 401 && auth && !retried && session.has() && await session.refresh()) return send(method, path, body, { auth, prefer, retried: true, contentType, headers: more });
  return { ...res, kind: kindOf(res) };
}
export const sel = (table, query = '') => request('GET', `/rest/v1/${table}${query ? '?' + query : ''}`);
export const rpc = (name, args = {}) => request('POST', `/rest/v1/rpc/${name}`, args);
// A file into a storage bucket (a retry overwrites: x-upsert). -> the same { status, data, kind } as every call
export const upload = (bucket, path, blob, type) => request('POST', `/storage/v1/object/${bucket}/${path}`, blob, { contentType: type || 'application/octet-stream', headers: { 'x-upsert': 'true' } });
export const fn = (name, body, auth = false) => request('POST', `/functions/v1/${name}`, body, { auth });
export const insert = (table, row, prefer = 'return=minimal') => request('POST', `/rest/v1/${table}`, row, { prefer });
export const upsert = (table, row, onConflict) =>
  request('POST', `/rest/v1/${table}${onConflict ? '?on_conflict=' + onConflict : ''}`, row, { prefer: 'resolution=merge-duplicates,return=minimal' });
// rows of a successful read, or [] (the caller looks at .kind for the reason)
export const rows = res => (res.kind === 'ok' && Array.isArray(res.data) ? res.data : []);
