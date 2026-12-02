// Enemy types, wave spawning and enemy bullets for NOVA DRIFT.
// Four original enemy types, each with a readable movement pattern:
//   chaser   — a magenta dart that steers toward the player
//   spinner  — an amber orb that drifts in and orbits the player
//   splitter — a violet blob that breaks into two minis when destroyed
//   stinger  — a green wasp that keeps its distance and fires slow orbs
// Waves unlock types gradually and raise speed and fire rate.
export const ENEMY_TYPES = {
  chaser:   { radius: 14, hp: 1, score: 100, color: '#ff4d7e', speed: 130 },
  spinner:  { radius: 16, hp: 2, score: 150, color: '#ffb02e', speed: 95 },
  splitter: { radius: 22, hp: 3, score: 200, color: '#b46bff', speed: 70 },
  mini:     { radius: 9,  hp: 1, score: 50,  color: '#d9a5ff', speed: 170 },
  stinger:  { radius: 15, hp: 2, score: 250, color: '#4dff88', speed: 80 },
};

const WAVE_TABLE = [
  { chaser: 6 },
  { chaser: 8, spinner: 3 },
  { chaser: 8, spinner: 5, splitter: 2 },
  { chaser: 9, spinner: 6, splitter: 3, stinger: 2 },
  { chaser: 10, spinner: 7, splitter: 4, stinger: 3 },
];

function pickSpawnEdge(w, h, margin) {
  const side = Math.floor(Math.random() * 4);
  if (side === 0) return { x: margin + Math.random() * (w - margin * 2), y: -30 };
  if (side === 1) return { x: margin + Math.random() * (w - margin * 2), y: h + 30 };
  if (side === 2) return { x: -30, y: margin + Math.random() * (h - margin * 2) };
  return { x: w + 30, y: margin + Math.random() * (h - margin * 2) };
}

export function createEnemy(type, x, y, wave) {
  const def = ENEMY_TYPES[type];
  const boost = 1 + (wave - 1) * 0.06;
  return {
    type,
    x, y,
    vx: 0, vy: 0,
    radius: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    score: def.score,
    color: def.color,
    speed: def.speed * boost,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 3,
    fireTimer: 1.2 + Math.random() * 1.6,
    wobble: Math.random() * Math.PI * 2,
    flash: 0,
  };
}

// Build the spawn queue for a wave: a shuffled list of enemy types.
export function buildWaveQueue(wave) {
  const row = WAVE_TABLE[Math.min(wave - 1, WAVE_TABLE.length - 1)];
  const queue = [];
  for (const [type, count] of Object.entries(row)) {
    const extra = wave > WAVE_TABLE.length ? Math.floor((wave - WAVE_TABLE.length) * 0.5) : 0;
    for (let i = 0; i < count + extra; i++) queue.push(type);
  }
  // Shuffle so types arrive mixed instead of in blocks.
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return queue;
}

