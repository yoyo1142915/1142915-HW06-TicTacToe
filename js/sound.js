// 以 Web Audio 即時合成:背景輕音樂 + 音效(不需要任何音檔)
const Sound = (() => {
  let ctx, master, musicGain, sfxGain, delay, noiseBuf, timer = null;
  let nextTime = 0, step = 0;
  let musicOn = true, sfxOn = true;
  const MUSIC_VOL = 0.55;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  // Cmaj7 → Am7 → Fmaj7 → G(add),每和弦 4 秒
  const CHORDS = [[48,55,59,64],[45,52,57,60],[41,48,52,57],[43,50,55,59]];
  const ARP = [0,2,1,3,2,1,3,2];

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = MUSIC_VOL; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 1; sfxGain.connect(master);
    delay = ctx.createDelay(1); delay.delayTime.value = 0.375;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    delay.connect(fb); fb.connect(delay); delay.connect(musicGain);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.08, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function pad(t, notes, dur) {
    notes.forEach(m => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = mtof(m);
      f.type = 'lowpass'; f.frequency.value = 800;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.07, t + 1.2);
      g.gain.linearRampToValueAtTime(0, t + dur + 1.2);
      o.connect(f); f.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + dur + 1.3);
    });
  }

  function pluck(t, m) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = mtof(m);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.08, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); g.connect(musicGain); g.connect(delay);
    o.start(t); o.stop(t + 1.3);
  }

  function schedule() {
    while (nextTime < ctx.currentTime + 1.5) {
      const bar = Math.floor(step / 8) % 4, s = step % 8;
      if (s === 0) pad(nextTime, CHORDS[bar], 4);
      if (Math.random() < 0.8) pluck(nextTime, CHORDS[bar][ARP[s]] + 12);
      nextTime += 0.5; step++;
    }
  }

  function startMusic() {
    if (!ctx || timer) return;
    nextTime = ctx.currentTime + 0.1; step = 0;
    musicGain.gain.setTargetAtTime(MUSIC_VOL, ctx.currentTime, 0.3);
    timer = setInterval(schedule, 250); schedule();
  }
  function stopMusic() {
    if (!ctx) return;
    clearInterval(timer); timer = null;
    musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  }

  function tone(type, f1, f2, t, dur, vol, cutoff) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; o.connect(f); node = f; }
    node.connect(g); g.connect(sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function duck(seconds) {
    if (!musicOn || !ctx) return;
    const now = ctx.currentTime;
    musicGain.gain.setTargetAtTime(0.12, now, 0.05);
    musicGain.gain.setTargetAtTime(MUSIC_VOL, now + seconds, 0.6);
  }

  return {
    unlock() {
      init();
      const go = () => { if (musicOn) startMusic(); };
      if (ctx.state === 'suspended') ctx.resume().then(go);
      else go();
    },
    setMusic(on) { musicOn = on; on ? startMusic() : stopMusic(); },
    setSfx(on) { sfxOn = on; },

    // 放下棋子的「叩」聲
    place(mark) {
      if (!sfxOn || !ctx) return;
      const t = ctx.currentTime;
      tone('sine', mark === 'X' ? 230 : 280, 70, t, 0.16, 0.55);
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = 1400;
      g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      n.connect(f); f.connect(g); g.connect(sfxGain); n.start(t);
    },
    win() {
      if (!sfxOn || !ctx) return;
      duck(3);
      const t = ctx.currentTime + 0.05;
      [72, 76, 79, 84, 88].forEach((m, i) => tone('triangle', mtof(m), 0, t + i * 0.11, 0.5, 0.22));
      [72, 76, 79, 84].forEach(m => tone('sine', mtof(m), 0, t + 0.6, 1.2, 0.15));
    },
    lose() {
      if (!sfxOn || !ctx) return;
      duck(3);
      const t = ctx.currentTime + 0.05;
      [67, 64, 60, 55].forEach((m, i) => tone('sawtooth', mtof(m), mtof(m) * 0.97, t + i * 0.24, 0.45, 0.16, 700));
      tone('sawtooth', 110, 52, t + 1.0, 1.0, 0.2, 500);
    },
    draw() {
      if (!sfxOn || !ctx) return;
      const t = ctx.currentTime + 0.05;
      [64, 60].forEach((m, i) => tone('sine', mtof(m), 0, t + i * 0.2, 0.5, 0.2));
    }
  };
})();
