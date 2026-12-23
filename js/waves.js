// A slow ribbon of thin lines behind the page. It bends around the pointer and dims once you scroll into the content.
const LINES = 34;

export function initWaves(canvas, reducedMotion) {
  const ctx = canvas.getContext('2d');
  const pointer = { x: 0, y: 0, pull: 0, target: 0 };
  let W = 0, H = 0, raf = 0, last = 0, time = 8, stroke = [];

  function size() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * ratio; canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Garnet on one side of the ribbon, warm grey on the other; brighter at the sides, softer behind the text
    stroke = Array.from({ length: LINES }, (_, i) => {
      const mix = i / (LINES - 1);
      const rgb = [[200, 48, 80], [170, 158, 160]].reduce((a, b) => a.map((v, n) => Math.round(v + (b[n] - v) * mix)));
      const g = ctx.createLinearGradient(0, 0, W, 0);
      (W > 860 ? [[0, 0.5], [0.22, 0.42], [0.42, 0.24], [0.65, 0.24], [0.85, 0.5], [1, 0.4]] : [[0, 0.34], [0.5, 0.22], [1, 0.34]]).forEach(([at, a]) => g.addColorStop(at, `rgba(${rgb}, ${a})`));
      return g;
    });
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    const gap = Math.max(10, W / 110);
    const reach = Math.min(240, W * 0.3);
    for (let i = 0; i < LINES; i++) {
      const lane = i / (LINES - 1) - 0.5;
      ctx.beginPath();
      for (let x = -gap; x <= W + gap; x += gap) {
        const u = x / Math.max(W, 700);
        const middle = H * 0.56 + Math.sin(u * 4.2 + time * 0.22) * H * 0.17 + Math.sin(u * 7.5 - time * 0.16) * H * 0.05;
        // The ribbon twists where the lines cross over each other
        const width = H * 0.62 * Math.sin(u * 3.1 - time * 0.13 + lane * 0.9);
        let y = middle + lane * width;
        if (pointer.pull > 0.01) {
          const dx = x - pointer.x, dy = y - pointer.y;
          y += (dy / (Math.abs(dy) + 40)) * 60 * pointer.pull * Math.exp(-(dx * dx + dy * dy) / (reach * reach * 0.3));
        }
        if (x < 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = stroke[i];
      ctx.stroke();
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 30) return; // about 30 frames a second is plenty for slow movement
    time += Math.min(0.1, (now - last) / 1000);
    last = now;
    pointer.pull += (pointer.target - pointer.pull) * 0.08;
    draw();
  }

  const dim = () => { canvas.style.opacity = Math.max(0.4, 1 - (scrollY / innerHeight) * 0.75); };
  addEventListener('scroll', dim, { passive: true });
  addEventListener('resize', size);
  size(); dim();
  if (reducedMotion) return;

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.target = 1;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.target = 0; });
  // No work while the tab is in the background
  const run = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', run);
  run();
}
