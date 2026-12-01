// PIN pad (spec P5): 4-6 dots, 3x4 keys, show/hide, physical keyboard, Bangla digits typed on a phone keyboard become English.
import { h } from './dom.js';
import { icon } from './icons.js';
import { bn, ascii } from '../core/bn.js';
import { calm } from './motion.js';

export function createPinPad({ label = 'পিন', min = 4, max = 6, autocomplete = 'current-password', name = 'pin', onChange, onSubmit } = {}) {
  let pin = '', shown = false, busy = false, keyboard = true, attending = false, rejectT = 0;
  const subs = new Set(), tell = ev => subs.forEach(f => f(ev));   // listeners (the mascot): attend, show, key
  const tick = p => { try { if (!calm()) navigator.vibrate?.(p); } catch { /* no vibration here */ } };
  const dots = h('div', { class: 'de-pindots', 'aria-hidden': 'true' });
  const say = h('span', { class: 'sr-only', 'aria-live': 'polite' });
  const err = h('p', { class: 'pin-error', role: 'alert', hidden: true });
  // The real (hidden) password input lets the phone's password saver and autofill work; it mirrors the pad.
  const real = h('input', { class: 'pin-real', type: 'password', name, autocomplete, inputmode: 'numeric', maxlength: String(max), tabindex: '-1', 'aria-label': label });
  const eye = h('button', { class: 'de-btn de-btn--text pin-eye', type: 'button', 'aria-pressed': 'false', onclick: () => { shown = !shown; eye.classList.remove('is-flip'); void eye.offsetWidth; eye.classList.add('is-flip'); paint(); tell({ type: 'show', shown }); } });
  const keyBtn = (text, aria, cls, on) => h('button', { class: 'de-pinpad__key' + (cls ? ' ' + cls : ''), type: 'button', 'aria-label': aria, onclick: on, text });
  // the soft gold glow under a pressed key: starts under the finger on touch-down (or in the middle for a physical key)
  const glow = (k, x, y) => { if (calm()) return; k.style.setProperty('--hx', x + 'px'); k.style.setProperty('--hy', y + 'px'); k.classList.remove('is-hit'); void k.offsetWidth; k.classList.add('is-hit'); };
  const go = keyBtn('ঠিক আছে', 'ঠিক আছে', 'de-pinpad__key--go', () => submit());
  const del = keyBtn('মুছুন', 'শেষ সংখ্যা মুছুন', '', () => set(pin.slice(0, -1)));
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => keyBtn(bn(n), `সংখ্যা ${bn(n)}`, '', () => push(String(n))));
  const zero = keyBtn(bn(0), `সংখ্যা ${bn(0)}`, '', () => push('0'));
  const pad = h('div', { class: 'de-pinpad' }, ...keys, del, zero, go);
  [...keys, del, zero, go].forEach((k, i) => { k.style.setProperty('--kd', String((i / 3 | 0) + i % 3)); k.addEventListener('animationend', e => { if (e.target === k) k.classList.remove('is-hit'); }); });
  pad.addEventListener('pointerdown', e => { const k = e.target.closest?.('.de-pinpad__key'); if (!k || k.disabled) return; const r = k.getBoundingClientRect(); glow(k, Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)); tick(5); });

  function paint() {
    // the dot elements stay, only their class changes, so a filling dot can pop (ui/motion.css) and an emptying one can settle
    const n = Math.max(min, pin.length);
    while (dots.children.length < n) { const d = h('i', { class: 'de-pindots__dot' }); d.style.setProperty('--i', String(dots.children.length)); d.addEventListener('animationend', () => d.classList.remove('is-pop', 'is-del')); dots.append(d); }
    while (dots.children.length > n) dots.lastElementChild.remove();
    [...dots.children].forEach((d, i) => {
      const was = d.classList.contains('is-on'), now = i < pin.length;
      d.classList.toggle('is-on', now); d.textContent = shown && now ? bn(pin[i]) : '';
      if (was !== now && !calm()) { d.classList.remove('is-pop', 'is-del'); void d.offsetWidth; d.classList.add(now ? 'is-pop' : 'is-del'); }   // a filling dot pops with a ring, an emptying one settles
    });
    dots.classList.toggle('is-shown', shown);   // "দেখুন": the filled dots turn into the digits (no extra line, so nothing below jumps)
    eye.replaceChildren(icon(shown ? 'eyeoff' : 'eye'), shown ? 'লুকান' : 'দেখুন');
    eye.setAttribute('aria-pressed', String(shown));
    go.disabled = pin.length < min || busy; go.setAttribute('aria-disabled', String(go.disabled));
    [...keys, del].forEach(k => { k.disabled = busy; });
    real.value = pin;
    say.textContent = pin.length ? `${bn(pin.length)}টা সংখ্যা দেওয়া হয়েছে` : 'কোনো সংখ্যা দেওয়া হয়নি';   // never the digits themselves
  }
  function set(v) { if (rejectT) { clearTimeout(rejectT); rejectT = 0; dots.classList.remove('is-bad', 'is-shake'); } pin = v; paint(); onChange?.(pin); }
  function push(d) { if (busy || pin.length >= max) return; if (rejectT) set(''); attend(true); tell({ type: 'key' }); set(pin + d); }
  function attend(on) { if (on === attending) return; attending = on; tell({ type: 'attend', on }); }
  function submit() { if (busy || pin.length < min) return; onSubmit?.(pin); }
  real.addEventListener('input', () => { const v = ascii(real.value).replace(/\D/g, '').slice(0, max); set(v); });
  const onKey = e => {
    if (!keyboard) return;
    const t = document.activeElement;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t !== real) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = ascii(e.key);
    if (/^\d$/.test(d)) { e.preventDefault(); const k = d === '0' ? zero : keys[+d - 1]; if (k && !k.disabled) glow(k, k.offsetWidth / 2, k.offsetHeight / 2); push(d); }
    else if (e.key === 'Backspace') { e.preventDefault(); set(pin.slice(0, -1)); }
    else if (e.key === 'Enter' && t?.tagName !== 'BUTTON') { e.preventDefault(); submit(); }
  };
  document.addEventListener('keydown', onKey);
  // does the PIN pad have your attention? (a key or the eye button focused or pressed, a digit typed). Tapping anywhere else takes it away.
  const wrapEl = h('div', { class: 'pin-wrap' }, real, dots, say, err, h('div', { class: 'pin-tools' }, eye), pad);
  wrapEl.addEventListener('focusin', () => attend(true));
  wrapEl.addEventListener('pointerdown', () => attend(true), { passive: true });
  wrapEl.addEventListener('focusout', e => { if (!busy && !wrapEl.contains(e.relatedTarget) && e.relatedTarget) attend(false); });
  const outside = e => { if (attending && !busy && !wrapEl.contains(e.target)) attend(false); };
  document.addEventListener('pointerdown', outside, { capture: true, passive: true });
  const el = wrapEl;
  paint();
  return {
    el, value: () => pin,
    // emptying the pad from code is silent (no onChange): an error message that was just shown must stay until the person types again
    clear() { pin = ''; paint(); },
    error(text) { err.textContent = text || ''; err.hidden = !text; if (text && !matchMedia('(prefers-reduced-motion: reduce)').matches) { dots.classList.remove('is-shake'); void dots.offsetWidth; dots.classList.add('is-shake'); } },
    busy(b) { busy = !!b; paint(); },
    // wrong PIN: the dots turn coral and shake, then empty (a new key press empties them at once)
    reject(done) {
      if (calm()) { pin = ''; paint(); done?.(); return; }
      clearTimeout(rejectT); dots.classList.remove('is-shake'); void dots.offsetWidth; dots.classList.add('is-bad', 'is-shake');
      rejectT = setTimeout(() => { rejectT = 0; dots.classList.remove('is-bad', 'is-shake'); pin = ''; paint(); done?.(); }, 520);
    },
    // right PIN: the dots light up in a wave
    celebrate() { dots.classList.add('is-ok'); },
    on(fn) { subs.add(fn); return () => subs.delete(fn); },
    isAttending: () => attending,
    enableKeyboard(on) { keyboard = on; },
    destroy() { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', outside, true); clearTimeout(rejectT); subs.clear(); },
  };
}
