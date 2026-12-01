// P6: make your own PIN. Forced right after sign-in when the account says must_change_pin (no way back, only logout),
// or by choice from "আরও → পিন বদলান" (asks the old PIN first, so a phone left lying around cannot change it).
// A PIN change never waits in the outbox: it needs the net.
import { h } from '../../ui/dom.js';
import { fullPage } from '../../ui/page.js';
import { createPinPad } from '../../ui/pinpad.js';
import { loginDiffy, wireDiffy, goButton, celebrate, rise, dust } from '../../ui/loginfx.js';
import { toast } from '../../ui/toast.js';
import { net } from '../../core/net.js';
import { checkOldPin, changePin } from '../../core/account.js';
import { pinProblem, pinsMatch, validPin, normPin } from '../../core/pin.js';
import { loginMessage } from '../../core/errors.js';

const STEPS = {
  old: ['পুরনো পিন দিন', 'আগে আপনার এখনকার পিন দিন।', 'পরের ধাপ'],
  new: ['নতুন পিন', 'নতুন পিন বেছে নিন। ৪ থেকে ৬টা সংখ্যা।', 'পরের ধাপ'],
  again: ['আবার লিখুন', 'একই পিন আরেকবার লিখুন।', 'সেভ করুন'],
};
export function pinSet(ctx, { forced = false } = {}) {
  let step = forced ? 'new' : 'old', first = '', busy = false, shown = '';
  const head = h('h2', { class: 'pin-step' }), note = h('p', { class: 'full__sub' });
  const msg = h('p', { class: 'login-error', role: 'alert', hidden: true });
  // the error takes the place of the line under the step name (same height), so nothing below jumps when it appears
  const showMsg = text => { msg.textContent = text || ''; msg.hidden = !text; note.hidden = !!text; };
  const m = loginDiffy({ size: 'sm' });
  const order = forced ? ['new', 'again'] : ['old', 'new', 'again'];
  const steps = h('div', { class: 'lg-steps', 'aria-hidden': 'true' }, ...order.map(() => h('i')));
  const offline = h('p', { class: 'pin-offline', role: 'status', hidden: true, text: 'নেট লাগবে। নেট চালু করে আবার চেষ্টা করুন।' });
  const save = goButton({ text: '', onclick: () => next() });
  const pad = createPinPad({ label: 'পিন', autocomplete: 'new-password', name: 'new-pin', onChange: () => { showMsg(''); update(); }, onSubmit: () => next() });
  const reason = h('p', { class: 'pin-why', text: 'নিরাপত্তার জন্য নিজের পিন ঠিক করুন।' });
  function paint() {
    const [t, s, b] = STEPS[step]; head.textContent = t; note.textContent = s; save.label(busy ? 'একটু অপেক্ষা…' : b); save.state(busy ? 'work' : 'idle'); pad.clear(); update();
    steps.children.length && [...steps.children].forEach((d, i) => d.classList.toggle('is-on', i <= order.indexOf(step)));
    if (shown && shown !== step) { for (const n of [head, note]) { n.classList.remove('lg-swap'); void n.offsetWidth; n.classList.add('lg-swap'); } }   // the new step's words slide in
    shown = step;
  }
  function update() { const off = net.isOffline(); offline.hidden = !off; save.el.disabled = busy || off || !validPin(pad.value()); }
  const offNet = net.on(update);
  const error = text => { showMsg(text); m.nope(); pad.reject(update); };
  async function next() {
    if (busy || save.el.disabled) return;
    const pin = normPin(pad.value());
    if (step === 'old') {
      busy = true; paintBusy();
      const r = await checkOldPin(pin);
      busy = false;
      if (!r.ok) { paint(); return error(loginMessage(r.kind === 'bad' ? 'bad' : r.kind, r.retryAfter).replace('আইডি বা পিন মিলছে না', 'পুরনো পিন মিলছে না')); }
      step = 'new'; m.say('cheer', 700); return paint();
    }
    if (step === 'new') {
      const bad = pinProblem(pin); if (bad) return error(bad);
      first = pin; step = 'again'; m.say('cheer', 700); return paint();
    }
    if (!pinsMatch(first, pin)) { step = 'new'; paint(); return error('দুটো পিন মেলেনি। আবার নতুন পিন দিন।'); }
    busy = true; paintBusy();
    const r = await changePin(pin);
    busy = false;
    if (r.ok) {
      save.label('সেভ হয়েছে');
      return celebrate({ btn: save, mascot: m, pad, go: async () => { toast('নতুন পিন সেভ হয়ে গেছে।'); pad.destroy(); offNet(); return forced ? ctx.afterPinSet() : ctx.replace('/more'); } });   // tick, cheer, burst, then a gold wash into the app
    }
    paint(); pad.clear();
    error(r.stage === 'flag' ? 'নতুন পিন চালু হয়ে গেছে, তবে সার্ভারে পুরোপুরি জমা হয়নি। আবার একই পিন দিয়ে সেভ করুন।' : r.kind === 'offline' ? 'নেট নেই। নেট চালু করে আবার চেষ্টা করুন।' : 'সেভ করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
    if (r.stage === 'flag') { step = 'again'; first = pin; paint(); }
  }
  function paintBusy() { pad.busy(busy); update(); save.label('একটু অপেক্ষা…'); save.state('work'); }
  const body = [forced ? reason : null, h('div', { class: 'lg-hero' }, m.el, h('div', { class: 'lg-hero__t' }, head, note, msg)), steps, offline, h('div', { class: 'pin-card' }, pad.el), save.el,
    forced ? h('button', { class: 'de-btn de-btn--text on-brand-link', type: 'button', onclick: () => ctx.logout(), text: 'লগআউট' }) : null];
  const node = fullPage({ tone: 'deep', title: forced ? 'নিজের পিন ঠিক করুন' : 'পিন বদলান', back: !forced, onBack: () => ctx.back(), label: 'pin-set', children: body });
  node.classList.add('lg-page'); node.prepend(dust());
  const rows = [...node.querySelector('.full__body').children];
  rise([node.querySelector('.full__back'), node.querySelector('.full__logo'), ...rows]);
  node.querySelectorAll('.de-pinpad__key').forEach(k => k.classList.add('lg-key'));
  m.el.style.setProperty('--i', '2');
  const unwire = wireDiffy(m, { pad, scope: node });
  paint();
  return { node, destroy() { unwire(); m.destroy(); pad.destroy(); offNet(); } };
}
