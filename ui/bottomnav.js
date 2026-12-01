// Bottom tab bar from roles/tabs.js: icon + word. The current tab is a round raised button sitting in a notch cut into the bar;
// it hops along to the next tab (the bar is rebuilt on every tab change, so we remember where the button was: ui/paper.css moves --p).
import { h } from './dom.js';
import { icon } from './icons.js';
import { tabsFor } from '../roles/tabs.js';
import { bn } from '../core/bn.js';

let last = null;   // index the button was at when the previous bar was built

// badges: { <tabId>: count }
export function bottomNav(role, current, onGo, badges = {}) {
  const tabs = tabsFor(role);
  const idx = tabs.findIndex(t => t.id === current);
  const items = tabs.map(t => {
    const n = badges[t.id] || 0;
    const on = t.id === current;
    return h('button', { class: 'de-bottomnav__item' + (on ? ' is-on' : ''), type: 'button', 'aria-current': on ? 'page' : null, 'data-tab': t.id,
      'aria-label': n ? `${t.name}, ${bn(n)}টা নতুন` : null, onclick: () => onGo(t.id) },
    icon(t.icon), h('span', { text: t.name }), n ? h('span', { class: 'de-bottomnav__badge', 'aria-hidden': 'true', text: bn(n) }) : null);
  });
  const knob = idx >= 0 ? h('span', { class: 'de-bottomnav__knob', 'aria-hidden': 'true' }, h('span', {}, icon(tabs[idx].icon))) : null;
  const nav = h('nav', { class: 'de-bottomnav', 'aria-label': 'প্রধান মেনু' }, ...items, knob);
  nav.style.setProperty('--n', String(tabs.length));
  if (idx < 0) nav.setAttribute('data-none', '');
  let from = last == null || idx < 0 ? idx : last;
  // The bar is rebuilt on every change. If the old bar's button is still gliding (a quick second tap, or the badge repaint), carry on
  // from where it is right now instead of jumping to where it was heading.
  const old = document.querySelector('.de-bottomnav');
  if (old && idx >= 0 && !old.hasAttribute('data-none') && old.style.getPropertyValue('--n') === String(tabs.length)) {
    const p = parseFloat(getComputedStyle(old).getPropertyValue('--p'));
    if (Number.isFinite(p) && p > 0) from = Math.min(Math.max(p * tabs.length - 0.5, 0), tabs.length - 1);
  }
  nav.style.setProperty('--i', String(Math.max(from, 0)));
  if (idx >= 0 && Math.abs(from - idx) > 0.01) {   // start where the button was, then glide (two frames so the browser sees the start)
    requestAnimationFrame(() => requestAnimationFrame(() => { nav.classList.add('is-moving'); nav.style.setProperty('--i', String(idx)); }));
  }
  last = idx < 0 ? null : idx;
  return nav;
}
