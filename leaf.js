// Realistic hairy spider — follows pointer, hop on empty click, blast + recreate when body is touched
(() => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = new AbortController();
  const on = (t, type, fn, opts) => t.addEventListener(type, fn, { signal: ac.signal, ...opts });

  const body = { x: innerWidth / 2, y: innerHeight / 2, a: -Math.PI / 2 };
  const target = { x: body.x, y: body.y };

  let k = 1, walking = false, hop = 1, last = 0, clock = 0, raf = 0;

  // Interaction state
  let squeeze = 0;        // 1 → 0: body compressing right before the burst
  let blast = 0;          // 1 → 0: body swelling and fading out
  let dying = false;      // death animation playing — body is still drawn
  let dead = false;       // body gone, waiting to respawn
  let burstPending = false; // particles have not been spawned yet
  let respawnTimer = 0;   // frames left before the spider is recreated
  const burstAt = { x: 0, y: 0 };

  const particles = [];
  const BLOOD = ['#8b1a1a', '#a52a2a', '#c41e3a', '#4a0e0e', '#2d0a0a', '#6b0f0f', '#3d0a0a'];

  const world = (x, y) => ({
    x: body.x + x * Math.cos(body.a) - y * Math.sin(body.a),
    y: body.y + x * Math.sin(body.a) + y * Math.cos(body.a)
  });

  const legs = [];
  for (const s of [-1, 1]) {
    [28, 62, 108, 145].forEach((deg, i) => {
      const r = [118, 105, 102, 128][i];
      const a = s * deg * Math.PI / 180;
      legs.push({
        s, i,
        rx: Math.cos(a) * r,
        ry: Math.sin(a) * r,
        group: (i + (s > 0 ? 0 : 1)) % 2,
        foot: null, from: null, t: 1,
        twitch: Math.random() * Math.PI * 2,
        // Baked bristle jitter: never call Math.random() from the draw loop
        jit: Array.from({ length: 48 }, () => Math.random())
      });
    });
  }

  const makeHairs = (n, maxLen = 8) => Array.from({ length: n }, () => ({
    a: Math.random() * Math.PI * 2,
    r: Math.sqrt(Math.random()),
    len: 3 + Math.random() * maxLen
  }));
  const rearHair = makeHairs(320, 9);
  const frontHair = makeHairs(140, 7);

  function resetSpider(x, y) {
    body.x = x ?? innerWidth / 2;
    body.y = y ?? innerHeight / 2;
    body.a = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    walking = false;
    hop = 1;
    squeeze = 0;
    blast = 0;
    dying = false;
    dead = false;
    burstPending = false;
    respawnTimer = 0;
    for (const l of legs) {
      l.foot = world(l.rx * k, l.ry * k);
      l.t = 1;
      l.from = null;
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = Math.max(0.5, Math.min(1.3, Math.min(innerWidth, innerHeight) / 650));
    if (!dead) {
      body.x = Math.min(Math.max(40, body.x), innerWidth - 40);
      body.y = Math.min(Math.max(40, body.y), innerHeight - 40);
      for (const l of legs) {
        l.foot = world(l.rx * k, l.ry * k);
        l.t = 1;
      }
    }
    if (reduced) draw();
  }

  function isHit(px, py) {
    if (dead || dying) return false;
    const dx = px - body.x, dy = py - body.y;
    const cos = Math.cos(-body.a), sin = Math.sin(-body.a);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const arx = 42 * k, ary = 32 * k;
    if ((lx + 38 * k) ** 2 / arx ** 2 + ly ** 2 / ary ** 2 < 1.15) return true;
    const frx = 28 * k, fry = 23 * k;
    if ((lx - 8 * k) ** 2 / frx ** 2 + ly ** 2 / fry ** 2 < 1.2) return true;
    return false;
  }

  function spawnBurst(px, py) {
    // Heavy particle burst, spawned at the hit point
    for (let i = 0; i < 70; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 11;
      particles.push({
        x: px + (Math.random() - 0.5) * 24 * k,
        y: py + (Math.random() - 0.5) * 18 * k,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 3,
        life: 1,
        size: (2 + Math.random() * 5) * k,
        color: BLOOD[Math.floor(Math.random() * BLOOD.length)],
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.4
      });
    }

    // Small leg pieces flying
    for (let i = 0; i < 12; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 7;
      particles.push({
        x: body.x,
        y: body.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1,
        life: 1.2,
        size: (3 + Math.random() * 6) * k,
        color: '#3a241c',
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.5,
        isLeg: true
      });
    }
  }

  function triggerBlast(px, py) {
    if (dead || dying || blast > 0 || squeeze > 0) return;
    squeeze = 1;
    burstPending = true;
    burstAt.x = px;
    burstAt.y = py;
    hop = 0;
    dying = true;           // body stays visible through squeeze → blast → fade
  }

  function update(dt) {
    // 1) squeeze: ~6 frames, then the particles fly out and the body swells
    if (dying && burstPending) {
      squeeze = Math.max(0, squeeze - 0.16 * dt);
      if (squeeze === 0) {
        burstPending = false;
        blast = 1;
        spawnBurst(burstAt.x, burstAt.y);
      }
    } else if (blast > 0) {
      // 2) blast: ~18 frames (≈0.3s) of swelling + fading
      blast = Math.max(0, blast - 0.055 * dt);
      if (blast === 0) {
        // 3) body is gone → short pause, then respawn
        dying = false;
        dead = true;
        respawnTimer = 40;  // ≈0.65s
      }
    }

    // Particle physics
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.2 * dt;
      p.vx *= 0.97;
      p.life -= 0.016 * dt;
      p.rot += p.spin * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (dead) {
      if (respawnTimer > 0) {
        respawnTimer -= dt;
      } else {
        const pad = 80;
        const spanX = Math.max(20, innerWidth - pad * 2);
        const spanY = Math.max(20, innerHeight - pad * 2);
        resetSpider(pad + Math.random() * spanX, pad + Math.random() * spanY);
      }
      return;
    }

    // Normal movement (frozen while the death animation plays)
    const dx = target.x - body.x, dy = target.y - body.y, dist = Math.hypot(dx, dy);
    let speed = 0;

    if (!dying) {
      if (dist > 65 * k) walking = true;
      if (dist < 28 * k) walking = false;

      if (walking) {
        const want = Math.atan2(dy, dx) - body.a;
        const turn = Math.atan2(Math.sin(want), Math.cos(want));
        body.a += Math.max(-0.065 * dt, Math.min(0.065 * dt, turn));
        speed = Math.min(3.4, dist * 0.028) * Math.max(0, Math.cos(turn));
        body.x += Math.cos(body.a) * speed * dt;
        body.y += Math.sin(body.a) * speed * dt;
      }
    }

    for (const l of legs) l.twitch += 0.03 * dt;
    if (!dying) hop = Math.min(1, hop + 0.05 * dt);

    for (const l of legs) {
      const goal = world(l.rx * k + speed * 10, l.ry * k);
      const off = Math.hypot(goal.x - l.foot.x, goal.y - l.foot.y);
      const free = !legs.some(o => o.group !== l.group && o.t < 1);
      if (l.t >= 1 && ((off > 22 * k && free) || off > 50 * k)) {
        l.from = { ...l.foot };
        l.t = 0;
      }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + 0.16 * dt);
        const ease = l.t * l.t * (3 - 2 * l.t);
        l.foot = {
          x: l.from.x + (goal.x - l.from.x) * ease,
          y: l.from.y + (goal.y - l.from.y) * ease
        };
      }
    }

    body.x = Math.min(Math.max(30, body.x), innerWidth - 30);
    body.y = Math.min(Math.max(30, body.y), innerHeight - 30);
  }

  function segment(p, q, width, shadow, jit) {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;

    if (shadow) {
      ctx.lineWidth = width * k * 1.1;
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      return;
    }

    ctx.lineWidth = width * k;
    ctx.strokeStyle = '#3a241c';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();

    ctx.lineWidth = width * k * 0.55;
    ctx.strokeStyle = '#6b4535';
    ctx.beginPath();
    ctx.moveTo(p.x - uy * width * k * 0.15, p.y + ux * width * k * 0.15);
    ctx.lineTo(q.x - uy * width * k * 0.15, q.y + ux * width * k * 0.15);
    ctx.stroke();

    // Bristles — offsets come from the leg's baked jitter array, so they stay put frame to frame
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(200,160,125,0.55)';
    ctx.beginPath();
    let n = 0;
    for (let m = 4; m < d - 4; m += 5.5 * k) {
      for (const side of [-1, 1]) {
        const j = jit[n++ % jit.length];
        const hx = p.x + ux * m - uy * side * width * k * 0.38;
        const hy = p.y + uy * m + ux * side * width * k * 0.38;
        const out = (4 + j * 3) * k;
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - uy * side * out + ux * 2 * k, hy + ux * side * out + uy * 2 * k);
      }
    }
    ctx.stroke();

    ctx.lineWidth = width * k * 0.85;
    ctx.strokeStyle = 'rgba(185,130,95,0.7)';
    ctx.beginPath();
    ctx.moveTo(q.x - ux * 6 * k, q.y - uy * 6 * k);
    ctx.lineTo(q.x - ux * 2.5 * k, q.y - uy * 2.5 * k);
    ctx.stroke();
  }

  function leg(l, shadow) {
    const breathe = Math.sin(clock / 400 + l.twitch) * 1.5 * k;
    const hip = world((20 - l.i * 8.5) * k, l.s * (12 + breathe * 0.3) * k);
    const lift = l.t < 1 ? Math.sin(Math.PI * l.t) * 9 * k : 0;
    const foot = {
      x: l.foot.x,
      y: l.foot.y - (shadow ? 0 : lift)
    };

    let dx = foot.x - hip.x, dy = foot.y - hip.y, d = Math.hypot(dx, dy) || 1;
    const ankle = { x: foot.x - dx / d * 24 * k, y: foot.y - dy / d * 24 * k };
    dx = ankle.x - hip.x; dy = ankle.y - hip.y; d = Math.hypot(dx, dy) || 1;
    const L = Math.max(52 * k, d / 2);
    const h = Math.sqrt(Math.max(0, L * L - d * d / 4)) * 0.78 * (l.i < 2 ? l.s : -l.s);
    const knee = {
      x: hip.x + dx / 2 - dy / d * h,
      y: hip.y + dy / 2 + dx / d * h
    };

    segment(hip, knee, 10.5, shadow, l.jit);
    segment(knee, ankle, 7.5, shadow, l.jit);
    segment(ankle, foot, 4.2, shadow, l.jit);
  }

  function lobe(x, rx, ry, hair, dark = false) {
    const g = ctx.createRadialGradient(x + rx * 0.15, -ry * 0.3, 1, x, 0, rx);
    if (dark) {
      g.addColorStop(0, '#5c3a2e');
      g.addColorStop(0.55, '#2a1a14');
      g.addColorStop(1, '#120c09');
    } else {
      g.addColorStop(0, '#7a4e3b');
      g.addColorStop(0.6, '#3f2720');
      g.addColorStop(1, '#1a100c');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(180,140,110,0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, 0, rx * 0.92, ry * 0.92, 0, -0.8, 0.8);
    ctx.stroke();

    ctx.lineWidth = 0.75;
    ctx.strokeStyle = 'rgba(210,170,130,0.55)';
    ctx.beginPath();
    for (const p of hair) {
      const px = x + Math.cos(p.a) * p.r * rx;
      const py = Math.sin(p.a) * p.r * ry;
      const len = p.len * (0.7 + p.r * 0.5);
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(p.a) * len - len * 0.35, py + Math.sin(p.a) * len);
    }
    ctx.stroke();
  }

  function torso() {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.a);

    const sq = 1 - squeeze * 0.55;
    const sy = 1 + squeeze * 0.35;
    ctx.scale(k * sq, k * sy);

    const breath = Math.sin(clock / 320) * 0.8;
    ctx.scale(1 + breath * 0.012, 1 + breath * 0.008);

    ctx.strokeStyle = '#3a241c';
    ctx.lineWidth = 5.5;
    const twitch = Math.sin(clock / 220) * 2.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(18, s * 8);
      ctx.quadraticCurveTo(42, s * 20 + twitch * s, 50 + s * twitch * 0.6, s * 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(50 + s * twitch * 0.6, s * 9, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#2a1812';
      ctx.fill();
    }

    ctx.shadowColor = 'rgba(180,150,255,0.35)';
    ctx.shadowBlur = 18;

    lobe(-40, 41, 32, rearHair, true);
    lobe(6, 26, 21, frontHair, false);

    ctx.shadowBlur = 0;

    for (const s of [-1, 1]) {
      ctx.fillStyle = '#1a0c08';
      ctx.beginPath();
      ctx.ellipse(32, s * 5.5, 8, 4.5, s * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(36, s * 4);
      ctx.lineTo(44, s * 2.5);
      ctx.lineTo(37, s * 7);
      ctx.closePath();
      ctx.fillStyle = '#0d0604';
      ctx.fill();

      for (const [ex, ey, er] of [[24, 3.2, 3.1], [22, 8.5, 2.0], [28, -1.5, 1.6]]) {
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(ex, s * ey, er, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(ex + er * 0.28, s * ey - er * 0.3, er * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.arc(ex - er * 0.2, s * ey + er * 0.15, er * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.isLeg) {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.15, p.size, p.size * 0.3);
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Particles are always drawn (they outlive the body)
    drawParticles();
    if (dead) return;

    const up = Math.sin(Math.PI * hop);

    // While exploding (blast: 1 → 0) the body swells up to 1.45× and fades out
    const exploding = dying && !burstPending;
    const blastScale = exploding ? 1 + (1 - blast) * 0.45 : 1;
    const alpha = exploding ? Math.min(1, blast / 0.3) : 1;

    // Shadow
    ctx.save();
    ctx.translate(8 + up * 16, 12 + up * 24);
    ctx.globalAlpha = 0.9 * alpha;
    for (const l of legs) leg(l, true);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    const c = world(-18 * k, 0);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 58 * k, 26 * k, body.a, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Spider body
    ctx.save();
    ctx.translate(body.x, body.y);
    const scale = blastScale * (1 + up * 0.22);
    ctx.scale(scale, scale);
    ctx.translate(-body.x, -body.y);
    ctx.globalAlpha = alpha;

    for (const l of legs) leg(l, false);
    torso();
    ctx.restore();
  }

  function frame(time) {
    const dt = Math.min(3, (time - last) / 16.67 || 1);
    last = time;
    clock = time;
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  // Note (only when the spider is actually interactive)
  let note = null;
  if (!reduced) {
    note = document.createElement('p');
    note.textContent = 'This spider follows your pointer. Click or tap its body to burst it — it comes back a moment later.';
    note.style.cssText = 'position:fixed;top:calc(14px + env(safe-area-inset-top,0px));left:16px;z-index:3;font:300 13px Inter,system-ui,sans-serif;color:rgba(255,255,255,0.7);pointer-events:none;max-width:90vw';
    document.body.appendChild(note);
  }

  on(window, 'resize', resize);
  resize();

  if (!reduced) {
    const move = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
    };

    on(window, 'pointermove', move);

    on(window, 'pointerdown', (e) => {
      move(e);
      if (isHit(e.clientX, e.clientY)) {
        triggerBlast(e.clientX, e.clientY);
      } else if (!dead && !dying && hop >= 1) {
        hop = 0;
      }
    });

    raf = requestAnimationFrame(frame);
  } else {
    draw();
  }

  // Teardown (call the returned function if you ever need to remove the spider)
  return () => {
    cancelAnimationFrame(raf);
    ac.abort();
    canvas.remove();
    if (note) note.remove();
  };
})();
