// Glyph leaf: scattered characters gather into a leaf that follows the pointer
(() => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W, H, size, dots = [];
  const pointer = { x: 0, y: 0 }, pos = { x: 0, y: 0 };
  let angle = 0.6;

  function build() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    size = Math.min(W, H) * 0.28;
    pointer.x = pos.x = W / 2; pointer.y = pos.y = H / 2;
    dots = [];
    const step = Math.max(7, size / 20);
    for (let y = -size; y <= size * 1.3; y += step) {
      for (let x = -size * 0.7; x <= size * 0.7; x += step * 0.8) {
        const u = x / size, v = y / size;
        const t = (v + 1) / 2;                      // 0 = tip, 1 = base
        const stem = v > 1 && Math.abs(u - (v - 1) * 0.25) < 0.035;
        const half = t > 0 && t < 1 ? 0.75 * Math.pow(Math.sin(Math.PI * t), 0.9) * (0.45 + 0.55 * t) : 0;
        if (!stem && Math.abs(u) > half) continue;
        const rib = Math.abs(u) < 0.03;
        const side = (v + Math.abs(u) * 0.8 + 10) % 0.3 < 0.06;
        const vein = stem || rib || side;
        dots.push({
          tx: x, ty: y,
          x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0,
          ch: vein ? '#' : '.:+*%'[Math.floor(Math.random() * 5)],
          color: vein ? '#e9d5ff' : `hsl(${135 + Math.abs(u) * 90}, 55%, ${48 + Math.random() * 18}%)`
        });
      }
    }
    ctx.font = `${Math.round(step * 1.25)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    const dx = pointer.x - pos.x, dy = pointer.y - pos.y;
    pos.x += dx * 0.04; pos.y += dy * 0.04;
    const goal = Math.max(-0.9, Math.min(0.9, dx / 200)) + Math.sin(time / 1400) * 0.15;
    angle += (goal - angle) * 0.05;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const d of dots) {
      const sway = Math.sin(time / 500 + d.ty / 40) * Math.abs(d.tx) * 0.04;
      const gx = pos.x + d.tx * c - (d.ty + sway) * s;
      const gy = pos.y + d.tx * s + (d.ty + sway) * c;
      if (still) { d.x = gx; d.y = gy; }
      else {
        d.vx = (d.vx + (gx - d.x) * 0.02) * 0.86;
        d.vy = (d.vy + (gy - d.y) * 0.02) * 0.86;
        d.x += d.vx; d.y += d.vy;
      }
      ctx.fillStyle = d.color;
      ctx.fillText(d.ch, d.x, d.y);
    }
    if (!still) requestAnimationFrame(draw);
  }

  function move(e) { pointer.x = e.clientX; pointer.y = e.clientY; }
  if (!still) {
    addEventListener('pointermove', move);
    addEventListener('pointerdown', (e) => {   // tap or click scatters the leaf
      move(e);
      for (const d of dots) { d.vx += (Math.random() - 0.5) * 30; d.vy += (Math.random() - 0.5) * 30; }
    });
  }
  let lastWidth = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === lastWidth) return;      // ignore mobile address-bar resizes
    lastWidth = innerWidth; build();
    if (still) draw(0);
  });
  document.body.style.touchAction = 'none';
  build();
  requestAnimationFrame(draw);
})();
