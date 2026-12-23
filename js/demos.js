import { randomPlate, fit, r2, heat } from './gp.js';

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/* ---------- Research: what each kind of AI does, by design ---------- */

const VERDICTS = {
  warm: { fixed: [false, 'False alarm'], open: [true, 'Stays calm'], guarded: [true, 'Stays calm'] },
  slow: { fixed: [true, 'Catches it'], open: [false, 'Gets fooled'], guarded: [true, 'Catches it'] },
};

export function initGuard(root, reducedMotion) {
  const buttons = [...root.querySelectorAll('[data-scenario]')];
  buttons.forEach((b) => b.addEventListener('click', () => {
    buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    root.querySelectorAll('[data-model]').forEach((lane) => {
      const [good, text] = VERDICTS[b.dataset.scenario][lane.dataset.model];
      const v = lane.querySelector('.verdict');
      v.dataset.good = good;
      v.querySelector('span').textContent = text;
      v.querySelector('use').setAttribute('href', good ? '#i-circle-check' : '#i-circle-x');
      if (!reducedMotion) v.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    });
  }));
}

/* ---------- Vibration project: rebuild a heatmap from partial data ---------- */

export function initHeatmap(root) {
  const [gaps, rebuilt] = root.querySelectorAll('canvas');
  const slider = root.querySelector('input[type=range]');
  const pct = root.querySelector('[data-pct]');
  const score = root.querySelector('[data-r2]');
  const miss = root.querySelector('[data-miss]');
  const N = 26;
  const points = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) points.push({ x: i / (N - 1), y: j / (N - 1) });
  const rand = seeded(21);
  const plate = randomPlate(rand);
  // Sensor-like noise, so the score is earned rather than perfect.
  const truth = points.map((p) => plate(p.x, p.y) + (rand() - 0.5) * 0.03);
  const order = points.map((_, i) => [rand(), i]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);

  function paint(canvas, value) {
    canvas.width = canvas.height = N;
    const c = canvas.getContext('2d');
    const img = c.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = value(i);
      if (v === null) continue;
      const [r, g, b] = heat(v);
      img.data.set([r, g, b, 255], i * 4);
    }
    c.putImageData(img, 0, 0);
  }

  let queued = false;
  function render() {
    queued = false;
    const n = Math.round((+slider.value / 100) * points.length);
    const known = new Set(order.slice(0, n));
    const samples = [...known].map((i) => ({ ...points[i], v: truth[i] }));
    const { mean } = fit(samples, points, { length: 0.1, noise: 4e-3 });
    const missing = order.slice(n);
    paint(gaps, (i) => (known.has(i) ? truth[i] : null));
    paint(rebuilt, (i) => mean[i]);
    pct.textContent = `${slider.value}%`;
    // Scored only on the cells the model never saw.
    const fitness = Math.max(0, r2(missing.map((i) => truth[i]), missing.map((i) => mean[i])));
    // Average error, as a share of the full range of readings
    const off = missing.reduce((sum, i) => sum + Math.abs(truth[i] - mean[i]), 0) / missing.length;
    score.textContent = `(R² ${fitness.toFixed(3)})`;
    miss.textContent = `${(off * 100).toFixed(1)}%`;
  }
  slider.addEventListener('input', () => {
    if (!queued) { queued = true; requestAnimationFrame(render); }
  });
  render();
}
