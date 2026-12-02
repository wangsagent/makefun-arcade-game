// The player's ship for NOVA DRIFT: a cyan dart with a glowing engine.
// Moves with WASD or arrows, aims at the mouse, fires bolts while the mouse
// is held, and drops a nova bomb on Space (or right click). Power-up timers
// (spread shot, rapid fire, shield) live on the player object.
export function createPlayer(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    radius: 13,
    speed: 330,
    fireTimer: 0,
    invuln: 0,
    shield: 0,
    spreadTimer: 0,
    rapidTimer: 0,
    alive: true,
    thrust: 0,
  };
}

export function resetPlayer(player, x, y) {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
  player.angle = -Math.PI / 2;
  player.invuln = 2;
  player.shield = 0;
  player.spreadTimer = 0;
  player.rapidTimer = 0;
  player.alive = true;
  player.thrust = 0;
}

export function updatePlayer(player, input, dt, w, h, fireBullet) {
  let ax = 0;
  let ay = 0;
  if (input.isDown('KeyA') || input.isDown('ArrowLeft')) ax -= 1;
  if (input.isDown('KeyD') || input.isDown('ArrowRight')) ax += 1;
  if (input.isDown('KeyW') || input.isDown('ArrowUp')) ay -= 1;
  if (input.isDown('KeyS') || input.isDown('ArrowDown')) ay += 1;
  if (ax !== 0 && ay !== 0) { ax *= Math.SQRT1_2; ay *= Math.SQRT1_2; }

  const accel = 2400;
  player.vx += ax * accel * dt;
  player.vy += ay * accel * dt;
  // Drag: the ship glides a little, then settles.
  player.vx *= Math.pow(0.12, dt);
  player.vy *= Math.pow(0.12, dt);
  const v = Math.hypot(player.vx, player.vy);
  const maxV = player.speed;
  if (v > maxV) { player.vx = (player.vx / v) * maxV; player.vy = (player.vy / v) * maxV; }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(18, Math.min(w - 18, player.x));
  player.y = Math.max(72, Math.min(h - 18, player.y));
  player.thrust = Math.min(1, Math.hypot(ax, ay) + v / maxV * 0.6);

  player.angle = Math.atan2(input.mouse.y - player.y, input.mouse.x - player.x);
  player.invuln = Math.max(0, player.invuln - dt);
  player.spreadTimer = Math.max(0, player.spreadTimer - dt);
  player.rapidTimer = Math.max(0, player.rapidTimer - dt);

  // Fire while the mouse button is held.
  player.fireTimer -= dt;
  const rate = player.rapidTimer > 0 ? 0.09 : 0.14;
  if (input.mouse.down && player.fireTimer <= 0) {
    player.fireTimer = rate;
    const spread = player.spreadTimer > 0 ? [-0.22, 0, 0.22] : [0];
    for (const off of spread) {
      fireBullet(player.x, player.y, player.angle + off);
    }
    return true;
  }
  return false;
}

export function drawPlayer(ctx, player, time) {
  if (!player.alive) return;
  ctx.save();
  ctx.translate(player.x, player.y);
  // Blink while invulnerable.
  if (player.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  // Engine flame.
  const flame = 10 + Math.random() * 8 + player.thrust * 14;
  ctx.save();
  ctx.rotate(player.angle);
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createLinearGradient(-14, 0, -14 - flame, 0);
  grad.addColorStop(0, 'rgba(255,200,80,0.95)');
  grad.addColorStop(1, 'rgba(255,80,40,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-12, -5);
  ctx.lineTo(-14 - flame, 0);
  ctx.lineTo(-12, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Hull.
  ctx.rotate(player.angle);
  ctx.shadowColor = '#35f0ff';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#35f0ff';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-11, 11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-11, -11);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#062a33';
  ctx.beginPath();
  ctx.arc(3, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Shield ring.
  if (player.shield > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,220,255,0.85)';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#78dcff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 26 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
