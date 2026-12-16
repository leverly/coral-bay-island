import * as THREE from 'three';

/* ================================================================== */
/*  时段控制：day（晴空）→ golden（默认，低太阳黄金时刻）→ dusk（暮色）  */
/*  同一套参数同时驱动：主光/补光、天空、海面、雾、曝光、后期调色       */
/* ================================================================== */

const TIMES = ['day', 'golden', 'dusk'];
const TIME_LABELS = { day: '晴空', golden: '金色时刻', dusk: '黄昏' };

const TIME_DEFS = {
  day: {
    sunDir: [-0.46, 0.6, 0.52],
    sunColor: '#fff3d1', sunIntensity: 2.4,
    hemiSky: '#cfeeff', hemiGround: '#8fae86', hemiIntensity: 0.85,
    skyTop: '#1673d9', skyMid: '#4fb4f2', horizon: '#c4ebff', horizonWarm: '#ffe3bd',
    sunGlow: '#fff0c2',
    deep: '#0a5f9e', shallow: '#12a9c0', lagoon: '#4fe6d2', skyTint: '#bfe9ff',
    fog: '#c4e8ff', fogDensity: 0.0030,
    exposure: 0.92,
    grade: { wb: [1.03, 1.0, 0.95], sat: 1.06, contrast: 0.18, lift: 0.006, vig: 0.16, bloom: 0.18, bloomThreshold: 0.98, veil: 0.05, streak: 0.04, halation: 0.04, mist: [0.30, 0.34, 0.38], mistK: 0.0 },
  },
  golden: {
    sunDir: [-0.76, 0.255, 0.48],
    sunColor: '#ffc282', sunIntensity: 2.2,
    hemiSky: '#ffd8b4', hemiGround: '#7c7288', hemiIntensity: 0.66,
    skyTop: '#2a5cbc', skyMid: '#e9a98c', horizon: '#ffc07a', horizonWarm: '#ffe0ae',
    sunGlow: '#ffd08a',
    deep: '#0b4a80', shallow: '#1a9db0', lagoon: '#63dcc8', skyTint: '#ffc9a2',
    fog: '#eeb48c', fogDensity: 0.0034,
    exposure: 0.94,
    grade: { wb: [1.04, 1.0, 0.95], sat: 1.08, contrast: 0.22, lift: 0.010, vig: 0.20, bloom: 0.20, bloomThreshold: 0.97, veil: 0.11, streak: 0.09, halation: 0.10, mist: [0.62, 0.42, 0.28], mistK: 0.40 },
  },
  dusk: {
    sunDir: [-0.82, 0.13, 0.42],
    sunColor: '#ff8a4d', sunIntensity: 1.85,
    hemiSky: '#c99ac8', hemiGround: '#4f4a78', hemiIntensity: 0.48,
    skyTop: '#1d255a', skyMid: '#7c4c86', horizon: '#ff8a5c', horizonWarm: '#ffc07a',
    sunGlow: '#ffb078',
    deep: '#16386a', shallow: '#2f6f9a', lagoon: '#5fa8bf', skyTint: '#e0a3a2',
    fog: '#d98774', fogDensity: 0.0040,
    exposure: 0.90,
    grade: { wb: [1.04, 0.98, 0.98], sat: 1.04, contrast: 0.26, lift: 0.014, vig: 0.26, bloom: 0.36, bloomThreshold: 0.92, veil: 0.08, streak: 0.08, halation: 0.12, mist: [0.44, 0.34, 0.46], mistK: 0.55 },
  },
};

function toParams(def) {
  const c = (hex) => new THREE.Color(hex);
  return {
    sunDir: new THREE.Vector3(...def.sunDir).normalize(),
    sunColor: c(def.sunColor), sunIntensity: def.sunIntensity,
    hemiSky: c(def.hemiSky), hemiGround: c(def.hemiGround), hemiIntensity: def.hemiIntensity,
    skyTop: c(def.skyTop), skyMid: c(def.skyMid), horizon: c(def.horizon), horizonWarm: c(def.horizonWarm),
    sunGlow: c(def.sunGlow),
    deep: c(def.deep), shallow: c(def.shallow), lagoon: c(def.lagoon), skyTint: c(def.skyTint),
    fog: c(def.fog), fogDensity: def.fogDensity,
    exposure: def.exposure,
    grade: {
      wb: new THREE.Vector3(...def.grade.wb),
      sat: def.grade.sat, contrast: def.grade.contrast, lift: def.grade.lift, vig: def.grade.vig,
      bloom: def.grade.bloom, bloomThreshold: def.grade.bloomThreshold,
      veil: def.grade.veil, streak: def.grade.streak, halation: def.grade.halation,
      mist: new THREE.Vector3(...def.grade.mist), mistK: def.grade.mistK,
    },
  };
}

