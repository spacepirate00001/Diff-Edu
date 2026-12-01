// Login moves, our own: ডিফি who reacts to what you do (looks where you type, covers his eyes for the PIN, peeks when you press "দেখুন",
// cheers on success, shakes his head on a wrong PIN, dozes off when nobody touches anything), floating-label fields, a button that
// turns into a loader and then a tick, a soft gold wash into the app and a handful of confetti. All the moves live in ui/login.css
// and use only transform and opacity (plus one clip-path on the button). Numbers go through style.setProperty, never a style attribute.
// Under "reduce motion" nothing travels: states still change (hands up, eyes shut, tick drawn) but at once, and no loop runs.
import { h, svgEl, announce } from './dom.js';
import { calm } from './motion.js';
import { gooBurst, checkMark, loader } from './extras.js';

const buzz = p => { try { navigator.vibrate?.(p); } catch { /* no vibration here */ } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- entrance helpers
// Gives every node a place in the entrance (class lg-in, --i = its turn). The CSS spaces them 55ms apart.
export function rise(nodes, from = 0) {
  nodes.forEach((n, i) => { if (!n) return; n.classList.add('lg-in'); n.style.setProperty('--i', String(from + i)); });
}
// Floating gold diamonds behind the page. Sticky and zero-height so it never takes room or scrolls away.
export function dust() {
  return h('div', { class: 'lg-bg', 'aria-hidden': 'true' }, ...Array.from({ length: 7 }, () => h('i')));
}

// ---------------------------------------------------------------- the mascot
const ART = ['.....P.....', '....PPP....', '...PGPPP...', '..PGGPPPP..', '.PGPPPPPPP.', 'PPPPPPPPPPP', 'PPPPPPPPPPP', '.PPPPPPPPP.', '..PPPPPPP..', '...PPPPP...', '....PPP....', '.....P.....'];
const HAND = ['.XXX.', 'XXXXX', 'XXXXX', '.XXX.'];
const U = 2;   // one art pixel = 2 drawing units
function runs(rows, pick) {
  let d = '';
  rows.forEach((r, y) => { for (let x = 0; x < r.length;) { if (!pick(r[x])) { x++; continue; } let e = x; while (e < r.length && pick(r[e])) e++; d += `M${x * U} ${y * U}h${(e - x) * U}v${U}h${-(e - x) * U}z`; x = e; } });
  return d;
}
const path = (cls, d, extra) => svgEl('path', { class: cls, d, ...extra });
const rect = (cls, x, y, w, hh) => svgEl('rect', { class: cls, x, y, width: w, height: hh });
const grp = (cls, ...kids) => { const g = svgEl('g', { class: cls }); g.append(...kids); return g; };

// a darker edge along the lower right of the diamond (the last one or two pixels of each lower row)
function shade() {
  let d = '';
  ART.forEach((r, y) => { if (y < 5) return; const last = r.lastIndexOf('P'), n = y >= 7 ? 2 : 1; for (let k = 0; k < n; k++) if (last - k > 0) d += `M${(last - k) * U} ${y * U}h${U}v${U}h${-U}z`; });
  return d;
}
function drawDiffy() {
  const svg = svgEl('svg', { class: 'lg-svg', viewBox: '-8 -10 38 42', focusable: 'false' });
  const eyes = grp('lg-eyes', grp('lg-lids', rect('lg-eye', 4, 9.4, 2, 3), rect('lg-eye', 16, 9.4, 2, 3)),
    path('lg-happy', 'M3.2 12.4L5 10l1.8 2.4M15.2 12.4L17 10l1.8 2.4'));
  const mouths = grp('lg-mouth',
    grp('lg-m lg-m--smile', rect('', 7.6, 12, 1.6, 1.6), rect('', 9, 13.2, 4, 1.6), rect('', 12.8, 12, 1.6, 1.6)),
    grp('lg-m lg-m--open', rect('lg-m__in', 8, 12.2, 6, 4), rect('lg-m__tg', 9.2, 14.6, 3.6, 1.6)),
    grp('lg-m lg-m--sad', rect('', 9, 12.8, 4, 1.4), rect('', 7.6, 14, 1.6, 1.4), rect('', 12.8, 14, 1.6, 1.4)),
    grp('lg-m lg-m--o', rect('lg-m__in', 9.4, 12.4, 3.2, 3.2)));
  const face = grp('lg-face', eyes, rect('lg-cheek', 2, 12, 2.2, 2), rect('lg-cheek', 17.8, 12, 2.2, 2), mouths);
  const body = grp('lg-bob', path('lg-body', runs(ART, c => c !== '.')), path('lg-gold', runs(ART, c => c === 'G')), path('lg-shade', shade()), face,
    path('lg-sweat', 'M19.6 2.6q-1.9 2.9 0 4q1.9-1.1 0-4z'));
  const hand = x => svgEl('g', { transform: `translate(${x} 7)` });
  const hl = hand(0), hr = hand(12);
  hl.append(grp('lg-hand lg-hand--l', path('', runs(HAND, c => c === 'X'))));
  hr.append(grp('lg-hand lg-hand--r', path('', runs(HAND, c => c === 'X'))));
  const zz = svgEl('g', { class: 'lg-zz', transform: 'translate(17 -1)' });
  [[0, 0, 0.75], [4.4, -4, 1], [9, -8.4, 1.3]].forEach(([x, y, k], i) => {
    const g = svgEl('g', { transform: `translate(${x} ${y}) scale(${k})` });
    g.append(path('lg-z lg-z--' + i, 'M0 0h4l-4 4.4h4')); zz.append(g);
  });
  const q = svgEl('g', { class: 'lg-q', transform: 'translate(19 -3)' });
  q.append(path('', 'M0 2.4Q0 0 2.4 0T4.8 2.2Q4.8 3.8 2.4 4.4V5.8M2.4 7.8v.2'));
  const hop = grp('lg-hop', svgEl('ellipse', { class: 'lg-shadow', cx: 11, cy: 28, rx: 8.5, ry: 1.3 }), grp('lg-rock', body), hl, hr, zz, q);
  svg.append(hop);
  return svg;
}

// loginDiffy(): { el, attend('id'|'pad'|null), peek(bool), cheer(), nope(), think(on), look(x, y), poke(), wave(), destroy() }
export function loginDiffy({ size = 'md', sleepMs = 14000 } = {}) {
  const el = h('span', { class: `lg-diffy lg-diffy--${size}`, 'aria-hidden': 'true' }, drawDiffy());
  let attn = null, shown = false, mood = null, asleep = false, moodT = 0, sleepT = 0, startleT = 0, waveT = 0, gone = false, raf = 0, aim = null;
  const paint = () => {
    const cover = !mood && !asleep && attn === 'pad';
    el.classList.toggle('is-cover', cover);
    el.classList.toggle('is-peek', cover && shown);
    el.classList.toggle('is-sleepy', asleep && !mood);
    el.classList.toggle('is-cheer', mood === 'cheer');
    el.classList.toggle('is-no', mood === 'no');
    el.classList.toggle('is-think', mood === 'think');
    el.classList.toggle('is-id', !mood && !asleep && attn === 'id');
  };
  const look = (x = 0, y = 0) => { el.style.setProperty('--lx', clamp(x, -1, 1).toFixed(2)); el.style.setProperty('--ly', clamp(y, -1, 1).toFixed(2)); };
  const arm = () => { clearTimeout(sleepT); sleepT = setTimeout(() => { if (gone || mood) return arm(); asleep = true; look(0, 0.8); paint(); }, sleepMs); };
  const api = {
    el,
    attend(k) { attn = k; if (k === 'pad') look(0, 0.5); else if (!k) look(0, 0); api.poke(); paint(); },
    peek(on) { shown = !!on; api.poke(); paint(); },
    look,
    poke() {
      if (gone) return;
      if (asleep) { asleep = false; look(0, 0); if (!calm()) { el.classList.remove('is-startle'); void el.offsetWidth; el.classList.add('is-startle'); clearTimeout(startleT); startleT = setTimeout(() => el.classList.remove('is-startle'), 520); } paint(); }
      arm();
    },
    wave() { if (calm() || gone) return; el.classList.add('is-wave'); clearTimeout(waveT); waveT = setTimeout(() => el.classList.remove('is-wave'), 1500); },
    say(m, ms) { clearTimeout(moodT); mood = m; paint(); if (ms) moodT = setTimeout(() => { mood = null; paint(); }, ms); },
    cheer() { api.say('cheer', 0); buzz([10, 40, 16]); },
    nope(ms = 1300) { api.say('no', ms); buzz([26, 50, 26]); },
    think(on) { api.say(on ? 'think' : null, 0); },
    calm() { api.say(null, 0); },
    destroy() { gone = true; clearTimeout(sleepT); clearTimeout(moodT); clearTimeout(startleT); clearTimeout(waveT); cancelAnimationFrame(raf); document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerdown', onMove); },
  };
  // when nobody is typing, he follows the mouse or the last touch a little (one rAF-throttled write of two numbers)
  const onMove = e => {
    if (e.type === 'pointermove' && e.pointerType !== 'mouse') return;
    aim = e; if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0; if (gone || !aim || attn || mood || asleep || calm() || !el.isConnected) return;
      const r = el.getBoundingClientRect(); if (!r.width) return;
      look((aim.clientX - (r.left + r.width / 2)) / (innerWidth * 0.45), (aim.clientY - (r.top + r.height / 2)) / (innerHeight * 0.5));
    });
  };
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerdown', onMove, { passive: true });
  arm(); paint();
  return api;
}

