import { createIslandMusic } from './islandMusic.js';

// 听辨音高、曲调和钟声时，为项目本身的声音留足空间。
const listening = new Set(['dream_echo', 'dream_harp', 'cloudveil_kunqu', 'cloudveil_bell']);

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
  let engine = null; // { osc, osc2, noise, filter, gain }
  let music, island = null;
  let musicOn = true, musicVolume = .85, musicMix = 1;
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
      master.gain.value = enabled ? 0.9 * volume : 0;
      master.connect(ctx.destination);

      const buf = makeNoiseBuffer(ctx, 3);
      stepNoise = makeNoiseBuffer(ctx, 0.35);

      // 水流声由相机到急流和瀑布的距离控制，零增益时完全静音
      {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 0.4;
        const g = ctx.createGain();
        g.gain.value = 0.0;
        src.connect(f); f.connect(g); g.connect(master);
        src.start();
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
      music = createIslandMusic(ctx, master);
      syncMusic();
      started = true;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function mixMusic() {
    music?.setLevel(musicOn ? musicVolume ** 2 * musicMix : 0);
  }
  function syncMusic() {
    mixMusic();
    music?.select(musicOn ? island : null);
  }
  function setIsland(id) {
    island = id;
    syncMusic();
  }
  function setMusic(on, vol) {
    musicOn = !!on;
    if (vol !== undefined) musicVolume = Math.max(0, Math.min(1, vol));
    syncMusic();
  }

  function unlock() {
    const c = ensure();
    if (c && (c.state === 'suspended' || c.state === 'interrupted')) c.resume().catch(() => {});
  }
  // 首次手势解锁，切到后台暂停。移动设备从系统音频中断恢复时也允许再次解锁。
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend().catch(() => {});
      else unlock();
    });
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (master && ctx) master.gain.setTargetAtTime(enabled ? 0.9 * volume : 0, ctx.currentTime, 0.05);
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
   * state = { mode, speed, project, rushing, nitro, boost, surface, footfall, landed }
   */
  function update(dt, elapsed, state = {}) {
    if (!started) return;
    if (ctx.state !== 'running') return;
    const mode = state.mode || 'walk';
    const now = ctx.currentTime;
    const smooth = (param, value, tau = 0.15) => param.setTargetAtTime(value, now, tau);

    const fast = mode === 'jetski' || mode === 'coaster' || mode === 'zipline' || mode === 'skyglider' || mode === 'maglev';
    const rushing = Math.min(1, Math.max(0, state.rushing || 0));
    smooth(waveGain.gain, .085 * rushing, .35);
    smooth(waveFilter.frequency, 520 + 1580 * rushing + Math.sin(elapsed * .23) * 140, .5);

    // 散步和停留时没有固定风声。高速项目随速度起风，滑翔和高线保留轻微风感。
    const sp = Math.min(1, Math.max(0, state.speed || 0));
    const windTarget = fast ? .058 * sp : state.project === 'emerald_paraglide' || mode === 'highline' ? .024 : 0;
    smooth(windGain.gain, windTarget, .25);
    smooth(windFilter.frequency, 700 + sp * 1400 + (state.boost ? 500 : 0), .2);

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

    musicMix = listening.has(state.project) ? .16 : mode === 'experience' ? .65 : fast ? .8 : 1;
    mixMusic();

    if (mode === 'walk' && (state.footfall || state.landed)) {
      footstep(state.landed ? 1.25 : Math.min(1, sp + 0.3), state.surface);
    }
  }

  return { update, unlock, setVolume, setEnabled, footstep, setMusic, setIsland };
}