const PARAMS = { day: toParams(TIME_DEFS.day), golden: toParams(TIME_DEFS.golden), dusk: toParams(TIME_DEFS.dusk) };

export function createAtmosphere(scene, sky, water, renderer = null) {
  // 基准配置取自 golden（默认时段）
  const hemi = new THREE.HemisphereLight('#ffd8b4', '#7c7288', 0.66);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffc282', 2.2);
  sun.position.copy(PARAMS.golden.sunDir).multiplyScalar(95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -68;
  sc.right = 68;
  sc.top = 68;
  sc.bottom = -68;
  sc.updateProjectionMatrix();
  sc.near = 10;
  sc.far = 230;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);

  // 暖色补光（低角度逆光侧的反射光）
  const fill = new THREE.DirectionalLight('#ffd6a0', 0.42);
  fill.position.set(40, 24, -55);
  scene.add(fill);

  // 冷色轮廓光（天空反射）
  const rim = new THREE.DirectionalLight('#8fd4ff', 0.32);
  rim.position.set(-20, 18, -40);
  scene.add(rim);

  scene.fog = new THREE.FogExp2('#f3b489', 0.0040);

  let timeName = 'golden';
  let currentK = 1; // 0=day, 1=golden, 2=dusk
  let targetK = 1;
  let envOverride = null; // 主题岛环境覆盖（null = 珊瑚湾时段控制）

  // 当前（插值后）参数，供天空/海面/后期/音频读取
  const cur = {
    sunDir: new THREE.Vector3(),
    sunColor: new THREE.Color(), sunIntensity: 0,
    hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemiIntensity: 0,
    skyTop: new THREE.Color(), skyMid: new THREE.Color(), horizon: new THREE.Color(), horizonWarm: new THREE.Color(),
    sunGlow: new THREE.Color(),
    deep: new THREE.Color(), shallow: new THREE.Color(), lagoon: new THREE.Color(), skyTint: new THREE.Color(),
    fog: new THREE.Color(), fogDensity: 0,
    exposure: 1,
    night: 0,
    grade: {
      wb: new THREE.Vector3(), sat: 1, contrast: 0, lift: 0, vig: 0,
      bloom: 0, bloomThreshold: 0, veil: 0, streak: 0, halation: 0,
      mist: new THREE.Vector3(), mistK: 0,
    },
  };

  const nightLights = [];

  function lerpParams(a, b, k) {
    cur.sunDir.copy(a.sunDir).lerp(b.sunDir, k).normalize();
    cur.sunColor.copy(a.sunColor).lerp(b.sunColor, k);
    cur.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * k;
    cur.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, k);
    cur.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, k);
    cur.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * k;
    cur.skyTop.copy(a.skyTop).lerp(b.skyTop, k);
    cur.skyMid.copy(a.skyMid).lerp(b.skyMid, k);
    cur.horizon.copy(a.horizon).lerp(b.horizon, k);
    cur.horizonWarm.copy(a.horizonWarm).lerp(b.horizonWarm, k);
    cur.sunGlow.copy(a.sunGlow).lerp(b.sunGlow, k);
    cur.deep.copy(a.deep).lerp(b.deep, k);
    cur.shallow.copy(a.shallow).lerp(b.shallow, k);
    cur.lagoon.copy(a.lagoon).lerp(b.lagoon, k);
    cur.skyTint.copy(a.skyTint).lerp(b.skyTint, k);
    cur.fog.copy(a.fog).lerp(b.fog, k);
    cur.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * k;
    cur.exposure = a.exposure + (b.exposure - a.exposure) * k;
    const g = cur.grade, ga = a.grade, gb = b.grade;
    g.wb.copy(ga.wb).lerp(gb.wb, k);
    g.sat = ga.sat + (gb.sat - ga.sat) * k;
    g.contrast = ga.contrast + (gb.contrast - ga.contrast) * k;
    g.lift = ga.lift + (gb.lift - ga.lift) * k;
    g.vig = ga.vig + (gb.vig - ga.vig) * k;
    g.bloom = ga.bloom + (gb.bloom - ga.bloom) * k;
    g.bloomThreshold = ga.bloomThreshold + (gb.bloomThreshold - ga.bloomThreshold) * k;
    g.veil = ga.veil + (gb.veil - ga.veil) * k;
    g.streak = ga.streak + (gb.streak - ga.streak) * k;
    g.halation = ga.halation + (gb.halation - ga.halation) * k;
    g.mist.copy(ga.mist).lerp(gb.mist, k);
    g.mistK = ga.mistK + (gb.mistK - ga.mistK) * k;
  }

  // 从 URL ?time= 读取初始时段
  let initial = 'golden';
  try {
    const q = new URLSearchParams(location.search).get('time');
    if (q && TIME_DEFS[q]) initial = q;
  } catch { /* ignore */ }

  function setTime(name, instant = false) {
    if (!TIME_DEFS[name]) name = 'golden';
    timeName = name;
    targetK = TIMES.indexOf(name);
    if (instant) currentK = targetK;
  }
  function cycleTime() {
    const idx = (TIMES.indexOf(timeName) + 1) % TIMES.length;
    setTime(TIMES[idx]);
    return timeName;
  }
  // 兼容旧接口
  function setMode(m) {
    setTime(m === 1 ? 'dusk' : m === 0 ? 'day' : 'golden');
  }
  function getMode() {
    return timeName === 'day' ? 0 : timeName === 'golden' ? 1 : 2;
  }

  // ---- 环境反射贴图（低分辨率天空+海面球面 → PMREM） ----
  let pmrem = null;
  let envRT = null;
  let envDirty = true;
  let envFrames = 0;
  if (renderer) {
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader?.();
    } catch { pmrem = null; }
  }

  function buildEnvironment() {
    if (!pmrem) return;
    try {
      const W = 64, H = 32;
      const data = new Float32Array(W * H * 4);
      const top = cur.skyTop, mid = cur.skyMid, hor = cur.horizon, sunC = cur.sunGlow;
      const sea = cur.deep;
      for (let y = 0; y < H; y++) {
        const v = (y + 0.5) / H;
        const el = (v - 0.5) * Math.PI;
        for (let x = 0; x < W; x++) {
          const u = (x + 0.5) / W;
          const az = (u - 0.5) * Math.PI * 2;
          const ce = Math.cos(el), se = Math.sin(el);
          const dx = Math.sin(az) * ce, dy = se, dz = Math.cos(az) * ce;
          let r, g, b;
          if (dy >= 0) {
            const t1 = Math.min(1, dy / 0.25);
            const t2 = Math.min(1, Math.max(0, (dy - 0.25) / 0.75));
            r = hor.r + (mid.r - hor.r) * t1 + (top.r - mid.r) * t2;
            g = hor.g + (mid.g - hor.g) * t1 + (top.g - mid.g) * t2;
            b = hor.b + (mid.b - hor.b) * t1 + (top.b - mid.b) * t2;
            const sd = dx * cur.sunDir.x + dy * cur.sunDir.y + dz * cur.sunDir.z;
            const glow = Math.pow(Math.max(0, sd), 8) * 1.2 + Math.pow(Math.max(0, sd), 64) * 3.0;
            r += sunC.r * glow; g += sunC.g * glow; b += sunC.b * glow;
          } else {
            const t = Math.min(1, -dy / 0.4);
            r = hor.r * (1 - t) + sea.r * t;
            g = hor.g * (1 - t) + sea.g * t;
            b = hor.b * (1 - t) + sea.b * t;
          }
          const i = (y * W + x) * 4;
          data[i] = Math.max(0, Math.min(1, r)); data[i + 1] = Math.max(0, Math.min(1, g));
          data[i + 2] = Math.max(0, Math.min(1, b)); data[i + 3] = 1;
        }
      }
      const bytes = new Uint8Array(W * H * 4);
      for (let i = 0; i < data.length; i++) bytes[i] = Math.round(data[i] * 255);
      const tex = new THREE.DataTexture(bytes, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      const rt = pmrem.fromEquirectangular(tex);
      if (envRT) envRT.dispose();
      envRT = rt;
      scene.environment = rt.texture;
      scene.environmentIntensity = 0.32;
      tex.dispose();
    } catch {
      /* 环境贴图失败时静默降级 */
    }
  }

  function update(dt, t) {
    const d = targetK - currentK;
    if (Math.abs(d) > 0.0005) {
      currentK += d * Math.min(1, dt * 1.6);
      envDirty = true;
      envFrames = 0;
    } else if (currentK !== targetK) {
      currentK = targetK;
      envDirty = true;
      envFrames = 0;
    }
    const k = Math.max(0, Math.min(2, currentK));
    let a, b, w;
    if (k <= 1) { a = PARAMS.day; b = PARAMS.golden; w = k; }
    else { a = PARAMS.golden; b = PARAMS.dusk; w = k - 1; }
    lerpParams(a, b, w);
    cur.night = Math.max(0, Math.min(1, k - 1));

    // 灯光
    sun.position.copy(cur.sunDir).multiplyScalar(95);
    sun.color.copy(cur.sunColor);
    sun.intensity = cur.sunIntensity;
    fill.intensity = Math.max(0.10, 0.30 - 0.08 * (k - 1));
    fill.color.setRGB(1, Math.min(1, 0.84 - 0.06 * (k - 1)), Math.min(1, 0.62 - 0.08 * (k - 1)));
    rim.intensity = 0.26 - 0.06 * (k - 1);
    hemi.color.copy(cur.hemiSky);
    hemi.groundColor.copy(cur.hemiGround);
    hemi.intensity = cur.hemiIntensity;

    // 渲染器曝光
    if (renderer) renderer.toneMappingExposure = cur.exposure;

    // 天空 uniforms
    const su = sky.uniforms;
    su.uTop.value.copy(cur.skyTop);
    su.uMid.value.copy(cur.skyMid);
    su.uHorizon.value.copy(cur.horizon);
    su.uHorizonWarm.value.copy(cur.horizonWarm);
    su.uSunDir.value.copy(cur.sunDir);
    su.uSunGlow.value.copy(cur.sunGlow);
    su.uTime.value = t;
    if (su.uNight) su.uNight.value = Math.max(0, k - 1);

    // 海面 uniforms
    const wu = water.uniforms;
    wu.uTime.value = t;
    wu.uDeep.value.copy(cur.deep);
    wu.uShallow.value.copy(cur.shallow);
    wu.uLagoon.value.copy(cur.lagoon);
    wu.uSunDir.value.copy(cur.sunDir);
    wu.uSunColor.value.copy(cur.sunGlow);
    wu.uFogColor.value.copy(cur.fog);
    wu.uSkyTint.value.copy(cur.skyTint);
    if (wu.uSkyTop) wu.uSkyTop.value.copy(cur.skyTop);
    if (wu.uSkyMid) wu.uSkyMid.value.copy(cur.skyMid);
    if (wu.uHorizon) wu.uHorizon.value.copy(cur.horizon);
    if (wu.uSunIntensity) wu.uSunIntensity.value = cur.sunIntensity;

    // 场景雾
    scene.fog.color.copy(cur.fog);
    scene.fog.density = cur.fogDensity;

    // 环境贴图更新（过渡中每 8 帧重建一次，稳定后 1 次）
    if (envDirty) {
      envFrames++;
      if (envFrames >= 8 || Math.abs(targetK - currentK) < 0.002) {
        envFrames = 0;
        buildEnvironment();
        if (Math.abs(targetK - currentK) < 0.0005) envDirty = false;
      }
    }

    // 主题岛环境覆盖：主光/半球光/雾/曝光由当前主题岛接管
    if (envOverride) {
      const e = envOverride;
      if (e.sunColor) sun.color.set(e.sunColor);
      if (e.sunIntensity != null) sun.intensity = e.sunIntensity;
      if (e.sunDir) {
        const cx = e.center ? e.center[0] : 0, cy = e.center ? e.center[1] : 0, cz = e.center ? e.center[2] : 0;
        sun.target.position.set(cx, cy, cz);
        sun.target.updateMatrixWorld();
        sun.position.set(cx, cy, cz).add(new THREE.Vector3(e.sunDir[0], e.sunDir[1], e.sunDir[2]).normalize().multiplyScalar(95));
      }
      if (e.hemiSky) hemi.color.set(e.hemiSky);
      if (e.hemiGround) hemi.groundColor.set(e.hemiGround);
      if (e.hemiIntensity != null) hemi.intensity = e.hemiIntensity;
      if (e.fogColor) scene.fog.color.set(e.fogColor);
      if (e.fogDensity != null) scene.fog.density = e.fogDensity;
      if (e.exposure != null && renderer) renderer.toneMappingExposure = e.exposure;
    }

    // 夜间灯光增强
    const boost = 1 + Math.max(0, k - 0.35) * 1.45;
    const em = 1 + Math.max(0, k - 0.35) * 0.85;
    for (const item of nightLights) {
      if (item.kind === 'light') item.obj.intensity = item.base * boost;
      else if (item.kind === 'emissive') item.obj.emissiveIntensity = item.base * em;
    }
  }

  // 初始时段
  setTime(initial, true);
  lerpParams(PARAMS[initial], PARAMS[initial], 0);
  envDirty = false;
  buildEnvironment();

  return {
    sun,
    hemi,
    fill,
    rim,
    update,
    setTime,
    cycleTime,
    getTime: () => timeName,
    getTimeLabel: () => TIME_LABELS[timeName],
    getTimeIndex: () => TIMES.indexOf(timeName),
    setMode,
    getMode,
    params: cur,
    getNight: () => cur.night,
    times: TIMES,
    TIME_LABELS,
    nightLights,
    registerNightLight(obj, base, kind = 'light') {
      nightLights.push({ obj, base, kind });
    },
    setEnvironmentOverride(env) {
      envOverride = env || null;
    },
  };
}