export function updateEnemies(enemies, bullets, player, dt, w, h, wave, onEnemyShot) {
  const px = player.x;
  const py = player.y;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.flash = Math.max(0, e.flash - dt * 6);
    e.wobble += dt * 3;
    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.type === 'chaser' || e.type === 'mini') {
      const steer = e.type === 'mini' ? 5.5 : 3.2;
      e.vx += (dx / dist) * e.speed * steer * dt;
      e.vy += (dy / dist) * e.speed * steer * dt;
      const v = Math.hypot(e.vx, e.vy) || 1;
      const cap = e.speed * 1.25;
      if (v > cap) { e.vx = (e.vx / v) * cap; e.vy = (e.vy / v) * cap; }
      e.angle = Math.atan2(e.vy, e.vx);
    } else if (e.type === 'spinner') {
      // Drift in, then orbit the player at ~180px.
      const orbitR = 190;
      const tangent = Math.atan2(dy, dx) + Math.PI / 2;
      const radial = dist > orbitR ? 1 : -0.4;
      e.vx += (Math.cos(Math.atan2(dy, dx)) * radial * 0.9 + Math.cos(tangent) * 0.9) * e.speed * dt;
      e.vy += (Math.sin(Math.atan2(dy, dx)) * radial * 0.9 + Math.sin(tangent) * 0.9) * e.speed * dt;
      const v = Math.hypot(e.vx, e.vy) || 1;
      if (v > e.speed * 1.4) { e.vx = (e.vx / v) * e.speed * 1.4; e.vy = (e.vy / v) * e.speed * 1.4; }
      e.angle += e.spin * dt;
    } else if (e.type === 'splitter') {
      e.vx += (dx / dist) * e.speed * 1.4 * dt + Math.cos(e.wobble) * 24 * dt;
      e.vy += (dy / dist) * e.speed * 1.4 * dt + Math.sin(e.wobble) * 24 * dt;
      const v = Math.hypot(e.vx, e.vy) || 1;
      if (v > e.speed) { e.vx = (e.vx / v) * e.speed; e.vy = (e.vy / v) * e.speed; }
      e.angle += dt * 1.2;
    } else if (e.type === 'stinger') {
      // Keep a 260px standoff and fire slow orbs.
      const want = 260;
      const radial = dist > want + 40 ? 1 : dist < want - 40 ? -1 : 0;
      e.vx += (dx / dist) * radial * e.speed * 2.2 * dt;
      e.vy += (dy / dist) * radial * e.speed * 2.2 * dt;
      const v = Math.hypot(e.vx, e.vy) || 1;
      if (v > e.speed * 1.1) { e.vx = (e.vx / v) * e.speed * 1.1; e.vy = (e.vy / v) * e.speed * 1.1; }
      e.angle = Math.atan2(dy, dx);
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && dist < 560) {
        e.fireTimer = Math.max(1.1, 2.4 - wave * 0.12);
        bullets.push({
          x: e.x, y: e.y,
          vx: (dx / dist) * 150, vy: (dy / dist) * 150,
          radius: 6, color: '#8dff5a', life: 6,
        });
        onEnemyShot(e.x, e.y);
      }
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    // Soft bounce off the walls so enemies stay in the arena.
    if (e.x < 20) { e.x = 20; e.vx = Math.abs(e.vx); }
    if (e.x > w - 20) { e.x = w - 20; e.vx = -Math.abs(e.vx); }
    if (e.y < 70) { e.y = 70; e.vy = Math.abs(e.vy); }
    if (e.y > h - 20) { e.y = h - 20; e.vy = -Math.abs(e.vy); }
  }
}

function drawShape(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
  ctx.strokeStyle = e.color;
  ctx.lineWidth = 2;
  if (e.type === 'chaser' || e.type === 'mini') {
    // Dart.
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, 10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
  } else if (e.type === 'spinner') {
    // Spiked orb.
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 17 : 9;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1a0d00';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'splitter') {
    // Hex blob with a pulsing core.
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = 22 + Math.sin(e.wobble * 2 + i) * 3;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a0a4d';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'stinger') {
    // Wasp: body plus wings.
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-4, -9, 8, 4, -0.5, 0, Math.PI * 2);
    ctx.ellipse(-4, 9, 8, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#062b12';
    ctx.fillRect(2, -7, 3, 14);
    ctx.fillRect(8, -7, 3, 14);
  }
  ctx.restore();
}

export function drawEnemies(ctx, enemies) {
  ctx.save();
  for (const e of enemies) {
    ctx.save();
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 14;
    drawShape(ctx, e);
    ctx.restore();
    // HP pips for tougher enemies.
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      const wdt = e.radius * 1.6;
      ctx.fillRect(e.x - wdt / 2, e.y - e.radius - 10, wdt * (e.hp / e.maxHp), 3);
    }
  }
  ctx.restore();
}

export function drawEnemyBullets(ctx, bullets) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of bullets) {
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
