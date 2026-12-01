// Game feel for the learning games: tiny sounds (WebAudio, no files), vibration, confetti, a top bar (time, hearts, combo), and the player's own bests, streak
// and daily mission. Bests, streak and mission are kept on this phone only (the server keeps the points). Sound and vibration can be switched off.
import { h } from '../../ui/dom.js';
import { aicon } from '../../ui/aicons.js';
import { bn, dhakaDay } from '../../core/bn.js';
import { addDays } from './logic.js';

const KEY = 'de_gfx';
const load = k => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode: nothing to keep */ } };
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
let on = load(KEY) !== 'off', actx = null;

function tone(freq, at, dur, type = 'sine', vol = 0.13) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* no audio on this phone: the game still works */ }
}
const play = (...notes) => { if (on) notes.forEach(n => tone(...n)); };
export const fx = {
  get on() { return on; },
  set(v) { on = !!v; save(KEY, on ? 'on' : 'off'); },
  ok(combo = 0) { const f = 520 + 40 * Math.min(combo, 8); play([f, 0, 0.12], [f * 1.5, 0.08, 0.16]); this.buzz(12); },
  bad() { play([170, 0, 0.22, 'sawtooth', 0.09]); this.buzz(70); },
  tick() { play([900, 0, 0.04, 'square', 0.04]); },
  boost() { play([300, 0, 0.12, 'triangle'], [600, 0.06, 0.2, 'triangle']); },
  win() { play([523, 0, 0.16], [659, 0.14, 0.16], [784, 0.28, 0.16], [1047, 0.42, 0.34]); this.buzz([30, 40, 30]); },
  end() { play([392, 0, 0.18], [330, 0.16, 0.26]); },
  buzz(p) { if (on) try { navigator.vibrate?.(p); } catch { /* ignore */ } },
};

// ---- confetti: one canvas over the screen, two bursts from the lower corners, gone in about 1.8 s. A second call replaces the first (rapid taps never stack canvases) ----
let confettiStop = null;
export function confetti() {
  if (calm()) return;
  confettiStop?.();
  const cs = getComputedStyle(document.documentElement), cols = ['--de-fun-coral', '--de-fun-mint', '--de-fun-sky', '--de-fun-sunny'].map(n => cs.getPropertyValue(n).trim() || '#FFD84D');
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = h('canvas', { width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true', style: { position: 'fixed', inset: '0', width: W + 'px', height: H + 'px', 'pointer-events': 'none', 'z-index': '60' } }), c = cv.getContext('2d');
  c.scale(dpr, dpr);
  // two fans from the lower corners aimed at the middle, a few strips and a few dots; each piece has its own spin and flutter
  const bits = Array.from({ length: 56 }, (_, i) => { const left = i % 2 === 0, ang = (left ? -60 : -120) * Math.PI / 180 + (Math.random() - 0.5) * 0.9, sp = 520 + Math.random() * 380;
    return { x: left ? W * 0.12 : W * 0.88, y: H * 0.78, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 4 + Math.random() * 4, c: cols[i % 4], a: Math.random() * 6, w: (Math.random() - 0.5) * 14, dot: i % 5 === 0, ph: Math.random() * 6 }; });
  document.body.append(cv);
  let last = performance.now(), age = 0, raf = 0;
  const LIFE = 1.8;
  const stop = () => { cancelAnimationFrame(raf); cv.remove(); if (confettiStop === stop) confettiStop = null; };
  confettiStop = stop;
  const tick = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; age += dt;
    c.clearRect(0, 0, W, H);
    const fade = age > LIFE - 0.5 ? Math.max(0, (LIFE - age) / 0.5) : 1;   // the last half second fades out, nothing pops away
    for (const b of bits) {
      const drag = Math.exp(-2.2 * dt); b.vx *= drag; b.vy = b.vy * drag + 700 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; b.ph += dt * 9;
      c.globalAlpha = fade; c.fillStyle = b.c; c.save(); c.translate(b.x, b.y); c.rotate(b.a);
      if (b.dot) { c.beginPath(); c.arc(0, 0, b.r * 0.7, 0, 6.3); c.fill(); } else { c.scale(1, Math.cos(b.ph)); c.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); }   // cos squashes the strip like paper flipping over
      c.restore();
    }
    if (age < LIFE) raf = requestAnimationFrame(tick); else stop();
  };
  raf = requestAnimationFrame(tick);
  document.addEventListener('visibilitychange', function onHide() { if (document.hidden) { stop(); document.removeEventListener('visibilitychange', onHide); } });
}

