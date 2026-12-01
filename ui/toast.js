// Short message at the bottom. Also read aloud politely (role=status).
// It rises in, and when its time is up (or its button is tapped) it slides down and fades before it goes (ui/motion.css).
// A new toast while one is showing takes over the same spot: the old one fades out under the new one, nothing jumps.
import { h } from './dom.js';
import { leave } from './motion.js';

let timer = null;
export function toast(text, { ms = 3500, action, onAction } = {}) {
  let root = document.getElementById('toast');
  if (!root) { root = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(root); }
  const prev = root.querySelector('.de-toast:not(.is-leaving)');
  const el = h('div', { class: 'de-toast de-toast--fixed' + (prev ? ' is-swap' : '') }, h('span', { text }),
    action ? h('button', { class: 'de-toast__action', type: 'button', text: action, onclick: () => { clearTimeout(timer); leave(el, { ms: 300 }); onAction?.(); } }) : null);
  root.querySelectorAll('.de-toast.is-leaving').forEach(n => n.remove());   // a toast that is already leaving does not pile up
  root.append(el);
  if (prev) leave(prev, { ms: 300 });
  clearTimeout(timer);
  timer = setTimeout(() => leave(el, { ms: 300 }), ms);
}
