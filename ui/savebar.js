// Every write ends in one of three states (spec 2.1): saved / kept on the phone / not sent. One strip above the tab bar.
// The strip rises in, a new state replaces it in place with a small swap, and it slides down and fades when it is done (ui/motion.css).
import { h } from './dom.js';
import { icon } from './icons.js';
import { checkMark } from './extras.js';
import { leave } from './motion.js';

const TEXT = { saved: 'জমা হয়েছে', queued: 'ফোনে রাখা আছে, নেট এলে যাবে', failed: 'যায়নি, আবার চেষ্টা করুন', rejected: 'সার্ভার নেয়নি' };
let hideTimer = null;
const hideNow = root => { const bar = root?.querySelector('.de-savebar:not(.is-leaving)'); if (bar) leave(bar, { ms: 300 }); };
export const saveBar = {
  // state: saved | queued | failed | rejected;  onRetry shows the retry button (failed only)
  show(state, { text, onRetry, onOpen } = {}) {
    const root = document.getElementById('savebar'); if (!root) return;
    clearTimeout(hideTimer);
    const kind = state === 'rejected' ? 'failed' : state;
    const had = root.querySelector('.de-savebar:not(.is-leaving)');
    const bar = h('div', { class: 'de-savebar de-savebar--' + kind + (had ? ' is-swap' : ''), role: 'status' }, (kind === 'saved' ? checkMark(22) : icon(kind === 'queued' ? 'clock' : 'alert')),
      h('span', { text: text || TEXT[state] }),
      state === 'failed' && onRetry ? h('button', { class: 'de-savebar__action', type: 'button', onclick: onRetry, text: 'আবার চেষ্টা' }) : null,
      (state === 'queued' || state === 'rejected') && onOpen ? h('button', { class: 'de-savebar__action', type: 'button', onclick: onOpen, text: 'দেখুন' }) : null);
    root.replaceChildren(bar);   // one strip at a time: the old one goes at once so the slot never grows
    if (state === 'saved') hideTimer = setTimeout(() => hideNow(root), 3000);
  },
  hide() { clearTimeout(hideTimer); hideNow(document.getElementById('savebar')); },
};
