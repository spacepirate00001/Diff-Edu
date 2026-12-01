// Pull-to-refresh with a little pixel scene: pull a page down from the top and a pixel sky slides in, with dotted pixel clouds and
// ডিফি (our diamond mascot) drawn as pixels. Let go past the line and the page loads again while ডিফি hops. Same picture as the
// Android app (PixelPull.kt). One <canvas>, drawn only while the scene is on screen. With "reduce motion" the scene stays still.
// attachPull(main, onRefresh): main = the scrolling page area; onRefresh() may return a promise.

const H = 116;          // scene height, px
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

const LINES = {
  pull: ['টানুন, আরেকটু…', 'আরেকটু নামান…'],
  ready: ['ছেড়ে দিন, আমি রেডি!', 'এইবার ছাড়ুন!'],
  load: ['ডিফি দৌড়ে আনছে…', 'এক মিনিট, খাতা খুলছি…', 'নতুন খবর খুঁজছি…', 'হাঁপাতে হাঁপাতে আনছি…'],
  done: ['হয়ে গেছে!', 'নিন, একদম টাটকা!', 'ব্যস, সব ঠিক!'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
const rubber = dy => THRESH * 1.5 * (1 - Math.exp(-dy / (THRESH * 2.6)));   // gets heavier the further you pull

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
  let pull = 0;                       // pull distance after the rubber band, px
  let mode = 'idle', modeAt = 0;      // idle | pull | load | done
  let x = 0, v = 0;                   // how much of the scene is out (0..1, springy) and its speed
  let raf = 0, last = 0, line = '', pullLine = '';
  let releaseAt = 0;

  const setMode = (m, now) => { mode = m; modeAt = now; if (m === 'load') line = pick(LINES.load); if (m === 'done') line = pick(LINES.done); };
  function place() { scene.style.top = main.offsetTop + 'px'; }
  function size() {
    const w = Math.max(main.clientWidth, 200), r = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(H * r); cv.style.width = w + 'px'; cv.style.height = H + 'px'; }
    return { w, r };
  }

  function draw(now) {
    const { w, r } = size();
    const motion = !calm();
    const tm = now - modeAt;                       // ms in this mode
    const p = Math.min(pull / THRESH, 1.35);       // how far pulled
    const body = cssVar('--de-brand', '#66386F'), gold = cssVar('--de-accent', '#D4B95A');
    const cloud = cssVar('--de-brand-text', '#66386F');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, H);
    g.fillStyle = cssVar('--de-brand-soft', '#F3E9F5');
    g.fillRect(0, 0, w, H);
    // stars: tiny dots that twinkle
    g.fillStyle = gold;
    for (let i = 0; i < 7; i++) {
      const sx0 = (i * 53 + 17) % Math.max(w, 1), sy0 = 8 + (i * 29) % 46;
      g.globalAlpha = motion ? 0.15 + 0.35 * Math.abs(Math.sin(now / 500 + i * 1.7)) : 0.3;
      g.fillRect(sx0, sy0, 2, 2);
    }
    // three cloud layers: far, middle, near. They slide with your finger (parallax) and drift on their own while loading
    const t = motion ? now / 3000 : 0;
    const drift = (mode === 'load' ? t * 3 : mode === 'done' ? t * 1.2 : 0);
    const layers = [
      { rows: CLOUD_SMALL, k: 0.5, a: 0.16, y: 0.30, sp: 0.16, st: 0.20 },
      { rows: CLOUD_SMALL, k: 0.8, a: 0.26, y: 0.52, sp: 0.30, st: 0.68 },
      { rows: CLOUD_BIG, k: 0.8, a: 0.34, y: 0.20, sp: 0.50, st: 0.12 },
    ];
    for (const L of layers) {
      const cu = U * L.k, cw = L.rows[0].length * cu;
      const pos = ((((L.st + (drift + p * 0.5) * L.sp) % 1) + 1) % 1) * (w + cw) - cw;
      g.globalAlpha = L.a;
      pixels(g, L.rows, snap(pos, cu), snap(H * L.y, cu), cu, 0.55, c => c === 'X' ? cloud : null);
    }
    const gy = H - 12;
    g.globalAlpha = 0.32; g.fillStyle = cloud;
    for (let xx = 0; xx < w; xx += 8) g.fillRect(xx, gy, 2, 2);

    // ডিফি: reacts to how far you pulled, jumps when you let go, cheers when done
    let lift = 0, sxs = 1, sys = 1, shake = 0, eyes = 1, smile = false;
    if (mode === 'pull' || mode === 'idle') {
      const q = Math.min(p, 1);
      lift = -(1 - q) * 12;                      // peeks up from the ground as you pull
      sys = 1 + 0.18 * q; sxs = 1 - 0.09 * q;    // stretches tall
      eyes = q < 0.2 ? 0.2 : 1;                  // sleepy at first, wide awake after
      if (p >= 1) { smile = true; sys = 0.92; sxs = 1.06; shake = motion ? Math.sin(now / 45) * 1.2 : 0; }   // ready: crouches and wiggles
    } else if (mode === 'load') {
      smile = true;
      if (tm < 520) { const k = tm / 520, j = Math.sin(k * Math.PI); lift = j * 22; sys = 1 + 0.2 * j; sxs = 1 - 0.1 * j; }   // the big happy jump
      else { const ph = ((tm - 520) / 620) % 1, j = Math.sin(ph * Math.PI); lift = j * 12; const land = ph < 0.12 || ph > 0.9; sys = land ? 0.88 : 1 + 0.08 * j; sxs = land ? 1.1 : 1 - 0.04 * j; }
    } else if (mode === 'done') {
      smile = true;
      const k = Math.min(tm / 900, 1), j = Math.abs(Math.sin(k * Math.PI * 2));
      lift = j * 18 * (1 - k * 0.3); sys = 1 + 0.12 * j; sxs = 1 - 0.06 * j;
    }
    if (!motion) { lift = 0; sxs = sys = 1; shake = 0; }
    const sw = DIFFY[0].length * U, sh = DIFFY.length * U;
    const cx = w / 2 + shake, base = gy - 3;
    // shadow
    const shw = sw * 0.7 * (1 - Math.min(Math.max(lift, 0) / 60, 0.5));
    g.globalAlpha = 0.28; g.fillStyle = cloud; g.fillRect(w / 2 - shw / 2, gy, shw, 2);
    g.globalAlpha = 1;
    g.save();
    g.translate(cx, base - Math.max(lift, -14)); g.scale(sxs, sys);     // scale from the feet
    const sx = snap(-sw / 2, U), sy = -sh;
    const rows = DIFFY.slice(); if (smile) rows[6] = SMILE_ROW;
    pixels(g, rows, sx, sy, U, 0.94, c => c === 'P' ? body : c === 'G' ? gold : c === 'C' ? '#F3A6B8' : c === 'M' ? '#FFF8EC' : null);
    const blink = motion && mode !== 'pull' && (now % 2600) > 2480;
    const eyeH = blink ? 0.2 : eyes;
    g.fillStyle = '#FFF8EC';
    for (let c = 0; c < rows[5].length; c++) if (rows[5][c] === 'E') g.fillRect(sx + c * U + U * 0.1, sy + 5 * U + U * (1 - eyeH) * 0.5 + U * 0.05, U * 0.8, U * 0.8 * eyeH);
    g.restore();
    // sparkles: twinkle while loading, a burst when done
    if (motion && (mode === 'load' || (mode === 'pull' && p >= 1))) {
      const tt = now / 1000;
      if ((tt * 2) % 1 < 0.6) pixels(g, SPARK, cx - sw / 2 - 4 * U, base - sh + U, U * 0.8, 0.9, c => c === 'X' ? gold : null);
      if ((tt * 2 + 0.5) % 1 < 0.6) pixels(g, SPARK, cx + sw / 2 + 1.5 * U, base - sh + 3 * U, U * 0.8, 0.9, c => c === 'X' ? gold : null);
    }
    if (motion && mode === 'done' && tm < 900) {
      const k = tm / 900;
      g.fillStyle = gold; g.globalAlpha = 1 - k;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, d = 14 + k * 38; g.fillRect(cx + Math.cos(a) * d - 2, base - sh / 2 + Math.sin(a) * d * 0.8 - 2, 4, 4); }
      g.globalAlpha = 1;
    }
    // the little line, in Bangla
    const txt = mode === 'load' ? line : mode === 'done' ? line : (p >= 1 ? LINES.ready[0] : pullLine);
    g.font = `600 13px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = cloud; g.globalAlpha = 0.85;
    g.fillText(txt, w / 2, 14);
    g.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min((now - (last || now)) / 1000, 0.05); last = now;
    if (mode === 'load' && releaseAt && now >= releaseAt) { releaseAt = 0; setMode('done', now); }
    if (mode === 'done' && now - modeAt > 950) { setMode('idle', now); }
    if (mode === 'idle' && !pulling) pull = Math.max(0, pull - (pull * 6 * dt + 40 * dt));   // eases back after you let go
    const target = mode === 'load' || mode === 'done' ? 1 : Math.min(pull / THRESH, 1);
    if (pulling) { x = target; v = 0; }
    else { const k = 170, c = 17; v += (-k * (x - target) - c * v) * dt; x += v * dt; }    // a little spring: settles with a soft bounce
    const shown = Math.max(0, Math.min(x, 1));
    scene.style.clipPath = `inset(${H * (1 - shown)}px 0 0 0 round 0 0 24px 24px)`;   // never paints over the top bar
    scene.style.transform = `translateY(${-H * (1 - shown)}px)`;
    const on = shown > 0.01 || mode !== 'idle';
    scene.style.visibility = on ? 'visible' : 'hidden';
    if (on) { draw(now); raf = requestAnimationFrame(frame); }
    else { last = 0; x = 0; v = 0; }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  function start(e) {
    tracking = false; pulling = false;
    if (mode === 'load' || mode === 'done' || e.touches.length !== 1 || main.scrollTop > 0) return;
    tracking = true; startY = e.touches[0].clientY; startX = e.touches[0].clientX;
  }
  function move(e) {
    if (!tracking) return;
    const dy = e.touches[0].clientY - startY, dx = e.touches[0].clientX - startX;
    if (!pulling) {
      if (main.scrollTop > 0 || dy < -4 || Math.abs(dx) > Math.abs(dy) + 6) { if (dy < -4 || Math.abs(dx) > Math.abs(dy) + 6) tracking = false; return; }
      if (dy < 8) return;
      pulling = true; place(); size(); pullLine = pick(LINES.pull); setMode('pull', performance.now());
    }
    if (main.scrollTop > 0) { pulling = false; tracking = false; setMode('idle', performance.now()); kick(); return; }
    const was = pull >= THRESH;
    pull = rubber(dy);
    if (!was && pull >= THRESH) { try { navigator.vibrate?.(8); } catch { /* not everywhere */ } }   // a tiny tick when it is ready
    if (e.cancelable) e.preventDefault();
    kick();
  }
  function end() {
    if (!tracking && !pulling) return;
    const go = pulling && pull >= THRESH;
    tracking = false; pulling = false;
    const now = performance.now();
    if (go) {
      setMode('load', now);
      let p; try { p = onRefresh?.(); } catch { p = null; }
      releaseAt = 0;
      // always play the jump and a few hops, so it never just flashes
      Promise.resolve(p).catch(() => {}).then(() => { releaseAt = Math.max(performance.now(), now + 1500); kick(); });
    } else setMode('idle', now);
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
