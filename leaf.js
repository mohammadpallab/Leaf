// A hairy spider that walks after the pointer. Tap or click to make it hop.
(() => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = { x: innerWidth / 2, y: innerHeight / 2, a: -Math.PI / 2 };
  const target = { x: body.x, y: body.y };
  let k = 1, walking = false, hop = 1, last = 0, clock = 0;

  const world = (x, y) => ({
    x: body.x + x * Math.cos(body.a) - y * Math.sin(body.a),
    y: body.y + x * Math.sin(body.a) + y * Math.cos(body.a)
  });

  const legs = [];
  for (const s of [-1, 1]) {
    [32, 68, 114, 148].forEach((deg, i) => {
      const r = [128, 110, 106, 134][i], a = s * deg * Math.PI / 180;
      legs.push({ s, i, a, r, rx: 7 + Math.cos(a) * r, ry: Math.sin(a) * r, group: (i + (s > 0 ? 0 : 1)) % 2, foot: null, from: null, t: 1 });
    });
  }

  function keepInWedge(l, p) {
    const c = Math.cos(body.a), n = Math.sin(body.a), dx = p.x - body.x, dy = p.y - body.y;
    const x = dx * c + dy * n - 7 * k, y = -dx * n + dy * c;
    const off = Math.atan2(Math.sin(Math.atan2(y, x) - l.a), Math.cos(Math.atan2(y, x) - l.a));
    const a = l.a + Math.max(-0.2, Math.min(0.2, off));
    const r = Math.max(l.r * 0.82 * k, Math.min(l.r * 1.15 * k, Math.hypot(x, y)));
    return world(7 * k + Math.cos(a) * r, Math.sin(a) * r);
  }

  // fixed random hairs, so they do not flicker
  const hairs = (n) => Array.from({ length: n }, () => ({ a: Math.random() * Math.PI * 2, r: Math.sqrt(Math.random()), len: 4 + Math.random() * 7 }));
  const rearHair = hairs(260), frontHair = hairs(110);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = Math.max(0.55, Math.min(1.25, Math.min(innerWidth, innerHeight) / 650));
    body.x = Math.min(body.x, innerWidth); body.y = Math.min(body.y, innerHeight);
    for (const l of legs) { l.foot = world(l.rx * k, l.ry * k); l.t = 1; }
    if (still) draw();
  }

  function update(dt) {
    const dx = target.x - body.x, dy = target.y - body.y, dist = Math.hypot(dx, dy);
    // start and stop at different distances so it never jitters or circles
    if (dist > 70 * k) walking = true;
    if (dist < 30 * k) walking = false;
    let speed = 0;
    if (walking) {
      const want = Math.atan2(dy, dx) - body.a;
      const turn = Math.atan2(Math.sin(want), Math.cos(want));
      body.a += Math.max(-0.07 * dt, Math.min(0.07 * dt, turn));
      speed = Math.min(3.6, dist * 0.03) * Math.max(0, Math.cos(turn)); // turn first, then walk
      body.x += Math.cos(body.a) * speed * dt;
      body.y += Math.sin(body.a) * speed * dt;
    }
    hop = Math.min(1, hop + 0.045 * dt);
    for (const l of legs) {
      const goal = world(l.rx * k + speed * 9, l.ry * k);
      const off = Math.hypot(goal.x - l.foot.x, goal.y - l.foot.y);
      const free = !legs.some(o => o.group !== l.group && o.t < 1);
      if (l.t >= 1 && ((off > 24 * k && free) || off > 55 * k)) { l.from = { ...l.foot }; l.t = 0; }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + 0.15 * dt);
        l.foot = { x: l.from.x + (goal.x - l.from.x) * l.t, y: l.from.y + (goal.y - l.from.y) * l.t };
      }
      l.foot = keepInWedge(l, l.foot);
    }
  }

  // one leg segment: tapered look, pale joint band and side hairs
  function segment(p, q, width, shadow) {
    ctx.lineWidth = width * k;
    ctx.strokeStyle = shadow ? 'rgba(0,0,0,0.35)' : '#4a2f27';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    if (shadow) return;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(214,170,135,0.75)';
    ctx.beginPath();
    for (let m = 3; m < d; m += 4 * k) {
      for (const side of [-1, 1]) {
        const x = p.x + ux * m - uy * side * width * k * 0.35, y = p.y + uy * m + ux * side * width * k * 0.35;
        ctx.moveTo(x, y);
        ctx.lineTo(x - uy * side * 6 * k + ux * 4 * k, y + ux * side * 6 * k + uy * 4 * k);
      }
    }
    ctx.stroke();
    ctx.lineWidth = width * k * 0.9;
    ctx.strokeStyle = '#b9805a';
    ctx.beginPath(); ctx.moveTo(q.x - ux * 5 * k, q.y - uy * 5 * k); ctx.lineTo(q.x - ux * 2 * k, q.y - uy * 2 * k); ctx.stroke();
  }

  function leg(l, shadow) {
    const hip = world((7 + Math.cos(l.a) * 20) * k, Math.sin(l.a) * 16 * k);
    const lift = l.t < 1 ? Math.sin(Math.PI * l.t) * 7 * k : 0;
    const foot = { x: l.foot.x, y: l.foot.y - (shadow ? 0 : lift) };
    let dx = foot.x - hip.x, dy = foot.y - hip.y, d = Math.hypot(dx, dy) || 1;
    const ankle = { x: foot.x - dx / d * 26 * k, y: foot.y - dy / d * 26 * k };
    dx = ankle.x - hip.x; dy = ankle.y - hip.y; d = Math.hypot(dx, dy) || 1;
    const h = 16 * k * (l.i < 2 ? -l.s : l.s); // front knees bow forward, back knees backward
    const knee = { x: hip.x + dx / 2 - dy / d * h, y: hip.y + dy / 2 + dx / d * h };
    segment(hip, knee, 11, shadow);
    segment(knee, ankle, 8, shadow);
    segment(ankle, foot, 4.5, shadow);
  }

  function lobe(x, rx, ry, hair) {
    const g = ctx.createRadialGradient(x + rx * 0.2, -ry * 0.25, 2, x, 0, rx);
    g.addColorStop(0, '#7a4e3b'); g.addColorStop(0.65, '#3f2720'); g.addColorStop(1, '#1d1210');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(220,180,145,0.6)';
    ctx.beginPath();
    for (const p of hair) {
      const px = x + Math.cos(p.a) * p.r * rx, py = Math.sin(p.a) * p.r * ry;
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(p.a) * p.len * p.r - p.len * 0.5, py + Math.sin(p.a) * p.len * p.r);
    }
    ctx.stroke();
  }

  function torso() {
    ctx.save();
    ctx.translate(body.x, body.y); ctx.rotate(body.a); ctx.scale(k, k);
    const twitch = Math.sin(clock / 260) * 2;
    ctx.strokeStyle = '#4a2f27'; ctx.lineWidth = 7;
    for (const s of [-1, 1]) {   // feelers in front
      ctx.beginPath(); ctx.moveTo(22, s * 9);
      ctx.quadraticCurveTo(46, s * 22, 52 + s * twitch, s * 10); ctx.stroke();
    }
    ctx.shadowColor = 'rgba(196,181,253,0.55)'; ctx.shadowBlur = 16;
    lobe(-42, 40, 31, rearHair);
    lobe(7, 27, 22, frontHair);
    ctx.shadowBlur = 0;
    for (const s of [-1, 1]) {   // fangs and eyes
      ctx.fillStyle = '#150c0a';
      ctx.beginPath(); ctx.ellipse(35, s * 6, 9, 5, s * 0.2, 0, Math.PI * 2); ctx.fill();
      for (const [x, y, r] of [[26, 3.5, 2.8], [24, 9, 1.8]]) {
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, s * y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 0.8, s * y - 0.8, r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = 'round';
    const up = Math.sin(Math.PI * hop);
    ctx.save();   // shadow stays on the ground
    ctx.translate(10 + up * 20, 14 + up * 30);
    for (const l of legs) leg(l, true);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    const c = world(-20 * k, 0);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, 62 * k, 28 * k, body.a, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();   // the spider grows a little while in the air
    ctx.translate(body.x, body.y); ctx.scale(1 + up * 0.25, 1 + up * 0.25); ctx.translate(-body.x, -body.y);
    for (const l of legs) leg(l, false);
    torso();
    ctx.restore();
  }

  function frame(time) {
    const dt = Math.min(3, (time - last) / 16.7 || 1); // same speed on 60 and 120 Hz screens
    last = time; clock = time;
    update(dt); draw();
    requestAnimationFrame(frame);
  }

  const note = document.createElement('p');
  note.textContent = 'This spider can follow your touch.';
  note.style.cssText = 'position:fixed;top:calc(14px + env(safe-area-inset-top, 0px));left:16px;z-index:3;font:300 13px Inter,system-ui,sans-serif;color:rgba(255,255,255,0.65);pointer-events:none';
  document.body.appendChild(note);

  addEventListener('resize', resize);
  resize();
  if (!still) {
    const move = (e) => { target.x = e.clientX; target.y = e.clientY; };
    addEventListener('pointermove', move);
    addEventListener('pointerdown', (e) => { move(e); if (hop >= 1) hop = 0; });
    document.body.style.touchAction = 'none';
    requestAnimationFrame(frame);
  }
})();
