// A line-drawn spider that walks after the pointer. Tap or click to make it jump.
(() => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = { x: innerWidth / 2, y: innerHeight / 2, a: -Math.PI / 2, jump: 0 };
  const target = { x: body.x, y: body.y };
  let k = 1;

  // turns a point relative to the body into a screen point
  const world = (x, y) => ({
    x: body.x + x * Math.cos(body.a) - y * Math.sin(body.a),
    y: body.y + x * Math.sin(body.a) + y * Math.cos(body.a)
  });

  const legs = [];
  for (const s of [-1, 1]) {
    [35, 70, 112, 148].forEach((deg, i) => {
      const r = [98, 84, 84, 102][i], a = s * deg * Math.PI / 180;
      legs.push({ s, i, rx: Math.cos(a) * r, ry: Math.sin(a) * r, group: (i + (s > 0 ? 0 : 1)) % 2, foot: null, from: null, t: 1 });
    });
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = Math.max(0.7, Math.min(1.4, Math.min(innerWidth, innerHeight) / 600));
    for (const l of legs) { l.foot = world(l.rx * k, l.ry * k); l.t = 1; }
    if (still) draw();
  }

  function update() {
    const dx = target.x - body.x, dy = target.y - body.y, dist = Math.hypot(dx, dy);
    let speed = 0;
    if (dist > 12) {
      speed = Math.min(4, dist * 0.04);
      const turn = Math.atan2(Math.sin(Math.atan2(dy, dx) - body.a), Math.cos(Math.atan2(dy, dx) - body.a));
      body.a += turn * 0.08;
      body.x += dx / dist * speed; body.y += dy / dist * speed;
    }
    body.jump *= 0.9;
    for (const l of legs) {
      const goal = world(l.rx * k + speed * 7, l.ry * k);
      const off = Math.hypot(goal.x - l.foot.x, goal.y - l.foot.y);
      if (l.t >= 1 && off > 26 * k && !legs.some(o => o.group !== l.group && o.t < 1)) {
        l.from = { ...l.foot }; l.t = 0;
      }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + 0.14);
        l.foot = { x: l.from.x + (goal.x - l.from.x) * l.t, y: l.from.y + (goal.y - l.from.y) * l.t };
      }
    }
  }

  function line(p, q, width, color) {
    ctx.lineWidth = width; ctx.strokeStyle = color;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }

  function oval(x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, rx * k, ry * k, 0, 0, Math.PI * 2); ctx.fill();
  }

  function draw() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = 'round';
    const L = 60 * k;
    for (const l of legs) {
      const hip = world((12 - l.i * 7) * k, l.s * 9 * k);
      const dx = l.foot.x - hip.x, dy = l.foot.y - hip.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const h = Math.sqrt(Math.max(0, L * L - d * d / 4)) * (l.i < 2 ? l.s : -l.s);
      const knee = { x: hip.x + dx / 2 - dy / d * h, y: hip.y + dy / 2 + dx / d * h };
      line(hip, knee, 6 * k, '#8b7cc8');
      line(knee, l.foot, 3 * k, '#c4b5fd');
    }
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.a);
    const grow = 1 + body.jump;
    ctx.scale(grow, grow);
    ctx.shadowColor = 'rgba(196,181,253,0.7)';
    ctx.shadowBlur = 24;
    oval(-30 * k, 0, 30, 23, '#2a2147');   // abdomen
    oval(6 * k, 0, 19, 15, '#3b2f63');     // head and chest
    ctx.shadowBlur = 0;
    oval(-32 * k, 0, 13, 4, '#c4b5fd');    // back marking
    for (const s of [-1, 1]) {
      oval(20 * k, s * 5 * k, 3.5, 3.5, '#fff');
      oval(16 * k, s * 10 * k, 2, 2, '#fff');
    }
    ctx.restore();
  }

  function frame() { update(); draw(); requestAnimationFrame(frame); }

  addEventListener('resize', resize);
  resize();
  if (!still) {
    const move = (e) => { target.x = e.clientX; target.y = e.clientY; };
    addEventListener('pointermove', move);
    addEventListener('pointerdown', (e) => { move(e); body.jump = 0.45; });
    document.body.style.touchAction = 'none';
    frame();
  }
})();
