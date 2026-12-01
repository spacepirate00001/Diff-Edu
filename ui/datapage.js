// A page that loads something and always shows one of the five states (loading, empty, offline, error, no permission), then the data.
// load() -> { kind: 'ok'|'offline'|'missing'|'forbidden'|..., data }. The last good answer is kept on the phone per person and shown (with a yellow strip) when the net is down.
import { h } from './dom.js';
import { loading, errorState, offlineState, forbiddenState, unavailableState, staleBanner } from './states.js';
import { cache, MAX_AGE } from '../core/cache.js';
import { session } from '../core/session.js';
import { kids } from '../core/children.js';
import { childBar, noKidsCard } from '../features/switcher/child-switcher.js';

// opts: { key, load(), isEmpty(data), empty(): node, draw(data, reload): node|node[], swr, tables }
// swr (stale-while-revalidate, default off): when a saved copy from the last 3 days exists, draw it at once instead of the loading blocks, then ask the
// server straight away. If the answer is the same nothing is touched; if it differs the page is redrawn in place (no loading blocks, scroll kept).
// Use it for read-only screens only: a screen the person edits on must wait for the server (otherwise a tap could land on old data).
// daily: the screen is about "today" (who is absent, what is left to do): only a copy saved today is drawn first.
// tables: the tables the load reads. A write to one of them (this phone's own, core/api.js) hides the saved copy, so nobody sees their own change missing.
export function dataPage({ key, load, isEmpty, empty, draw, swr = false, tables, daily = false }) {
  const root = h('div', { class: 'datapage', 'aria-live': 'polite' });
  let dead = false, run = 0, timer = 0, shown = null;
  const uid = session.uid();
  const done = () => { clearTimeout(timer); root.classList.remove('is-revalidating'); root.removeAttribute('aria-busy'); };
  async function go(arg) {
    const first = arg === true;               // go() is also an onclick handler: only an explicit true is the first draw
    const me = ++run;
    const hit = first && swr && key ? cache.get(uid, key, { maxAge: MAX_AGE, fresh: true, sameDay: daily }) : null;
    const keep = swr && !!shown && !first;   // asked again (retry, pull to refresh) on a read-only screen: the page stays while the server answers
    if (hit) {
      shown = JSON.stringify(hit.v);
      paint(hit.v, null, hit.at);
    }
    if (hit || keep) { root.setAttribute('aria-busy', 'true'); timer = setTimeout(() => root.classList.add('is-revalidating'), 700); }
    else root.replaceChildren(loading(3));
    let r; try { r = await load(); } catch { r = { kind: 'error' }; }
    if (dead || me !== run) return;
    done();
    const old = key ? cache.get(uid, key) : null;
    if (r.kind === 'ok' && key) cache.set(uid, key, r.data, tables);
    const data = r.kind === 'ok' ? r.data : old?.v;
    if (data === undefined) {
      shown = null;
      root.replaceChildren(r.kind === 'offline' ? offlineState(go) : r.kind === 'forbidden' ? forbiddenState(() => { location.hash = '#/today'; }) : r.kind === 'missing' ? unavailableState() : errorState(go));
      return;
    }
    const sig = JSON.stringify(data) + (r.kind === 'ok' ? '' : '|' + r.kind);
    if (swr && sig === shown) return;        // the saved copy was already right: nothing moves (screens the person edits on always redraw)
    if (swr) shown = sig;
    paint(data, r.kind === 'ok' ? null : r.kind, old?.at);
  }
  function paint(data, bad, at) {
    const out = [];
    if (bad) out.push(staleBanner(bad === 'offline' ? 'offline' : 'error', at));
    out.push(...[isEmpty?.(data) ? empty() : draw(data, go)].flat().filter(Boolean));   // a draw may return null for a part that is not shown
    root.replaceChildren(...out);
  }
  go(true);
  return { node: root, reload: go, destroy() { dead = true; clearTimeout(timer); } };
}
// The same, for the child chosen on the guardian tabs: shows the child strip and loads again when another child is chosen.
export function childPage(opts) {
  const root = h('div', { class: 'child-page' });
  let inner = null;
  const draw = () => {
    inner?.destroy();
    const kid = kids.current();
    if (!kid) { root.replaceChildren(noKidsCard()); return; }
    inner = dataPage({ swr: true, ...opts, tables: opts.tables, key: opts.key ? `${opts.key}.${kid.id}` : null, load: () => opts.load(kid), draw: (d, go) => opts.draw(d, kid, go), isEmpty: opts.isEmpty && (d => opts.isEmpty(d, kid)) });
    root.replaceChildren(childBar() || '', inner.node);
  };
  const paint = () => { if (!kids.list().length) { root.replaceChildren(loading(2)); kids.load({ maxAge: 15000 }).then(draw); } else draw(); };
  paint();
  const off = kids.on(() => { if (root.isConnected) draw(); });
  return { node: root, destroy() { off(); inner?.destroy(); } };
}
