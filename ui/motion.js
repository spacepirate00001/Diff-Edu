// Small helpers for exit animations, shared by sheet, dialog, toast, savebar and the shell.
// A leaving thing keeps its node until its animation or transition ends (or a safety timer fires), then goes. With "reduce motion"
// it goes at once. Nothing here moves anything: the CSS in ui/motion.css does (transform and opacity only).

export const calm = () => { try { return !!matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// Run done() once, when node's animation/transition ends or after ms (whichever first). Safe to call twice: done runs once.
export function afterMotion(node, ms, done) {
  let fired = false;
  const fin = () => { if (fired) return; fired = true; clearTimeout(t); node?.removeEventListener('transitionend', onEnd); node?.removeEventListener('animationend', onEnd); done(); };
  const onEnd = e => { if (e.target === node) fin(); };
  const t = setTimeout(fin, ms);
  node?.addEventListener('transitionend', onEnd); node?.addEventListener('animationend', onEnd);
  return fin;
}

// Take a node out with the CSS class "is-leaving" (its exit animation is in ui/motion.css). Removes it at once under reduced motion.
// Leaving nodes ignore taps and are hidden from screen readers.
export function leave(node, { ms = 300, onGone } = {}) {
  if (!node || !node.isConnected) { onGone?.(); return; }
  if (calm()) { node.remove(); onGone?.(); return; }
  node.classList.add('is-leaving');
  node.setAttribute('aria-hidden', 'true');
  node.style.pointerEvents = 'none';
  if ('inert' in node) node.inert = true;
  afterMotion(node, ms, () => { node.remove(); onGone?.(); });
}