// Wires the mascot to a form: which thing has your attention (the id field, the PIN pad) and what you do to it.
// id: field() result (or null). pad: createPinPad() result. Returns an unsubscribe.
export function wireDiffy(m, { id, pad, scope = document }) {
  const offs = [];
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); };
  const wake = () => m.poke();
  on(scope, 'pointerdown', wake, { passive: true, capture: true }); on(scope, 'keydown', wake, { capture: true });
  if (id) {
    const inp = id.input;
    const follow = () => { const n = inp.selectionStart ?? inp.value.length; m.look(-0.85 + 1.7 * clamp(n / 12, 0, 1), 0.7); };
    on(inp, 'focus', () => { m.attend('id'); follow(); });
    on(inp, 'blur', () => { if (!pad || !pad.isAttending()) m.attend(null); });
    ['input', 'keyup', 'click', 'select'].forEach(ev => on(inp, ev, () => { m.poke(); follow(); }));
  }
  if (pad) offs.push(pad.on(ev => {
    if (ev.type === 'attend') { if (ev.on) m.attend('pad'); else if (!id || document.activeElement !== id.input) m.attend(null); }
    else if (ev.type === 'show') m.peek(ev.shown);
    else if (ev.type === 'key') m.poke();
  }));
  return () => offs.splice(0).forEach(f => f());
}

