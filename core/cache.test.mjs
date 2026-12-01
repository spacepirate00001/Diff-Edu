// Saved copies: age limit, write hiding, same-day rule, per-person pruning; and the token expiry read. Run: node core/cache.test.mjs
import assert from 'node:assert/strict';
import { store } from './store.js';
const mem = {};   // like localStorage: the stored keys are the object's own keys, the methods are not enumerable
for (const [n, f] of Object.entries({ getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } })) Object.defineProperty(mem, n, { value: f });
store.use(mem);
const { cache, MAX_AGE } = await import('./cache.js');
const { KEYS } = await import('./config.js');
const wait = ms => new Promise(r => setTimeout(r, ms));

cache.set('u1', 'a', { n: 1 }, ['homework']);
assert.equal(cache.get('u1', 'a').v.n, 1);
assert.equal(cache.get('u2', 'a'), null, 'another person never sees it');
// age
const raw = JSON.parse(mem[KEYS.cache + 'u1.a']); raw.at = Date.now() - MAX_AGE - 1000; mem[KEYS.cache + 'u1.a'] = JSON.stringify(raw);
assert.equal(cache.get('u1', 'a', { maxAge: MAX_AGE }), null, 'older than 3 days is not drawn first');
assert.ok(cache.get('u1', 'a'), 'but is still there for the offline strip');
// write hiding
cache.set('u1', 'h', { n: 2 }, ['homework']); cache.set('u1', 'x', { n: 3 }, ['fees']); cache.set('u1', 'free', { n: 4 });
await wait(5);
cache.note('u1', 'homework');
assert.equal(cache.get('u1', 'h', { fresh: true }), null, 'a write to its table hides it');
assert.ok(cache.get('u1', 'x', { fresh: true }), 'another table keeps it');
assert.equal(cache.get('u1', 'free', { fresh: true }), null, 'a copy with no table list is hidden by any write');
await wait(5);
cache.set('u1', 'h', { n: 5 }, ['homework']);
assert.equal(cache.get('u1', 'h', { fresh: true }).v.n, 5, 'a copy saved after the write is fine');
cache.note('u1', '*');
assert.equal(cache.get('u1', 'x', { fresh: true }), null, 'an rpc write hides everything older');
// same day
const o2 = JSON.parse(mem[KEYS.cache + 'u1.h']); o2.at -= 36 * 3600e3; mem[KEYS.cache + 'u1.h'] = JSON.stringify(o2);
assert.equal(cache.get('u1', 'h', { sameDay: true }), null, 'yesterday is not "today"');
// prune: other people and old copies go, own recent copies stay
cache.set('u2', 'a', { n: 9 }); cache.set('u1', 'new', { n: 1 });
cache.prune('u1');
assert.equal(cache.get('u2', 'a'), null); assert.ok(cache.get('u1', 'new')); assert.equal(cache.get('u1', 'a'), null, 'older than 3 days is pruned');
cache.clear('u1'); assert.equal(Object.keys(mem).filter(k => k.startsWith(KEYS.cache + 'u1.')).length, 0, 'sign-out clears everything of that person');

// token expiry (no network, read from the JWT itself)
const { session } = await import('./session.js');
const jwt = exp => 'x.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.y';
session.set({ access: jwt(Math.floor(Date.now() / 1000) + 3600), refresh: 'r', uid: 'u1' }); assert.equal(session.expired(), false);
session.set({ access: jwt(Math.floor(Date.now() / 1000) - 10), refresh: 'r', uid: 'u1' }); assert.equal(session.expired(), true);
session.set({ access: jwt(Math.floor(Date.now() / 1000) + 10), refresh: 'r', uid: 'u1' }); assert.equal(session.expired(), true, 'ends within 20 s counts as expired');
session.set({ access: 'fake-access-u1', refresh: 'r', uid: 'u1' }); assert.equal(session.expired(), false, 'not a JWT: the server decides');
console.log('cache + session ok');
