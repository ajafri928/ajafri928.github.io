import { randomPlate, fit, r2, heat } from './gp.js';

/* ---------- Research: guarded adaptive model vs. two alternatives ---------- */

const STEPS = 220;
const BAND = 1;          // how far a reading may sit from "normal" before an alarm
const LEARN = 0.12;      // how quickly the adaptive models update

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const SCENARIOS = {
  warm: { attack: false, shape: (t) => 1.25 / (1 + Math.exp(-(t - 90) / 14)) },
  sudden: { attack: true, shape: (t) => (t < 90 ? 0 : 3) },
  slow: { attack: true, shape: (t) => Math.max(0, t - 40) * 0.0185 },
};

const RESULTS = {
  calm: [true, 'Gets it right', 'Learns that warmer is the new normal.'],
  panic: [false, 'False alarm', 'Mistakes a warm room for an attack.'],
  caught: [true, 'Catches it', 'Sounds the alarm and keeps it on.'],
  forgot: [false, 'Gets fooled', 'Notices at first, then decides the attack is normal.'],
  missed: [false, 'Gets fooled', 'Never notices. It learns the attack as normal.'],
};

export function simulate(name, tolerance) {
  const { shape, attack } = SCENARIOS[name];
  const rand = seeded(7);
  const signal = Array.from({ length: STEPS }, (_, t) => shape(t) + (rand() + rand() - 1) * 0.28);

  const run = (kind) => {
    let centre = 0, smooth = 0, locked = false;
    const centres = [], alarms = [];
    signal.forEach((s, t) => {
      smooth += (s - smooth) * 0.25;
      // The guard compares drift with the ORIGINAL training data, not the updated model.
      if (kind === 'guarded') locked = Math.abs(smooth) > tolerance;
      if (locked || Math.abs(s - centre) > BAND) alarms.push(t);
      if (kind === 'open' || (kind === 'guarded' && !locked)) centre += (s - centre) * LEARN;
      centres.push(centre);
    });
    const alarmedAtEnd = alarms.filter((t) => t >= STEPS - 20).length > 10;
    let result;
    if (!attack) result = alarms.length < 4 ? 'calm' : 'panic';
    else if (alarmedAtEnd) result = 'caught';
    else result = alarms.length ? 'forgot' : 'missed';
    const [good, verdict, why] = RESULTS[result];
    return { centres, alarms, good, verdict, why };
  };
  return { signal, fixed: run('fixed'), open: run('open'), guarded: run('guarded') };
}

export function initGuard(root, reducedMotion) {
  const slider = root.querySelector('input[type=range]');
  const out = root.querySelector('output');
  const buttons = [...root.querySelectorAll('[data-scenario]')];
  const lanes = [...root.querySelectorAll('[data-model]')];
  let scenario = 'slow';

  const W = 600, H = 120, MIN = -1.6, MAX = 4.6;
  const X = (t) => (t / (STEPS - 1)) * W;
  const Y = (v) => H - ((v - MIN) / (MAX - MIN)) * H;
  const line = (arr, off = 0) => arr.map((v, t) => `${X(t).toFixed(1)},${Y(v + off).toFixed(1)}`);

  function render(animate) {
    const result = simulate(scenario, +slider.value);
    out.textContent = (+slider.value).toFixed(1);
    for (const lane of lanes) {
      const r = result[lane.dataset.model];
      const svg = lane.querySelector('.chart');
      svg.querySelector('.band').setAttribute('d',
        `M${line(r.centres, BAND).join('L')}L${line(r.centres, -BAND).reverse().join('L')}Z`);
      svg.querySelector('.signal').setAttribute('d', `M${line(result.signal).join('L')}`);
      svg.querySelector('.alarms').setAttribute('d',
        r.alarms.map((t) => `M${X(t).toFixed(1)} ${H - 7}v7`).join(''));
      const v = lane.querySelector('.verdict');
      v.querySelector('span').textContent = r.verdict;
      v.querySelector('use').setAttribute('href', r.good ? '#i-circle-check' : '#i-circle-x');
      lane.querySelector('.why').textContent = r.why;
      v.dataset.good = r.good;
      svg.setAttribute('aria-label', `${lane.querySelector('h4').textContent}: ${r.verdict}`);
      if (animate && !reducedMotion) {
        svg.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1300, easing: 'linear' });
        v.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }
    }
  }

  buttons.forEach((b) => b.addEventListener('click', () => {
    scenario = b.dataset.scenario;
    buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    render(true);
  }));
  slider.addEventListener('input', () => render(false));
  const toggle = root.querySelector('[data-charts]');
  toggle.addEventListener('click', () => {
    const open = root.classList.toggle('charts');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('span').textContent = open ? 'Hide the charts' : 'Show the charts';
    root.querySelector('.chart-tools').hidden = !open;
    if (open) render(true);
  });
  render(false);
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
