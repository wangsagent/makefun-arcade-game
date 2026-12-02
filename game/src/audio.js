// Synthesised sound effects and a small bass loop for NOVA DRIFT.
// Everything is generated with the Web Audio API: no audio files, no network.
// All calls are safe before the audio context exists (for example in a
// screenshot run): they simply do nothing until the player first interacts.
export function createAudio() {
  let ctx = null;
  let master = null;
  let musicTimer = null;
  let musicStep = 0;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.3, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  const sfx = {
    shoot() { tone(880, 0.07, 'square', 0.10, 220); },
    enemyDie() { noise(0.22, 0.30, 900); tone(220, 0.18, 'sawtooth', 0.16, 40); },
    playerHit() { noise(0.4, 0.45, 500); tone(160, 0.4, 'sawtooth', 0.25, 30); },
    pickup() { tone(660, 0.09, 'sine', 0.22, 990); tone(990, 0.12, 'sine', 0.18, 1320, 0.07); },
    bomb() { noise(0.7, 0.5, 300); tone(90, 0.6, 'sine', 0.35, 28); },
    waveClear() { tone(523, 0.12, 'triangle', 0.22); tone(659, 0.12, 'triangle', 0.22, null, 0.1); tone(784, 0.2, 'triangle', 0.24, null, 0.2); },
    waveStart() { tone(392, 0.12, 'triangle', 0.2); tone(523, 0.16, 'triangle', 0.2, null, 0.1); },
    gameOver() { tone(392, 0.25, 'triangle', 0.22); tone(311, 0.25, 'triangle', 0.22, null, 0.22); tone(233, 0.5, 'triangle', 0.24, null, 0.44); },
    graze() { tone(1568, 0.05, 'sine', 0.10); },
    click() { tone(1200, 0.04, 'sine', 0.12); },
  };

  // A quiet 8-step bass pulse, scheduled with a lookahead timer.
  const bassLine = [55, 0, 55, 65.4, 55, 0, 82.4, 73.4];
  function startMusic() {
    if (!ensure() || musicTimer) return;
    musicStep = 0;
    musicTimer = window.setInterval(() => {
      if (muted || !ctx) return;
      const freq = bassLine[musicStep % bassLine.length];
      if (freq) tone(freq, 0.22, 'triangle', 0.10);
      if (musicStep % 4 === 2) tone(440, 0.05, 'sine', 0.03);
      musicStep++;
    }, 240);
  }

  function stopMusic() {
    if (musicTimer) { window.clearInterval(musicTimer); musicTimer = null; }
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { unlock, sfx, startMusic, stopMusic, toggleMute };
}
