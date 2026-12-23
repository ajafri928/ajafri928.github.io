// Big mismatched lettering: fills the width, bulges near the pointer, reshuffles on tap.
const COLORS = ['#ffce7c', '#ff7058', '#fdf1ee', '#f68e46'];
const WIDTHS = [62, 125, 80, 110, 70, 100];

export function initFunk(root, reducedMotion) {
  const parts = [...root.children];
  const letters = [];
  for (const part of parts) {
    const text = part.textContent;
    part.textContent = '';
    for (const ch of text) {
      const el = document.createElement('span');
      if (ch === ' ') el.className = 'gap';
      else { el.textContent = ch; letters.push({ el, turn: 0, rise: 0, x: 0, y: 0 }); }
      part.append(el);
    }
  }

  let seed = 1;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function pose(l, pull = 0, side = 0) {
    l.el.style.transform = `translateY(${l.rise - pull * 0.1}em) rotate(${l.turn * (1 - pull) + side * pull * 14}deg) scale(${1 + pull * 0.12}, ${1 + pull * 0.35})`;
  }

  function shuffle() {
    let color = -1, width = -1;
    for (const l of letters) {
      // Never repeat a neighbour's color or width
      color = (color + 1 + Math.floor(rand() * (COLORS.length - 1))) % COLORS.length;
      width = (width + 1 + Math.floor(rand() * (WIDTHS.length - 1))) % WIDTHS.length;
      l.el.style.color = COLORS[color];
      l.el.style.fontStretch = `${WIDTHS[width]}%`;
      l.el.style.fontWeight = 500 + Math.round(rand() * 3) * 100;
      const edge = l.el === l.el.parentNode.firstChild || l.el === l.el.parentNode.lastChild;
      l.turn = (rand() - 0.5) * (edge ? 6 : 15);
      l.rise = (rand() - 0.5) * 0.09;
      pose(l);
    }
  }

  // Each row is sized to fill the full width
  function fit() {
    const room = root.clientWidth * 0.965;
    if (!room) return;
    const rows = room > 560 ? [[parts[0], parts[1]], [parts[2]]] : parts.map((p) => [p]);
    parts.forEach((p) => { p.style.display = rows.some((r) => r.length > 1 && r.includes(p)) ? 'inline-block' : 'block'; });
    for (const row of rows) {
      row.forEach((p) => { p.style.fontSize = '100px'; });
      const gap = row.length > 1 ? 28 : 0;
      const width = row.reduce((sum, p) => sum + p.offsetWidth, gap);
      const size = (room / width) * 100;
      row.forEach((p, i) => { p.style.fontSize = `${size}px`; p.style.marginRight = i < row.length - 1 ? '0.28em' : '0'; });
    }
    for (const l of letters) {
      l.x = l.el.offsetLeft + l.el.offsetWidth / 2;
      l.y = l.el.offsetTop + l.el.offsetHeight / 2;
    }
  }

  shuffle(); fit();
  document.fonts.ready.then(fit);
  let seen = root.clientWidth;
  new ResizeObserver(() => { if (root.clientWidth !== seen) { seen = root.clientWidth; fit(); } }).observe(root);
  root.addEventListener('click', () => { shuffle(); fit(); });

  if (reducedMotion) return;
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = root.getBoundingClientRect();
    const reach = r.width * 0.16;
    for (const l of letters) {
      const dx = l.x - (e.clientX - r.left), dy = l.y - (e.clientY - r.top);
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / reach);
      pose(l, near * near * (3 - 2 * near), Math.sign(dx));
    }
  });
  root.addEventListener('pointerleave', () => letters.forEach((l) => pose(l)));
}
