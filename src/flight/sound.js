const unit = value => Math.min(1, Math.max(0, Number(value) || 0));
const minInterval = {
  gun: 0.045, hit: 0.045, damage: 0.07, click: 0.045, win: 1.9,
  perfect: 0.08, roll: 0.12, lock: 0.12, boost: 0.14, intercept: 0.08,
  rocket: 0.08, bomb: 0.12, explosion: 0.08, enemyFire: 0.12,
};
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const WORLD_WIDTH = 1900;

export function createFlightSound() {
  let ctx, master, mix, canopy, bed, noise, buffet, burner;
  let volume = 0.65, paused = false, disposed = false;
  let rpm = 0, nextMix = 0, nextCue = 0, cue = '';
  let lastCue = -Infinity;
  const engines = [];
  const lastPlay = new Map();
  const targets = new WeakMap();
  const spatialNodes = new Set();

  function gain(output, level = 0) {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(output);
    return node;
  }

  function filter(output, type, frequency, q) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(output);
    return node;
  }

  function air(output, type, frequency, q) {
    const level = gain(output);
    const band = filter(level, type, frequency, q);
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(band);
    source.start(0, Math.random() * noise.duration);
    return { frequency: band.frequency, level: level.gain };
  }

  function build() {
    master = gain(ctx.destination);
    // 所有声部共用软限幅，保留小信号的动态，重叠爆炸也留有峰值余量。
    const limiter = ctx.createWaveShaper();
    limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 1024 - 1;
      return Math.abs(x) <= 0.4 ? x : Math.sign(x) * (0.4 + 0.44 * Math.tanh((Math.abs(x) - 0.4) / 0.44));
    });
    limiter.connect(master);
    mix = filter(limiter, 'highpass', 28, -3);
    // 座舱只隔绝外部物理声，耳机中的航电提示不经过舱盖。
    canopy = filter(mix, 'lowpass', 11500, -3);
    bed = gain(canopy);

    // 固定噪声采样率，避免高采样率声卡上的低频能量变小。短音效也复用此缓冲。
    noise = ctx.createBuffer(1, 4 * 24000, 24000);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    // 轴频、低阶机械谐波和叶片通过频率由同一转速驱动。
    const partials = new Float32Array(19);
    partials.set([0, 1, 0.38, 0.18, 0.07]);
    partials[9] = 0.19;
    partials[18] = 0.07;
    const rotor = ctx.createPeriodicWave(new Float32Array(partials.length), partials);
    for (const side of [-1, 1]) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side * 0.54;
      pan.connect(bed);
      const shaft = ctx.createOscillator();
      const level = gain(pan);
      shaft.setPeriodicWave(rotor);
      shaft.frequency.value = 49;
      shaft.detune.value = side * 13;
      shaft.connect(level);
      shaft.start();
      engines.push({
        shaft: shaft.frequency, level: level.gain,
        exhaust: air(pan, 'lowpass', 210, 0),
        turbine: air(pan, 'bandpass', 520, 2.5),
        wind: air(pan, 'bandpass', 930, 0.62),
      });
    }
    burner = air(bed, 'lowpass', 145, 2);
    buffet = air(bed, 'bandpass', 105, 0.8);
    applyVolume();
  }

  // 物理事件按世界 X 定位，提示音仍留在座舱中心，形成 2.5D 声场。
  function spatial(output, event, spread = 1) {
    if (!ctx || !event || !Number.isFinite(event.x)) return output;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-.78, Math.min(.78, event.x / (WORLD_WIDTH * .5) * spread));
    pan.connect(output);
    spatialNodes.add(pan);
    return pan;
  }

  // 只有用户输入的处理函数调用此入口；更新、滑杆和音效都不主动唤醒设备。
  function unlock() {
    if (disposed) return;
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      try {
        ctx = new Audio();
        build();
      } catch {
        ctx?.close().catch(() => {});
        ctx = null;
        engines.length = 0;
        return;
      }
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
  }

  function applyVolume() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const target = paused ? 0 : volume * volume;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, 0.006);
    master.gain.setValueAtTime(target, now + 0.045); // 淡出后到达精确的零
  }

  function setVolume(value) {
    volume = unit(value);
    applyVolume();
  }

  function update(dt = 0, data = {}) {
    const speed = finite(data.speed), throttle = unit(data.throttle), boost = !!data.boost;
    const gear = unit(data.gear), g = finite(data.g, 1), hp = finite(data.hp, 100);
    const inside = !!data.inside, phase = data.phase || 'fly', warning = data.warning || '', lock = unit(data.lock);
    if (paused !== !!data.paused) {
      paused = !!data.paused;
      applyVolume();
      nextMix = 0;
    }
    if (!ctx || paused || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const flying = phase === 'fly' || phase === 'launch';
    const power = throttle;
    // 收油时涡轮靠惯性滑转；气流和加力响应则比转子快。
    rpm += (power - rpm) * (1 - Math.exp(-Math.max(0, dt) / (power > rpm ? 0.44 : 0.73)));
    if (now >= nextMix) {
      nextMix = now + 1 / 35;
      const v = unit(speed / 360);
      const load = unit((Math.abs(g) - 1) / 6);
      const shake = unit((50 - hp) / 50);
      const thrust = boost ? 1 : 0;
      const target = (param, value, lag = 0.07) => {
        if (!param || targets.get(param) === value) return;
        targets.set(param, value);
        param.setTargetAtTime(value, now, lag);
      };
      target(canopy.frequency, inside ? 1550 : 11500, 0.05);
      const activity = phase === 'lost' ? 0 : phase === 'won' ? 0.25 : 1;
      const duck = flying && warning ? 0.58 : flying && lock > 0 ? 0.84 : 1;
      target(bed.gain, activity * (inside ? 0.68 : 1) * duck, warning ? 0.035 : 0.12);
      for (const engine of engines) {
        const hz = 49 + 83 * rpm + 9 * v;
        target(engine.shaft, hz);
        target(engine.level, 0.024 + 0.039 * rpm);
        target(engine.exhaust.frequency, 210 + 475 * rpm + 190 * thrust);
        target(engine.exhaust.level, 0.34 + 0.39 * power + 0.14 * thrust);
        target(engine.turbine.frequency, hz * 11.6);
        target(engine.turbine.level, 0.075 + 0.12 * rpm);
        target(engine.wind.frequency, 930 + 2450 * v);
        target(engine.wind.level, v * (0.04 + 0.16 * v + 0.07 * gear + 0.04 * load));
      }
      target(burner.level, 1.36 * thrust, thrust ? 0.055 : 0.18);
      target(buffet.frequency, 105 + 115 * v);
      target(buffet.level, v * (0.52 * gear + 0.68 * load + 0.61 * shake));
    }
    if (flying && volume > 0) avionics(now, warning, lock);
    else cue = '';
  }

  // 短音用音频时钟调度；尾部归零后停止，无轮询、计时器或常驻引用。
  function envelope(output, at, duration, level, attack, sustain = 0) {
    const node = gain(output);
    const end = Math.max(at + .012, at + duration);
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(level, at + Math.min(attack, duration * .35));
    if (sustain) node.gain.setValueAtTime(level, at + duration * sustain);
    node.gain.exponentialRampToValueAtTime(Math.max(.0001, level * 0.002), Math.max(at + .006, end - .005));
    node.gain.linearRampToValueAtTime(0, end);
    return node;
  }

  function tone(output, from, to, duration, level, delay = 0, type = 'sine', attack = 0.005, sustain = 0) {
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, from), at);
    if (from !== to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + duration * 0.72);
    osc.connect(envelope(output, at, duration, level, attack, sustain));
    osc.start(at);
    osc.stop(at + duration);
  }

  function noiseBurst(output, from, to, duration, level, delay = 0, attack = 0.003, type = 'bandpass') {
    const at = ctx.currentTime + delay;
    const amp = envelope(output, at, duration, level, attack);
    const band = filter(amp, type, from, 0.78);
    band.frequency.setValueAtTime(from, at);
    band.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + duration);
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.connect(band);
    source.start(at, Math.random() * Math.max(0, noise.duration - duration));
    source.stop(at + duration);
  }

  function avionics(now, warning, lock) {
    const mode = warning || (lock >= 0.99 ? 'locked' : lock > 0 ? 'tracking' : '');
    if (mode !== cue) {
      cue = mode;
      nextCue = now;
    }
    // 锁定门限附近抖动时也只触发一次；告警优先于搜索音。
    if (!cue || now < nextCue || now - lastCue < 0.1) return;
    lastCue = now;
    function beep(hz, duration, level, delay = 0, end = hz) {
      tone(mix, hz, end, duration, level, delay, warning ? 'triangle' : 'sine', 0.009, 0.55);
    }
    switch (cue) {
      case 'incoming':
        beep(1180, 0.115, 0.14);
        beep(1570, 0.13, 0.14, 0.105);
        nextCue = now + 0.39;
        break;
      case 'low':
        beep(820, 0.34, 0.13, 0, 435);
        nextCue = now + 0.72;
        break;
      case 'stall':
        beep(325, 0.39, 0.105, 0, 290);
        beep(344, 0.39, 0.085, 0, 309);
        nextCue = now + 0.55;
        break;
      case 'tracking':
        beep(650 + 350 * lock, 0.065, 0.075);
        nextCue = now + 0.42 - 0.31 * lock;
        break;
      case 'locked':
        beep(1110, 0.32, 0.085);
        nextCue = now + 0.68;
        break;
    }
  }

  function play(kind, event = null) {
    if (kind && typeof kind === 'object') {
      event = kind;
      kind = event.kind;
    }
    if (!ctx || paused || volume === 0 || disposed || !kind) return;
    const now = ctx.currentTime;
    const gap = minInterval[kind] ?? 0.16;
    if (now - (lastPlay.get(kind) ?? -Infinity) < gap) return;
    lastPlay.set(kind, now);
    const pitch = 0.96 + Math.random() * 0.08;
    const side = spatial(canopy, event, .88);
    const center = spatial(mix, event, .46);
    switch (kind) {
      case 'rage':
        tone(side, 148, 42, 0.54, 0.36);
        noiseBurst(side, 540, 155, 1.35, 1.1, 0, 0.012, 'lowpass');
        noiseBurst(side, 860, 5300, 1.65, 0.52, 0.03, 0.26);
        break;
      case 'dash':
      case 'boost':
        noiseBurst(side, 440, 4100, .31, .75, 0, .012);
        tone(side, 105, 440, .24, .15, 0, 'triangle');
        break;
      case 'roll':
        tone(center, 250, 720, .2, .11, 0, 'triangle');
        noiseBurst(side, 2100, 580, .34, .28, .02, .02);
        break;
      case 'enemyFire':
        tone(side, 620*pitch, 136, .17, .07, 0, 'triangle');
        break;
      case 'rocket':
        noiseBurst(side, 930, 155, .25, .33, 0, .008, 'lowpass');
        tone(side, 280, 90, .34, .12, .01, 'sawtooth');
        break;
      case 'bomb':
        tone(side, 188, 72, .48, .2, 0, 'triangle');
        noiseBurst(side, 740, 180, .58, .3, .02, .02, 'lowpass');
        break;
      case 'lock':
        tone(center, 520, 880, .11, .09, 0, 'sine');
        tone(center, 880, 1320, .13, .1, .105, 'sine');
        break;
      case 'perfect':
        tone(center, 980, 1560, .17, .17, 0, 'triangle');
        tone(center, 1560, 2050, .13, .11, .08, 'sine');
        break;
      case 'intercept':
        noiseBurst(side, 2800, 680, .1, .42, 0, .002);
        tone(center, 1200, 520, .19, .1, .01, 'triangle');
        break;
      case 'pickup':
        tone(center, 580, 880, .13, .14);
        tone(center, 880, 1160, .23, .12, .09);
        break;
      case 'gun':
        noiseBurst(side, 3300 * pitch, 720, 0.085, 0.59);
        noiseBurst(side, 490 * pitch, 115, 0.19, 1.04, 0.006, 0.003, 'lowpass');
        tone(side, 159 * pitch, 63, 0.12, 0.27, 0, 'triangle', 0.002);
        break;
      case 'missile':
        noiseBurst(side, 650, 160, 0.41, 1.12, 0, 0.006, 'lowpass');
        noiseBurst(side, 3950, 350, 1.42, 0.64, 0.025, 0.075);
        tone(side, 680, 142, 0.96, 0.1, 0.04, 'triangle', 0.07);
        break;
      case 'emp':
        tone(center, 1300, 60, .74, .24, 0, 'triangle');
        for (const at of [0, 0.115]) {
          tone(side, 265 * pitch, 92, 0.15, 0.19, at);
          noiseBurst(side, 5100, 1700, 0.58, 0.38, at, 0.017);
        }
        break;
      case 'hit':
        noiseBurst(side, 2750 * pitch, 950, 0.11, 0.51);
        tone(center, 1480 * pitch, 870, 0.13, 0.085);
        break;
      case 'damage':
        noiseBurst(side, 1540, 175, 0.44, 0.94);
        tone(side, 127 * pitch, 48, 0.31, 0.35, 0, 'triangle');
        tone(center, 473 * pitch, 346, 0.28, 0.12, 0.022, 'triangle');
        break;
      case 'explosion':
        noiseBurst(side, 2650 * pitch, 240, 0.39, 0.83);
        tone(side, 92 * pitch, 31, 0.92, 0.39, 0.009);
        noiseBurst(side, 440, 73, 2.18, 1.72, 0.016, 0.038, 'lowpass');
        noiseBurst(side, 790, 95, 1.44, 0.64, 0.15, 0.08);
        break;
      case 'splash':
        noiseBurst(side, 380, 88, 1.12, 1.38, 0, 0.025, 'lowpass');
        noiseBurst(side, 1130, 4400, 1.72, 0.74, 0.045, 0.14);
        noiseBurst(side, 3700, 610, 1.4, 0.35, 0.34, 0.19);
        break;
      case 'win':
        [294, 440, 587, 740, 880].forEach((hz, i) => {
          tone(center, hz, hz, 1.15, 0.145, i * 0.135, 'triangle', 0.025);
          tone(center, hz / 2, hz / 2, 1.35, 0.102, i * 0.135, 'sine', 0.04);
        });
        break;
      case 'engage':
        tone(center, 510, 510, 0.14, 0.12, 0, 'triangle');
        tone(center, 765, 765, 0.21, 0.12, 0.09, 'triangle');
        break;
      case 'click':
        tone(center, 1050, 730, 0.062, 0.1, 0, 'triangle', 0.002);
        break;
    }
  }

  function burst(event = {}) {
    if (event?.kind) play(event.kind, event);
  }

  function clear() {
    lastPlay.clear();
    cue = '';
    nextCue = 0;
    lastCue = -Infinity;
  }

  function dispose() {
    disposed = true;
    if (ctx) {
      master.disconnect();
      for (const node of spatialNodes) node.disconnect();
      spatialNodes.clear();
      ctx.close().catch(() => {});
    }
    engines.length = 0;
    lastPlay.clear();
    ctx = master = mix = canopy = bed = noise = buffet = burner = null;
  }

  return { unlock, update, play, burst, clear, setVolume, dispose };
}
