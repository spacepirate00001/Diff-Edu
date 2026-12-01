// Pull-to-refresh with a little pixel scene: pull a page down from the top and a pixel sky slides in, with dotted pixel clouds and
// ডিফি (our diamond mascot) drawn as pixels. Let go past the line and the page loads again while ডিফি hops. Same picture as the
// Android app (PixelPull.kt). One <canvas>, drawn only while the scene is on screen. With "reduce motion" the scene stays still.
// attachPull(main, onRefresh): main = the scrolling page area; onRefresh() may return a promise.

const H = 104;          // scene height, px
const THRESH = 84;      // how far (after damping) to pull before letting go refreshes
const U = 5;            // one pixel of the pictures, px

const DIFFY = [
  '.....P.....',
  '....PPP....',
  '...PGPPP...',
  '..PGGPPPP..',
  '.PGPPPPPPP.',
  'PPEPPPPPEPP',
  'PCPPPMPPPCP',
  '.PPPPPPPPP.',
  '..PPPPPPP..',
  '...PPPPP...',
  '....PPP....',
  '.....P.....',
];
const SMILE_ROW = 'PCPPMMMPPCP';
const CLOUD_BIG = ['....XXXX.....', '..XXXXXXXX...', '.XXXXXXXXXXX.', 'XXXXXXXXXXXXX'];
const CLOUD_SMALL = ['..XXXX...', '.XXXXXXX.', 'XXXXXXXXX'];
const SPARK = ['.X.', 'XXX', '.X.'];

const cssVar = (name, fallback) => (getComputedStyle(document.documentElement).getPropertyValue(name) || '').trim() || fallback;

function pixels(g, rows, x0, y0, u, fill, colorOf) {
  const d = u * fill, gap = (u - d) / 2;
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
    const col = colorOf(rows[r][c]);
    if (col) { g.fillStyle = col; g.fillRect(x0 + c * u + gap, y0 + r * u + gap, d, d); }
  }
}
const snap = (v, u) => Math.floor(v / u) * u;

