// Hero: a 3D surface the visitor helps reconstruct, one measurement at a time.
import { randomPlate, fit, r2, heat } from './gp.js';

const N = 38;            // grid cells per side
const MAX_SAMPLES = 80;
const INTRO = 14;

export function initSurface(root, reducedMotion) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const countEl = root.querySelector('[data-count]');
  const scoreEl = root.querySelector('[data-score]');
  const truthBtn = root.querySelector('[data-truth]');
  const addBtn = root.querySelector('[data-add]');

  const points = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) points.push({ x: i / N, y: j / N });

  const size = points.length;
  let plate, truth, samples, target, targetConf;
  const shown = new Float32Array(size).fill(0.5);
  const shownConf = new Float32Array(size);
  const px = new Float32Array(size), py = new Float32Array(size), pz = new Float32Array(size);
  const quads = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) quads.push({ a: j * (N + 1) + i, d: 0 });

  let yaw = 0.7, hover = -1, showTruth = false, visible = true, raf = 0, introTimer = 0;
  let W = 0, H = 0, cx = 0, cy = 0, scale = 0;
  const goal = { cx: 0, cy: 0, scale: 0 };
  const panel = root.querySelector('.surface-panel');

  function refit() {
    const out = fit(samples, points, { length: 0.19, confidence: true });
    target = showTruth ? truth : out.mean;
    targetConf = showTruth ? new Float32Array(size).fill(1) : out.conf;
    countEl.textContent = `${samples.length} measurement${samples.length === 1 ? '' : 's'}`;
    const score = samples.length > 1 ? r2(truth, out.mean) : 0;
    scoreEl.textContent = `R² ${Math.max(0, score).toFixed(3)}`;
    addBtn.disabled = samples.length >= MAX_SAMPLES;
    wake();
  }

  function measure(index) {
    if (samples.length >= MAX_SAMPLES || samples.some((s) => s.i === index)) return;
    samples.push({ i: index, x: points[index].x, y: points[index].y, v: truth[index] });
  }
  function measureRandom() {
    // Best of several candidates, so points spread out rather than clump.
    let best = 0, bestD = -1;
    for (let t = 0; t < 8; t++) {
      const i = Math.floor(Math.random() * size);
      const d = samples.reduce((m, s) => Math.min(m, Math.hypot(s.x - points[i].x, s.y - points[i].y)), 9);
      if (d > bestD) { bestD = d; best = i; }
    }
    measure(best);
  }

  function setTruth(on) {
    showTruth = on;
    truthBtn.setAttribute('aria-pressed', String(on));
  }

  function reset() {
    clearInterval(introTimer);
    plate = randomPlate();
    truth = Float32Array.from(points, (p) => plate(p.x, p.y));
    samples = [];
    setTruth(false);
    layout();
    if (reducedMotion) {
      for (let i = 0; i < INTRO; i++) measureRandom();
      refit();
      return;
    }
    refit();
    introTimer = setInterval(() => {
      measureRandom();
      refit();
      if (samples.length >= INTRO) clearInterval(introTimer);
    }, 170);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout(true);
    wake();
  }

  // Position of a grid point before scaling, relative to the surface centre.
  function place(i, height, c, s) {
    const x = points[i].x - 0.5, y = points[i].y - 0.5;
    const ry = x * s + y * c;
    const z = (height - 0.5) * 0.48;
    const persp = 1 / (1 - ry * 0.28);
    return [(x * c - y * s) * persp, (ry * 0.6 - z) * persp, ry * 0.758 + z * 0.652];
  }

  // Fit this surface into the free space: below the menu, above the text panel.
  // Right edge of the intro text, so the shape never runs under it
  function textRight() {
    const left = root.getBoundingClientRect().left;
    return Math.max(...[...root.querySelectorAll('.hero-text > p, .roles')].map((el) => el.getBoundingClientRect().right - left));
  }

  function layout(instant = false) {
    if (!W) return;
    const wide = getComputedStyle(panel).position === 'absolute';
    const area = wide
      ? { l: Math.max(W * 0.41, textRight() + 16), r: W * 0.97, t: 32, b: panel.offsetTop - 28 }
      : { l: W * 0.05, r: W * 0.95, t: 16, b: H - 20 };
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < size; i++) {
      const [x, y] = place(i, truth[i], c, s);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    goal.scale = Math.min((area.r - area.l) / (x1 - x0), (area.b - area.t) / (y1 - y0)) * 0.94;
    goal.cx = (area.l + area.r) / 2 - ((x0 + x1) / 2) * goal.scale;
    goal.cy = (area.t + area.b) / 2 - ((y0 + y1) / 2) * goal.scale;
    if (instant) ({ cx, cy, scale } = goal);
  }

  function project() {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < size; i++) {
      const [x, y, depth] = place(i, shown[i], c, s);
      px[i] = cx + x * scale;
      py[i] = cy + y * scale;
      pz[i] = depth;
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    project();
    for (const q of quads) q.d = pz[q.a] + pz[q.a + N + 2];
    quads.sort((a, b) => a.d - b.d);

    ctx.lineJoin = 'round';
    for (const { a } of quads) {
      const b = a + 1, c = a + N + 2, d = a + N + 1;
      const v = (shown[a] + shown[b] + shown[c] + shown[d]) / 4;
      const k = (shownConf[a] + shownConf[c]) / 2;
      const [r, g, bl] = heat(v);
      ctx.beginPath();
      ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]);
      ctx.lineTo(px[c], py[c]); ctx.lineTo(px[d], py[d]);
      ctx.closePath();
      // Opaque underlay hides what is behind; heat shows only where the model is confident.
      ctx.fillStyle = '#3a0c18';
      ctx.fill();
      ctx.fillStyle = `rgba(${r},${g},${bl},${Math.min(1, k * 1.25).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${r},${g},${bl},${(0.75 - k * 0.3).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    if (!showTruth) {
      for (const s of samples) dot(s.i, 3.2, '#fff');
    }
    if (hover >= 0) {
      ctx.beginPath();
      ctx.arc(px[hover], py[hover], 11, 0, 7);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      dot(hover, 3.5, '#fff');
    }
  }
  function dot(i, radius, color) {
    ctx.beginPath();
    ctx.arc(px[i], py[i], radius, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#3a0c18';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function frame() {
    raf = 0;
    let moving = false;
    const ease = reducedMotion ? 1 : 0.13;
    for (let i = 0; i < size; i++) {
      const dv = target[i] - shown[i], dc = targetConf[i] - shownConf[i];
      if (Math.abs(dv) > 0.0008 || Math.abs(dc) > 0.004) moving = true;
      shown[i] += dv * ease;
      shownConf[i] += dc * ease;
    }
    if (Math.abs(goal.scale - scale) + Math.abs(goal.cx - cx) + Math.abs(goal.cy - cy) > 0.3) moving = true;
    cx += (goal.cx - cx) * ease;
    cy += (goal.cy - cy) * ease;
    scale += (goal.scale - scale) * ease;
    draw();
    if (moving) wake();
  }
  function wake() {
    if (!raf && visible && W) raf = requestAnimationFrame(frame);
  }

  function pick(e) {
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = -1, bd = 26 * 26;
    for (let i = 0; i < size; i++) {
      // Nearer points win ties, so peaks are not picked through.
      const d = (px[i] - mx) ** 2 + (py[i] - my) ** 2 - pz[i] * 60;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY, yaw, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag && e.buttons) {
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6 && !drag.moved) {
        drag.moved = true;
        canvas.setPointerCapture(e.pointerId);
      }
      if (drag.moved) { yaw = drag.yaw - dx * 0.006; hover = -1; wake(); }
      return;
    }
    if (e.pointerType === 'touch') return;
    const h = showTruth ? -1 : pick(e);
    if (h !== hover) { hover = h; canvas.style.cursor = h >= 0 ? 'crosshair' : 'grab'; wake(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) {
      const i = pick(e);
      if (i >= 0) { setTruth(false); measure(i); refit(); }
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { hover = -1; wake(); });

  addBtn.addEventListener('click', () => {
    clearInterval(introTimer);
    setTruth(false);
    for (let i = 0; i < 10; i++) measureRandom();
    refit();
  });
  truthBtn.addEventListener('click', () => { setTruth(!showTruth); refit(); });
  root.querySelector('[data-reset]').addEventListener('click', reset);

  new ResizeObserver(resize).observe(canvas);
  // Several changes can arrive at once; only the latest one is current.
  new IntersectionObserver((entries) => { visible = entries.at(-1).isIntersecting; wake(); }).observe(canvas);
  reset();
  resize();
}
