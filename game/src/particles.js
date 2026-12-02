// Particles, floating score text and shockwave rings for NOVA DRIFT.
// Pure canvas drawing, no assets. A particle is a glowing dot with a
// velocity, a lifetime and a colour; floating texts rise and fade.
export function createParticles() {
  const dots = [];
  const texts = [];
  const rings = [];

  function spawnExplosion(x, y, color, count, speed) {
    const n = count || 26;
    const sp = speed || 260;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = sp * (0.25 + Math.random() * 0.75);
      dots.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.45 + Math.random() * 0.5,
        maxLife: 0.95,
        size: 1.5 + Math.random() * 3.5,
        color,
        drag: 0.92,
      });
    }
    rings.push({ x, y, r: 6, maxR: 64, life: 0.4, maxLife: 0.4, color });
  }

  function spawnSparks(x, y, color, count) {
    for (let i = 0; i < (count || 8); i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * 220;
      dots.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.2 + Math.random() * 0.25,
        maxLife: 0.45,
        size: 1 + Math.random() * 2,
        color,
        drag: 0.9,
      });
    }
  }

  function spawnTrail(x, y, color) {
    dots.push({
      x, y,
      vx: (Math.random() - 0.5) * 30,
      vy: (Math.random() - 0.5) * 30,
      life: 0.3, maxLife: 0.3,
      size: 2 + Math.random() * 2,
      color,
      drag: 0.95,
    });
  }

  function spawnText(x, y, text, color, big) {
    texts.push({ x, y, text, color: color || '#ffffff', life: 0.9, maxLife: 0.9, big: !!big });
  }

  function update(dt) {
    for (let i = dots.length - 1; i >= 0; i--) {
      const p = dots[i];
      p.life -= dt;
      if (p.life <= 0) { dots.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= p.drag;
      p.vy *= p.drag;
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      t.life -= dt;
      t.y -= 42 * dt;
      if (t.life <= 0) texts.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      r.r += (r.maxR - r.r) * dt * 9;
      if (r.life <= 0) rings.splice(i, 1);
    }
  }

  function draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of dots) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = a * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    for (const t of texts) {
      const a = Math.max(0, t.life / t.maxLife);
      ctx.globalAlpha = a;
      ctx.font = (t.big ? 'bold 22px' : 'bold 15px') + ' "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }

  function clear() {
    dots.length = 0;
    texts.length = 0;
    rings.length = 0;
  }

  return { spawnExplosion, spawnSparks, spawnTrail, spawnText, update, draw, clear };
}
