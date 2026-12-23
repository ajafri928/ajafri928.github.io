// A small browser take on Obstacle Rush: collect 12 pickups, avoid the enemy.
const MAP = [
  '...............',
  '.##..#...#..##.',
  '.#...#...#...#.',
  '.......#.......',
  '...##..#..##...',
  '.......#.......',
  '.#...#...#...#.',
  '.##..#...#..##.',
  '...............',
];
export const COLS = 15, ROWS = 9;
const PICKUPS = [[0, 0], [14, 0], [0, 8], [14, 8], [2, 2], [12, 2], [2, 6], [12, 6], [7, 2], [7, 6], [5, 4], [9, 4]];
const R = 0.32;
export const wall = (c, r) => c < 0 || r < 0 || c >= COLS || r >= ROWS || MAP[r][c] === '#';

// Steps from every open cell to the target cell
export function distances(tc, tr) {
  const d = Array.from({ length: ROWS }, () => Array(COLS).fill(Infinity));
  d[tr][tc] = 0;
  const queue = [[tc, tr]];
  for (const [c, r] of queue) {
    for (const [a, b] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
      if (!wall(a, b) && d[b][a] === Infinity) { d[b][a] = d[r][c] + 1; queue.push([a, b]); }
    }
  }
  return d;
}

export function createGame() {
  return {
    state: 'ready', count: 0, time: 0,
    ball: { x: 7.5, y: 8.5, vx: 0, vy: 0 },
    enemy: { x: 7.5, y: 0.5, tc: 7, tr: 0 },
    pickups: PICKUPS.map(([c, r]) => ({ x: c + 0.5, y: r + 0.5, taken: false })),
  };
}

function chase(g, dt) {
  const { enemy: e, ball: b } = g;
  const bc = Math.floor(b.x), br = Math.floor(b.y);
  let move = (2.1 + g.count * 0.07) * dt;
  while (move > 0) {
    let tx = e.tc + 0.5, ty = e.tr + 0.5;
    if (e.tc === bc && e.tr === br) { tx = b.x; ty = b.y; }
    const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
    if (d > move) { e.x += (dx / d) * move; e.y += (dy / d) * move; return; }
    e.x = tx; e.y = ty; move -= d;
    if (e.tc === bc && e.tr === br) return;
    const dist = distances(bc, br);
    let best = dist[e.tr][e.tc];
    const { tc, tr } = e;
    for (const [c, r] of [[tc + 1, tr], [tc - 1, tr], [tc, tr + 1], [tc, tr - 1]]) {
      if (!wall(c, r) && dist[r][c] < best) { best = dist[r][c]; e.tc = c; e.tr = r; }
    }
  }
}

export function step(g, dt, ax, ay) {
  if (g.state === 'ready' && (ax || ay)) g.state = 'play';
  if (g.state !== 'play') return;
  g.time += dt;
  const b = g.ball;
  const len = Math.max(1, Math.hypot(ax, ay));
  b.vx += (ax / len) * 17 * dt; b.vy += (ay / len) * 17 * dt;
  const drag = Math.exp(-4 * dt);
  b.vx *= drag; b.vy *= drag;
  b.x += b.vx * dt; b.y += b.vy * dt;

  // Arena edges, then blocks
  if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.4; }
  if (b.x > COLS - R) { b.x = COLS - R; b.vx = -Math.abs(b.vx) * 0.4; }
  if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.4; }
  if (b.y > ROWS - R) { b.y = ROWS - R; b.vy = -Math.abs(b.vy) * 0.4; }
  const c0 = Math.floor(b.x), r0 = Math.floor(b.y);
  for (let r = Math.max(0, r0 - 1); r <= Math.min(ROWS - 1, r0 + 1); r++) {
    for (let c = Math.max(0, c0 - 1); c <= Math.min(COLS - 1, c0 + 1); c++) {
      if (!wall(c, r)) continue;
      const nx = b.x - Math.max(c, Math.min(c + 1, b.x)), ny = b.y - Math.max(r, Math.min(r + 1, b.y));
      const d = Math.hypot(nx, ny);
      if (d >= R || d === 0) continue;
      const ux = nx / d, uy = ny / d, into = b.vx * ux + b.vy * uy;
      b.x += ux * (R - d); b.y += uy * (R - d);
      if (into < 0) { b.vx -= 1.3 * into * ux; b.vy -= 1.3 * into * uy; }
    }
  }

  chase(g, dt);
  for (const p of g.pickups) {
    if (!p.taken && Math.hypot(p.x - b.x, p.y - b.y) < 0.55) { p.taken = true; g.count += 1; }
  }
  if (Math.hypot(g.enemy.x - b.x, g.enemy.y - b.y) < 0.62) g.state = 'lost';
  else if (g.count === g.pickups.length) g.state = 'won';
}

