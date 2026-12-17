/* ================================================================== */
/*  轻量 WebAudio 合成音效（无外部资源）                                */
/* ================================================================== */

export function createSfx() {
  let ctx = null;
  let master = null;
  let volume = 1.0;
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master && ctx) master.gain.value = 0.3 * volume;
    if (ctx) unlock();
  }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.3 * volume;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, { dur = 0.16, type = 'sine', vol = 0.5, at = 0, slide = null } = {}) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  return {
    unlock,
    setVolume,
    click() {
      unlock();
      tone(640, { dur: 0.07, type: 'triangle', vol: 0.22 });
    },
    deny() {
      unlock();
      tone(220, { dur: 0.12, type: 'square', vol: 0.18 });
      tone(165, { dur: 0.18, type: 'square', vol: 0.18, at: 0.11 });
    },
    ticket() {
      unlock();
      tone(880, { dur: 0.08, type: 'triangle', vol: 0.28 });
      tone(1174.66, { dur: 0.14, type: 'triangle', vol: 0.28, at: 0.07 });
      tone(1567.98, { dur: 0.2, type: 'sine', vol: 0.24, at: 0.14 });
    },
    turnstile() {
      unlock();
      tone(300, { dur: 0.22, type: 'sawtooth', vol: 0.12, slide: 460 });
    },
    experience(kind, note = 0) {
      unlock();
      if (kind === 'bird') {
        tone(1640, { slide: 2680, dur: 0.17, vol: 0.2 });
        tone(2400, { slide: 1920, at: 0.17, dur: 0.16, vol: 0.18 });
        tone(2050, { slide: 2920, at: 0.42, dur: 0.13, vol: 0.11 });
      } else if (kind === 'harp') {
        const f = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25][note] ?? 440;
        tone(f, { dur: 1.95, vol: 0.39 });
        tone(2 * f, { dur: 0.82, vol: 0.19 });
        tone(3 * f, { dur: 0.37, vol: 0.07 });
      } else if (kind === 'whale') {
        for (const octave of [1, 2]) {
          tone(112 * octave, { slide: 204 * octave, dur: 1.45, vol: 0.34 / octave });
          tone(197 * octave, { slide: 78 * octave, at: 0.96, dur: 2.6, vol: 0.32 / octave });
        }
      } else if (kind === 'sonar') {
        [0, 0.28, 0.56].forEach((at, i) => tone(970, { slide: 908, at, dur: 0.58, vol: 0.33 / (1 + 2 * i) }));
      } else if (kind === 'servo') {
        tone(155, { type: 'triangle', slide: 370, dur: 0.56, vol: 0.25 });
        tone(710, { slide: 360, at: 0.35, dur: 0.13, vol: 0.09 });
      } else if (kind === 'clay') {
        tone(174, { slide: 72, dur: 0.21, vol: 0.4 });
        tone(335, { slide: 180, at: 0.06, dur: 0.11, vol: 0.13 });
      } else if (kind === 'gong') {
        [194, 293, 399, 613, 918, 1435].forEach((f, i) => {
          tone(f, { slide: f * 1.024, dur: 2.2 / (1 + i * 0.42), vol: 0.28 / (1 + i * 0.33) });
        });
      } else if (kind === 'bell') {
        // 钟体不同振型的余音，越高的泛音衰减越快。
        [107, 216, 255, 328, 434, 592, 926].forEach((f, i) => {
          tone(f, { dur: 5 / (1 + i * 0.42), vol: 0.46 / (1 + i * 0.45) });
        });
      } else if (kind === 'water') {
        [480, 695, 530, 880, 610].forEach((f, i) => {
          tone(f, { slide: f * 1.58, at: i * 0.065, dur: 0.125, vol: 0.13 });
        });
      } else if (kind === 'pulse') {
        tone(140, { slide: 68, dur: 0.28, vol: 0.5 });
        tone(740, { slide: 980, type: 'triangle', dur: 0.18, vol: 0.25 });
      } else if (kind === 'chime') {
        [587, 880, 1175, 1479].forEach((f, i) => tone(f, { at: i * 0.06, dur: 1.2, vol: 0.22 }));
      } else {
        const c = ensure();
        if (!c) return;
        const steam = kind === 'steam';
        const dur = steam ? 3.5 : kind === 'rumble' ? 2.4 : 1.1;
        const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
        const samples = buf.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
        src.buffer = buf;
        const t = c.currentTime;
        filter.type = steam ? 'bandpass' : 'lowpass';
        filter.frequency.value = steam ? 3600 : kind === 'fire' ? 1800 : kind === 'air' ? 900 : 240;
        filter.frequency.exponentialRampToValueAtTime(steam ? 620 : 85, t + dur);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(steam || kind === 'air' ? 0.45 : 1, t + (steam ? 0.38 : 0.1));
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(filter).connect(gain).connect(master);
        src.start();
      }
    },
    pickup() {
      unlock();
      tone(880, { dur: 0.12, type: 'sine', vol: 0.38 });
      tone(1320, { dur: 0.2, type: 'sine', vol: 0.32, at: 0.07 });
    },
    reward() {
      unlock();
      [523.25, 659.25, 783.99].forEach((f, i) => tone(f, { dur: 0.22, type: 'triangle', vol: 0.32, at: i * 0.09 }));
    },
    fanfare() {
      unlock();
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(f, { dur: 0.28, type: 'triangle', vol: 0.34, at: i * 0.11 });
        tone(f / 2, { dur: 0.3, type: 'sine', vol: 0.18, at: i * 0.11 });
      });
    },
    collectAll() {
      unlock();
      [659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => tone(f, { dur: 0.3, type: 'triangle', vol: 0.34, at: i * 0.1 }));
    },
    gate(perfect = false) {
      unlock();
      if (perfect) {
        tone(1046.5, { dur: 0.1, type: 'triangle', vol: 0.34 });
        tone(1567.98, { dur: 0.16, type: 'sine', vol: 0.28, at: 0.05 });
      } else {
        tone(880, { dur: 0.09, type: 'triangle', vol: 0.28 });
      }
    },
    hit() {
      unlock();
      tone(150, { dur: 0.2, type: 'sawtooth', vol: 0.34, slide: 60 });
      tone(90, { dur: 0.26, type: 'square', vol: 0.22, slide: 40 });
    },
    crash() {
      unlock();
      tone(180, { dur: 0.5, type: 'sawtooth', vol: 0.4, slide: 40 });
      tone(70, { dur: 0.6, type: 'square', vol: 0.3, slide: 30, at: 0.05 });
    },
  };
}
