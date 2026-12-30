// Realistic hairy spider — follows pointer, hop on click, squeeze+blast when touched on body
(() => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const body = { x: innerWidth / 2, y: innerHeight / 2, a: -Math.PI / 2, vx: 0, vy: 0 };
  const target = { x: body.x, y: body.y };
  let k = 1, walking = false, hop = 1, last = 0, clock = 0;

  // Interaction state
  let squeeze = 0;          // 0..1 squeeze intensity
  let blast = 0;            // 0..1 blast progress
  let stunned = 0;          // time left stunned after blast
  const particles = [];     // blast particles
  const BLOOD = ['#8b1a1a', '#a52a2a', '#c41e3a', '#4a0e0e', '#2d0a0a', '#6b0f0f'];

  const world = (x, y) => ({
    x: body.x + x * Math.cos(body.a) - y * Math.sin(body.a),
    y: body.y + x * Math.sin(body.a) + y * Math.cos(body.a)
  });

  // 8 legs with natural angles & lengths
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
        twitch: Math.random() * Math.PI * 2
      });
    });
  }

  // Fixed random hairs (no flicker)
  const makeHairs = (n, maxLen = 8) => Array.from({ length: n }, () => ({
    a: Math.random() * Math.PI * 2,
    r: Math.sqrt(Math.random()),
    len: 3 + Math.random() * maxLen
  }));
  const rearHair = makeHairs(320, 9);
  const frontHair = makeHairs(140, 7);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = Math.max(0.5, Math.min(1.3, Math.min(innerWidth, innerHeight) / 650));
    body.x = Math.min(Math.max(40, body.x), innerWidth - 40);
    body.y = Math.min(Math.max(40, body.y), innerHeight - 40);
    for (const l of legs) {
      l.foot = world(l.rx * k, l.ry * k);
      l.t = 1;
    }
    if (still) draw();
  }

  function isHit(px, py) {
    // Approximate body as two ellipses
    const dx = px - body.x, dy = py - body.y;
    const cos = Math.cos(-body.a), sin = Math.sin(-body.a);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    // abdomen (rear)
    const arx = 42 * k, ary = 32 * k;
    if ((lx + 38 * k) ** 2 / arx ** 2 + ly ** 2 / ary ** 2 < 1.15) return true;
    // cephalothorax (front)
    const frx = 28 * k, fry = 23 * k;
    if ((lx - 8 * k) ** 2 / frx ** 2 + ly ** 2 / fry ** 2 < 1.2) return true;
    return false;
  }

  function triggerBlast(px, py) {
    if (blast > 0.05 || squeeze > 0.1) return;
    squeeze = 1;
    // spawn particles from body
    for (let i = 0; i < 55; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 9;
      particles.push({
        x: body.x + (Math.random() - 0.5) * 40 * k,
        y: body.y + (Math.random() - 0.5) * 30 * k,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2,
        life: 1,
        size: (1.5 + Math.random() * 4) * k,
        color: BLOOD[Math.floor(Math.random() * BLOOD.length)],
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.3
      });
    }
    // push spider away a bit
    const dx = body.x - px, dy = body.y - py;
    const d = Math.hypot(dx, dy) || 1;
    body.vx += (dx / d) * 8;
    body.vy += (dy / d) * 8;
    hop = 0;
    stunned = 90; // \~1.5s
    walking = false;
  }

  function update(dt) {
    // squeeze decays fast then triggers blast
    if (squeeze > 0) {
      squeeze = Math.max(0, squeeze - 0.08 * dt);
      if (squeeze < 0.35 && blast < 0.01) {
        blast = 1;
      }
    }
    if (blast > 0) {
      blast = Math.max(0, blast - 0.025 * dt);
    }
    if (stunned > 0) stunned = Math.max(0, stunned - dt);

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.18 * dt; // gravity
      p.vx *= 0.98;
      p.life -= 0.018 * dt;
      p.rot += p.spin * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // velocity damping after blast
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.vx *= 0.92;
    body.vy *= 0.92;
    if (Math.abs(body.vx) < 0.05) body.vx = 0;
    if (Math.abs(body.vy) < 0.05) body.vy = 0;

    // keep inside screen
    body.x = Math.min(Math.max(30, body.x), innerWidth - 30);
    body.y = Math.min(Math.max(30, body.y), innerHeight - 30);

    if (stunned > 0 || blast > 0.2) {
      // flail legs while stunned
      for (const l of legs) {
        l.twitch += 0.4 * dt;
        if (l.t >= 1 && Math.random() < 0.08 * dt) {
          l.from = { ...l.foot };
          l.t = 0;
        }
      }
    } else {
      const dx = target.x - body.x, dy = target.y - body.y, dist = Math.hypot(dx, dy);
      if (dist > 65 * k) walking = true;
      if (dist < 28 * k) walking = false;

      let speed = 0;
      if (walking) {
        const want = Math.atan2(dy, dx) - body.a;
        const turn = Math.atan2(Math.sin(want), Math.cos(want));
        body.a += Math.max(-0.065 * dt, Math.min(0.065 * dt, turn));
        speed = Math.min(3.4, dist * 0.028) * Math.max(0, Math.cos(turn));
        body.x += Math.cos(body.a) * speed * dt;
        body.y += Math.sin(body.a) * speed * dt;
      }

      // subtle idle breathing / leg twitch
      for (const l of legs) l.twitch += 0.03 * dt;

      hop = Math.min(1, hop + 0.05 * dt);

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
          const ease = l.t * l.t * (3 - 2 * l.t); // smoothstep
          l.foot = {
            x: l.from.x + (goal.x - l.from.x) * ease,
            y: l.from.y + (goal.y - l.from.y) * ease
          };
        }
      }
    }
  }

  // tapered leg segment with joint highlight + side hairs
  function segment(p, q, width, shadow) {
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

    // main dark limb
    ctx.lineWidth = width * k;
    ctx.strokeStyle = '#3a241c';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();

    // lighter mid tone for volume
    ctx.lineWidth = width * k * 0.55;
    ctx.strokeStyle = '#6b4535';
    ctx.beginPath();
    ctx.moveTo(p.x - uy * width * k * 0.15, p.y + ux * width * k * 0.15);
    ctx.lineTo(q.x - uy * width * k * 0.15, q.y + ux * width * k * 0.15);
    ctx.stroke();

    // fine side hairs
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(200,160,125,0.55)';
    ctx.beginPath();
    for (let m = 4; m < d - 4; m += 5.5 * k) {
      for (const side of [-1, 1]) {
        const hx = p.x + ux * m - uy * side * width * k * 0.38;
        const hy = p.y + uy * m + ux * side * width * k * 0.38;
        ctx.moveTo(hx, hy);
        ctx.lineTo(
          hx - uy * side * (4 + Math.random() * 3) * k + ux * 2 * k,
          hy + ux * side * (4 + Math.random() * 3) * k + uy * 2 * k
        );
      }
    }
    ctx.stroke();

    // pale joint band near end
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
    const flail = (stunned > 0 || blast > 0.15)
      ? Math.sin(l.twitch * 3 + l.i) * 12 * k
      : 0;
    const foot = {
      x: l.foot.x + flail * 0.3,
      y: l.foot.y - (shadow ? 0 : lift) + flail * 0.2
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

    segment(hip, knee, 10.5, shadow);
    segment(knee, ankle, 7.5, shadow);
    segment(ankle, foot, 4.2, shadow);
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

    // subtle highlight rim
    ctx.strokeStyle = 'rgba(180,140,110,0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, 0, rx * 0.92, ry * 0.92, 0, -0.8, 0.8);
    ctx.stroke();

    // dense hairs
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = 'rgba(210,170,130,0.55)';
    ctx.beginPath();
    for (const p of hair) {
      const px = x + Math.cos(p.a) * p.r * rx;
      const py = Math.sin(p.a) * p.r * ry;
      const len = p.len * (0.7 + p.r * 0.5);
      ctx.moveTo(px, py);
      ctx.lineTo(
        px + Math.cos(p.a) * len - len * 0.35,
        py + Math.sin(p.a) * len
      );
    }
    ctx.stroke();
  }

  function torso() {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.a);

    // squeeze scale
    const sq = 1 - squeeze * 0.45;
    const sy = 1 + squeeze * 0.25; // squash vertically a bit
    ctx.scale(k * sq, k * sy);

    // slight breathing
    const breath = Math.sin(clock / 320) * 0.8;
    ctx.scale(1 + breath * 0.012, 1 + breath * 0.008);

    // pedipalps / feelers
    ctx.strokeStyle = '#3a241c';
    ctx.lineWidth = 5.5;
    const twitch = Math.sin(clock / 220) * 2.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(18, s * 8);
      ctx.quadraticCurveTo(42, s * 20 + twitch * s, 50 + s * twitch * 0.6, s * 9);
      ctx.stroke();
      // tip
      ctx.beginPath();
      ctx.arc(50 + s * twitch * 0.6, s * 9, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#2a1812';
      ctx.fill();
    }

    // soft purple glow under body
    ctx.shadowColor = 'rgba(180,150,255,0.35)';
    ctx.shadowBlur = 18;

    // abdomen (rear) — larger, darker
    lobe(-40, 41, 32, rearHair, true);
    // cephalothorax (front)
    lobe(6, 26, 21, frontHair, false);

    ctx.shadowBlur = 0;

    // fangs + eyes
    for (const s of [-1, 1]) {
      // fang base
      ctx.fillStyle = '#1a0c08';
      ctx.beginPath();
      ctx.ellipse(32, s * 5.5, 8, 4.5, s * 0.25, 0, Math.PI * 2);
      ctx.fill();

      // fang tip (pointy)
      ctx.beginPath();
      ctx.moveTo(36, s * 4);
      ctx.lineTo(44, s * 2.5);
      ctx.lineTo(37, s * 7);
      ctx.closePath();
      ctx.fillStyle = '#0d0604';
      ctx.fill();

      // main eyes (larger)
      for (const [ex, ey, er] of [[24, 3.2, 3.1], [22, 8.5, 2.0], [28, -1.5, 1.6]]) {
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(ex, s * ey, er, 0, Math.PI * 2);
        ctx.fill();
        // wet highlight
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(ex + er * 0.28, s * ey - er * 0.3, er * 0.32, 0, Math.PI * 2);
        ctx.fill();
        // secondary tiny glint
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
      // irregular blob
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const up = Math.sin(Math.PI * hop);
    const blastScale = 1 + blast * 0.15;

    // ground shadow
    ctx.save();
    ctx.translate(8 + up * 16, 12 + up * 24);
    ctx.globalAlpha = 0.9 - blast * 0.5;
    for (const l of legs) leg(l, true);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    const c = world(-18 * k, 0);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 58 * k, 26 * k, body.a, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // main spider (with hop + blast scale)
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.scale(blastScale * (1 + up * 0.22), blastScale * (1 + up * 0.22));
    ctx.translate(-body.x, -body.y);

    // slight fade when blasting
    if (blast > 0.4) ctx.globalAlpha = 1 - (blast - 0.4) * 0.7;

    for (const l of legs) leg(l, false);
    torso();
    ctx.restore();

    // blood / gore particles on top
    drawParticles();
  }

  function frame(time) {
    const dt = Math.min(3, (time - last) / 16.67 || 1);
    last = time;
    clock = time;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // UI note
  const note = document.createElement('p');
  note.innerHTML = 'Spider follows you · Click body to <b>squeeze &amp; blast</b>';
  note.style.cssText = 'position:fixed;top:calc(14px + env(safe-area-inset-top,0px));left:16px;z-index:3;font:300 13px Inter,system-ui,sans-serif;color:rgba(255,255,255,0.7);pointer-events:none;max-width:90vw';
  document.body.appendChild(note);

  addEventListener('resize', resize);
  resize();

  if (!still) {
    const move = (e) => {
      target.x = e.clientX;
      target.y = e.clientY;
    };

    addEventListener('pointermove', move);

    addEventListener('pointerdown', (e) => {
      move(e);
      if (isHit(e.clientX, e.clientY)) {
        triggerBlast(e.clientX, e.clientY);
      } else if (hop >= 1) {
        hop = 0; // normal hop when clicking empty space
      }
    });

    document.body.style.touchAction = 'none';
    requestAnimationFrame(frame);
  } else {
    // reduced motion — just draw once
    draw();
  }
})();