function draw(canvas, g, crop = false) {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W) return null;
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const tilt = 0.8, lift = 0.42;
  const tall = H / (ROWS * tilt + lift + 0.8);
  // In a tall box, the cover zooms in on the middle of the course instead of leaving gaps
  const s = crop && H > W * 0.8 ? Math.min(tall, W / 7) : Math.min(W / (COLS + 0.8), tall);
  const ox = (W - COLS * s) / 2, oy = (H - (ROWS * tilt - lift) * s) / 2;
  const X = (x) => ox + x * s, Y = (y, z = 0) => oy + (y * tilt - z) * s;

  ctx.fillStyle = '#1f1b1c';
  ctx.beginPath(); ctx.roundRect(X(-0.2), Y(-0.2), (COLS + 0.4) * s, (ROWS + 0.4) * tilt * s, s * 0.3); ctx.fill();
  ctx.fillStyle = '#272324';
  for (let r = 0; r < ROWS; r++) for (let c = r % 2; c < COLS; c += 2) ctx.fillRect(X(c), Y(r), s, s * tilt);

  const sphere = (o, radius, light, dark) => {
    ctx.fillStyle = 'rgb(5 4 4 / 0.55)';
    ctx.beginPath(); ctx.ellipse(X(o.x), Y(o.y) + s * 0.12, radius * s, radius * s * 0.55, 0, 0, 7); ctx.fill();
    const cy = Y(o.y, radius * 0.7), fill = ctx.createRadialGradient(X(o.x) - radius * s * 0.35, cy - radius * s * 0.4, 0, X(o.x), cy, radius * s);
    fill.addColorStop(0, light); fill.addColorStop(1, dark);
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(X(o.x), cy, radius * s, 0, 7); ctx.fill();
  };

  const items = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (wall(c, r)) items.push([r + 0.99, () => {
    ctx.fillStyle = '#3d3637'; ctx.fillRect(X(c), Y(r + 1, lift), s + 0.5, lift * s);
    ctx.fillStyle = '#6f6567'; ctx.fillRect(X(c), Y(r, lift), s + 0.5, s * tilt + 0.5);
  }]);
  g.pickups.forEach((p) => { if (!p.taken) items.push([p.y, () => {
    const q = s * 0.2, cy = Y(p.y, 0.2);
    ctx.fillStyle = '#f5f2f1';
    ctx.beginPath(); ctx.moveTo(X(p.x), cy - q * 1.2); ctx.lineTo(X(p.x) + q, cy); ctx.lineTo(X(p.x), cy + q * 1.2); ctx.lineTo(X(p.x) - q, cy); ctx.fill();
  }]); });
  items.push([g.ball.y, () => sphere(g.ball, R, '#ffffff', '#b9b1b0')]);
  items.push([g.enemy.y, () => {
    sphere(g.enemy, 0.34, '#e2607a', '#8a1a32');
    const e = g.enemy, a = Math.atan2(g.ball.y - e.y, g.ball.x - e.x);
    for (const side of [-0.12, 0.12]) {
      const ex = X(e.x + side + Math.cos(a) * 0.08), ey = Y(e.y + Math.sin(a) * 0.08, 0.28);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, s * 0.085, 0, 7); ctx.fill();
      ctx.fillStyle = '#121011'; ctx.beginPath(); ctx.arc(ex + Math.cos(a) * s * 0.03, ey + Math.sin(a) * s * 0.03, s * 0.045, 0, 7); ctx.fill();
    }
  }]);
  items.sort((a, b) => a[0] - b[0]).forEach(([, paint]) => paint());
  return { x: X(g.ball.x), y: Y(g.ball.y) };
}

const KEYS = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
};

export function initRush(cover, dialog) {
  const paintCover = () => draw(cover, createGame(), true);
  new ResizeObserver(paintCover).observe(cover);

  const canvas = dialog.querySelector('canvas');
  const status = dialog.querySelector('.rush-status');
  const restart = dialog.querySelector('.rush-restart');
  const held = new Set();
  let game = createGame(), pointer = null, at = null, raf = 0, last = 0, shown = '';

  function say() {
    const text = {
      ready: 'Collect all 12 to win',
      play: `${game.count} of 12`,
      won: `You win! ${game.time.toFixed(1)} seconds`,
      lost: `Caught with ${game.count} of 12`,
    }[game.state];
    if (text !== shown) { status.textContent = text; shown = text; }
    dialog.classList.toggle('over', game.state === 'won' || game.state === 'lost');
  }
  function reset() { game = createGame(); pointer = null; say(); }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let ax = 0, ay = 0;
    for (const k of held) { ax += KEYS[k][0]; ay += KEYS[k][1]; }
    if (pointer && at) {
      const dx = pointer.x - at.x, dy = pointer.y - at.y;
      if (Math.hypot(dx, dy) > 8) { ax = dx / 40; ay = dy / 40; }
    }
    step(game, dt / 2, ax, ay); step(game, dt / 2, ax, ay);
    at = draw(canvas, game);
    say();
    raf = requestAnimationFrame(frame);
  }

  dialog.addEventListener('keydown', (e) => {
    if (KEYS[e.code]) { held.add(e.code); e.preventDefault(); }
    else if (e.code === 'Space' && !e.target.closest('button, a')) { e.preventDefault(); if (!e.repeat) reset(); }
  });
  dialog.addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  const track = (e) => { const r = canvas.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); track(e); });
  canvas.addEventListener('pointermove', (e) => { if (pointer) track(e); });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { pointer = null; });
  restart.addEventListener('click', () => { reset(); canvas.focus(); });

  // Run only while the dialog is open
  new MutationObserver(() => {
    cancelAnimationFrame(raf);
    held.clear();
    if (dialog.open) { reset(); last = performance.now(); raf = requestAnimationFrame(frame); }
  }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
}
