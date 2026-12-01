// P7: forgot PIN. No self-reset: the office gives a new PIN (then the "set your own PIN" screen comes).
import { h } from '../../ui/dom.js';
import { openSheet } from '../../ui/sheet.js';
import { icon } from '../../ui/icons.js';
import { OFFICE_PHONE, OFFICE_PHONE_BN } from '../../core/config.js';
import { loginDiffy } from '../../ui/loginfx.js';

export function callOfficeButton(text = 'ফোন করুন') {
  return h('a', { class: 'de-btn de-btn--primary', href: 'tel:' + OFFICE_PHONE }, icon('phone'), text);
}
export function openForgot() {
  // ডিফি scratches his head with a question mark while you read; the phone icon rings once
  const m = loginDiffy({ size: 'sm', sleepMs: 60000 });
  const call = callOfficeButton(); call.classList.add('lg-call');
  setTimeout(() => m.think(true), 420);
  const sheet = openSheet({
    onClose: () => m.destroy(),
    title: 'পিন মনে নেই?',
    content: h('div', { class: 'sheet-col' }, h('div', { class: 'lg-think' }, m.el),
      h('p', { class: 'sheet-text', text: 'নিরাপত্তার কারণে অ্যাপ থেকে সরাসরি পিন বদলানো যায় না। আপনার নিবন্ধিত নম্বর থেকে অফিসে ফোন করুন বা সরাসরি অফিসে আসুন। নতুন পিন পেলে নিজের পিন বানিয়ে নেবেন।' }),
      h('p', { class: 'big-phone', text: OFFICE_PHONE_BN }),
      call,
      h('button', { class: 'de-btn de-btn--secondary', type: 'button', onclick: () => sheet.close(), text: 'ঠিক আছে' })),
  });
  return sheet;
}