export function attachPull(main, onRefresh) {
  if (!main || main.__pull) return () => {};
  main.__pull = true;
  const host = main.parentElement;
  const calm = () => !!matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scene = document.createElement('div');
  scene.className = 'pullscene';
  scene.setAttribute('aria-hidden', 'true');
  const cv = document.createElement('canvas');
  scene.append(cv);
  host.insertBefore(scene, main);
  const g = cv.getContext('2d');

  let startY = 0, startX = 0, tracking = false, pulling = false;
  let pull = 0;               // damped pull distance, px
  let refreshing = false, shown = 0;   // shown: 0..1 how much of the scene is out
  let raf = 0, t0 = 0, releaseAt = 0;

  function place() { scene.style.top = main.offsetTop + 'px'; }
  function size() {
    const w = Math.max(main.clientWidth, 200), r = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(H * r); cv.style.width = w + 'px'; cv.style.height = H + 'px'; }
    return { w, r };
  }

  function draw(now) {
    const { w, r } = size();
    const t = calm() ? 0 : ((now - t0) / 3000) % 1;
    const motion = !calm();
    const body = cssVar('--de-brand', '#66386F'), gold = cssVar('--de-accent', '#D4B95A');
    const cloud = cssVar('--de-brand-text', '#66386F');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, H);
    g.fillStyle = cssVar('--de-brand-soft', '#F3E9F5');
    g.fillRect(0, 0, w, H);
    g.globalAlpha = 0.32;
    const cu = U * 0.8;
    const drift = (refreshing ? t * 3 : 0) + shown * 0.6;
    const cloudAt = (rows, speed, start) => { const cw = rows[0].length * cu; return (((start + drift * speed) % 1 + 1) % 1) * (w + cw) - cw; };
    pixels(g, CLOUD_BIG, snap(cloudAt(CLOUD_BIG, 0.5, 0.12), cu), snap(H * 0.16, cu), cu, 0.55, c => c === 'X' ? cloud : null);
    pixels(g, CLOUD_SMALL, snap(cloudAt(CLOUD_SMALL, 0.3, 0.66), cu), snap(H * 0.50, cu), cu, 0.55, c => c === 'X' ? cloud : null);
    const gy = H - 12;
    g.fillStyle = cloud;
    for (let x = 0; x < w; x += 8) g.fillRect(x, gy, 2, 2);
    // ডিফি hops while loading
    const phase = (t * 4) % 1;
    const hop = refreshing && motion ? 4 * phase * (1 - phase) * 14 : 0;
    const sw = DIFFY[0].length * U, sh = DIFFY.length * U;
    const sx = snap((w - sw) / 2, U), sy = gy - sh - 3 - hop;
    const shw = sw * (0.7 - hop / 40);
    g.fillRect((w - shw) / 2, gy, shw, 2);
    g.globalAlpha = 1;
    const smile = refreshing || pull >= THRESH;
    const rows = DIFFY.slice(); if (smile) rows[6] = SMILE_ROW;
    pixels(g, rows, sx, sy, U, 0.94, c => c === 'P' ? body : c === 'G' ? gold : c === 'C' ? '#F3A6B8' : c === 'M' ? '#FFF8EC' : null);
    const blink = motion && ((t * 3) % 1) > 0.93, eyeH = blink ? 0.35 : 1;
    g.fillStyle = '#FFF8EC';
    for (let c = 0; c < rows[5].length; c++) if (rows[5][c] === 'E') g.fillRect(sx + c * U + U * 0.1, sy + 5 * U + U * (1 - eyeH) * 0.5 + U * 0.05, U * 0.8, U * 0.8 * eyeH);
    if (refreshing && motion) {
      if ((t * 2) % 1 < 0.6) pixels(g, SPARK, sx - 4 * U, sy + U, U * 0.8, 0.9, c => c === 'X' ? gold : null);
      if ((t * 2 + 0.5) % 1 < 0.6) pixels(g, SPARK, sx + sw + 1.5 * U, sy + 3 * U, U * 0.8, 0.9, c => c === 'X' ? gold : null);
    }
  }

  function frame(now) {
    raf = 0;
    if (!t0) t0 = now;
    // ease back when let go without refreshing, or when the load is over
    if (!pulling && !refreshing) pull = Math.max(0, pull - (pull * 0.18 + 2));
    if (refreshing && releaseAt && now >= releaseAt) { refreshing = false; releaseAt = 0; }
    shown = refreshing ? 1 : Math.min(1, pull / THRESH);
    scene.style.transform = `translateY(${-H * (1 - shown)}px)`;
    scene.style.clipPath = `inset(${H * (1 - shown)}px 0 0 0 round 0 0 24px 24px)`;   // never paints over the top bar
    scene.style.visibility = shown > 0.01 ? 'visible' : 'hidden';
    if (shown > 0.01) { draw(now); raf = requestAnimationFrame(frame); }
    else { t0 = 0; }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function start(e) {
    tracking = false; pulling = false;
    if (refreshing || e.touches.length !== 1 || main.scrollTop > 0) return;
    tracking = true; startY = e.touches[0].clientY; startX = e.touches[0].clientX;
  }
  function move(e) {
    if (!tracking) return;
    const dy = e.touches[0].clientY - startY, dx = e.touches[0].clientX - startX;
    if (!pulling) {
      if (main.scrollTop > 0 || dy < -4 || Math.abs(dx) > Math.abs(dy) + 6) { if (dy < -4 || Math.abs(dx) > Math.abs(dy) + 6) tracking = false; return; }
      if (dy < 8) return;
      pulling = true; place(); size();
    }
    if (main.scrollTop > 0) { pulling = false; tracking = false; kick(); return; }
    pull = Math.min(dy * 0.5, THRESH * 1.35);
    if (e.cancelable) e.preventDefault();
    kick();
  }
  function end() {
    if (!tracking && !pulling) return;
    const go = pulling && pull >= THRESH;
    tracking = false; pulling = false;
    if (go) {
      refreshing = true;
      const began = performance.now();
      let p; try { p = onRefresh?.(); } catch { p = null; }
      // always show the scene a little while, so it never just flashes
      Promise.resolve(p).catch(() => {}).then(() => { releaseAt = Math.max(performance.now(), began + 1300); kick(); });
      releaseAt = 0;
      try { navigator.vibrate?.(12); } catch { /* not everywhere */ }
    }
    kick();
  }
  main.addEventListener('touchstart', start, { passive: true });
  main.addEventListener('touchmove', move, { passive: false });
  main.addEventListener('touchend', end, { passive: true });
  main.addEventListener('touchcancel', end, { passive: true });
  return () => {
    main.removeEventListener('touchstart', start); main.removeEventListener('touchmove', move);
    main.removeEventListener('touchend', end); main.removeEventListener('touchcancel', end);
    if (raf) cancelAnimationFrame(raf);
    scene.remove(); main.__pull = false;
  };
}
