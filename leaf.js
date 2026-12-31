
// ============================================================
// REALISTIC GOLDEN BROWN HAIRY SPIDER
// Mouse Follow | Walking | Jump | Touch | Burst | Respawn
// ============================================================

(() => {
  'use strict';

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 1;
  `;

  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  const ac = new AbortController();

  const on = (target, type, fn, options = {}) => {
    target.addEventListener(type, fn, {
      ...options,
      signal: ac.signal
    });
  };

  // ----------------------------------------------------------
  // SETTINGS
  // ----------------------------------------------------------

  const SETTINGS = {
    followSpeed: 3.2,
    turnSpeed: 0.065,
    walkDistance: 65,
    stopDistance: 28,
    legLength: 1,
    furAmount: 420,
    respawnDelay: 40
  };

  const LIGHT = {
    x: -0.45,
    y: -0.65
  };

  const BLOOD = [
    '#6b1515',
    '#8b1a1a',
    '#a12a2a',
    '#4a0e0e',
    '#2d0808'
  ];

  let width = innerWidth;
  let height = innerHeight;
  let dpr = 1;
  let scale = 1;

  let clock = 0;
  let last = 0;
  let raf = 0;

  let walking = false;
  let jumping = 1;
  let squeeze = 0;
  let blast = 0;

  let dying = false;
  let dead = false;
  let burstPending = false;
  let respawnTimer = 0;

  const body = {
    x: width / 2,
    y: height / 2,
    angle: -Math.PI / 2
  };

  const target = {
    x: body.x,
    y: body.y
  };

  const particles = [];

  // ----------------------------------------------------------
  // CANVAS
  // ----------------------------------------------------------

  function resize() {
    width = innerWidth;
    height = innerHeight;

    dpr = Math.min(devicePixelRatio || 1, 2);

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    scale = Math.max(
      0.5,
      Math.min(1.3, Math.min(width, height) / 650)
    );

    body.x = Math.max(40, Math.min(width - 40, body.x));
    body.y = Math.max(40, Math.min(height - 40, body.y));

    if (reduced) draw();
  }

  // ----------------------------------------------------------
  // FUR GENERATOR
  // ----------------------------------------------------------

  function makeFur(count, maxLength) {
    return Array.from({ length: count }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: 0.15 + Math.sqrt(Math.random()) * 0.87,
      length: 3 + Math.random() * maxLength,
      curve: (Math.random() - 0.5) * 0.7,
      layer: Math.floor(Math.random() * 3)
    }));
  }

  const abdomenFur = makeFur(300, 10);
  const thoraxFur = makeFur(150, 8);

  // ----------------------------------------------------------
  // LEGS
  // ----------------------------------------------------------

  const legs = [];

  const legAngles = [28, 62, 108, 145];
  const legLengths = [118, 105, 102, 128];

  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const angle = side * legAngles[i] * Math.PI / 180;

      legs.push({
        side,
        index: i,

        rx: Math.cos(angle) * legLengths[i],
        ry: Math.sin(angle) * legLengths[i],

        group: (i + (side > 0 ? 0 : 1)) % 2,

        foot: null,
        from: null,
        progress: 1,

        twitch: Math.random() * Math.PI * 2,

        jit: Array.from(
          { length: 60 },
          () => Math.random()
        )
      });
    }
  }

  function world(x, y) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);

    return {
      x: body.x + x * c - y * s,
      y: body.y + x * s + y * c
    };
  }

  function resetSpider(x, y) {
    body.x = x ?? width / 2;
    body.y = y ?? height / 2;

    body.angle = -Math.PI / 2 +
      (Math.random() - 0.5) * 0.6;

    walking = false;
    jumping = 1;
    squeeze = 0;
    blast = 0;

    dying = false;
    dead = false;
    burstPending = false;
    respawnTimer = 0;

    for (const leg of legs) {
      leg.foot = world(
        leg.rx * scale,
        leg.ry * scale
      );

      leg.progress = 1;
      leg.from = null;
    }
  }

  // ----------------------------------------------------------
  // HIT DETECTION
  // ----------------------------------------------------------

  function isHit(px, py) {
    if (dead || dying) return false;

    const dx = px - body.x;
    const dy = py - body.y;

    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);

    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;

    const abdomen =
      (lx + 38 * scale) ** 2 / (42 * scale) ** 2 +
      ly ** 2 / (32 * scale) ** 2;

    const thorax =
      (lx - 8 * scale) ** 2 / (28 * scale) ** 2 +
      ly ** 2 / (23 * scale) ** 2;

    return abdomen < 1.15 || thorax < 1.2;
  }

  // ----------------------------------------------------------
  // PARTICLES
  // ----------------------------------------------------------

  function spawnBurst(x, y) {
    for (let i = 0; i < 70; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 11;

      particles.push({
        x: x + (Math.random() - 0.5) * 24 * scale,
        y: y + (Math.random() - 0.5) * 18 * scale,

        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,

        life: 1,
        size: (2 + Math.random() * 5) * scale,

        color: BLOOD[
          Math.floor(Math.random() * BLOOD.length)
        ],

        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.4
      });
    }

    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 7;

      particles.push({
        x: body.x,
        y: body.y,

        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,

        life: 1.2,
        size: (3 + Math.random() * 6) * scale,

        color: '#80502d',

        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.5,
        isLeg: true
      });
    }
  }

  function triggerBlast(x, y) {
    if (dead || dying) return;

    squeeze = 1;
    burstPending = true;

    jumping = 0;
    dying = true;

    spawnPosition = { x, y };
  }

  let spawnPosition = { x: 0, y: 0 };

  // ----------------------------------------------------------
  // UPDATE
  // ----------------------------------------------------------

  function update(dt) {
    if (dying && burstPending) {
      squeeze = Math.max(0, squeeze - 0.16 * dt);

      if (squeeze === 0) {
        burstPending = false;
        blast = 1;

        spawnBurst(
          spawnPosition.x,
          spawnPosition.y
        );
      }
    } else if (blast > 0) {
      blast = Math.max(0, blast - 0.055 * dt);

      if (blast === 0) {
        dying = false;
        dead = true;
        respawnTimer = SETTINGS.respawnDelay;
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
      p.rotation += p.spin * dt;

      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    // Respawn
    if (dead) {
      respawnTimer -= dt;

      if (respawnTimer <= 0) {
        const padding = 80;

        resetSpider(
          padding + Math.random() *
            Math.max(20, width - padding * 2),

          padding + Math.random() *
            Math.max(20, height - padding * 2)
        );
      }

      return;
    }

    // Movement
    const dx = target.x - body.x;
    const dy = target.y - body.y;

    const distance = Math.hypot(dx, dy);

    let speed = 0;

    if (!dying) {
      if (distance > SETTINGS.walkDistance * scale) {
        walking = true;
      }

      if (distance < SETTINGS.stopDistance * scale) {
        walking = false;
      }

      if (walking) {
        const desired = Math.atan2(dy, dx) - body.angle;

        const turn = Math.atan2(
          Math.sin(desired),
          Math.cos(desired)
        );

        body.angle += Math.max(
          -SETTINGS.turnSpeed * dt,
          Math.min(SETTINGS.turnSpeed * dt, turn)
        );

        speed = Math.min(
          SETTINGS.followSpeed,
          distance * 0.028
        ) * Math.max(0, Math.cos(turn));

        body.x += Math.cos(body.angle) * speed * dt;
        body.y += Math.sin(body.angle) * speed * dt;
      }
    }

    // Leg movement
    for (const leg of legs) {
      leg.twitch += 0.03 * dt;
    }

    if (!dying) {
      jumping = Math.min(1, jumping + 0.05 * dt);
    }

    for (const leg of legs) {
      const goal = world(
        leg.rx * scale + speed * 10,
        leg.ry * scale
      );

      const offset = Math.hypot(
        goal.x - leg.foot.x,
        goal.y - leg.foot.y
      );

      const free = !legs.some(
        other =>
          other.group !== leg.group &&
          other.progress < 1
      );

      if (
        leg.progress >= 1 &&
        (
          (offset > 22 * scale && free) ||
          offset > 50 * scale
        )
      ) {
        leg.from = { ...leg.foot };
        leg.progress = 0;
      }

      if (leg.progress < 1) {
        leg.progress = Math.min(
          1,
          leg.progress + 0.16 * dt
        );

        const t = leg.progress;
        const ease = t * t * (3 - 2 * t);

        leg.foot = {
          x: leg.from.x +
            (goal.x - leg.from.x) * ease,

          y: leg.from.y +
            (goal.y - leg.from.y) * ease
        };
      }
    }

    body.x = Math.max(30, Math.min(width - 30, body.x));
    body.y = Math.max(30, Math.min(height - 30, body.y));
  }

  // ----------------------------------------------------------
  // LEG DRAWING
  // ----------------------------------------------------------

  function tube(p, q, thickness, jit, bristles = true) {
    const dx = q.x - p.x;
    const dy = q.y - p.y;

    const length = Math.hypot(dx, dy) || 1;

    const ux = dx / length;
    const uy = dy / length;

    const nx = -uy;
    const ny = ux;

    const w = thickness * scale;

    const lit =
      LIGHT.x * nx + LIGHT.y * ny >= 0 ? 1 : -1;

    const gradient = ctx.createLinearGradient(
      p.x + nx * lit * w * 0.55,
      p.y + ny * lit * w * 0.55,

      p.x - nx * lit * w * 0.55,
      p.y - ny * lit * w * 0.55
    );

    gradient.addColorStop(0, '#e1bd8c');
    gradient.addColorStop(0.2, '#c18b52');
    gradient.addColorStop(0.48, '#956036');
    gradient.addColorStop(0.75, '#63402a');
    gradient.addColorStop(1, '#302019');

    ctx.lineCap = 'round';
    ctx.lineWidth = w;
    ctx.strokeStyle = gradient;

    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();

    // Joint details
    ctx.lineWidth = w * 0.75;
    ctx.strokeStyle = 'rgba(53,30,17,0.55)';

    ctx.beginPath();
    ctx.moveTo(p.x + ux * 3 * scale, p.y + uy * 3 * scale);
    ctx.lineTo(q.x - ux * 3 * scale, q.y - uy * 3 * scale);
    ctx.stroke();

    // Hair on legs
    if (bristles) {
      ctx.lineWidth = 0.8 * scale;
      ctx.strokeStyle = 'rgba(235,202,157,0.65)';

      ctx.beginPath();

      let n = 0;

      for (
        let m = 4 * scale;
        m < length - 4 * scale;
        m += 5 * scale
      ) {
        for (const side of [-1, 1]) {
          const j = jit[n++ % jit.length];
          const out = (3 + j * 4) * scale;

          const bx = p.x + ux * m + nx * side * w * 0.42;
          const by = p.y + uy * m + ny * side * w * 0.42;

          ctx.moveTo(bx, by);

          ctx.lineTo(
            bx + nx * side * out + ux * out,
            by + ny * side * out + uy * out
          );
        }
      }

      ctx.stroke();
    }

    // Highlight
    ctx.lineWidth = Math.max(0.6, w * 0.12);
    ctx.strokeStyle = 'rgba(255,221,178,0.3)';

    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }

  function drawLeg(leg, shadow = false) {
    const breathing =
      Math.sin(clock / 400 + leg.twitch) * 1.5 * scale;

    const hip = world(
      (20 - leg.index * 8.5) * scale,
      leg.side * (12 + breathing * 0.3) * scale
    );

    const lift = leg.progress < 1
      ? Math.sin(Math.PI * leg.progress) * 9 * scale
      : 0;

    const foot = {
      x: leg.foot.x,
      y: leg.foot.y - (shadow ? 0 : lift)
    };

    let dx = foot.x - hip.x;
    let dy = foot.y - hip.y;

    let distance = Math.hypot(dx, dy) || 1;

    const ankle = {
      x: foot.x - dx / distance * 24 * scale,
      y: foot.y - dy / distance * 24 * scale
    };

    dx = ankle.x - hip.x;
    dy = ankle.y - hip.y;

    distance = Math.hypot(dx, dy) || 1;

    const L = Math.max(52 * scale, distance / 2);

    const h =
      Math.sqrt(Math.max(0, L * L - distance * distance / 4)) *
      0.78 *
      (leg.index < 2 ? leg.side : -leg.side);

    const knee = {
      x: hip.x + dx / 2 - dy / distance * h,
      y: hip.y + dy / 2 + dx / distance * h
    };

    if (shadow) {
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 9 * scale;

      ctx.beginPath();
      ctx.moveTo(hip.x + 8, hip.y + 10);
      ctx.lineTo(knee.x + 8, knee.y + 10);
      ctx.lineTo(ankle.x + 8, ankle.y + 10);
      ctx.lineTo(foot.x + 8, foot.y + 10);
      ctx.stroke();

      return;
    }

    tube(hip, knee, 10.5, leg.jit);
    tube(knee, ankle, 7.4, leg.jit);
    tube(ankle, foot, 4.2, leg.jit, false);

    // Knee
    const joint = ctx.createRadialGradient(
      knee.x - 2 * scale,
      knee.y - 2 * scale,
      1,
      knee.x,
      knee.y,
      5 * scale
    );

    joint.addColorStop(0, '#d6a46b');
    joint.addColorStop(0.6, '#80502d');
    joint.addColorStop(1, '#382218');

    ctx.fillStyle = joint;
    ctx.beginPath();
    ctx.arc(knee.x, knee.y, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Foot claw
    ctx.strokeStyle = '#4a2b1b';
    ctx.lineWidth = 1.6 * scale;

    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);

    ctx.lineTo(
      foot.x + (foot.x - ankle.x) * 0.22,
      foot.y + (foot.y - ankle.y) * 0.22
    );

    ctx.stroke();
  }

  // ----------------------------------------------------------
  // BODY / ABDOMEN
  // ----------------------------------------------------------

  function drawLobe(cx, cy, rx, ry, fur, sweep, isAbdomen) {
    const gradient = ctx.createRadialGradient(
      cx - rx * 0.3,
      cy - ry * 0.4,
      rx * 0.05,
      cx,
      cy,
      rx * 1.2
    );

    if (isAbdomen) {
      gradient.addColorStop(0, '#e2b47a');
      gradient.addColorStop(0.2, '#c8955c');
      gradient.addColorStop(0.45, '#a16d40');
      gradient.addColorStop(0.72, '#79502f');
      gradient.addColorStop(1, '#382319');
    } else {
      gradient.addColorStop(0, '#e3bd8d');
      gradient.addColorStop(0.3, '#c39362');
      gradient.addColorStop(0.65, '#92603b');
      gradient.addColorStop(1, '#4d2e1c');
    }

    ctx.fillStyle = gradient;

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface texture
    ctx.save();

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    const layers = [
      {
        width: 1.5,
        color: 'rgba(65,38,20,0.7)',
        length: 1.3
      },
      {
        width: 1.05,
        color: 'rgba(150,100,55,0.8)',
        length: 1
      },
      {
        width: 0.7,
        color: 'rgba(247,211,165,0.65)',
        length: 0.7
      }
    ];

    for (let li = 0; li < 3; li++) {
      const layer = layers[li];

      ctx.lineWidth = layer.width * scale;
      ctx.strokeStyle = layer.color;

      ctx.beginPath();

      for (const h of fur) {
        if (h.layer !== li) continue;

        const px = cx + Math.cos(h.angle) * h.radius * rx;
        const py = cy + Math.sin(h.angle) * h.radius * ry;

        let dirX = Math.cos(h.angle) * (1 - sweep) - sweep;
        let dirY = Math.sin(h.angle) * (1 - sweep);

        const len = Math.hypot(dirX, dirY) || 1;

        dirX /= len;
        dirY /= len;

        const cc = Math.cos(h.curve);
        const cs = Math.sin(h.curve);

        const rx2 = dirX * cc - dirY * cs;
        const ry2 = dirX * cs + dirY * cc;

        const hairLength =
          h.length * layer.length * scale *
          (0.55 + h.radius * 0.6);

        ctx.moveTo(px, py);

        ctx.lineTo(
          px + rx2 * hairLength,
          py + ry2 * hairLength
        );
      }

      ctx.stroke();
    }

    ctx.restore();

    // Soft outer edge
    ctx.strokeStyle = 'rgba(255,219,175,0.28)';
    ctx.lineWidth = 1.2 * scale;

    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.96, ry * 0.96, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ----------------------------------------------------------
  // ABDOMEN SPOTS
  // ----------------------------------------------------------

  function drawSpots() {
    const spots = [
      [-20, -22, 10, 7],
      [-20, 22, 10, 7],
      [-38, -15, 9, 6],
      [-38, 15, 9, 6],
      [-55, -25, 11, 7],
      [-55, 25, 11, 7],
      [-70, -12, 8, 6],
      [-70, 12, 8, 6],
      [-44, 0, 13, 9],
      [-26, 0, 7, 5]
    ];

    ctx.save();

    ctx.beginPath();
    ctx.ellipse(-48, 0, 51, 39, 0, 0, Math.PI * 2);
    ctx.clip();

    for (const [x, y, rx, ry] of spots) {
      const gradient = ctx.createRadialGradient(
        x, y, 1,
        x, y, rx
      );

      gradient.addColorStop(0, 'rgba(48,29,19,0.8)');
      gradient.addColorStop(0.7, 'rgba(65,39,24,0.65)');
      gradient.addColorStop(1, 'rgba(65,39,24,0)');

      ctx.fillStyle = gradient;

      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ----------------------------------------------------------
  // FACE
  // ----------------------------------------------------------

  function drawFace() {
    // Pedipalps
    for (const side of [-1, 1]) {
      ctx.save();

      ctx.translate(30, side * 6.5);
      ctx.rotate(side * 0.32);

      const gradient = ctx.createLinearGradient(-9, 0, 11, 0);

      gradient.addColorStop(0, '#c18b52');
      gradient.addColorStop(1, '#55301c');

      ctx.fillStyle = gradient;

      ctx.beginPath();
      ctx.ellipse(2, 0, 9.5, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Chelicerae
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#704329';
      ctx.lineWidth = 5 * scale;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(19, side * 10);
      ctx.lineTo(32, side * 15);
      ctx.lineTo(42, side * 11);
      ctx.stroke();
    }

    // Eight eyes
    const eyes = [
      [27, 3, 3.1],
      [23, 8.2, 1.9],
      [17, 3.6, 1.7],
      [15, 8.6, 2.1]
    ];

    for (const side of [-1, 1]) {
      for (const [x, y, radius] of eyes) {
        ctx.fillStyle = '#120a05';

        ctx.beginPath();
        ctx.arc(x, side * y, radius * scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.8)';

        ctx.beginPath();
        ctx.arc(
          x + radius * 0.3,
          side * y - radius * 0.32,
          radius * 0.34 * scale,
          0,
          Math.PI * 2
        );

        ctx.fill();
      }
    }
  }

  // ----------------------------------------------------------
  // COMPLETE SPIDER BODY
  // ----------------------------------------------------------

  function drawBody() {
    ctx.save();

    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);

    const squeezeX = 1 - squeeze * 0.5;
    const squeezeY = 1 + squeeze * 0.3;

    ctx.scale(
      scale * squeezeX,
      scale * squeezeY
    );

    const breathing = Math.sin(clock / 380) * 0.9;

    ctx.scale(
      1 + breathing * 0.01,
      1 + breathing * 0.007
    );

    // Abdomen
    drawLobe(
      -48,
      0,
      51,
      39,
      abdomenFur,
      0.3,
      true
    );

    // Natural markings
    drawSpots();

    // Waist
    const waist = ctx.createRadialGradient(
      -13, -3, 1,
      -13, 0, 9
    );

    waist.addColorStop(0, '#bd8750');
    waist.addColorStop(1, '#50301e');

    ctx.fillStyle = waist;

    ctx.beginPath();
    ctx.ellipse(-13, 0, 8, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cephalothorax
    drawLobe(
      7,
      0,
      29,
      24,
      thoraxFur,
      0.12,
      false
    );

    // Face
    drawFace();

    ctx.restore();
  }

  // ----------------------------------------------------------
  // PARTICLE DRAWING
  // ----------------------------------------------------------

  function drawParticles() {
    for (const p of particles) {
      ctx.save();

      ctx.globalAlpha = Math.max(0, p.life);

      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      ctx.fillStyle = p.color;

      if (p.isLeg) {
        ctx.fillRect(
          -p.size * 0.5,
          -p.size * 0.15,
          p.size,
          p.size * 0.3
        );
      } else {
        ctx.beginPath();

        ctx.ellipse(
          0,
          0,
          p.size,
          p.size * 0.7,
          0,
          0,
          Math.PI * 2
        );

        ctx.fill();
      }

      ctx.restore();
    }
  }

  // ----------------------------------------------------------
  // MAIN DRAW
  // ----------------------------------------------------------

  function draw() {
    ctx.clearRect(0, 0, width, height);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    drawParticles();

    if (dead) return;

    const jump = Math.sin(Math.PI * jumping);

    const exploding = dying && !burstPending;

    const blastScale = exploding
      ? 1 + (1 - blast) * 0.45
      : 1;

    const alpha = exploding
      ? Math.min(1, blast / 0.3)
      : 1;

    // Shadow
    ctx.save();

    ctx.globalAlpha = 0.65 * alpha;

    for (const leg of legs) {
      drawLeg(leg, true);
    }

    ctx.restore();

    // Spider
    ctx.save();

    ctx.globalAlpha = alpha;

    const finalScale = blastScale * (1 + jump * 0.22);

    ctx.translate(body.x, body.y);
    ctx.scale(finalScale, finalScale);
    ctx.translate(-body.x, -body.y);

    // Legs behind body
    for (const leg of legs) {
      if (leg.index >= 2) {
        drawLeg(leg);
      }
    }

    drawBody();

    // Front legs
    for (const leg of legs) {
      if (leg.index < 2) {
        drawLeg(leg);
      }
    }

    ctx.restore();
  }

  // ----------------------------------------------------------
  // ANIMATION LOOP
  // ----------------------------------------------------------

  function frame(time) {
    const dt = Math.min(
      3,
      (time - last) / 16.67 || 1
    );

    last = time;
    clock = time;

    update(dt);
    draw();

    raf = requestAnimationFrame(frame);
  }

  // ----------------------------------------------------------
  // POINTER / TOUCH INTERACTION
  // ----------------------------------------------------------

  function movePointer(event) {
    target.x = event.clientX;
    target.y = event.clientY;
  }

  if (!reduced) {
    const note = document.createElement('p');

    note.textContent =
      'This spider follows your touch. Touch its body to interact.';

    note.style.cssText = `
      position: fixed;
      top: calc(14px + env(safe-area-inset-top, 0px));
      left: 16px;
      z-index: 3;
      font: 300 13px Inter, system-ui, sans-serif;
      color: rgba(255,255,255,0.7);
      pointer-events: none;
      max-width: 90vw;
    `;

    document.body.appendChild(note);

    on(window, 'pointermove', movePointer);

    on(window, 'pointerdown', event => {
      movePointer(event);

      if (isHit(event.clientX, event.clientY)) {
        triggerBlast(event.clientX, event.clientY);
      } else if (!dead && !dying && jumping >= 1) {
        jumping = 0;
      }
    });

    on(window, 'resize', resize);

    resize();
    resetSpider();

    raf = requestAnimationFrame(frame);

    // Cleanup
    window.addEventListener('pagehide', () => {
      cancelAnimationFrame(raf);
      ac.abort();
      canvas.remove();
      note.remove();
    }, { once: true });

  } else {
    on(window, 'resize', resize);

    resize();
    resetSpider();
    draw();
  }

})();
