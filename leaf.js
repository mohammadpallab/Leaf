
(() => {
  'use strict';

  // ==========================================
  // ANIMATED CAT
  // Mouse Follow | Walking | Tail | Face
  // Mobile Touch | Responsive Canvas
  // ==========================================

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  canvas.style.cssText = `
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 10;
  `;

  document.body.appendChild(canvas);

  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  let W = innerWidth;
  let H = innerHeight;
  let dpr = 1;

  let time = 0;
  let lastTime = 0;
  let raf = 0;

  const cat = {
    x: W / 2,
    y: H / 2,
    angle: 0,
    scale: 1,
    speed: 0,
    blink: 0,
    nextBlink: 180,
    tail: 0,
    purr: 0
  };

  const mouse = {
    x: W / 2,
    y: H / 2
  };

  const colors = {
    body: '#bd874f',
    bodyLight: '#e5bd89',
    bodyDark: '#704326',
    fur: '#e7bd88',
    stripe: '#633b24',
    nose: '#d98283',
    innerEar: '#bc7771',
    eye: '#34241a',
    white: '#fff0d9',
    paw: '#8b593b'
  };

  // ==========================================
  // RESIZE
  // ==========================================

  function resize() {
    W = innerWidth;
    H = innerHeight;

    dpr = Math.min(devicePixelRatio || 1, 2);

    canvas.width = W * dpr;
    canvas.height = H * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cat.x = Math.min(cat.x, W - 50);
    cat.y = Math.min(cat.y, H - 50);
  }

  // ==========================================
  // POINTER
  // ==========================================

  function pointerMove(e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }

  window.addEventListener('pointermove', pointerMove);
  window.addEventListener('resize', resize);

  // ==========================================
  // GRADIENT
  // ==========================================

  function gradient(x1, y1, x2, y2, stops) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);

    stops.forEach(([position, color]) => {
      g.addColorStop(position, color);
    });

    return g;
  }

  function radial(x, y, r, stops) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);

    stops.forEach(([position, color]) => {
      g.addColorStop(position, color);
    });

    return g;
  }

  // ==========================================
  // FUR TEXTURE
  // ==========================================

  function furLine(x, y, angle, length, color, width = 1) {
    ctx.save();

    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(
      length * 0.5,
      -1.5,
      length,
      0
    );
    ctx.stroke();

    ctx.restore();
  }

  function bodyFur() {
    for (let i = 0; i < 95; i++) {
      const x = -68 + Math.random() * 145;
      const y = -20 + Math.random() * 40;

      furLine(
        x,
        y,
        Math.random() * 0.5 - 0.25,
        3 + Math.random() * 6,
        'rgba(255,225,184,0.3)',
        0.7
      );
    }
  }

  // ==========================================
  // BODY
  // ==========================================

  function drawBody() {
    // Main body
    const bodyGradient = radial(
      -5,
      -12,
      85,
      [
        [0, '#e7c08f'],
        [0.3, '#d5a36c'],
        [0.65, '#b77d49'],
        [1, '#704326']
      ]
    );

    ctx.fillStyle = bodyGradient;

    ctx.beginPath();
    ctx.ellipse(
      -5,
      0,
      78,
      33,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Belly
    ctx.fillStyle = 'rgba(255,225,185,0.38)';

    ctx.beginPath();
    ctx.ellipse(
      0,
      17,
      54,
      14,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Body fur
    ctx.save();

    ctx.beginPath();
    ctx.ellipse(-5, 0, 77, 32, 0, 0, Math.PI * 2);
    ctx.clip();

    bodyFur();

    ctx.restore();

    // Back stripes
    ctx.strokeStyle = 'rgba(91,52,29,0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';

    for (let i = 0; i < 5; i++) {
      const x = -42 + i * 17;

      ctx.beginPath();
      ctx.moveTo(x, -27);
      ctx.quadraticCurveTo(x + 5, -16, x + 2, -8);
      ctx.stroke();
    }

    // Shoulder
    ctx.fillStyle = '#c89460';

    ctx.beginPath();
    ctx.ellipse(48, 0, 22, 27, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ==========================================
  // HEAD
  // ==========================================

  function drawHead() {
    const headGradient = radial(
      57,
      -54,
      60,
      [
        [0, '#f0cf9f'],
        [0.4, '#d8ad7b'],
        [0.75, '#b87c49'],
        [1, '#704326']
      ]
    );

    // Head shape
    ctx.fillStyle = headGradient;

    ctx.beginPath();
    ctx.ellipse(
      65,
      -34,
      35,
      32,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Ears
    for (const side of [-1, 1]) {
      const ey = -56 + side * 2;

      ctx.fillStyle = '#a96e42';

      ctx.beginPath();
      ctx.moveTo(42, ey + 5);
      ctx.lineTo(38, ey - 30);
      ctx.quadraticCurveTo(56, ey - 23, 58, ey + 1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = colors.innerEar;

      ctx.beginPath();
      ctx.moveTo(45, ey);
      ctx.lineTo(42, ey - 21);
      ctx.quadraticCurveTo(53, ey - 17, 54, ey + 1);
      ctx.closePath();
      ctx.fill();

      // Ear fur
      furLine(43, ey - 3, -1.4, 8, '#e6bd8c', 1);
    }

    // Forehead
    ctx.fillStyle = 'rgba(255,231,193,0.2)';

    ctx.beginPath();
    ctx.ellipse(64, -50, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    for (const side of [-1, 1]) {
      const eyeY = -40 + side * 12;

      ctx.fillStyle = colors.eye;

      ctx.beginPath();
      ctx.ellipse(
        77,
        eyeY,
        4.5,
        cat.blink > 0 ? 0.6 : 6,
        -0.1,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Eye shine
      if (cat.blink <= 0) {
        ctx.fillStyle = '#fff7dd';

        ctx.beginPath();
        ctx.arc(78, eyeY - 2, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Muzzle
    ctx.fillStyle = '#e8c39b';

    ctx.beginPath();
    ctx.ellipse(88, -27, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nose
    ctx.fillStyle = colors.nose;

    ctx.beginPath();
    ctx.moveTo(99, -31);
    ctx.lineTo(106, -26);
    ctx.lineTo(99, -22);
    ctx.lineTo(94, -26);
    ctx.closePath();
    ctx.fill();

    // Mouth
    ctx.strokeStyle = '#573524';
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(99, -22);
    ctx.quadraticCurveTo(95, -16, 90, -20);
    ctx.moveTo(99, -22);
    ctx.quadraticCurveTo(104, -16, 108, -20);
    ctx.stroke();

    // Whiskers
    ctx.strokeStyle = 'rgba(255,238,213,0.9)';
    ctx.lineWidth = 0.9;

    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y = -26 + i * 5;

        ctx.beginPath();
        ctx.moveTo(91, y);
        ctx.quadraticCurveTo(
          111,
          y + side * 3,
          125,
          y + side * (9 + i * 3)
        );
        ctx.stroke();
      }
    }

    // Cheeks
    ctx.fillStyle = 'rgba(224,144,128,0.25)';

    ctx.beginPath();
    ctx.arc(87, -20, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // ==========================================
  // TAIL
  // ==========================================

  function drawTail() {
    const wag = Math.sin(time / 230) * 15;
    const curl = Math.sin(time / 380) * 10;

    ctx.save();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Tail shadow
    ctx.strokeStyle = 'rgba(65,35,20,0.25)';
    ctx.lineWidth = 17;

    ctx.beginPath();
    ctx.moveTo(-65, -5);
    ctx.quadraticCurveTo(
      -125,
      -50 - wag,
      -112,
      -83 - curl
    );
    ctx.stroke();

    // Tail body
    ctx.strokeStyle = gradient(
      -60, 0, -130, -90,
      [
        [0, '#c28b53'],
        [0.4, '#d6a56d'],
        [0.8, '#9a6539'],
        [1, '#714328']
      ]
    );

    ctx.lineWidth = 14;

    ctx.beginPath();
    ctx.moveTo(-65, -5);
    ctx.bezierCurveTo(
      -100,
      -42 - wag,
      -145,
      -38 + wag,
      -112,
      -83 - curl
    );
    ctx.stroke();

    // Tail tip
    ctx.strokeStyle = '#e1b37d';
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(-112, -83 - curl);
    ctx.lineTo(-117, -91 - curl);
    ctx.stroke();

    // Tail fur
    for (let i = 0; i < 16; i++) {
      furLine(
        -70 - i * 3,
        -13 - Math.sin(i * 0.2) * 5,
        -0.6,
        4,
        'rgba(255,224,182,0.5)',
        0.8
      );
    }

    ctx.restore();
  }

  // ==========================================
  // LEGS
  // ==========================================

  function drawLeg(x, phase, front = false) {
    const walk = Math.sin(time / 95 + phase);
    const lift = Math.max(0, Math.cos(time / 95 + phase)) * 9;

    const upper = front ? 24 : 27;
    const lower = front ? 25 : 28;

    const swing = walk * 9;

    ctx.save();
    ctx.translate(x, 20);

    // Upper leg
    const legGradient = gradient(
      0, 0, 0, 48,
      [
        [0, '#d9aa74'],
        [0.5, '#bb8250'],
        [1, '#704326']
      ]
    );

    ctx.strokeStyle = legGradient;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(swing * 0.5, upper);
    ctx.stroke();

    // Lower leg
    ctx.lineWidth = 7;

    ctx.beginPath();
    ctx.moveTo(swing * 0.5, upper);
    ctx.lineTo(
      swing + (front ? 4 : -3),
      upper + lower - lift
    );
    ctx.stroke();

    // Paw
    ctx.fillStyle = colors.paw;

    ctx.beginPath();
    ctx.ellipse(
      swing + (front ? 4 : -3),
      upper + lower - lift,
      8,
      5,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Paw highlights
    ctx.strokeStyle = 'rgba(255,224,185,0.5)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(swing - 3, upper + lower - lift);
    ctx.lineTo(swing + 4, upper + lower - lift);
    ctx.stroke();

    ctx.restore();
  }

  function drawLegs() {
    // Back legs
    drawLeg(-48, 0, false);
    drawLeg(-48, Math.PI, false);

    // Front legs
    drawLeg(40, Math.PI, true);
    drawLeg(40, 0, true);
  }

  // ==========================================
  // COMPLETE CAT
  // ==========================================

  function drawCat() {
    ctx.save();

    ctx.translate(cat.x, cat.y);
    ctx.rotate(cat.angle);

    ctx.scale(cat.scale, cat.scale);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.15)';

    ctx.beginPath();
    ctx.ellipse(-5, 55, 75, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    drawTail();
    drawLegs();
    drawBody();
    drawHead();

    ctx.restore();
  }

  // ==========================================
  // UPDATE
  // ==========================================

  function update(dt) {
    const dx = mouse.x - cat.x;
    const dy = mouse.y - cat.y;

    const distance = Math.hypot(dx, dy);

    const moving = distance > 35;

    if (moving) {
      const desiredAngle = Math.atan2(dy, dx);

      let difference = desiredAngle - cat.angle;

      difference = Math.atan2(
        Math.sin(difference),
        Math.cos(difference)
      );

      cat.angle += Math.max(
        -0.07 * dt,
        Math.min(0.07 * dt, difference)
      );

      const speed = Math.min(
        3.5,
        distance * 0.025
      );

      cat.x += Math.cos(cat.angle) * speed * dt;
      cat.y += Math.sin(cat.angle) * speed * dt;

      cat.speed = speed;
    } else {
      cat.speed *= 0.9;
    }

    cat.scale = Math.min(
      1.05,
      Math.max(0.7, Math.min(W, H) / 700)
    );

    // Blink
    cat.nextBlink -= dt;

    if (cat.nextBlink <= 0) {
      cat.blink = 1;
      cat.nextBlink = 180 + Math.random() * 200;
    }

    if (cat.blink > 0) {
      cat.blink = Math.max(0, cat.blink - 0.22 * dt);
    }

    cat.x = Math.max(100, Math.min(W - 100, cat.x));
    cat.y = Math.max(100, Math.min(H - 100, cat.y));
  }

  // ==========================================
  // RENDER
  // ==========================================

  function render() {
    ctx.clearRect(0, 0, W, H);

    drawCat();
  }

  function animate(now) {
    const dt = Math.min(
      2.5,
      (now - lastTime) / 16.67 || 1
    );

    lastTime = now;
    time = now;

    if (!reducedMotion) {
      update(dt);
    }

    render();

    raf = requestAnimationFrame(animate);
  }

  // ==========================================
  // START
  // ==========================================

  resize();

  if (reducedMotion) {
    render();
  } else {
    raf = requestAnimationFrame(animate);
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(raf);
    canvas.remove();
  }, { once: true });

})();
