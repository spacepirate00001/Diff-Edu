// Last-seen copies on the phone, per user (a copy whose uid does not match is never shown), with the time they were saved.
// Stale-while-revalidate: a screen may draw a copy at once (get with { maxAge }) and must ask the server again right after.
//  - a copy older than MAX_AGE is never drawn as a first paint (it can still be shown with a "last seen" strip when the net is down)
//  - a write to a table (note) hides every older copy that read that table (or that did not say which tables it read), so the person
//    never sees their own change missing. Writes are noted in core/api.js, before the call and again when it ends.
//  - sign-out / another person signing in: clear(uid) and prune(uid) remove the copies (the outbox is never touched here).
import { KEYS } from './config.js';
import { store } from './store.js';
import { dhakaDay } from './bn.js';

export const MAX_AGE = 3 * 24 * 3600e3;
const k = (uid, key) => `${KEYS.cache}${uid}.${key}`;
const wk = uid => `${KEYS.cache}${uid}.__w`;
const writes = uid => store.json(wk(uid)) || {};
export const cache = {
  // opts.maxAge: older copies are treated as missing. opts.fresh: also hide copies that a later write of this person may have changed.
  // opts.sameDay: only a copy saved on today's Dhaka date (for screens about "today": attendance, marks of the day, what is left to do).
  get(uid, key, opts = {}) {
    if (!uid) return null;
    const c = store.json(k(uid, key));
    if (!c || c.uid !== uid) return null;
    if (opts.maxAge && Date.now() - c.at > opts.maxAge) return null;
    if (opts.fresh && cache.changedSince(uid, c)) return null;
    if (opts.sameDay && dhakaDay(c.at) !== dhakaDay()) return null;
    return c;
  },
  // tables: the tables the copy was read from (omit when unknown: then any write hides it)
  set(uid, key, v, tables) { if (uid) store.setJson(k(uid, key), { uid, at: Date.now(), v, ...(tables ? { t: tables } : {}) }); },
  // a write happened (table, or '*' for a call that may change anything)
  note(uid, table = '*') {
    if (!uid) return;
    const w = writes(uid); w[table] = Date.now();
    store.setJson(wk(uid), w);
  },
  changedSince(uid, c) {
    const w = writes(uid), any = w['*'] || 0;
    if (any >= c.at) return true;
    if (!c.t) return Object.keys(w).some(t => w[t] >= c.at);
    return c.t.some(t => (w[t] || 0) >= c.at);
  },
  // Logout / refresh: forget every copy of this user (all users when uid is empty). The outbox is never touched here.
  clear(uid) { const p = uid ? `${KEYS.cache}${uid}.` : KEYS.cache; store.keys().filter(x => x.startsWith(p)).forEach(x => store.del(x)); },
  // Start of the app: copies of other people and copies older than MAX_AGE go (a shared phone never shows the last person's data).
  prune(uid) {
    const mine = `${KEYS.cache}${uid}.`, now = Date.now();
    for (const x of store.keys()) {
      if (!x.startsWith(KEYS.cache)) continue;
      if (!uid || !x.startsWith(mine)) { store.del(x); continue; }
      const c = store.json(x);
      if (x.endsWith('.__w') ? false : !c || !c.at || now - c.at > MAX_AGE) store.del(x);
    }
  },
};