// ---------------------------------------------------------------- floating-label field (wraps the field() result, same input and label)
export function floatField(f) {
  const { el, input } = f, label = el.querySelector('.de-field__label');
  const box = h('div', { class: 'lg-box' });
  input.before(box);
  box.append(label, input, h('i', { class: 'lg-glow', 'aria-hidden': 'true' }), h('i', { class: 'lg-line', 'aria-hidden': 'true' }));
  el.classList.add('de-field--float');
  input.setAttribute('placeholder', ' ');
  const sync = () => box.classList.toggle('has-v', !!input.value);
  input.addEventListener('input', sync); input.addEventListener('change', sync);
  sync();
  f.box = box;
  f.shake = () => { if (calm()) return; box.classList.remove('is-shake'); void box.offsetWidth; box.classList.add('is-shake'); };
  return f;
}

// ---------------------------------------------------------------- the button: wide pill -> circle with a loader -> circle with a tick
// state('idle' | 'work' | 'done'). label(text) keeps the words for screen readers even while the circle hides them.
export function goButton({ text, cls = 'de-btn--accent', onclick }) {
  const t = h('span', { class: 'lg-go__t', text });
  const ld = h('span', { class: 'de-btn__ld lg-go__ld', 'aria-hidden': 'true' }, loader('bounce'));
  const ck = h('span', { class: 'lg-go__ck', 'aria-hidden': 'true' });
  const el = h('button', { class: `de-btn ${cls} lg-go`, type: 'button', onclick }, t, ld, ck);
  let st = 'idle';
  const api = {
    el, label(s) { t.textContent = s; },
    get st() { return st; },
    state(s) {
      if (s === st) return; st = s;
      el.classList.toggle('is-work', s === 'work'); el.classList.toggle('is-done', s === 'done');
      if (s === 'work') el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
      ck.replaceChildren(s === 'done' ? checkMark(26) : '');
    },
    shake() { if (calm()) return; el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); },
    ready() { if (calm()) return; el.classList.remove('is-ready'); void el.offsetWidth; el.classList.add('is-ready'); },   // the button just became usable: one small nudge
  };
  el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove('is-shake', 'is-ready'); });
  return api;
}

