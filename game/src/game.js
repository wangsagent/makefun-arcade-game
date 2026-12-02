// NOVA DRIFT — the game itself: state machine, main loop, collisions,
// scoring with combo and graze bonuses, waves, power-ups and the HUD.
// States: 'title' (attract mode), 'playing', 'waveclear', 'gameover', 'paused'.
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createParticles } from './particles.js';
import {
  ENEMY_TYPES, buildWaveQueue, createEnemy, updateEnemies,
  drawEnemies, drawEnemyBullets,
} from './enemies.js';
import { createPlayer, resetPlayer, updatePlayer, drawPlayer } from './player.js';

const BEST_KEY = 'novadrift-best';

const POWERUPS = [
  { kind: 'spread', color: '#ffb02e', label: 'SPREAD SHOT' },
  { kind: 'rapid', color: '#35f0ff', label: 'RAPID FIRE' },
  { kind: 'shield', color: '#78dcff', label: 'SHIELD' },
  { kind: 'bomb', color: '#ff4d7e', label: '+1 NOVA BOMB' },
];

export function createGame(canvas) {
  const ctx = canvas.getContext('2d');
  const input = createInput(canvas);
  const audio = createAudio();
  const fx = createParticles();

  const game = {
    canvas, ctx, input, audio, fx,
    state: 'title',
    w: canvas.width,
    h: canvas.height,
    time: 0,
    score: 0,
    best: 0,
    lives: 3,
    wave: 1,
    combo: 0,
    comboTimer: 0,
    comboBest: 0,
    bombs: 2,
    kills: 0,
    grazeCount: 0,
    player: createPlayer(0, 0),
    bullets: [],
    enemies: [],
    enemyBullets: [],
    powerups: [],
    spawnQueue: [],
    spawnTimer: 0,
    waveBanner: '',
    bannerTimer: 0,
    shake: 0,
    flash: 0,
    hitStop: 0,
    stars: [],
    frozen: false,
    shotMode: null,
    onGameOver: null,
  };

  try { game.best = Number(window.localStorage.getItem(BEST_KEY) || 0) || 0; } catch { game.best = 0; }

  // Parallax starfield, three depth layers.
  for (let i = 0; i < 130; i++) {
    game.stars.push({
      x: Math.random(), y: Math.random(),
      z: 0.25 + Math.random() * 0.75,
      size: 0.6 + Math.random() * 1.8,
      tw: Math.random() * Math.PI * 2,
    });
  }

  function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(640, Math.round(rect.width));
    const h = Math.max(400, Math.round(rect.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.w = w;
    game.h = h;
  }
  window.addEventListener('resize', resize);
  resize();
  game.player.x = game.w / 2;
  game.player.y = game.h * 0.62;

  function saveBest() {
    if (game.score > game.best) {
      game.best = game.score;
      try { window.localStorage.setItem(BEST_KEY, String(game.best)); } catch { /* private mode */ }
    }
  }

  function startGame() {
    game.score = 0;
    game.lives = 3;
    game.wave = 1;
    game.combo = 0;
    game.comboTimer = 0;
    game.comboBest = 0;
    game.bombs = 2;
    game.kills = 0;
    game.grazeCount = 0;
    game.bullets = [];
    game.enemies = [];
    game.enemyBullets = [];
    game.powerups = [];
    game.fx.clear();
    resetPlayer(game.player, game.w / 2, game.h * 0.62);
    game.state = 'playing';
    startWave(1);
    audio.unlock();
    audio.startMusic();
    audio.sfx.waveStart();
  }

  function startWave(n) {
    game.wave = n;
    game.spawnQueue = buildWaveQueue(n);
    game.spawnTimer = 0.4;
    game.waveBanner = n === 1 ? 'WAVE 1 — DRIFT IN' : `WAVE ${n}`;
    game.bannerTimer = 1.8;
  }

  function spawnFromQueue(dt) {
    if (game.spawnQueue.length === 0) return;
    game.spawnTimer -= dt;
    if (game.spawnTimer > 0) return;
    // Spawn in small bursts; later waves come faster.
    const burst = game.wave >= 4 ? 2 : 1;
    for (let i = 0; i < burst && game.spawnQueue.length > 0; i++) {
      const type = game.spawnQueue.shift();
      const edge = Math.floor(Math.random() * 4);
      let x; let y;
      if (edge === 0) { x = 60 + Math.random() * (game.w - 120); y = -30; }
      else if (edge === 1) { x = 60 + Math.random() * (game.w - 120); y = game.h + 30; }
      else if (edge === 2) { x = -30; y = 90 + Math.random() * (game.h - 150); }
      else { x = game.w + 30; y = 90 + Math.random() * (game.h - 150); }
      game.enemies.push(createEnemy(type, x, y, game.wave));
    }
    game.spawnTimer = Math.max(0.35, 1.1 - game.wave * 0.07);
  }

  function firePlayerBullet(x, y, angle) {
    const speed = 720;
    game.bullets.push({
      x: x + Math.cos(angle) * 18,
      y: y + Math.sin(angle) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 4,
      life: 1.1,
    });
    audio.sfx.shoot();
  }

  function dropPowerup(x, y) {
    const def = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
    game.powerups.push({
      x, y, vx: (Math.random() - 0.5) * 40, vy: 30,
      kind: def.kind, color: def.color, label: def.label,
      radius: 13, life: 9, bob: Math.random() * Math.PI * 2,
    });
  }

  function applyPowerup(p) {
    if (p.kind === 'spread') game.player.spreadTimer = 15;
    if (p.kind === 'rapid') game.player.rapidTimer = 15;
    if (p.kind === 'shield') game.player.shield = 1;
    if (p.kind === 'bomb') game.bombs = Math.min(3, game.bombs + 1);
    fx.spawnText(game.player.x, game.player.y - 30, p.label, p.color, true);
    audio.sfx.pickup();
  }

  function addScore(base, x, y, label) {
    const mult = 1 + Math.min(game.combo, 24) * 0.25;
    const gained = Math.round(base * mult);
    game.score += gained;
    fx.spawnText(x, y, `+${gained}`, '#ffffff', false);
    if (label) fx.spawnText(x, y - 18, label, '#ffd94d', false);
    return gained;
  }

  function killEnemy(index, byBomb) {
    const e = game.enemies[index];
    game.enemies.splice(index, 1);
    game.kills++;
    game.combo++;
    game.comboTimer = 3;
    if (game.combo > game.comboBest) game.comboBest = game.combo;
    fx.spawnExplosion(e.x, e.y, e.color, e.type === 'splitter' ? 34 : 24, 280);
    audio.sfx.enemyDie();
    addScore(e.score, e.x, e.y, game.combo >= 5 ? `COMBO x${1 + Math.min(game.combo, 24) * 0.25}` : null);
    if (e.type === 'splitter') {
      for (let i = 0; i < 2; i++) {
        const m = createEnemy('mini', e.x + (i === 0 ? -14 : 14), e.y, game.wave);
        m.vx = (i === 0 ? -1 : 1) * 140;
        m.vy = -80;
        game.enemies.push(m);
      }
    }
    // Splitters and stingers sometimes drop a power-up.
    if ((e.type === 'splitter' || e.type === 'stinger') && Math.random() < 0.55) {
      dropPowerup(e.x, e.y);
    }
    game.shake = Math.min(10, game.shake + 3);
    game.hitStop = Math.max(game.hitStop, 0.03);
    if (!byBomb && game.enemies.length === 0 && game.spawnQueue.length === 0) {
      waveCleared();
    }
  }

  function waveCleared() {
    const bonus = game.wave * 100;
    game.score += bonus;
    game.state = 'waveclear';
    game.waveBanner = `WAVE ${game.wave} CLEAR  +${bonus}`;
    game.bannerTimer = 2.2;
    audio.sfx.waveClear();
    window.setTimeout(() => {
      if (game.state === 'waveclear') {
        game.state = 'playing';
        startWave(game.wave + 1);
      }
    }, 2200);
  }

  function damagePlayer() {
    if (game.player.invuln > 0 || game.state !== 'playing') return;
    if (game.player.shield > 0) {
      game.player.shield = 0;
      game.player.invuln = 1.5;
      fx.spawnExplosion(game.player.x, game.player.y, '#78dcff', 18, 200);
      fx.spawnText(game.player.x, game.player.y - 30, 'SHIELD DOWN', '#78dcff', true);
      audio.sfx.playerHit();
      game.shake = 8;
      return;
    }
    game.lives--;
    game.combo = 0;
    game.comboTimer = 0;
    fx.spawnExplosion(game.player.x, game.player.y, '#35f0ff', 40, 320);
    audio.sfx.playerHit();
    game.shake = 14;
    game.flash = 0.35;
    game.hitStop = 0.09;
    if (game.lives <= 0) {
      gameOver();
    } else {
      game.player.invuln = 2.5;
      resetPlayerKeepPowerups();
    }
  }

  function resetPlayerKeepPowerups() {
    const p = game.player;
    p.x = game.w / 2;
    p.y = game.h * 0.62;
    p.vx = 0;
    p.vy = 0;
    p.invuln = 2.5;
  }

  function gameOver() {
    game.state = 'gameover';
    game.player.alive = false;
    saveBest();
    audio.sfx.gameOver();
    audio.stopMusic();
    if (typeof game.onGameOver === 'function') game.onGameOver();
  }

  function useBomb() {
    if (game.state !== 'playing' || game.bombs <= 0) return;
    game.bombs--;
    audio.sfx.bomb();
    game.shake = 16;
    game.flash = 0.5;
    fx.spawnExplosion(game.player.x, game.player.y, '#ffffff', 50, 420);
    for (let i = game.enemies.length - 1; i >= 0; i--) {
      const e = game.enemies[i];
      fx.spawnExplosion(e.x, e.y, e.color, 16, 240);
      game.score += Math.round(e.score * 0.5);
      game.enemies.splice(i, 1);
    }
    game.enemyBullets = [];
    game.kills += 1;
    if (game.spawnQueue.length === 0 && game.enemies.length === 0) waveCleared();
  }

  function collide() {
    const p = game.player;
    // Player bullets vs enemies.
    for (let bi = game.bullets.length - 1; bi >= 0; bi--) {
      const b = game.bullets[bi];
      let hit = false;
      for (let ei = game.enemies.length - 1; ei >= 0; ei--) {
        const e = game.enemies[ei];
        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const rr = e.radius + b.radius;
        if (dx * dx + dy * dy < rr * rr) {
          e.hp--;
          e.flash = 1;
          fx.spawnSparks(b.x, b.y, e.color, 5);
          game.bullets.splice(bi, 1);
          hit = true;
          if (e.hp <= 0) killEnemy(ei, false);
          break;
        }
      }
      if (hit) continue;
    }
    if (!p.alive || game.state !== 'playing') return;
    // Enemies vs player.
    for (const e of game.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const rr = e.radius + p.radius - 3;
      if (dx * dx + dy * dy < rr * rr) {
        damagePlayer();
        return;
      }
    }
    // Enemy bullets vs player, with a graze bonus for near misses.
    for (let i = game.enemyBullets.length - 1; i >= 0; i--) {
      const b = game.enemyBullets[i];
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d < p.radius + b.radius) {
        game.enemyBullets.splice(i, 1);
        damagePlayer();
        return;
      }
      if (!b.grazed && d < 46) {
        b.grazed = true;
        game.grazeCount++;
        game.score += 25;
        game.comboTimer = Math.max(game.comboTimer, 1.5);
        fx.spawnText(b.x, b.y - 10, 'GRAZE +25', '#8dff5a', false);
        audio.sfx.graze();
      }
    }
    // Power-ups vs player.
    for (let i = game.powerups.length - 1; i >= 0; i--) {
      const pu = game.powerups[i];
      const dx = p.x - pu.x;
      const dy = p.y - pu.y;
      if (dx * dx + dy * dy < (p.radius + pu.radius) * (p.radius + pu.radius)) {
        game.powerups.splice(i, 1);
        applyPowerup(pu);
      }
    }
  }

  function update(dt) {
    game.time += dt;
    game.shake = Math.max(0, game.shake - dt * 30);
    game.flash = Math.max(0, game.flash - dt * 1.4);
    game.bannerTimer = Math.max(0, game.bannerTimer - dt);
    if (game.hitStop > 0) {
      game.hitStop -= dt;
      // A key pressed during hit-stop must still work: handle pause and bomb
      // here so the press is not eaten when the frame's input edges clear.
      if (game.state === 'playing') {
        if (input.wasPressed('Space') || input.wasPressed('KeyB')) useBomb();
        if (input.wasPressed('KeyP') || input.wasPressed('Escape')) game.state = 'paused';
      }
      return;
    }
    fx.update(dt);

    if (game.state === 'title') {
      // Attract mode: drifters wander the field behind the title.
      if (game.enemies.length < 7 && Math.random() < dt * 1.2) {
        const type = ['chaser', 'spinner', 'splitter'][Math.floor(Math.random() * 3)];
        game.enemies.push(createEnemy(type, Math.random() * game.w, -30, 1));
      }
      const dummy = { x: game.w / 2, y: game.h / 2 };
      updateEnemies(game.enemies, game.enemyBullets, dummy, dt, game.w, game.h, 1, () => {});
      if (input.consumeClick() || input.consumeAnyKey()) {
        audio.sfx.click();
        startGame();
      }
      return;
    }

    if (game.state === 'gameover') {
      updateEnemies(game.enemies, game.enemyBullets, game.player, dt * 0.3, game.w, game.h, game.wave, () => {});
      if (input.wasPressed('KeyR') || input.consumeClick()) {
        audio.sfx.click();
        startGame();
      }
      return;
    }

    if (game.state === 'paused') {
      if (input.wasPressed('KeyP') || input.wasPressed('Escape')) game.state = 'playing';
      return;
    }

    if (game.state === 'waveclear') {
      updateEnemies(game.enemies, game.enemyBullets, game.player, dt, game.w, game.h, game.wave, () => {});
      return;
    }

    // Playing.
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) { game.state = 'paused'; return; }
    if (input.wasPressed('Space') || input.wasPressed('KeyB')) useBomb();
    if (input.wasPressed('KeyM')) audio.toggleMute();

    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;

    spawnFromQueue(dt);
    const fired = updatePlayer(game.player, input, dt, game.w, game.h, firePlayerBullet);
    if (fired) fx.spawnTrail(game.player.x, game.player.y, '#35f0ff');
    updateEnemies(game.enemies, game.enemyBullets, game.player, dt, game.w, game.h, game.wave, () => {});

    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const b = game.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > game.w + 20 || b.y < -20 || b.y > game.h + 20) game.bullets.splice(i, 1);
    }
    for (let i = game.enemyBullets.length - 1; i >= 0; i--) {
      const b = game.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > game.w + 20 || b.y < -20 || b.y > game.h + 20) game.enemyBullets.splice(i, 1);
    }
    for (let i = game.powerups.length - 1; i >= 0; i--) {
      const pu = game.powerups[i];
      pu.bob += dt * 4;
      pu.x += pu.vx * dt;
      pu.y += pu.vy * dt + Math.sin(pu.bob) * 12 * dt;
      pu.life -= dt;
      if (pu.life <= 0) game.powerups.splice(i, 1);
    }

    collide();
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, game.h);
    g.addColorStop(0, '#070b24');
    g.addColorStop(0.6, '#05081a');
    g.addColorStop(1, '#03040d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, game.w, game.h);
    // Nebula blobs.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const blobs = [
      [0.22, 0.28, 260, 'rgba(80,40,160,0.20)'],
      [0.78, 0.62, 300, 'rgba(20,90,140,0.16)'],
      [0.55, 0.85, 220, 'rgba(160,40,90,0.12)'],
    ];
    for (const [bx, by, br, col] of blobs) {
      const rg = ctx.createRadialGradient(game.w * bx, game.h * by, 0, game.w * bx, game.h * by, br);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(game.w * bx - br, game.h * by - br, br * 2, br * 2);
    }
    ctx.restore();
    // Stars, drifting slowly downward, twinkling.
    for (const s of game.stars) {
      const sy = ((s.y + game.time * 0.008 * s.z) % 1) * game.h;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(game.time * 1.4 + s.tw));
      ctx.globalAlpha = a * s.z;
      ctx.fillStyle = '#cfe4ff';
      ctx.fillRect(s.x * game.w, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    const pad = 16;
    ctx.save();
    ctx.textBaseline = 'top';
    // Score, top centre.
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText('SCORE', game.w / 2, 10);
    ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#35f0ff';
    ctx.shadowBlur = 10;
    ctx.fillText(String(game.score).padStart(6, '0'), game.w / 2, 24);
    ctx.shadowBlur = 0;
    // Combo meter under the score.
    if (game.combo >= 2) {
      const mult = (1 + Math.min(game.combo, 24) * 0.25).toFixed(2).replace(/\.?0+$/, '');
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#ffd94d';
      ctx.fillText(`COMBO x${mult}  ·  ${game.combo} HITS`, game.w / 2, 58);
      ctx.fillStyle = 'rgba(255,217,77,0.35)';
      ctx.fillRect(game.w / 2 - 60, 78, 120, 4);
      ctx.fillStyle = '#ffd94d';
      ctx.fillRect(game.w / 2 - 60, 78, 120 * Math.max(0, game.comboTimer / 3), 4);
    }
    // Lives, top left corner, as little ships.
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText('LIVES', pad, 10);
    for (let i = 0; i < game.lives; i++) {
      const x = pad + 8 + i * 26;
      const y = 42;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#35f0ff';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Bombs under the lives.
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText('NOVA', pad, 62);
    for (let i = 0; i < game.bombs; i++) {
      ctx.fillStyle = '#ff4d7e';
      ctx.beginPath();
      ctx.arc(pad + 8 + i * 20, 88, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pad + 8 + i * 20, 88, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Wave, top right corner.
    ctx.textAlign = 'right';
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText('WAVE', game.w - pad, 10);
    ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffb02e';
    ctx.shadowBlur = 10;
    ctx.fillText(String(game.wave).padStart(2, '0'), game.w - pad, 24);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText(`BEST ${String(game.best).padStart(6, '0')}`, game.w - pad, 60);
    ctx.restore();
  }

  function drawBanner() {
    if (game.bannerTimer <= 0 || !game.waveBanner) return;
    const a = Math.min(1, game.bannerTimer / 0.4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#35f0ff';
    ctx.shadowBlur = 18;
    ctx.fillText(game.waveBanner, game.w / 2, game.h * 0.3);
    ctx.restore();
  }

  function drawTitle() {
    ctx.save();
    ctx.textAlign = 'center';
    const cx = game.w / 2;
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText('— AN ORIGINAL ARCADE GAME —', cx, game.h * 0.12);
    ctx.font = 'bold 84px "Segoe UI", Arial, sans-serif';
    const grad = ctx.createLinearGradient(cx - 320, 0, cx + 320, 0);
    grad.addColorStop(0, '#35f0ff');
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, '#b46bff');
    ctx.fillStyle = grad;
    ctx.shadowColor = '#35f0ff';
    ctx.shadowBlur = 30;
    ctx.fillText('NOVA DRIFT', cx, game.h * 0.26);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 19px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#dfe7ff';
    ctx.fillText('Blast the swarm. Chain the combo. Spend your bombs wisely.', cx, game.h * 0.38);
    ctx.font = '16px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#9fb0dd';
    ctx.fillText('WASD / arrows — fly      ·      mouse — aim      ·      hold click — fire', cx, game.h * 0.47);
    ctx.fillText('SPACE — nova bomb (clears the screen)      ·      graze enemy fire for +25', cx, game.h * 0.52);
    ctx.fillText('Close-range kills pay double. Splitters break apart. Stingers shoot back.', cx, game.h * 0.57);
    const pulse = 0.6 + 0.4 * Math.sin(game.time * 3.2);
    ctx.globalAlpha = pulse;
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('— CLICK TO LAUNCH —', cx, game.h * 0.68);
    ctx.globalAlpha = 1;
    if (game.best > 0) {
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#7f8fc4';
      ctx.fillText(`BEST SCORE  ${game.best}`, cx, game.h * 0.76);
    }
    ctx.restore();
  }

  function drawGameOver() {
    ctx.save();
    ctx.fillStyle = 'rgba(3,4,13,0.62)';
    ctx.fillRect(0, 0, game.w, game.h);
    ctx.textAlign = 'center';
    const cx = game.w / 2;
    ctx.font = 'bold 64px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ff4d7e';
    ctx.shadowColor = '#ff4d7e';
    ctx.shadowBlur = 26;
    ctx.fillText('MISSION OVER', cx, game.h * 0.2);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7f8fc4';
    ctx.fillText('FINAL SCORE', cx, game.h * 0.31);
    ctx.font = 'bold 56px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#35f0ff';
    ctx.shadowBlur = 16;
    ctx.fillText(String(game.score), cx, game.h * 0.42);
    ctx.shadowBlur = 0;
    ctx.font = '19px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#dfe7ff';
    ctx.fillText(`Wave reached: ${game.wave}      ·      Ships destroyed: ${game.kills}      ·      Best combo: x${(1 + Math.min(game.comboBest, 24) * 0.25).toFixed(2).replace(/\.?0+$/, '')}`, cx, game.h * 0.55);
    ctx.fillText(`Graze bonuses: ${game.grazeCount}      ·      Best score: ${game.best}`, cx, game.h * 0.60);
    const pulse = 0.6 + 0.4 * Math.sin(game.time * 3.2);
    ctx.globalAlpha = pulse;
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('PRESS R OR CLICK TO FLY AGAIN', cx, game.h * 0.72);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(3,4,13,0.6)';
    ctx.fillRect(0, 0, game.w, game.h);
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', game.w / 2, game.h * 0.42);
    ctx.font = '17px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#9fb0dd';
    ctx.fillText('Press P to resume', game.w / 2, game.h * 0.52);
    ctx.restore();
  }

  function drawBullets() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of game.bullets) {
      ctx.shadowColor = '#35f0ff';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#aef7ff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPowerups() {
    for (const pu of game.powerups) {
      ctx.save();
      ctx.translate(pu.x, pu.y + Math.sin(pu.bob) * 3);
      ctx.shadowColor = pu.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = pu.color;
      ctx.beginPath();
      ctx.arc(0, 0, pu.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#04101a';
      ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pu.kind[0].toUpperCase(), 0, 1);
      ctx.restore();
      ctx.save();
      ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pu.color;
      ctx.fillText(pu.label, pu.x, pu.y + 24);
      ctx.restore();
    }
  }

  function draw() {
    ctx.save();
    if (game.shake > 0) {
      ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
    }
    drawBackground();
    if (game.state !== 'title') {
      drawPowerups();
      drawEnemies(ctx, game.enemies);
      drawEnemyBullets(ctx, game.enemyBullets);
      drawBullets();
      drawPlayer(ctx, game.player, game.time);
      fx.draw(ctx);
      drawHud();
      drawBanner();
    } else {
      drawEnemies(ctx, game.enemies);
      fx.draw(ctx);
      drawTitle();
    }
    if (game.state === 'gameover') drawGameOver();
    if (game.state === 'paused') drawPaused();
    ctx.restore();
    if (game.flash > 0) {
      ctx.fillStyle = `rgba(255,80,90,${game.flash * 0.45})`;
      ctx.fillRect(0, 0, game.w, game.h);
    }
    // Low-lives warning vignette.
    if (game.state === 'playing' && game.lives === 1) {
      const vg = ctx.createRadialGradient(game.w / 2, game.h / 2, game.h * 0.32, game.w / 2, game.h / 2, game.h * 0.72);
      vg.addColorStop(0, 'rgba(255,40,60,0)');
      vg.addColorStop(1, `rgba(255,40,60,${0.10 + 0.08 * Math.sin(game.time * 4)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, game.w, game.h);
    }
  }

  let last = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    if (!game.frozen) update(dt);
    draw();
    input.endFrame();
    window.requestAnimationFrame(frame);
  }

  function start() {
    window.requestAnimationFrame(frame);
  }

  return {
    game, start, startGame, startWave, useBomb, gameOver, saveBest,
    // Exposed for the screenshot stager (shots.js) and tests.
    get state() { return game.state; },
    setState(s) { game.state = s; },
  };
}
