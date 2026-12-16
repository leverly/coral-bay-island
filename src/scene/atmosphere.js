import * as THREE from 'three';
import { PALETTE, SUN_DIR, DUSK_SUN_DIR } from '../config.js';

/**
 * 天空 + 光照 + 雾 + 海面配色的“时段”控制。
 * 支持白天 ↔ 黄昏平滑过渡。
 */
export function createAtmosphere(scene, sky, water) {
  // 半球光：天空蓝 → 草地暖
  const hemi = new THREE.HemisphereLight('#cfeeff', '#8fae86', 1.05);
  scene.add(hemi);

  // 主太阳（投射柔和阴影）
  const sun = new THREE.DirectionalLight('#fff3d1', 3.1);
  sun.position.copy(SUN_DIR).multiplyScalar(95);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -48;
  sc.right = 48;
  sc.top = 48;
  sc.bottom = -48;
  sc.near = 20;
  sc.far = 220;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 4;
  scene.add(sun);
  scene.add(sun.target);

  // 暖色补光（无阴影，抬升背光面）
  const fill = new THREE.DirectionalLight('#ffd6a0', 0.55);
  fill.position.set(40, 28, -55);
  scene.add(fill);

  // 冷色轮廓光（让边缘带一点蓝天反射）
  const rim = new THREE.DirectionalLight('#8fd4ff', 0.35);
  rim.position.set(-20, 16, -40);
  scene.add(rim);

  scene.fog = new THREE.FogExp2('#cdeeff', 0.0038);

  let mode = 0; // 0 = 白天, 1 = 黄昏
  let blend = 0; // 当前混合权重

  const day = {
    skyTop: new THREE.Color(PALETTE.day.skyTop),
    skyMid: new THREE.Color(PALETTE.day.skyMid),
    horizon: new THREE.Color(PALETTE.day.horizon),
    deep: new THREE.Color(PALETTE.day.deep),
    shallow: new THREE.Color(PALETTE.day.shallow),
    lagoon: new THREE.Color(PALETTE.day.lagoon),
    sun: new THREE.Color(PALETTE.day.sun),
    sunIntensity: PALETTE.day.sunIntensity,
    hemiSky: new THREE.Color(PALETTE.day.hemiSky),
    hemiGround: new THREE.Color(PALETTE.day.hemiGround),
    hemiIntensity: PALETTE.day.hemiIntensity,
    fog: new THREE.Color(PALETTE.day.fog),
  };
  const dusk = {
    skyTop: new THREE.Color(PALETTE.dusk.skyTop),
    skyMid: new THREE.Color(PALETTE.dusk.skyMid),
    horizon: new THREE.Color(PALETTE.dusk.horizon),
    deep: new THREE.Color(PALETTE.dusk.deep),
    shallow: new THREE.Color(PALETTE.dusk.shallow),
    lagoon: new THREE.Color(PALETTE.dusk.lagoon),
    sun: new THREE.Color(PALETTE.dusk.sun),
    sunIntensity: PALETTE.dusk.sunIntensity,
    hemiSky: new THREE.Color(PALETTE.dusk.hemiSky),
    hemiGround: new THREE.Color(PALETTE.dusk.hemiGround),
    hemiIntensity: PALETTE.dusk.hemiIntensity,
    fog: new THREE.Color(PALETTE.dusk.fog),
  };

  const dirA = SUN_DIR.clone();
  const dirB = DUSK_SUN_DIR.clone();
  const sunDir = new THREE.Vector3();

  // 记录需要随黄昏调节的发光体（由 main.js 注入的灯/发光材质调节）
  const nightLights = [];

  function update(dt, t) {
    const target = mode === 1 ? 1 : 0;
    blend += (target - blend) * Math.min(1, dt * 1.6);
    if (Math.abs(target - blend) < 0.001) blend = target;
    const k = blend;

    const lerpC = (a, b, out) => out.copy(a).lerp(b, k);

    // 太阳方向
    sunDir.copy(dirA).lerp(dirB, k).normalize();
    sun.position.copy(sunDir).multiplyScalar(95);

    // 主光颜色 & 强度
    sun.color.copy(day.sun).lerp(dusk.sun, k);
    sun.intensity = day.sunIntensity + (dusk.sunIntensity - day.sunIntensity) * k;
    fill.intensity = 0.55 - 0.25 * k;
    fill.color.setRGB(1, 0.84 - 0.1 * k, 0.63 - 0.15 * k);
    rim.intensity = 0.35 - 0.1 * k;

    // 半球光
    hemi.color.copy(day.hemiSky).lerp(dusk.hemiSky, k);
    hemi.groundColor.copy(day.hemiGround).lerp(dusk.hemiGround, k);
    hemi.intensity = day.hemiIntensity + (dusk.hemiIntensity - day.hemiIntensity) * k;

    // 天空 uniforms
    const su = sky.uniforms;
    lerpC(day.skyTop, dusk.skyTop, su.uTop.value);
    lerpC(day.skyMid, dusk.skyMid, su.uMid.value);
    lerpC(day.horizon, dusk.horizon, su.uHorizon.value);
    su.uSunDir.value.copy(sunDir);
    su.uSunGlow.value.copy(day.sun).lerp(dusk.sun, k);
    su.uTime.value = t;

    // 海面 uniforms
    const wu = water.uniforms;
    wu.uTime.value = t;
    lerpC(day.deep, dusk.deep, wu.uDeep.value);
    lerpC(day.shallow, dusk.shallow, wu.uShallow.value);
    lerpC(day.lagoon, dusk.lagoon, wu.uLagoon.value);
    wu.uSunDir.value.copy(sunDir);
    wu.uSunColor.value.copy(day.sun).lerp(dusk.sun, k);
    wu.uFogColor.value.copy(day.fog).lerp(dusk.fog, k);
    wu.uSkyTint.value.copy(day.horizon).lerp(dusk.horizon, k);

    // 场景雾
    scene.fog.color.copy(day.fog).lerp(dusk.fog, k);
    scene.fog.density = 0.0038 + 0.0011 * k;

    // 夜间灯光增强（喷泉、灯柱、摊位）
    const boost = 1 + k * 1.15;
    for (const item of nightLights) {
      if (item.kind === 'light') item.obj.intensity = item.base * boost;
      else if (item.kind === 'emissive') item.obj.emissiveIntensity = item.base * (1 + k * 0.7);
    }
  }

  return {
    sun,
    hemi,
    fill,
    rim,
    update,
    setMode(m) {
      mode = m;
    },
    getMode() {
      return mode;
    },
    nightLights,
    registerNightLight(obj, base, kind = 'light') {
      nightLights.push({ obj, base, kind });
    },
  };
}
