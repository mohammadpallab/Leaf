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

  // Screen-space light direction (up-left), normalised
  const LIGHT = (() => {
    const x = -0.45, y = -0.65, l = Math.hypot(x, y);
    return { x: x / l, y: y / l };
  })();
  const lightLocal = { x: 0, y: 0 };

  const body = { x: innerWidth / 2, y: innerHeight / 2, a: -Math.PI / 2 };
  const target = { x: body.x, y: body.y };

  let k = 1, walking = false, hop = 1, last = 0, clock = 0, raf = 0;

  // Interaction state
  let squeeze = 0;          // 1 → 0: body compressing right before the burst
  let blast = 0;            // 1 → 0: body swelling and fading out
  let dying = false;        // death animation playing — body is still drawn
  let dead = false;         // body gone, waiting to respawn
  let burstPending = false; // particles have not been spawned yet
  let respawnTimer = 0;     // frames left before the spider is recreated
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

  // Fur: three layers (dark undercoat, mid brown, light tips), pre-baked once
  const makeFur = (n, maxLen) => Array.from({ length: n }, () => ({
    a: Math.random() * Math.PI * 2,
    r: 0.15 + Math.sqrt(Math.random()) * 0.87,
    len: 3 + Math.random() * maxLen,
    curl: (Math.random() - 0.5) * 0.7,
    layer: Math.random() < 0.45 ? 0 : Math.random() < 0.65 ? 1 : 2
  }));
  const rearHair = makeFur(260, 9);
  const frontHair = makeFur(120, 7);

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

  /* ------------------------------------------------------------------ *
   *  Drawing — a tapered, lit tube with a joint seam, bristles and rim
   * ------------------------------------------------------------------ */
  function tube(p, q, width, shadow, jit, bristles = true) {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const nx = -uy, ny = ux;
    const w = width * k;

    if (shadow) {
      ctx.lineWidth = w * 1.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      return;
    }

    // Which side of the tube faces the screen-space light
    const lit = (LIGHT.x * nx + LIGHT.y * ny) >= 0 ? 1 : -1;
    const hx = p.x + nx * lit * w * 0.55, hy = p.y + ny * lit * w * 0.55;
    const gx = p.x - nx * lit * w * 0.55, gy = p.y - ny * lit * w * 0.55;
    const g = ctx.createLinearGradient(hx, hy, gx, gy);
    g.addColorStop(0, '#8f5f42');
    g.addColorStop(0.32, '#57362a');
    g.addColorStop(1, '#170d09');

    ctx.lineWidth = w;
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();

    // Dark joint seams at both ends
    ctx.lineWidth = w * 0.92;
    ctx.strokeStyle = 'rgba(8,5,3,0.45)';
    ctx.beginPath();
    ctx.moveTo(p.x + ux * 1.5 * k, p.y + uy * 1.5 * k);
    ctx.lineTo(p.x + ux * 4.5 * k, p.y + uy * 4.5 * k);
    ctx.moveTo(q.x - ux * 1.5 * k, q.y - uy * 1.5 * k);
    ctx.lineTo(q.x - ux * 4.5 * k, q.y - uy * 4.5 * k);
    ctx.stroke();

    // Bristles, all angled slightly toward the foot
    if (bristles) {
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = 'rgba(214,178,138,0.5)';
      ctx.beginPath();
      let n = 0;
      for (let m = 3 * k; m < d - 3 * k; m += 6 * k) {
        for (const side of [-1, 1]) {
          const j = jit[n++ % jit.length];
          const bx = p.x + ux * m + nx * side * w * 0.42;
          const by = p.y + uy * m + ny * side * w * 0.42;
          const out = (2.5 + j * 3) * k;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + nx * side * out + ux * out * 1.1, by + ny * side * out + uy * out * 1.1);
        }
      }
      ctx.stroke();
    }

    // Rim light along the lit edge
    ctx.lineWidth = Math.max(0.6, w * 0.16);
    ctx.strokeStyle = 'rgba(228,192,152,0.32)';
    ctx.beginPath();
    ctx.moveTo(p.x + nx * lit * w * 0.33 + ux * 2 * k, p.y + ny * lit * w * 0.33 + uy * 2 * k);
    ctx.lineTo(q.x + nx * lit * w * 0.33 - ux * 2 * k, q.y + ny * lit * w * 0.33 - uy * 2 * k);
    ctx.stroke();
  }

  function leg(l, shadow) {
    const sq = 1 - squeeze * 0.5, sy = 1 + squeeze * 0.3;
    const breathe = Math.sin(clock / 400 + l.twitch) * 1.5 * k;
    const hip = world(
      (20 - l.i * 8.5) * k * sq,
      l.s * (12 + breathe * 0.3) * k * sy
    );
    const lift = l.t < 1 ? Math.sin(Math.PI * l.t) * 9 * k : 0;
    const foot = { x: l.foot.x, y: l.foot.y - (shadow ? 0 : lift) };

    let dx = foot.x - hip.x, dy = foot.y - hip.y, d = Math.hypot(dx, dy) || 1;
    const ankle = { x: foot.x - dx / d * 24 * k, y: foot.y - dy / d * 24 * k };
    dx = ankle.x - hip.x; dy = ankle.y - hip.y; d = Math.hypot(dx, dy) || 1;
    const L = Math.max(52 * k, d / 2);
    const h = Math.sqrt(Math.max(0, L * L - d * d / 4)) * 0.78 * (l.i < 2 ? l.s : -l.s);
    const knee = {
      x: hip.x + dx / 2 - dy / d * h,
      y: hip.y + dy / 2 + dx / d * h
    };

    tube(hip, knee, 10.5, shadow, l.jit, true);
    tube(knee, ankle, 7.4, shadow, l.jit, true);
    tube(ankle, foot, 4.2, shadow, l.jit, false);

    if (!shadow) {
      // knee knuckle
      ctx.fillStyle = '#40281e';
      ctx.beginPath();
      ctx.arc(knee.x, knee.y, 3.4 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220,185,145,0.35)';
      ctx.beginPath();
      ctx.arc(knee.x - 1.1 * k, knee.y - 1.1 * k, 1.3 * k, 0, Math.PI * 2);
      ctx.fill();

      // claw tip
      ctx.strokeStyle = '#1b100b';
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(foot.x + (foot.x - ankle.x) * 0.22, foot.y + (foot.y - ankle.y) * 0.22);
      ctx.stroke();
    }
  }

  /* ------------------------------------------------------------------ *
   *  Body: shielded abdomen + prosoma, both furred and lit from up-left
   * ------------------------------------------------------------------ */
  function lobe(cx, cy, rx, ry, hair, sweep, dark) {
    const lx = lightLocal.x, ly = lightLocal.y;
    const g = ctx.createRadialGradient(
      cx + lx * rx * 0.5, cy + ly * ry * 0.5, Math.max(1, rx * 0.06),
      cx, cy, rx * 1.12
    );
    if (dark) {
      g.addColorStop(0, '#6d4833');
      g.addColorStop(0.42, '#3c2620');
      g.addColorStop(1, '#110b08');
    } else {
      g.addColorStop(0, '#82543e');
      g.addColorStop(0.48, '#472b21');
      g.addColorStop(1, '#140d09');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft rim to give the fur some volume
    ctx.strokeStyle = 'rgba(150,112,84,0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Fur layers: dark undercoat, mid brown, light tips
    const layers = [
      { w: 1.5, col: 'rgba(18,11,7,0.9)', lm: 1.3 },
      { w: 1.05, col: 'rgba(106,74,54,0.75)', lm: 0.95 },
      { w: 0.7, col: 'rgba(224,188,148,0.55)', lm: 0.62 }
    ];
    for (let li = 0; li < 3; li++) {
      const L = layers[li];
      ctx.lineWidth = L.w;
      ctx.strokeStyle = L.col;
      ctx.beginPath();
      for (const h of hair) {
        if (h.layer !== li) continue;
        const px = cx + Math.cos(h.a) * h.r * rx;
        const py = cy + Math.sin(h.a) * h.r * ry;
        // Sweep every hair backward, then apply its baked curl
        let dirX = Math.cos(h.a) * (1 - sweep) - sweep;
        let dirY = Math.sin(h.a) * (1 - sweep);
        const dl = Math.hypot(dirX, dirY) || 1;
        dirX /= dl; dirY /= dl;
        const cc = Math.cos(h.curl), cs = Math.sin(h.curl);
        const rdx = dirX * cc - dirY * cs;
        const rdy = dirX * cs + dirY * cc;
        const len = h.len * L.lm * (0.55 + h.r * 0.6);
        ctx.moveTo(px, py);
        ctx.lineTo(px + rdx * len, py + rdy * len);
      }
      ctx.stroke();
    }
  }

  function drawFace() {
    // Chelicerae (jaw plates) with fangs
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(30, s * 6.5);
      ctx.rotate(s * 0.32);
      const g = ctx.createLinearGradient(-9, 0, 11, 0);
      g.addColorStop(0, '#3b2219');
      g.addColorStop(1, '#150c08');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(2, 0, 9.5, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#241410';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.quadraticCurveTo(13.5, s * 1.2, 11, s * 4.2);
      ctx.stroke();
      ctx.restore();
    }

    // Pedipalps — short, forward-pointing feeler legs
    for (const s of [-1, 1]) {
      const a = { x: 19, y: s * 10 };
      const b = { x: 32, y: s * 15 };
      const c = { x: 42, y: s * 11 };
      ctx.strokeStyle = '#3a241c';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(210,175,135,0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - s); ctx.lineTo(b.x, b.y - s); ctx.lineTo(c.x, c.y - s);
      ctx.stroke();
      ctx.fillStyle = '#2d1a13';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyes: 2 big forward-facing, 2 medium at the sides, 4 smaller behind
    const eyes = [
      [27, 3.0, 3.1], [23, 8.2, 1.9], [17, 3.6, 1.7], [15, 8.6, 2.1]
    ];
    for (const s of [-1, 1]) {
      for (const [ex, ey, er] of eyes) {
        ctx.fillStyle = '#050302';
        ctx.beginPath();
        ctx.arc(ex, s * ey, er, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(ex + er * 0.3, s * ey - er * 0.32, er * 0.34, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(150,180,255,0.35)';
        ctx.beginPath();
        ctx.arc(ex - er * 0.25, s * ey + er * 0.2, er * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function torso() {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.a);

    // Light direction expressed in the spider's local frame
    const c = Math.cos(-body.a), s = Math.sin(-body.a);
    lightLocal.x = LIGHT.x * c - LIGHT.y * s;
    lightLocal.y = LIGHT.x * s + LIGHT.y * c;

    const sq = 1 - squeeze * 0.5;
    const sy = 1 + squeeze * 0.3;
    ctx.scale(k * sq, k * sy);

    const breath = Math.sin(clock / 380) * 0.9;
    ctx.scale(1 + breath * 0.01, 1 + breath * 0.007);

    // Abdomen (rear), then dorsal blotches, then prosoma on top
    lobe(-44, 0, 40, 33, rearHair, 0.3, true);

    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = '#120b07';
    for (const [dx, dy, rx, ry] of [
      [-10, -14, 6, 4], [-10, 14, 6, 4],
      [-24, -11, 5, 3.5], [-24, 11, 5, 3.5],
      [-38, 0, 6, 4], [-18, 0, 9, 5]
    ]) {
      ctx.beginPath();
      ctx.ellipse(-44 + dx, dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Narrow waist joining the two body segments
    ctx.fillStyle = '#1a0f0a';
    ctx.beginPath();
    ctx.ellipse(-13, 0, 7, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Prosoma (cephalothorax)
    lobe(7, 0, 25, 21, frontHair, 0.12, false);

    drawFace();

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
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    const c = world(-18 * k, 0);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 60 * k, 27 * k, body.a, 0, Math.PI * 2);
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
    note.textContent = 'This spider follows your pointer. Tap its body to burst it.  It comes back a moment later.';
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
