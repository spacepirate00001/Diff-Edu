// Small hand-drawn micro-interactions, our own: loaders (wave, bounce, diamond, pixel), a busy button, a squishy switch, a gooey
// star burst, a drawn check mark and a soft ripple on filled buttons. The moves live in ui/extras.css and use only transform,
// opacity and stroke-dashoffset. Under "reduce motion" every loader is a still picture and the burst, ripple and draw are skipped.
// Nothing here writes a style attribute in markup: classes do the styling, and the few numbers go through style.setProperty.
import { h, svgEl } from './dom.js';
import { calm } from './motion.js';

// ---- off-screen pause: one observer for every loader, a loop nobody sees is wasted battery ----
let io = null;
function watch(el) {
  if (typeof IntersectionObserver !== 'function') return;
  io = io || new IntersectionObserver(es => {
    for (const e of es) {
      if (!e.target.isConnected) { io.unobserve(e.target); continue; }
      e.target.classList.toggle('is-off', !e.isIntersecting);
    }
  });
  io.observe(el);
}

// ---- loaders ----
// kind: wave (5 dots, inline text), bounce (3 dots, buttons and chat), diamond (the Diff diamond, page loading), pixel (3x3 pixels, slow net)
const PARTS = { wave: 5, bounce: 3, diamond: 1, pixel: 9 };
export function loader(kind = 'wave', cls = '') {
  const n = PARTS[kind] || 5;
  const el = h('span', { class: `de-loader de-loader--${PARTS[kind] ? kind : 'wave'}${cls ? ' ' + cls : ''}`, 'aria-hidden': 'true' },
    ...Array.from({ length: n }, () => h('i')));
  watch(el);
  return el;
}

// A button that is working: label stays for screen readers (aria-busy), the look is a small loader. Safe to call twice.
export function setBusy(btn, on, kind = 'bounce') {
  if (!btn) return btn;
  const had = btn.querySelector(':scope > .de-btn__ld');
  if (on) {
    btn.classList.add('is-loading');
    btn.setAttribute('aria-busy', 'true');
    if (!had) btn.append(h('span', { class: 'de-btn__ld', 'aria-hidden': 'true' }, loader(kind)));
  } else {
    btn.classList.remove('is-loading');
    btn.removeAttribute('aria-busy');
    had?.remove();
  }
  return btn;
}

// ---- squishy switch ----
// switchEl() is the track + thumb. liquid(btn, key, on) shows the state; when it changed since the last time we saw this key,
// it draws the OLD state first and then slides to the new one, so a screen that rebuilds itself still animates the move.
const seen = new Map();
export const switchEl = () => h('span', { class: 'de-switch', 'aria-hidden': 'true' }, h('i', { class: 'de-switch__thumb' }));
const buzz = () => { try { navigator.vibrate?.(6); } catch { /* no vibration here */ } };
export function liquid(btn, key, on) {
  const sw = btn.querySelector('.de-switch'); if (!sw) return;
  const thumb = sw.firstElementChild, prev = seen.get(key);
  seen.set(key, on);
  const apply = v => { btn.classList.toggle('is-on', v); sw.classList.toggle('is-on', v); };
  if (prev == null || prev === on) return apply(on);
  apply(prev);
  if (calm()) { apply(on); buzz(); return; }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!sw.isConnected) return;
    apply(on); buzz();
    const go = on ? 'is-to-on' : 'is-to-off';
    sw.classList.remove('is-to-on', 'is-to-off'); void sw.offsetWidth; sw.classList.add(go);
    thumb.addEventListener('animationend', () => sw.classList.remove(go), { once: true });
  }));
}

// ---- drawn check mark: a ring draws, then the tick (stroke-dashoffset), then a small pop ----
export function checkMark(size = 22) {
  const svg = svgEl('svg', { class: 'de-tick', viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' });
  svg.append(svgEl('circle', { class: 'de-tick__ring', cx: 12, cy: 12, r: 10, pathLength: 1 }), svgEl('path', { class: 'de-tick__v', d: 'M7.2 12.6l3.2 3.2 6.4-6.8', pathLength: 1 }));
  return svg;
}

// ---- gooey burst (metaballs): gold and plum blobs are drawn in a small box that an SVG goo filter melts together ----
let gooReady = false;
function gooFilter() {
  if (gooReady || document.getElementById('de-goo-defs')) { gooReady = true; return; }
  const s = svgEl('svg', { id: 'de-goo-defs', class: 'de-goo-defs', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' });
  const f = svgEl('filter', { id: 'de-goo', x: '-30%', y: '-30%', width: '160%', height: '160%', 'color-interpolation-filters': 'sRGB' });
  f.append(svgEl('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 4.5, result: 'b' }),
    svgEl('feColorMatrix', { in: 'b', mode: 'matrix', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9' }));
  s.append(f); document.body.append(s); gooReady = true;
}
let live = 0;
// Bursts out of the middle of `anchor` (an element) for about 0.9 s. Skipped under reduce motion, on weak screens and when busy.
export function gooBurst(anchor, { count = 9 } = {}) {
  if (!anchor || !anchor.isConnected || calm() || live >= 2 || document.hidden) return;
  gooFilter();
  const r = anchor.getBoundingClientRect(); if (!r.width && !r.height) return;
  const box = h('span', { class: 'de-goo', 'aria-hidden': 'true' });
  box.style.setProperty('--gx', Math.round(r.left + r.width / 2) + 'px');
  box.style.setProperty('--gy', Math.round(r.top + r.height / 2) + 'px');
  box.append(h('i', { class: 'de-goo__core' }));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 2 ? 0.28 : -0.12), d = 46 + (i % 3) * 14, b = h('i', { class: 'de-goo__b' + (i % 3 === 1 ? ' is-plum' : '') });
    b.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
    b.style.setProperty('--dy', Math.round(Math.sin(a) * d * 0.9 - 8) + 'px');
    b.style.setProperty('--ds', (0.55 + (i % 4) * 0.12).toFixed(2));
    b.style.setProperty('--dl', (i % 3) * 40 + 'ms');
    box.append(b);
  }
  document.body.append(box); live++;
  const done = () => { if (box.isConnected) { box.remove(); live--; } };
  setTimeout(done, 1200);
}

// ---- ripple on filled buttons: starts under the finger on touch-down ----
function ripple(e) {
  if (e.button > 0 || calm()) return;
  const b = e.target.closest?.('.de-btn--primary, .de-btn--accent, .de-btn--danger');
  if (!b || b.disabled || b.getAttribute('aria-busy') === 'true') return;
  const r = b.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const d = Math.ceil(Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) * 2);
  const el = h('span', { class: 'de-ripple', 'aria-hidden': 'true' });
  el.style.setProperty('--rx', Math.round(x) + 'px'); el.style.setProperty('--ry', Math.round(y) + 'px'); el.style.setProperty('--rd', d + 'px');
  for (const old of [...b.querySelectorAll(':scope > .de-ripple')].slice(0, -2)) old.remove();
  b.append(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  setTimeout(() => el.remove(), 900);
}
if (typeof document !== 'undefined') document.addEventListener('pointerdown', ripple, { passive: true, capture: true });
