// A small Gaussian process regressor plus the shared heat ramp.
// Used by the hero surface and by the vibration project demo.

export function randomPlate(rand = Math.random) {
  // Sum of standing waves, like the modes of a vibrating plate.
  const modes = Array.from({ length: 5 }, () => ({
    m: 0.6 + rand() * 2,
    n: 0.6 + rand() * 2,
    p: rand() * Math.PI * 2,
    q: rand() * Math.PI * 2,
    a: 0.5 + rand() * 0.6,
  }));
  const raw = (x, y) =>
    modes.reduce((s, k) => s + k.a * Math.sin(k.m * Math.PI * x + k.p) * Math.sin(k.n * Math.PI * y + k.q), 0);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 30; i++) for (let j = 0; j <= 30; j++) {
    const v = raw(i / 30, j / 30);
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  return (x, y) => (raw(x, y) - lo) / (hi - lo);
}

// samples: [{x, y, v}], points: [{x, y}]. Returns mean and (optionally) confidence 0..1.
export function fit(samples, points, { length = 0.2, noise = 1e-4, confidence = false } = {}) {
  const n = samples.length;
  const mean = new Float32Array(points.length);
  const conf = confidence ? new Float32Array(points.length) : null;
  if (!n) return { mean: mean.fill(0.5), conf };

  const k = (a, b) => Math.exp(-((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / (2 * length * length));
  const prior = samples.reduce((s, p) => s + p.v, 0) / n;

  // Cholesky factor of the kernel matrix
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = k(samples[i], samples[j]) + (i === j ? noise : 0);
      for (let c = 0; c < j; c++) s -= L[i * n + c] * L[j * n + c];
      L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-10)) : s / L[j * n + j];
    }
  }
  const alpha = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = samples[i].v - prior;
    for (let c = 0; c < i; c++) s -= L[i * n + c] * alpha[c];
    alpha[i] = s / L[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = alpha[i];
    for (let c = i + 1; c < n; c++) s -= L[c * n + i] * alpha[c];
    alpha[i] = s / L[i * n + i];
  }

  const w = new Float64Array(n);
  points.forEach((p, idx) => {
    let m = prior, explained = 0;
    for (let i = 0; i < n; i++) {
      const ki = k(p, samples[i]);
      m += ki * alpha[i];
      if (confidence) {
        let s = ki;
        for (let c = 0; c < i; c++) s -= L[i * n + c] * w[c];
        w[i] = s / L[i * n + i];
        explained += w[i] * w[i];
      }
    }
    mean[idx] = m;
    if (confidence) conf[idx] = 1 - Math.sqrt(Math.max(0, 1 - explained));
  });
  return { mean, conf };
}

export function r2(truth, guess) {
  let avg = 0;
  for (const t of truth) avg += t / truth.length;
  let res = 0, tot = 0;
  for (let i = 0; i < truth.length; i++) {
    res += (truth[i] - guess[i]) ** 2;
    tot += (truth[i] - avg) ** 2;
  }
  return 1 - res / tot;
}

const STOPS = [[86, 14, 38], [150, 20, 52], [214, 62, 48], [246, 142, 70], [255, 206, 124], [255, 243, 209]];
export function heat(t) {
  const p = Math.min(0.9999, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.floor(p), f = p - i;
  return STOPS[i].map((c, j) => Math.round(c + (STOPS[i + 1][j] - c) * f));
}
