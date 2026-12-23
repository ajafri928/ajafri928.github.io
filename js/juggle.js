// Keepy-uppy: kick the ball before it lands.
const GRAVITY = 720;

export function initJuggle(tile) {
  const ball = tile.querySelector('.football');
  const score = tile.querySelector('#juggle-score');
  let x = 0, y = 0, vx = 0, vy = 0, spin = 0, angle = 0;
  let W = 0, H = 0, size = 0;
  let count = 0, best = 0, raf = 0, last = 0;

  const floor = () => H - size - 14;
  const draw = () => { ball.style.transform = `translate(${x}px, ${y}px) rotate(${angle}deg)`; };

  function measure() {
    const first = !W;
    const ratio = W ? x / (W - size) : 0.5;
    W = tile.clientWidth; H = tile.clientHeight; size = ball.offsetWidth;
    x = ratio * (W - size);
    if (first || !raf) y = floor();
    draw();
  }

  function step(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    vy += GRAVITY * dt;
    x += vx * dt; y += vy * dt; angle += spin * dt;
    if (x < 0 || x > W - size) { x = Math.max(0, Math.min(W - size, x)); vx *= -0.8; spin *= -0.8; }
    if (y < 0) { y = 0; vy = Math.abs(vy) * 0.4; }
    if (vy > 0 && y >= floor()) {
      y = floor();
      if (count) {
        score.textContent = count >= best ? `${count} in a row, your best yet` : `${count} in a row. Best ${best}`;
        count = 0;
      }
      vy *= -0.45; vx *= 0.6; spin *= 0.6;
      if (Math.abs(vy) < 40) { raf = 0; draw(); return; }
    }
    draw();
    raf = requestAnimationFrame(step);
  }

  // side: -1 when hit on the left edge, 1 on the right
  function kick(side) {
    const height = Math.max(90, (H - size) * 0.72);
    vy = -Math.sqrt(2 * GRAVITY * height);
    vx = -side * 130 + (Math.random() - 0.5) * 50;
    spin = -side * 320;
    count += 1;
    best = Math.max(best, count);
    score.textContent = `${count} in a row`;
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  }

  ball.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const r = ball.getBoundingClientRect();
    kick(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2))));
  });
  // Keyboard presses arrive as clicks with no pointer detail
  ball.addEventListener('click', (e) => { if (e.detail === 0) kick(0); });

  new ResizeObserver(measure).observe(tile);
}
