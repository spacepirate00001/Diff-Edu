// P4: Style #1 "কুষ্টিয়া স্কাই ও ডিফি" login with live Kushtia sky, Diffy mascot & floating card.
import { h } from '../../ui/dom.js';
import { setBusy } from '../../ui/extras.js';
import { field } from '../../ui/field.js';
import { icon } from '../../ui/icons.js';
import { createPinPad } from '../../ui/pinpad.js';
import { session } from '../../core/session.js';
import { loadMe, rememberedId, rememberId } from '../../core/account.js';
import { loginMessage } from '../../core/errors.js';
import { validLoginId, loginId, validPin, normPin } from '../../core/pin.js';
import { openForgot } from './forgot.js';

export function login(ctx) {
  const id = field({ label: 'মোবাইল নম্বর বা আইডি', value: rememberedId(), autocomplete: 'username', onBrand: false, name: 'username', help: 'কোচিং থেকে পাওয়া আইডি দিন' });
  id.input.setAttribute('autocapitalize', 'none'); id.input.setAttribute('spellcheck', 'false'); id.input.setAttribute('autocorrect', 'off');
  const remember = h('input', { type: 'checkbox', id: 'remember', checked: !!rememberedId() });
  const msg = h('p', { class: 'login-error login-error--light', role: 'alert', hidden: true });
  let busy = false;
  const pad = createPinPad({ label: 'পিন (৪–৬ সংখ্যা)', onChange: () => { msg.hidden = true; id.error(''); update(); }, onSubmit: () => submit() });
  const go = h('button', { class: 'de-btn de-btn--primary login-submit', type: 'button', onclick: () => submit(), text: 'লগইন করুন' });
  function update() { go.disabled = busy || !validLoginId(id.input.value) || !validPin(pad.value()); }
  id.input.addEventListener('input', () => { msg.hidden = true; id.error(''); update(); });
  function fail(text) { msg.textContent = text; msg.hidden = false; id.error(text.startsWith('আইডি') ? ' ' : ''); }
  async function submit() {
    if (busy || go.disabled) return;
    busy = true; go.textContent = 'একটু অপেক্ষা…'; setBusy(go, true); pad.busy(true); msg.hidden = true; update();
    const r = await session.signIn(id.input.value, pad.value());
    let kind = r.ok ? 'ok' : r.kind;
    if (r.ok) {
      const me = await loadMe();
      if (!me.me) { await session.signOut(); kind = me.kind === 'noprofile' ? 'noprofile' : me.kind === 'offline' ? 'offline' : 'busy'; }
    }
    busy = false; go.textContent = 'লগইন করুন'; setBusy(go, false); pad.busy(false);
    if (kind === 'ok') { rememberId(remember.checked ? loginId(id.input.value) : ''); pad.destroy(); await ctx.afterSignIn(); return; }
    fail(loginMessage(kind, r.retryAfter));
    pad.clear(); pad.error(''); update();
  }

  const sky = h('header', { class: 'v6-sky welcome-sky login-sky', id: 'v6-sky', 'data-phase': 'morning' },
    h('i', { class: 'v6-stars', 'aria-hidden': 'true' }), h('i', { class: 'v6-cloud v6-cloud--a', 'aria-hidden': 'true' }), h('i', { class: 'v6-cloud v6-cloud--b', 'aria-hidden': 'true' }),
    h('div', { class: 'login-topbar' },
      h('button', { class: 'login-back', type: 'button', 'aria-label': 'ফিরে যান', onclick: () => ctx.back() }, icon('back')),
      h('div', { class: 'welcome-logo' },
        h('span', { class: 'v6-logo' }, h('img', { src: 'ui/assets/diff-edu-logo.svg', alt: '', width: '22', height: '29' })),
        h('span', { class: 'v6-brand__t' }, h('b', { text: 'Diff Edu' }), h('span', { text: 'প্রতিষ্ঠিত ২০০৯' }))),
      h('span', { class: 'login-city', text: 'কুষ্টিয়া' })),
    h('p', { class: 'v6-greet login-greet', id: 'v6-greet' }), h('p', { class: 'v6-wx', id: 'v6-wx', hidden: true }),
    h('div', { class: 'v7-stage login-stage', id: 'v7-stage', 'aria-hidden': 'true' },
      h('svg', { class: 'v7-track', viewBox: '0 0 100 132', preserveAspectRatio: 'none', focusable: 'false' }, h('path', { id: 'v7-track', 'vector-effect': 'non-scaling-stroke' })),
      h('i', { class: 'v6-orb v6-sun', id: 'v6-sun' }), h('i', { class: 'v6-orb v6-moon', id: 'v6-moon' }),
      h('span', { class: 'welcome-diffy login-diffy', 'data-diffy': 'cheering' })));

  const card = h('section', { class: 'login-card', 'aria-labelledby': 'page-title' },
    h('div', { class: 'login-card__head' },
      h('h1', { class: 'login-card__title', id: 'page-title', tabindex: '-1', text: 'স্বাগতম! লগইন করুন' }),
      h('p', { class: 'login-card__sub', text: 'অভিভাবক · শিক্ষার্থী · শিক্ষক · অফিস' })),
    h('form', { class: 'login-form', onsubmit: e => e.preventDefault() },
      id.el,
      h('label', { class: 'check-row', for: 'remember' }, remember, h('span', { text: 'এই ফোনে আইডি সেভ থাক' })),
      msg,
      h('div', { class: 'pin-card login-pin-card' }, pad.el),
      go,
      h('button', { class: 'de-btn de-btn--text login-forgot', type: 'button', onclick: openForgot, text: 'পিন মনে নেই? অফিসে যোগাযোগ করুন' })));

  const node = h('div', { class: 'de-screen tg-screen v6 login-v1' },
    h('main', { class: 'v6-body welcome-body' },
      sky,
      card,
      h('p', { class: 'login-tagline', text: 'Every child is Different.' })));

  const diffy = node.querySelector('[data-diffy]');
  const mount = () => { if (window.Diffy && diffy && !diffy.firstChild) diffy.appendChild(window.Diffy.make('cheering', 'de-mascot--lg')); };
  const t = setTimeout(mount, 400);
  update();
  return { node, onMount() { window.TodayV7?.paintSky?.(''); mount(); }, destroy() { clearTimeout(t); pad.destroy(); } };
}
export { normPin };
