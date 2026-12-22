// "মানুষ" (admin): find anyone by name, login id or phone; fix their name, phone, class or roll; give a new PIN (a new PIN is shown once, the person must change it at the next sign-in).
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { openSheet } from '../../ui/sheet.js';
import { confirmBox } from '../../ui/dialog.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { icon } from '../../ui/icons.js';
import { sel, request, fn, rows } from '../../core/api.js';
import { store } from '../../core/store.js';
import { bn } from '../../core/bn.js';
import { LEVELS, PEOPLE_ROLES, filterPeople, personSub, personPatch, pinResetCall, pinResetText, newPin, loginOf, digitsOf, validateNewTeacher, newTeacherText, adminUsersError } from './logic.js';

const load = async () => {
  const r = await sel('profiles', 'select=id,full_name,login_id,role,phone,students(id,class_level,roll,active)&role=in.(student,guardian,teacher)&order=full_name&limit=2000');
  return r.kind === 'ok' ? { kind: 'ok', data: rows(r) } : { kind: r.kind === 'offline' ? 'offline' : 'error' };
};
export function peoplePage() {
  let q = '', role = '';
  return dataPage({
    key: 'office.people', load, isEmpty: () => false,
    draw: (d, reload) => {
      const addTeacher = h('button', { class: 'de-btn de-btn--secondary', type: 'button', onclick: () => newTeacherSheet(reload) }, icon('plus'), 'নতুন শিক্ষক যোগ');
      const search = field({ label: 'নাম, আইডি বা মোবাইল', value: q, autocomplete: 'off' }), box = h('div');
      const list = () => {
        const shown = filterPeople(d, { q, role }).slice(0, 80);
        box.replaceChildren(shown.length ? h('div', { class: 'de-card' }, h('ul', { class: 'tc-list' }, ...shown.map(p => h('li', {}, h('button', { class: 'de-row more-row', type: 'button', onclick: () => edit(p, reload) },
          h('span', { class: 'de-row__main' }, h('span', { class: 'de-row__title', text: p.full_name }), h('span', { class: 'de-row__sub', text: personSub(p) })), icon('chev'))))))
          : stateCard({ kind: 'empty', title: 'কাউকে পাওয়া গেল না', text: 'নামের অন্য বানানে বা আইডি দিয়ে খুঁজুন।' }));
      };
      search.input.addEventListener('input', () => { q = search.input.value; list(); });
      const chips = h('div'), drawChips = () => chips.replaceChildren(chipRow('কারা', [chip('সবাই', !role, () => { role = ''; drawChips(); list(); }), ...PEOPLE_ROLES.map(([k, l]) => chip(l, role === k, () => { role = k; drawChips(); list(); }))]));
      drawChips(); list();
      return h('div', { class: 'tc-page' }, addTeacher, search.el, chips, box, d.length > 80 ? h('p', { class: 'tc-cap', text: 'প্রথম ৮০ জন দেখানো হচ্ছে, নাম লিখে খুঁজুন।' }) : null);
    },
  });
}
function newTeacherSheet(reload) {
  const name = field({ label: 'শিক্ষকের নাম', maxlength: 100 });
  const login = field({ label: 'লগইন আইডি', maxlength: 20, help: 'ইংরেজি ছোট অক্ষর বা সংখ্যা, যেমন t05', autocomplete: 'off' });
  const pin = field({ label: 'পিন (৪–৬ সংখ্যা)', inputmode: 'numeric', maxlength: 6, value: newPin(), autocomplete: 'off' });
  const phone = field({ label: 'মোবাইল (ঐচ্ছিক)', inputmode: 'tel', maxlength: 11 });
  login.input.addEventListener('input', () => { const v = loginOf(login.input.value); if (v !== login.input.value) login.input.value = v; });
  for (const f of [pin, phone]) f.input.addEventListener('input', () => { const v = digitsOf(f.input.value, f.input.maxLength); if (v !== f.input.value) f.input.value = v; });
  const go = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'শিক্ষক যোগ করুন' });
  const sheet = openSheet({ title: 'নতুন শিক্ষক যোগ', content: h('div', { class: 'sheet-col' }, name.el, login.el, pin.el, phone.el, go) });
  go.addEventListener('click', async () => {
    const v = validateNewTeacher({ name: name.input.value, login: login.input.value, pin: pin.input.value, phone: phone.input.value });
    name.error(v.errors.name || ''); login.error(v.errors.login || ''); pin.error(v.errors.pin || ''); phone.error(v.errors.phone || '');
    if (!v.ok) return;
    go.disabled = true; go.textContent = 'একটু অপেক্ষা…';
    const r = await fn('admin-users', v.value, true);
    go.disabled = false; go.textContent = 'শিক্ষক যোগ করুন';
    if (r.kind !== 'ok') return toast(adminUsersError(r));
    sheet.close(); reload();
    const text = newTeacherText(v.value.full_name, v.value.login_id, v.value.pin);
    openSheet({ title: 'নতুন শিক্ষক তৈরি হয়েছে', content: h('div', { class: 'sheet-col' }, h('p', { class: 'de-row__sub', text: 'এই তথ্য লিখে বা কপি করে দিন। পাতা বন্ধ করলে পিন আর দেখা যাবে না।' }), h('pre', { class: 'tc-pre', text }),
      h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'কপি করুন', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('কপি হয়েছে'); } catch { toast('কপি হয়নি, লেখা চেপে ধরে কপি করুন।'); } } })) });
  });
}
function edit(p, reload) {
  const s0 = p.students?.[0]; let cls = s0 ? Number(s0.class_level) : null;
  const name = field({ label: 'নাম', value: p.full_name, maxlength: 100 }), phone = field({ label: 'মোবাইল', value: p.phone || '', inputmode: 'tel', maxlength: 11 });
  const roll = s0 ? field({ label: 'রোল', value: String(s0.roll ?? ''), inputmode: 'numeric', maxlength: 9 }) : null;
  const clsBox = h('div'), drawCls = () => clsBox.replaceChildren(chipRow('ক্লাস', LEVELS.map(l => chip(bn(l), cls === l, () => { cls = l; drawCls(); }))));
  if (s0) drawCls();
  const save = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'সংরক্ষণ' });
  const reset = h('button', { class: 'de-btn de-btn--secondary', type: 'button', text: 'নতুন পিন দিন' });
  const newLogin = field({ label: 'নতুন লগইন আইডি (বদলাতে চাইলে)', value: '', autocomplete: 'off', maxlength: 20 });
  const loginPin = field({ label: 'নতুন/বর্তমান পিন (৪–৬ সংখ্যা)', value: '', inputmode: 'numeric', maxlength: 6 });
  const chIdBtn = h('button', { class: 'de-btn de-btn--secondary', type: 'button', text: 'ইউজার আইডি ও পিন বদলান' });
  const sheet = openSheet({ title: p.full_name, content: h('div', { class: 'sheet-col' }, h('p', { class: 'de-row__sub', text: personSub(p) }), name.el, phone.el, roll?.el, s0 ? clsBox : null, save, reset,
    h('hr', { style: 'border:0;border-top:1px solid var(--de-line);margin:6px 0' }),
    newLogin.el, loginPin.el, chIdBtn) });
  save.addEventListener('click', async () => {
    const v = personPatch(p, { name: name.input.value, phone: phone.input.value, cls, roll: roll?.input.value });
    name.error(v.errors.name || ''); phone.error(v.errors.phone || ''); roll?.error(v.errors.roll || ''); if (!v.ok) return;
    if (!v.changed) return sheet.close();
    save.disabled = true;
    const rs = [];
    if (Object.keys(v.profile).length) rs.push(await request('PATCH', `/rest/v1/profiles?id=eq.${p.id}`, v.profile, { prefer: 'return=minimal' }));
    if (Object.keys(v.student).length) rs.push(await request('PATCH', `/rest/v1/students?id=eq.${s0.id}`, v.student, { prefer: 'return=minimal' }));
    save.disabled = false;
    const bad = rs.find(r => r.kind !== 'ok');
    if (bad) return toast(bad.kind === 'offline' ? 'নেট নেই। নেট এলে আবার চেষ্টা করুন।' : 'হয়নি, আবার চেষ্টা করুন।');
    store.del?.('c.allstudents'); sheet.close(); toast('সংরক্ষণ হয়েছে।'); reload();
  });
  reset.addEventListener('click', async () => {
    if (!await confirmBox({ title: 'নতুন পিন দেবেন?', text: `${p.full_name}-এর পুরোনো পিন আর চলবে না। নতুন পিন একবারই দেখাবে, ঢুকে ওনাকে নিজের পিন বানাতে হবে।`, ok: 'হ্যাঁ, নতুন পিন দিন' })) return;
    const pin = newPin(); reset.disabled = true;
    const r = await fn('admin-users', pinResetCall(p.login_id, pin), true);
    reset.disabled = false;
    if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই। নেট এলে আবার চেষ্টা করুন।' : 'পিন বদলানো যায়নি, আবার চেষ্টা করুন।');
    sheet.close(); showPin(p, pin);
  });
  chIdBtn.addEventListener('click', async () => {
    const idVal = newLogin.input.value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const pinVal = digitsOf(loginPin.input.value);
    newLogin.error(/^[a-z0-9]{2,20}$/.test(idVal) ? '' : '২–২০ অক্ষর/সংখ্যা দিন (ইংরেজি ছোট হাতের)');
    loginPin.error(/^\d{4,6}$/.test(pinVal) ? '' : '৪–৬ সংখ্যার পিন দিন');
    if (!/^[a-z0-9]{2,20}$/.test(idVal) || !/^\d{4,6}$/.test(pinVal)) return;
    chIdBtn.disabled = true;
    const r = await fn('admin-users', { action: 'change_login_id', user_id: p.id, new_login_id: idVal, pin: pinVal }, true);
    chIdBtn.disabled = false;
    if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই। নেট এলে আবার চেষ্টা করুন।' : 'আইডি বদলানো যায়নি (অন্য কারও একই আইডি হতে পারে)।');
    sheet.close(); toast(`আইডি বদলে গেছে: ${idVal}`); reload();
  });
}
function showPin(p, pin) {
  const text = pinResetText(p, pin);
  openSheet({ title: 'নতুন পিন তৈরি', content: h('div', { class: 'sheet-col' }, h('p', { class: 'de-row__sub', text: 'কপি করে ওনাকে পাঠান। এই পাতা বন্ধ করলে পিন আর দেখা যাবে না।' }), h('pre', { class: 'tc-pre', text }),
    h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'কপি করুন', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('কপি হয়েছে'); } catch { toast('কপি হয়নি, লেখা চেপে ধরে কপি করুন।'); } } })) });
}