// ---------------------------------------------------------------- confetti: small paper bits that pop out, drift down and fade
const CONF = ['is-gold', 'is-plum', 'is-cream', 'is-coral', 'is-gold', 'is-mint'];
let liveConf = 0;
export function confetti(anchor, count = 16) {
  if (!anchor?.isConnected || calm() || document.hidden || liveConf >= 2) return;
  const r = anchor.getBoundingClientRect(); if (!r.width && !r.height) return;
  const box = h('span', { class: 'lg-conf', 'aria-hidden': 'true' });
  box.style.setProperty('--cx', Math.round(r.left + r.width / 2) + 'px'); box.style.setProperty('--cy', Math.round(r.top + r.height / 2) + 'px');
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.21, d = 54 + (i * 37 % 46), b = h('i', { class: CONF[i % CONF.length] + (i % 4 === 0 ? ' is-dot' : '') });
    b.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px'); b.style.setProperty('--dy', Math.round(Math.sin(a) * d * 0.8 - 30) + 'px');
    b.style.setProperty('--rot', (i % 2 ? 1 : -1) * (180 + i * 47) + 'deg'); b.style.setProperty('--dl', (i % 4) * 30 + 'ms');
    box.append(b);
  }
  document.body.append(box); liveConf++;
  setTimeout(() => { box.remove(); liveConf--; }, 1700);
}

// ---------------------------------------------------------------- success: tick, cheer, burst, then a gold wash carries you into the app
// celebrate({ btn (goButton), mascot, pad, from (element the wash grows out of), go (async: opens the app) }). Resolves when the app is showing.
export async function celebrate({ btn, mascot, pad, from, go }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  btn.state('done'); mascot?.cheer(); pad?.celebrate?.(); announce('ঢুকে পড়েছেন');
  if (calm()) { await sleep(320); await go(); return; }
  gooBurst(from || btn.el, { count: 10 }); confetti(mascot?.el || btn.el);
  await sleep(760);
  const W = innerWidth, H = innerHeight, r = (from || btn.el).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const wash = h('div', { class: 'lg-wash', 'aria-hidden': 'true' }, h('i', { class: 'lg-wash__disc' }), h('img', { class: 'lg-wash__logo', src: 'ui/assets/diff-edu-logo.svg', alt: '', width: '44', height: '58' }));
  wash.style.setProperty('--wx', Math.round(x) + 'px'); wash.style.setProperty('--wy', Math.round(y) + 'px');
  wash.style.setProperty('--wd', Math.ceil(Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 2 + 40) + 'px');
  document.body.append(wash);
  await sleep(430);   // the disc has covered the screen
  try { await go(); } catch { /* the app shows its own message */ }
  await sleep(180);
  wash.classList.add('is-out');
  setTimeout(() => wash.remove(), 520);
}
