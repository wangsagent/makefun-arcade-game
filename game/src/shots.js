// Screenshot staging for NOVA DRIFT.
// When the page is opened with ?shot=title|play|storm|over, this drives the
// game through its own public functions into a real gameplay state, plays it
// with a simple autopilot for a few seconds, then freezes the frame so a
// headless browser can capture a deterministic render of the game's own code.
// Without ?shot the game plays normally and this module does nothing.
import { createEnemy } from './enemies.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function applyShotMode(api, game) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return;
  const seed = Number(params.get('seed') || 7);
  Math.random = mulberry32(seed);

  const input = game.input;
  const player = game.player;
  const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];

  function setMove(dx, dy) {
    for (const k of MOVE_KEYS) input.keys.delete(k);
    if (dy < -0.3) input.keys.add('KeyW');
    if (dy > 0.3) input.keys.add('KeyS');
    if (dx < -0.3) input.keys.add('KeyA');
    if (dx > 0.3) input.keys.add('KeyD');
  }

  function autopilot() {
    // Aim at the nearest enemy and keep a fighting distance from it.
    let nearest = null;
    let nd = Infinity;
    for (const e of game.enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < nd) { nd = d; nearest = e; }
    }
    if (nearest) {
      input.mouse.x = nearest.x;
      input.mouse.y = nearest.y;
      input.mouse.down = true;
      let tx;
      let ty;
      if (nd < 150) {
        // Too close: back away from the threat.
        tx = player.x + (player.x - nearest.x);
        ty = player.y + (player.y - nearest.y);
      } else {
        // Circle in toward a firing lane.
        tx = nearest.x + (player.x - nearest.x) * 0.35;
        ty = nearest.y + (player.y - nearest.y) * 0.35;
      }
      setMove(Math.sign(tx - player.x), Math.sign(ty - player.y));
    } else {
      input.mouse.x = game.w / 2;
      input.mouse.y = game.h * 0.3;
      input.mouse.down = false;
      setMove(Math.sign(game.w / 2 - player.x), Math.sign(game.h / 2 - player.y));
    }
  }

  let freezeAfter = 2;
  let started = false;
  let t0 = 0;

  if (shot === 'title') {
    freezeAfter = 1.6;
  } else if (shot === 'play') {
    freezeAfter = 2.2;
  } else if (shot === 'storm') {
    freezeAfter = 2.4;
  } else if (shot === 'over') {
    freezeAfter = 2.2;
  } else {
    return;
  }

  function stagePlay() {
    // Open with a little action already on screen: two chasers and a
    // spinner join the normal wave-1 trickle, through the game's own factory.
    const extra = [
      createEnemy('chaser', 200 + Math.random() * (game.w - 400), 120, 1),
      createEnemy('chaser', 200 + Math.random() * (game.w - 400), 160, 1),
      createEnemy('chaser', 200 + Math.random() * (game.w - 400), 220, 1),
      createEnemy('spinner', 200 + Math.random() * (game.w - 400), 200, 1),
      createEnemy('spinner', 200 + Math.random() * (game.w - 400), 260, 1),
    ];
    game.enemies.push(...extra);
  }

  function stageStorm() {
    // A busy wave-5 field: spawn one of each threat type through the game's
    // own enemy factory, at scattered positions.
    game.wave = 5;
    game.score = 8450;
    game.combo = 6;
    game.comboTimer = 2.5;
    game.bombs = 2;
    game.lives = 2;
    game.spawnQueue = [];
    game.enemies = [];
    const types = ['chaser', 'chaser', 'spinner', 'splitter', 'stinger', 'chaser', 'spinner', 'chaser', 'splitter', 'stinger'];
    for (const t of types) {
      const x = 120 + Math.random() * (game.w - 240);
      const y = 110 + Math.random() * (game.h - 280);
      game.enemies.push(createEnemy(t, x, y, 5));
    }
    game.waveBanner = 'WAVE 5';
    game.bannerTimer = 1.2;
  }

  function driver() {
    if (game.frozen) return;
    if (!started) {
      started = true;
      t0 = game.time;
      if (shot === 'title') {
        // Title screen: let the attract mode drift for a moment.
      } else if (shot === 'play') {
        api.startGame();
        stagePlay();
      } else if (shot === 'storm') {
        api.startGame();
        stageStorm();
      } else if (shot === 'over') {
        api.startGame();
        game.score = 12450;
        game.wave = 6;
        game.kills = 87;
        game.grazeCount = 12;
        game.comboBest = 14;
        game.lives = 1;
      }
    }
    // All timing uses the game's own clock: under a headless browser's
    // virtual time the frame timestamps jump in big steps, so wall time
    // would freeze the frame before the game has played at all.
    const played = game.time - t0;
    if (shot === 'play' || shot === 'storm') autopilot();
    if (shot === 'over' && played > 0.6 && game.state === 'playing') {
      api.gameOver();
      game.fx.spawnExplosion(player.x, player.y, '#35f0ff', 42, 340);
    }
    if (played >= freezeAfter) {
      game.frozen = true;
      document.title = `NOVA DRIFT [frozen gameTime=${game.time.toFixed(2)} state=${game.state} score=${game.score} enemies=${game.enemies.length}]`;
      return;
    }
    window.requestAnimationFrame(driver);
  }

  window.requestAnimationFrame(driver);
}
