import { COAST_LAYER } from '../core/coastalLight.js';
import * as THREE from 'three';

/* ================================================================== */
/*  时段控制：day（晴空）→ golden（默认，低太阳黄金时刻）→ dusk（暮色）  */
/*  同一套参数同时驱动：主光/补光、天空、海面、雾、曝光、后期调色       */
/* ================================================================== */

const TIMES = ['day', 'golden', 'dusk'];
const TIME_LABELS = { day: '晴空', golden: '金色时刻', dusk: '黄昏' };

const TIME_DEFS = {
  day: {
    sunDir: [-0.78, 0.52, 0.24],
    sunColor: '#ffebc2', sunIntensity: 4.75,
    hemiSky: '#c0e4ff', hemiGround: '#75a6a1', hemiIntensity: 0.52,
    skyTop: '#1673d9', skyMid: '#4fb4f2', horizon: '#c4ebff', horizonWarm: '#ffe3bd',
    sunGlow: '#fff0c2',
    deep: '#043050', shallow: '#047c8c', lagoon: '#30bcab', skyTint: '#bfe9ff',
    fog: '#83b8d5', fogDensity: .00185,
    exposure: 0.89,
    grade: { wb: [1.03, 1.0, 0.95], sat: 0.94, contrast: 0.10, lift: 0.006, vig: 0.08, bloom: 0.11, bloomThreshold: 0.98, veil: 0.05, streak: 0.015, halation: 0.04, mist: [0.30, 0.34, 0.38], mistK: 0.0 },
  },
  golden: {
    sunDir: [-0.76, 0.255, 0.48],
    sunColor: '#ffdaae', sunIntensity: 2.45,
    hemiSky: '#e4e5e3', hemiGround: '#867c6c', hemiIntensity: 0.77,
    skyTop: '#416fa0', skyMid: '#acd0df', horizon: '#f5ce9e', horizonWarm: '#ffe0ae',
    sunGlow: '#ffd08a',
    deep: '#0b4a80', shallow: '#1a9db0', lagoon: '#63bda8', skyTint: '#ffc9a2',
    fog: '#eeb48c', fogDensity: .00215,
    exposure: 0.94,
    grade: { wb: [1.04, 1.0, 0.95], sat: 0.96, contrast: 0.14, lift: 0.010, vig: 0.095, bloom: 0.12, bloomThreshold: 0.97, veil: 0.11, streak: 0.025, halation: 0.10, mist: [0.62, 0.42, 0.28], mistK: 0.12 },
  },
  dusk: {
    sunDir: [-0.82, 0.13, 0.42],
    sunColor: '#ff8a4d', sunIntensity: 1.85,
    hemiSky: '#c99ac8', hemiGround: '#4f4a78', hemiIntensity: 0.48,
    skyTop: '#1d255a', skyMid: '#7c4c86', horizon: '#ff8a5c', horizonWarm: '#ffc07a',
    sunGlow: '#ffb078',
    deep: '#16386a', shallow: '#2f6f9a', lagoon: '#5fa8bf', skyTint: '#e0a3a2',
    fog: '#d98774', fogDensity: .0024,
    exposure: 0.90,
    grade: { wb: [1.04, 0.98, 0.98], sat: 0.94, contrast: 0.16, lift: 0.014, vig: 0.14, bloom: 0.21, bloomThreshold: 0.92, veil: 0.08, streak: 0.026, halation: 0.12, mist: [0.44, 0.34, 0.46], mistK: 0.18 },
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
  hemi.layers.enable(COAST_LAYER);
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
  sc.near = 10;
  sc.far = 230;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.00014;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 1.38;
  sun.layers.enable(COAST_LAYER);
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
  let nightTarget = 0;
  let nightBlend = 0;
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
  const NIGHT_TINT = {
    skyTop: new THREE.Color('#07152f'), skyMid: new THREE.Color('#16294f'),
    horizon: new THREE.Color('#3b4268'), horizonWarm: new THREE.Color('#6f4e5c'),
    deep: new THREE.Color('#061d3a'), shallow: new THREE.Color('#123f65'),
    lagoon: new THREE.Color('#1d536d'), skyTint: new THREE.Color('#1a3158'),
    fog: new THREE.Color('#17233e'), sunGlow: new THREE.Color('#8ca9df'),
  };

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
    if (instant) {
      currentK = targetK;
      envDirty = true;
    }
  }
  function cycleTime() {
    const idx = (TIMES.indexOf(timeName) + 1) % TIMES.length;
    setTime(TIMES[idx]);
    return timeName;
  }
  /** 程序化夜间覆盖：不改变设置面板的三段时段，只压暗当前主题环境。 */
  function setNight(enabled, instant = false) {
    nightTarget = enabled ? 1 : 0;
    envDirty = true;
    if (instant) nightBlend = nightTarget;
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
  let lastEnvK = 1;
  let themeWater = null;
  let themeSky = null;
  let skyPixels = null;
  const W = 256, H = 128;

  // 全景只读取一次。后续换岛按主光的经度与仰角重新取样，给幕墙、金属和水晶提供云层反射。
  function readSky(image) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H / 2;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, W, H / 2);
    const bytes = ctx.getImageData(0, 0, W, H / 2).data;
    skyPixels = Float32Array.from(bytes, n => (n / 255) ** 2.2);
    envDirty = true;
  }
  if (renderer && (!renderer.extensions || renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) {
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader?.();
    } catch { pmrem = null; }
  }

  function buildEnvironment() {
    if (!pmrem) return;
    let tex;
    try {
      const sunU = Math.atan2(cur.sunDir.z, cur.sunDir.x) / (Math.PI * 2);
      const sunV = Math.asin(THREE.MathUtils.clamp(cur.sunDir.y, 0.02, 0.98)) * 2 / Math.PI;
      const data = new Uint16Array(W * H * 4);
      const half = THREE.DataUtils.toHalfFloat;
      const top = cur.skyTop, mid = cur.skyMid, hor = cur.horizon, sunC = cur.sunGlow;
      const sea = cur.deep;
      for (let y = 0; y < H; y++) {
        const v = (y + 0.5) / H;
        const el = (v - 0.5) * Math.PI;
        const h = v * 2 - 1;
        const skyV = h < sunV ? h * 0.533 / sunV : 0.533 + (h - sunV) * 0.467 / (1 - sunV);
        const row = Math.floor((1 - skyV) * H / 2) * W;
        for (let x = 0; x < W; x++) {
          const u = (x + 0.5) / W;
          const az = (u - 0.5) * Math.PI * 2;
          const ce = Math.cos(el), se = Math.sin(el);
          // three 的 equirectUv 用 atan(z, x)；反向换算须与实际太阳方位一致。
          const dx = Math.cos(az) * ce, dy = se, dz = Math.sin(az) * ce;
          let r, g, b;
          if (dy >= 0) {
            const t1 = Math.min(1, dy / 0.25);
            const t2 = Math.min(1, Math.max(0, (dy - 0.25) / 0.75));
            r = hor.r + (mid.r - hor.r) * t1 + (top.r - mid.r) * t2;
            g = hor.g + (mid.g - hor.g) * t1 + (top.g - mid.g) * t2;
            b = hor.b + (mid.b - hor.b) * t1 + (top.b - mid.b) * t2;
            if (skyPixels) {
              const px = (row + Math.floor((u - sunU + 1) * W) % W) * 4;
              const brightness = (r + g + b) / 3;
              const blend = 0.64 * THREE.MathUtils.smoothstep(dy, 0.006, 0.12);
              r += (skyPixels[px] * (brightness + Math.sqrt(r)) - r) * blend;
              g += (skyPixels[px + 1] * (brightness + Math.sqrt(g)) - g) * blend;
              b += (skyPixels[px + 2] * (brightness + Math.sqrt(b)) - b) * blend;
            }
            const sd = dx * cur.sunDir.x + dy * cur.sunDir.y + dz * cur.sunDir.z;
            const glow = (Math.pow(Math.max(0, sd), 8) * 0.35 + Math.pow(Math.max(0, sd), 64) * 2.2) * cur.sunIntensity / 2.2;
            r += sunC.r * glow; g += sunC.g * glow; b += sunC.b * glow;
          } else {
            const t = Math.min(1, -dy / 0.4);
            r = hor.r * (1 - t) + sea.r * t;
            g = hor.g * (1 - t) + sea.g * t;
            b = hor.b * (1 - t) + sea.b * t;
          }
          const i = (y * W + x) * 4;
          data[i] = half(r); data[i + 1] = half(g);
          data[i + 2] = half(b); data[i + 3] = half(1);
        }
      }
      // Color 已在线性域；不要再做一次 sRGB 解码，也不要截去太阳的 HDR 高光。
      tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.LinearSRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      envRT = pmrem.fromEquirectangular(tex, envRT);
      scene.environment = envRT.texture;
      scene.environmentIntensity = .235;
    } catch {
      /* 环境贴图不可用时仍保留主光与补光 */
    } finally {
      tex?.dispose();
    }
  }

  function setEnvironmentOverride(env) {
    envOverride = env || null;
    const center = sun.target.position;
    if (env?.center) center.fromArray(env.center);
    else center.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    // 按岛心取已构建的天空和海面，不依赖当前可见性。
    const root = env && scene.children.find(obj => obj.isGroup && obj.position.equals(center) && obj.getObjectByName('theme-water'));
    themeWater = root?.getObjectByName('theme-water')?.material.uniforms;
    themeSky = root?.getObjectByName('theme-sky')?.material.uniforms;
    envDirty = true;
    if (renderer?.shadowMap) renderer.shadowMap.needsUpdate = true;
  }

  function applyTheme(e) {
    if (e.sunDir) cur.sunDir.fromArray(e.sunDir).normalize();
    if (e.sunColor != null) cur.sunColor.set(e.sunColor);
    cur.sunGlow.copy(cur.sunColor);
    cur.sunIntensity = e.sunIntensity ?? cur.sunIntensity;
    if (e.hemiSky != null) cur.hemiSky.set(e.hemiSky);
    if (e.hemiGround != null) cur.hemiGround.set(e.hemiGround);
    cur.hemiIntensity = e.hemiIntensity ?? cur.hemiIntensity;
    if (e.fogColor != null) cur.fog.set(e.fogColor);
    cur.fogDensity = e.fogDensity ?? cur.fogDensity;
    cur.exposure = e.exposure ?? cur.exposure;
    cur.skyTop.copy(themeSky?.uTop.value ?? cur.hemiSky);
    cur.skyMid.copy(themeSky?.uMid.value ?? cur.hemiSky);
    cur.horizon.copy(themeSky?.uHorizon.value ?? cur.fog);
    cur.deep.copy(themeWater?.uDeep.value ?? cur.hemiGround);
    if (themeSky) themeSky.uSunDir.value.copy(cur.sunDir);
    if (themeWater) {
      themeWater.uSunDir.value.copy(cur.sunDir);
      cur.shallow.copy(themeWater.uShallow.value);
      cur.lagoon.copy(themeWater.uLagoon.value);
    }
    cur.grade.mist.set(cur.fog.r, cur.fog.g, cur.fog.b);
    cur.grade.bloom = e.bloom ?? .18;
    cur.grade.bloomThreshold = .94;
    cur.grade.vig = .145;
    cur.grade.contrast = .18;
    cur.grade.wb.set(1.015, 1, 1.01);
  }

  function update(dt, t, aerialBlend = 0) {
    const d = targetK - currentK;
    currentK = Math.abs(d) > 0.0005 ? currentK + d * Math.min(1, dt * 1.6) : targetK;
    const k = Math.max(0, Math.min(2, currentK));
    let a, b, w;
    if (k <= 1) { a = PARAMS.day; b = PARAMS.golden; w = k; }
    else { a = PARAMS.golden; b = PARAMS.dusk; w = k - 1; }
    lerpParams(a, b, w);
    nightBlend += (nightTarget - nightBlend) * Math.min(1, Math.max(0, dt) * 1.8);
    if (Math.abs(nightTarget - nightBlend) < 0.0005) nightBlend = nightTarget;
    // 体验夜景只跟随当前主题岛，离岛后不会改变其他岛的时段。
    const night = Math.max(nightBlend, themeSky?.uNight?.value ?? 0);
    cur.night = Math.max(0, Math.min(1, Math.max(k - 1, night)));

    // 先合成唯一的有效参数，再让灯光、反射与后处理读取同一份结果。
    cur.aerosol = envOverride?.aerosol ?? .0012;
    cur.scaleHeight = envOverride?.scaleHeight ?? 14;
    if (envOverride) applyTheme(envOverride);
    if (night > 0.0001) {
      const n = night;
      cur.skyTop.lerp(NIGHT_TINT.skyTop, n);
      cur.skyMid.lerp(NIGHT_TINT.skyMid, n);
      cur.horizon.lerp(NIGHT_TINT.horizon, n);
      cur.horizonWarm.lerp(NIGHT_TINT.horizonWarm, n);
      cur.deep.lerp(NIGHT_TINT.deep, n);
      cur.shallow.lerp(NIGHT_TINT.shallow, n);
      cur.lagoon.lerp(NIGHT_TINT.lagoon, n);
      cur.skyTint.lerp(NIGHT_TINT.skyTint, n);
      cur.fog.lerp(NIGHT_TINT.fog, n);
      cur.sunGlow.lerp(NIGHT_TINT.sunGlow, n);
      cur.sunIntensity *= 1 - n * 0.9;
      cur.hemiIntensity *= 1 - n * 0.72;
      cur.exposure *= 1 - n * 0.42;
      cur.fogDensity *= 1 + n * 0.12;
    }
    sun.position.copy(sun.target.position).addScaledVector(cur.sunDir, 95);
    sun.color.copy(cur.sunColor);
    sun.intensity = cur.sunIntensity;
    fill.intensity = Math.max(.03, .0768 - .0144 * (k - 1));
    fill.color.setRGB(1, Math.min(1, 0.84 - 0.06 * (k - 1)), Math.min(1, 0.62 - 0.08 * (k - 1)));
    rim.intensity = .187 - .033 * (k - 1);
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
    if (su.uNight) su.uNight.value = cur.night;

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

    // 先合成时段与岛屿参数，再统一限制空气消光。海面、场景和体积光读同一帧的值。
    // 60 m 内两层叠加的最大消光 < 20%，逆光散射另在 SunScatterPass 限制。
    // 环绕时岛心距镜头可超过 200 m。把高空雾密度降至四分之一，300 m 处距离雾占比仍低于 5%。
    const airScale = 1 - .75 * aerialBlend;
    cur.fogDensity = THREE.MathUtils.clamp(cur.fogDensity, 0, .0028) * airScale;
    cur.aerosol = THREE.MathUtils.clamp(cur.aerosol, 0, .0032) * airScale;
    if (wu.uFogDensity) wu.uFogDensity.value = cur.fogDensity;
    if (themeWater) themeWater.uFogDensity.value = cur.fogDensity;
    scene.fog.color.copy(cur.fog);
    scene.fog.density = cur.fogDensity;

    // 换岛立即更新；时段渐变只在光照明显变化和最终稳定时烘焙，避免尾段连续重算。
    if (pmrem && !skyPixels && su.uCloudMap?.value?.image) readSky(su.uCloudMap.value.image);
    const timeChanged = !envOverride && k !== lastEnvK && (Math.abs(k - lastEnvK) >= 0.45 || k === targetK);
    if (envDirty || timeChanged) {
      buildEnvironment();
      lastEnvK = k;
      envDirty = false;
    }

    // 夜间灯光增强
    const nightFactor = Math.max(0, k - 0.35, nightBlend * 1.6);
    const boost = 1 + nightFactor * 1.45;
    const em = 1 + nightFactor * 0.85;
    for (const item of nightLights) {
      if (item.kind === 'light') item.obj.intensity = item.base * boost;
      else if (item.kind === 'emissive') item.obj.emissiveIntensity = item.base * em;
    }
  }

  // 初始时段
  setTime(initial, true);
  update(0, 0);

  return {
    sun,
    hemi,
    fill,
    rim,
    update,
    setTime,
    setNight,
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
    setEnvironmentOverride,
  };
}