// ---- a number that counts up to its value (ease-out, one go). Reduced motion or a hidden tab: the final number at once. Bangla digits via fmt ----
export function countUp(el, to, fmt = v => String(v), ms = 800) {
  const set = v => { el.textContent = fmt(v); };
  if (calm() || document.hidden || !(to > 0)) return set(to);
  const t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
  set(0);
  const step = now => {
    if (!el.isConnected) return;
    const t = Math.min(1, (now - t0) / ms);
    set(Math.round(to * ease(t)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---- the top bar: a draining time bar (a scaleX, not a width), hearts that pop out when lost, a combo line ----
export function makeHud({ hearts = 0, maxTime = 60, bar: showBar = true } = {}) {
  const info = h('span', { class: 'gm-info' }), lives = h('span', { class: 'gm-hearts', 'aria-hidden': 'true' }), fill = h('i'), bar = h('div', { class: 'gm-bar', role: 'presentation' }, fill), combo = h('div', { class: 'gm-combo', 'aria-live': 'polite' });
  const snd = h('button', { class: 'de-btn de-btn--text gm-snd', type: 'button', 'aria-label': 'শব্দ আর ভাইব্রেশন চালু বা বন্ধ', onclick: () => { fx.set(!fx.on); paintSnd(); } });
  const paintSnd = () => snd.replaceChildren(aicon(fx.on ? 'sound' : 'mute'));
  paintSnd();
  let prevHl = null, prevCb = '';
  const el = h('div', { class: 'gm-top' }, h('div', { class: 'gm-hud' }, info, lives, snd), showBar ? bar : null, combo);
  return {
    el,
    set({ time, text, hearts: hl, combo: cb }) {
      if (time != null) { const low = time < maxTime * 0.2; fill.style.transform = `scaleX(${Math.max(0, Math.min(1, time / maxTime))})`; if (low !== bar.classList.contains('is-low')) bar.classList.toggle('is-low', low); }
      if (text != null && info.textContent !== text) info.textContent = text;
      if (hl != null && hl !== prevHl) {
        const lost = prevHl != null && hl < prevHl;
        lives.replaceChildren(...Array.from({ length: Math.max(0, hl) }, () => aicon('heart')), ...Array.from({ length: Math.max(0, hearts - hl) }, () => aicon('heart', 'ai--dim')));
        if (lost) { const gone = lives.children[Math.max(0, hl)]; if (gone) { gone.classList.add('gm-lost'); } lives.classList.add('gm-ouch'); setTimeout(() => lives.classList.remove('gm-ouch'), 420); }
        prevHl = hl;
      }
      if (cb != null) { const t = cb >= 3 ? `${bn(cb)} কম্বো!` : ''; if (t !== combo.textContent) { combo.replaceChildren(...(t ? [aicon('flame', 'ai--live'), t] : [])); combo.classList.remove('pop'); if (t) { void combo.offsetWidth; combo.classList.add('pop'); } } }
    },
  };
}

// ---- own bests, streak, daily mission (this phone only) ----
export const MISSION = 3;
const sk = id => 'de_gstats_' + id;
const read = id => { try { return JSON.parse(load(sk(id)) || '{}') || {}; } catch { return {}; } };
const streakOf = (s, day) => (s.last === day || s.last === addDays(day, -1) ? s.streak || 0 : 0);
export const stats = {
  view(id) { const s = read(id), day = dhakaDay(); return { best: s.best || {}, streak: streakOf(s, day), today: s.day === day ? s.games || [] : [], mons: (s.mon || []).length }; },
  // A monster beaten for the first time goes into the collection. Returns true when it is new.
  collect(id, key) { const s = read(id), mon = s.mon || []; if (mon.includes(key)) return false; mon.push(key); save(sk(id), JSON.stringify({ ...s, mon })); return true; },
  // Call once per finished round. Returns what to show on the result.
  record(id, game, points) {
    const s = read(id), day = dhakaDay(), best = s.best || {}, prev = best[game] || 0, today = s.day === day ? s.games || [] : [];
    const first = s.last !== day, streak = first ? streakOf(s, day) + 1 : s.streak || 1, wasDone = today.length >= MISSION;
    if (!today.includes(game)) today.push(game);
    if (points > prev) best[game] = points;
    save(sk(id), JSON.stringify({ ...s, best, last: day, streak, day, games: today }));
    return { prev, isBest: points > prev && prev > 0, streak, today: today.length, missionJust: !wasDone && today.length >= MISSION };
  },
};
