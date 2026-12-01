// P4: login with a mobile number or id and a 4-6 digit PIN. Same account as the old app (own session, see core/session.js).
import { h } from '../../ui/dom.js';
import { fullPage } from '../../ui/page.js';
import { field } from '../../ui/field.js';
import { createPinPad } from '../../ui/pinpad.js';
import { loginDiffy, wireDiffy, floatField, goButton, celebrate, rise, dust } from '../../ui/loginfx.js';
import { session } from '../../core/session.js';
import { loadMe, rememberedId, rememberId } from '../../core/account.js';
import { loginMessage } from '../../core/errors.js';
import { validLoginId, loginId, validPin, normPin } from '../../core/pin.js';
import { openForgot } from './forgot.js';

export function login(ctx) {
  const id = floatField(field({ label: 'মোবাইল নম্বর বা আইডি', value: rememberedId(), autocomplete: 'username', onBrand: true, name: 'username', help: 'অফিস থেকে পাওয়া আইডি' }));
  id.input.setAttribute('autocapitalize', 'none'); id.input.setAttribute('spellcheck', 'false'); id.input.setAttribute('autocorrect', 'off');
  const remember = h('input', { type: 'checkbox', id: 'remember', checked: !!rememberedId() });
  remember.addEventListener('change', () => { remember.classList.remove('lg-pop'); void remember.offsetWidth; remember.classList.add('lg-pop'); });
  const m = loginDiffy();
  const msg = h('p', { class: 'login-error', role: 'alert', hidden: true });
  const sub = h('p', { class: 'full__sub', text: 'অফিস থেকে পাওয়া আইডি আর পিন দিন' });
  // the error takes the place of the line under the title (same height), so nothing below jumps when it appears
  const showMsg = text => { msg.textContent = text || ''; msg.hidden = !text; sub.hidden = !!text; };
  let busy = false;
  const pad = createPinPad({ label: 'পিন', onChange: () => { showMsg(''); id.error(''); update(); }, onSubmit: () => submit() });
  const go = goButton({ text: 'ঢুকুন', onclick: () => submit() });
  function update() { const was = go.el.disabled; go.el.disabled = busy || !validLoginId(id.input.value) || !validPin(pad.value()); if (was && !go.el.disabled) go.ready(); }
  id.input.addEventListener('input', () => { showMsg(''); id.error(''); update(); });
  function fail(text) {
    showMsg(text); const idBad = text.startsWith('আইডি'); id.error(idBad ? ' ' : '');
    if (idBad) id.shake(); go.shake(); m.nope(); pad.reject(update);   // the mascot shakes his head, the dots turn coral, the field and the button shake once
  }
  async function submit() {
    if (busy || go.el.disabled) return;
    busy = true; go.label('একটু অপেক্ষা…'); go.state('work'); pad.busy(true); showMsg(''); update();
    const r = await session.signIn(id.input.value, pad.value());
    let kind = r.ok ? 'ok' : r.kind;
    if (r.ok) {
      const me = await loadMe();
      if (!me.me) { await session.signOut(); kind = me.kind === 'noprofile' ? 'noprofile' : me.kind === 'offline' ? 'offline' : 'busy'; }
    }
    if (kind === 'ok') {
      rememberId(remember.checked ? loginId(id.input.value) : '');
      go.label('ঢুকে গেছেন');
      return celebrate({ btn: go, mascot: m, pad, go: async () => { pad.destroy(); await ctx.afterSignIn(); } });   // tick, cheer, burst, then a gold wash into the app
    }
    busy = false; go.label('ঢুকুন'); go.state('idle'); pad.busy(false); update();
    fail(loginMessage(kind, r.retryAfter));
  }
  const forgot = h('button', { class: 'de-btn de-btn--text on-brand-link', type: 'button', onclick: openForgot, text: 'পিন মনে নেই?' });
  const node = fullPage({ tone: 'deep', title: 'লগইন', back: true, onBack: () => ctx.back(), label: 'login', children: [
    sub,
    h('form', { class: 'login-form', onsubmit: e => e.preventDefault() }, id.el,
      h('label', { class: 'check-row check-row--brand', for: 'remember' }, remember, h('span', { text: 'এই ফোনে আইডি সেভ থাক' })),
      pad.el,
      forgot, go.el),
  ] });
  // the mascot sits beside the title; the id field, the PIN pad and the mascot are wired together
  const body = node.querySelector('.full__body'), title = body.querySelector('.full__title');
  body.prepend(h('div', { class: 'lg-hero' }, m.el, h('div', { class: 'lg-hero__t' }, title, sub, msg)));
  node.classList.add('lg-page'); node.prepend(dust());
  const keys = [...node.querySelectorAll('.de-pinpad__key')];
  rise([node.querySelector('.full__back'), node.querySelector('.full__logo'), null, title, sub, id.el, node.querySelector('.check-row'), node.querySelector('.pin-wrap .de-pindots'), node.querySelector('.pin-tools'), null, forgot, go.el]);
  keys.forEach(k => k.classList.add('lg-key'));
  m.el.style.setProperty('--i', '1'); setTimeout(() => m.wave(), 700);
  const unwire = wireDiffy(m, { id, pad, scope: node });
  update();
  return { node, destroy: () => { unwire(); m.destroy(); pad.destroy(); } };
}
export { normPin };
