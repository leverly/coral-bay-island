/* ================================================================== */
/*  环境音与载具音效（纯 WebAudio 程序合成，无外部资源）                 */
/*  - 海浪：多层带通噪声 + 慢速涌浪调制（随离岸距离/听者位置变化）       */
/*  - 风：高频噪声带通，随步行奔跑/骑乘速度增大                          */
/*  - 人群：极轻的低频带通噪声，园区内可闻                                */
/*  - 脚步：沙/草/石不同音色的短噪声脉冲，按步频触发                      */
/*  - 摩托艇引擎：锯齿+方波+噪声，随速度变调                              */
/* ================================================================== */

function makeNoiseBuffer(ctx, seconds = 2) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // 轻柔的低通整形，避免刺耳
    last = last * 0.82 + white * 0.18;
    d[i] = white * 0.55 + last * 1.5;
  }
  return buf;
}

export function createCarpetFx() {
  let ctx = null;
  let master = null;
  let waveGain = null, waveFilter = null;
  let windGain = null, windFilter = null;
  let crowdGain = null;
  let engine = null; // { osc, osc2, noise, filter, gain }
  let musicGain = null, musicOscs = null;
  let musicOn = true, musicVolume = 0.5;
  let musicNext = 0, musicStep = 0;
  let enabled = true;
  let volume = 1.0;
  let started = false;
  let stepNoise;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9 * volume;
      master.connect(ctx.destination);

      const buf = makeNoiseBuffer(ctx, 3);
      stepNoise = makeNoiseBuffer(ctx, 0.35);

      // 海浪：低通噪声 + 涌浪 LFO
      {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 0.4;
        const g = ctx.createGain();
        g.gain.value = 0.0;
        // 涌浪：用另一个慢速噪声调制增益
        const lfo = ctx.createBufferSource();
        lfo.buffer = buf; lfo.loop = true; lfo.playbackRate.value = 0.09;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.12;
        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(); lfo.start();
        waveGain = g; waveFilter = f;
      }
      // 风：带通噪声
      {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true; src.playbackRate.value = 1.6;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5;
        const g = ctx.createGain();
        g.gain.value = 0.0;
        src.connect(f); f.connect(g); g.connect(master);
        src.start();
        windGain = g; windFilter = f;
      }
      // 人群：更轻、更低
      {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true; src.playbackRate.value = 0.7;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 0.35;
        const g = ctx.createGain();
        g.gain.value = 0.0;
        src.connect(f); f.connect(g); g.connect(master);
        src.start();
        crowdGain = g;
      }
      // 引擎：常驻但静音，骑乘摩托艇时拉起
      {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth'; osc.frequency.value = 55;
        const osc2 = ctx.createOscillator();
        osc2.type = 'square'; osc2.frequency.value = 82.5;
        const noise = ctx.createBufferSource();
        noise.buffer = buf; noise.loop = true;
        const nf = ctx.createBiquadFilter();
        nf.type = 'bandpass'; nf.frequency.value = 420; nf.Q.value = 0.8;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 0.7;
        const g = ctx.createGain();
        g.gain.value = 0.0;
        osc.connect(filter); osc2.connect(filter);
        noise.connect(nf); nf.connect(filter);
        filter.connect(g); g.connect(master);
        osc.start(); osc2.start(); noise.start();
        engine = { osc, osc2, noise, filter, gain: g };
      }
      // 极轻的程序化海滨小调（三角波和弦垫底，黄昏/庆典时更明显；可通过设置开关）
      {
        const g = ctx.createGain();
        g.gain.value = 0.0;
        g.connect(master);
        musicGain = g;
        musicOscs = [];
        const notes = [261.63, 329.63, 392.0, 493.88]; // Cmaj7
        for (const f of notes) {
          const o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = f;
          const og = ctx.createGain();
          og.gain.value = 0.0;
          o.connect(og); og.connect(g);
          o.start();
          musicOscs.push({ osc: o, gain: og, base: f });
        }
        musicNext = ctx.currentTime;
      }
      started = true;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // 轻量背景和弦轮换（C → Am → F → G，每 6 秒换一次，极低音量）
  function tickMusic(now, targetGain) {
    if (!musicGain || !musicOscs) return;
    musicGain.gain.setTargetAtTime(musicOn ? targetGain : 0, now, 0.4);
    if (now >= musicNext - 0.05) {
      const prog = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 369.99],
      ];
      const chord = prog[musicStep % prog.length];
      musicStep++;
      musicOscs.forEach((m, i) => {
        m.osc.frequency.setTargetAtTime(chord[i], now, 0.5);
        m.gain.gain.setTargetAtTime(0.016 * musicVolume, now, 0.5);
      });
      musicNext = now + 6;
    }
  }
  function setMusic(on, vol) {
    musicOn = !!on;
    if (vol !== undefined) musicVolume = Math.max(0, Math.min(1, vol));
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }
  // 首次用户手势解锁
  if (typeof window !== 'undefined') {
    const once = () => { unlock(); window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); };
    window.addEventListener('pointerdown', once, { passive: true });
    window.addEventListener('keydown', once);
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master && ctx) master.gain.setTargetAtTime(0.9 * volume, ctx.currentTime, 0.05);
  }
  function setEnabled(v) {
    enabled = !!v;
    if (master && ctx) master.gain.setTargetAtTime(enabled ? 0.9 * volume : 0, ctx.currentTime, 0.08);
  }

  function footstep(strength = 1, surface = 'sand') {
    if (!ctx || !enabled || ctx.state !== 'running') return;
    const c = ctx, t0 = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = stepNoise;
    const f = c.createBiquadFilter();
    const g = c.createGain();
    if (surface === 'metal') { f.type = 'bandpass'; f.frequency.value = 2350; f.Q.value = 3.5; }
    else if (surface === 'stone') { f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.4; }
    else if (surface === 'wood') { f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.1; }
    else if (surface === 'grass') { f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.5; }
    else { f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.4; } // sand
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.14 * strength, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0, Math.random() * 0.18); src.stop(t0 + 0.14);
  }

  /**
   * 每帧调用：
   * state = { mode, speed, running, nitro, boost }
   */
  function update(dt, elapsed, state = {}) {
    if (!started) return;
    if (ctx.state !== 'running') return;
    const mode = state.mode || 'walk';
    const now = ctx.currentTime;
    const smooth = (param, value, tau = 0.15) => param.setTargetAtTime(value, now, tau);

    // 海浪：始终存在；骑乘时略降（风噪为主）
    const fast = mode === 'jetski' || mode === 'coaster' || mode === 'zipline' || mode === 'skyglider' || mode === 'maglev';
    const park = state.island === 'coral';
    const rushing = state.rushing || 0;
    smooth(waveGain.gain, fast ? 0.085 : park ? 0.22 : 0.13 + .23 * rushing, 0.4);
    smooth(waveFilter.frequency, 520 + 1820 * rushing + Math.sin(elapsed * 0.23) * 140, 0.5);

    // 风：步行奔跑/骑乘速度
    const sp = Math.min(1, state.speed || 0);
    const windTarget = mode === 'walk' ? (state.running ? 0.08 : 0.022)
      : fast ? 0.075 + sp * 0.19 : state.gliding || mode === 'highline' ? 0.12 : 0.02;
    smooth(windGain.gain, enabled ? windTarget : 0, 0.25);
    smooth(windFilter.frequency, 700 + sp * 1400 + (state.boost ? 500 : 0), 0.2);

    // 人群：步行在园内轻微，其余淡出
    smooth(crowdGain.gain, park && mode === 'walk' ? 0.045 : 0.0, 0.5);

    // 引擎：摩托艇
    if (mode === 'jetski' && engine) {
      const freq = 52 + sp * 110 + (state.nitro ? 22 : 0);
      smooth(engine.osc.frequency, freq, 0.08);
      smooth(engine.osc2.frequency, freq * 1.5, 0.08);
      smooth(engine.filter.frequency, 380 + sp * 1500 + (state.nitro ? 500 : 0), 0.1);
      smooth(engine.gain.gain, 0.09 + sp * 0.08 + (state.nitro ? 0.04 : 0), 0.1);
    } else if (engine) {
      smooth(engine.gain.gain, 0, 0.2);
    }

    // 背景和弦：步行时很轻，黄昏/庆典更可闻（由 main 传入)
    tickMusic(now, mode === 'walk' ? 0.5 : mode === 'wheel' || mode === 'carousel' ? 0.8 : 0.35);

    if (mode === 'walk' && (state.footfall || state.landed)) {
      footstep(state.landed ? 1.25 : Math.min(1, sp + 0.3), state.surface);
    }
  }

  return { update, unlock, setVolume, setEnabled, footstep, setMusic };
}
