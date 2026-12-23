// Hero: a 3D surface to play with. Drag spins it, a click makes a new one.
import { randomPlate, heat } from './gp.js';

const N = 38;            // grid cells per side
const GLOW = 0.62;       // colour strength; below 0.8 keeps the grid lines visible
const GAP = 24;          // space between the shape and its caption

export function initSurface(root, reducedMotion) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const points = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) points.push({ x: i / N, y: j / N });

  const size = points.length;
  let truth;
  const shown = new Float32Array(size).fill(0.5);
  let glow = 0, floor = 0;
  const px = new Float32Array(size), py = new Float32Array(size), pz = new Float32Array(size);
  const quads = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) quads.push({ a: j * (N + 1) + i, d: 0 });

  let yaw = 0.7, visible = true, raf = 0;
  let W = 0, H = 0, cx = 0, cy = 0, scale = 0;
  const goal = { cx: 0, cy: 0, scale: 0 };
  const caption = root.querySelector('.surface-caption');

  function newShape() {
    const plate = randomPlate();
    truth = Float32Array.from(points, (p) => plate(p.x, p.y));
    layout();
    wake();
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

  // Right edge of the intro text, so the shape never runs under it
  function textRight() {
    const left = root.getBoundingClientRect().left;
    return Math.max(...[...root.querySelectorAll('.hero-text > p, .roles')].map((el) => el.getBoundingClientRect().right - left));
  }

  // Fit this surface into the free space, right of the text. It always rests just above the
  // caption, which is only moved on resize so it stays still while the shape spins.
  function layout(instant = false) {
    if (!W) return;
    const wide = getComputedStyle(caption).position === 'absolute';
    const area = wide
      ? { l: Math.max(W * 0.41, textRight() + 16), r: W * 0.97, t: 32, b: H - 88 }
      : { l: W * 0.05, r: W * 0.95, t: 16, b: H - 20 };
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < size; i++) {
      const [x, y] = place(i, truth[i], c, s);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const fitTo = (bottom) => Math.min((area.r - area.l) / (x1 - x0), (bottom - area.t) / (y1 - y0)) * 0.94;
    if (instant) {
      const height = (y1 - y0) * fitTo(area.b);
      floor = wide ? (area.t + area.b + height) / 2 : area.b;
      caption.style.top = wide ? `${floor + GAP}px` : '';
    }
    goal.scale = fitTo(floor);
    goal.cx = (area.l + area.r) / 2 - ((x0 + x1) / 2) * goal.scale;
    goal.cy = floor - y1 * goal.scale;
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
      const [r, g, bl] = heat(v);
      ctx.beginPath();
      ctx.moveTo(px[a], py[a]); ctx.lineTo(px[b], py[b]);
      ctx.lineTo(px[c], py[c]); ctx.lineTo(px[d], py[d]);
      ctx.closePath();
      // Opaque underlay hides what is behind
      ctx.fillStyle = '#3a0c18';
      ctx.fill();
      ctx.fillStyle = `rgba(${r},${g},${bl},${Math.min(1, glow * 1.25).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${r},${g},${bl},${(0.75 - glow * 0.3).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }

  function frame() {
    raf = 0;
    let moving = false;
    const ease = reducedMotion ? 1 : 0.13;
    for (let i = 0; i < size; i++) {
      const dv = truth[i] - shown[i];
      if (Math.abs(dv) > 0.0008) moving = true;
      shown[i] += dv * ease;
    }
    if (GLOW - glow > 0.004) moving = true;
    glow += (GLOW - glow) * ease * 0.6;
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

  function onShape(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    return x > Math.min(...px) && x < Math.max(...px) && y > Math.min(...py) && y < Math.max(...py);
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
      if (drag.moved) { yaw = drag.yaw - dx * 0.006; layout(); wake(); }
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8 && onShape(e)) newShape();
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  new ResizeObserver(resize).observe(canvas);
  // Several changes can arrive at once; only the latest one is current.
  new IntersectionObserver((entries) => { visible = entries.at(-1).isIntersecting; wake(); }).observe(canvas);
  newShape();
  resize();
}
