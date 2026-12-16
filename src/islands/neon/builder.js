import * as THREE from 'three';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, createThemePaths, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';

/* ================================================================== */
/*  霓虹环礁 NEON ATOLL —— 科幻未来城市主题                              */
/*  星港大厅 / 全息中继站 / 反重力塔 / 磁浮环道                          */
/* ================================================================== */

const h = (x, z) => islandHeightAt('neon', x, z);

export function buildNeon() {
  const root = new THREE.Group();
  root.name = 'island-neon';
  const updatables = [];
  const rng = createRng(4404);

  const terrain = createThemeTerrain('neon');
  root.add(terrain);
  const water = createThemeWater('neon', {
    deep: '#061a30', shallow: '#124568', lagoon: '#1e9ab8', foam: '#d6f8ff', size: 560,
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#0a1436', mid: '#2a3c7a', horizon: '#ff6ab8', sun: '#9fe8ff', sunDir: [0.4, 0.3, 0.5],
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 小径（发光步道）
  root.add(createThemePaths('neon', [
    [[24, 6], [19, 4], [14, 3], [9, 2], [4, 1], [0, 0]],
    // 星港 → 中继站
    [[4, 1], [0, 4], [-4, 6], [-7, 8]],
    // 中继站 → 反重力塔
    [[0, 0], [0, -6], [0, -12], [0, -17]],
    // 环道内圈联络道
    [[19, 4], [16, -2], [10, -6], [3, -8], [-4, -6], [-10, -3], [-15, 1], [-18, 5]],
    [[-18, 5], [-14, 9], [-8, 11], [-1, 12], [6, 11], [13, 9], [19, 6]],
  ], { color: '#2a4a6a', edge: '#18d6e8', halfWidth: 1.05 }));

  const neonCyan = '#18d6e8';
  const neonMagenta = '#ff4fd8';
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1b2a3e', roughness: 0.45, metalness: 0.65 });
  const lightMetal = new THREE.MeshStandardMaterial({ color: '#c9dbe8', roughness: 0.35, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: '#0e2a48', roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.78, emissive: '#18a0c0', emissiveIntensity: 0.22 });

  // ---- 星港大厅（南侧，登岛点） ----
  {
    const x = 6, z = 9.5;
    const y = h(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z);
    // 弧形航站楼顶
    const hall = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 3.6, 20, 1, false, 0, Math.PI), lightMetal);
    hall.rotation.y = Math.PI; hall.rotation.z = Math.PI;
    hall.position.y = 3.6; hall.scale.set(1.35, 1, 0.9); hall.castShadow = true; g.add(hall);
    const hallBase = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 7), darkMetal);
    hallBase.position.y = 0.3; hallBase.receiveShadow = true; g.add(hallBase);
    // 玻璃幕墙
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.0, 3.0, 16, 1, true, 0, Math.PI), glass);
    wall.rotation.y = Math.PI; wall.rotation.z = Math.PI; wall.position.y = 1.8; wall.scale.set(1.35, 1, 0.9); g.add(wall);
    // 霓虹灯带
    const strip = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.1, 6, 28, Math.PI), glowMat(neonCyan, 1.8));
    strip.rotation.x = Math.PI / 2; strip.rotation.z = Math.PI; strip.position.y = 3.55; strip.scale.set(1.32, 0.88, 1); g.add(strip);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.1), new THREE.MeshStandardMaterial({
      map: makeLabelTexture('星港大厅', { bg: '#0a1a2c', fg: '#7ff4ff', sub: 'STARPORT TERMINAL', icon: '🛸', w: 640, h: 150 }),
      side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.4,
    }));
    sign.position.set(0, 5.4, 3.6); g.add(sign);
    // 导览机器人（悬浮发光球）
    const bots = [];
    for (let i = 0; i < 3; i++) {
      const bot = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), glowMat('#7ff4ff', 1.5));
      bot.position.set(-3 + i * 3, 1.6, 3.2);
      bot.userData.phase = i * 2.1;
      g.add(bot); bots.push(bot);
    }
    updatables.push((t) => {
      strip.material.emissiveIntensity = 1.4 + 0.5 * Math.sin(t * 1.6);
      bots.forEach((b, i) => {
        b.position.x = -3 + i * 3 + Math.sin(t * 0.7 + b.userData.phase) * 0.8;
        b.position.y = 1.6 + Math.sin(t * 1.3 + b.userData.phase) * 0.25;
      });
    });
    root.add(g);
  }

  // ---- 全息中继站（中央广场，发光塔 + 悬浮全息环） ----
  {
    const x = 0, z = 0;
    const y = h(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.8, 0.5, 24), darkMetal);
    plinth.position.y = 0.25; plinth.receiveShadow = true; plinth.castShadow = true; g.add(plinth);
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.2, 9.5, 12), lightMetal);
    pylon.position.y = 5.0; pylon.castShadow = true; g.add(pylon);
    // 顶部能量核心
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), glowMat(neonMagenta, 1.9));
    core.position.y = 10.6; g.add(core);
    // 悬浮全息环
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const r = 2.4 + i * 1.3;
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 40), new THREE.MeshBasicMaterial({ color: i % 2 ? neonMagenta : neonCyan, transparent: true, opacity: 0.82 }));
      torus.position.y = 8.4 + i * 0.9;
      torus.rotation.x = Math.PI / 2 + (i - 1) * 0.35;
      g.add(torus); rings.push(torus);
    }
    // 四周数据屏
    const screenTex = makeLabelTexture('全息中继站', { bg: '#071626', fg: '#7ff4ff', sub: 'HOLO RELAY · ONLINE', icon: '🌐', w: 640, h: 160 });
    for (const [dx, dz, rot] of [[0, 3.1, 0], [3.1, 0, Math.PI / 2], [-3.6, 0, -Math.PI / 2]]) {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), new THREE.MeshStandardMaterial({ map: screenTex, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.4 }));
      sc.position.set(dx, 1.7, dz); sc.rotation.y = rot; g.add(sc);
    }
    updatables.push((t) => {
      core.rotation.y = t * 0.6; core.rotation.x = t * 0.3;
      core.material.emissiveIntensity = 1.5 + 0.55 * Math.sin(t * 2.1);
      rings.forEach((r, i) => { r.rotation.z = t * (0.4 + i * 0.15) * (i % 2 ? -1 : 1); });
    });
    root.add(g);
  }

  // ---- 反重力塔（北侧，高塔 + 零重力环） ----
  {
    const x = 0, z = -19;
    const y = h(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 1.0, 16), darkMetal);
    base.position.y = 0.5; base.receiveShadow = true; base.castShadow = true; g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 22, 14), lightMetal);
    shaft.position.y = 12; shaft.castShadow = true; g.add(shaft);
    // 塔身发光环
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0 - i * 0.12, 0.1, 6, 26), glowMat(i % 2 ? neonCyan : neonMagenta, 1.5));
      ring.rotation.x = Math.PI / 2; ring.position.y = 4 + i * 3.2; g.add(ring);
    }
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.2, 12), lightMetal);
    top.position.y = 25; top.castShadow = true; g.add(top);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), glowMat('#ff4fd8', 2.0));
    beacon.position.y = 27.6; g.add(beacon);
    // 零重力观景环（悬浮）
    const halo = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.3, 10, 44), glass);
    halo.rotation.x = Math.PI / 2; halo.position.y = 17; g.add(halo);
    const haloGlow = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.08, 6, 44), glowMat(neonCyan, 1.6));
    haloGlow.rotation.x = Math.PI / 2; haloGlow.position.y = 17.4; g.add(haloGlow);
    updatables.push((t) => {
      beacon.material.emissiveIntensity = 1.5 + 0.6 * Math.sin(t * 2.4);
      halo.rotation.z = t * 0.22;
      haloGlow.rotation.z = t * 0.22;
    });
    root.add(g);
  }

  // ---- 磁浮环道（环绕全岛的高架发光环线，420m 闭合） ----
  const maglev = { radius: 21.5, railY: 5.4 };
  {
    const R = maglev.radius, railY = maglev.railY;
    // 圆形高架轨：用 TubeGeometry 做发光轨道 + 支柱
    const curvePts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      curvePts.push(new THREE.Vector3(Math.cos(a) * R, railY, Math.sin(a) * R));
    }
    const loopCurve = new THREE.CatmullRomCurve3(curvePts, true);
    maglev.curve = loopCurve;
    const rail = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 120, 0.42, 8, true), new THREE.MeshStandardMaterial({ color: '#22364e', roughness: 0.35, metalness: 0.7, emissive: '#0f6a8a', emissiveIntensity: 0.35 }));
    root.add(rail);
    const glowRail = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 120, 0.14, 6, true), new THREE.MeshBasicMaterial({ color: neonCyan }));
    glowRail.scale.set(1.0, 1.06, 1.0); glowRail.position.y = 0.02;
    root.add(glowRail);
    // 支柱
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      const gy = h(x, z);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, railY - gy, 8), darkMetal);
      pillar.position.set(x, gy + (railY - gy) / 2, z);
      pillar.castShadow = true;
      root.add(pillar);
    }
    // 加速带（与模拟 boostPads 对应的地面发光段）
    const padMat = glowMat(neonMagenta, 1.6);
    for (const s of [55, 130, 225, 305, 375]) {
      const a = (s / 420) * Math.PI * 2 + Math.PI / 2;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.2), padMat);
      pad.position.set(Math.cos(a) * R, railY + 0.5, Math.sin(a) * R);
      pad.rotation.y = -a;
      root.add(pad);
    }
  }

  // ---- 霓虹大楼群（环礁陆地上的未来城市天际线） ----
  {
    const towerCols = [neonCyan, neonMagenta, '#ffe08a', '#7a8cff'];
    const towers = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + 0.2;
      const rr = 12 + rng() * 4.5;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.hypot(x - 6, z - 9.5) < 8 || Math.hypot(x, z) < 8 || Math.hypot(x, z + 19) < 8) continue;
      const gy = h(x, z);
      if (gy < 0.6) continue;
      const hgt = 4.5 + rng() * 11;
      const wid = 1.5 + rng() * 1.5;
      const body = new THREE.Mesh(new THREE.BoxGeometry(wid, hgt, wid), rng() > 0.5 ? darkMetal : lightMetal);
      body.position.set(x, gy + hgt / 2, z);
      body.castShadow = true; body.receiveShadow = true;
      root.add(body);
      const band = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.08, 0.2, wid + 0.08), glowMat(towerCols[i % towerCols.length], 1.4));
      band.position.set(x, gy + hgt * (0.45 + rng() * 0.35), z);
      root.add(band);
      towers.push(band);
    }
    updatables.push((t) => {
      towers.forEach((b, i) => { b.material.emissiveIntensity = 1.2 + 0.35 * Math.sin(t * 1.7 + i); });
    });
  }

  // 码头 / 隧道站（东南）
  const dock = { x: 24, z: 6 };
  {
    const y = h(dock.x, dock.z);
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 7), darkMetal);
    dockM.position.set(dock.x, Math.max(y, 0.1) + 0.3, dock.z + 1.6); dockM.castShadow = true; dockM.receiveShadow = true;
    root.add(dockM);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 7), glowMat(neonCyan, 1.6));
    strip.position.set(dock.x, Math.max(y, 0.1) + 0.48, dock.z + 1.6);
    root.add(strip);
  }

  const projects = [
    {
      key: 'neon_starport', name: '全息导览', icon: '🛸', type: 'experience', reward: 20,
      desc: '唤醒星港 AI，查看环礁实时数据',
      x: 6, z: 12.5, radius: 2.8, bg: '#0a5a78', fg: '#dffaff', ring: '#7ff4ff',
    },
    {
      key: 'neon_holo', name: '光影共振', icon: '🌐', type: 'experience', reward: 25,
      desc: '站在中继站中央，让光环随你律动',
      x: 0, z: 2.2, radius: 2.8, bg: '#7a2a8a', fg: '#ffe6fb', ring: '#ff8ae8',
    },
    {
      key: 'neon_tower', name: '零重力舱', icon: '🛰', type: 'experience', reward: 25,
      desc: '进入反重力舱，漂浮着俯瞰未来城',
      x: 0, z: -14.6, radius: 2.8, bg: '#1a4a8a', fg: '#e0f4ff', ring: '#7ff4ff',
    },
    {
      key: 'maglev', name: '磁浮环道', icon: '🏎', type: 'sport', cost: 80,
      desc: '420 m 磁浮竞速：A/D 走线，W/Shift 推进，S 制动散热',
      x: 21.5, z: 0, radius: 3.0, bg: '#b020a0', fg: '#fff0fb', ring: '#ff8ae8',
    },
  ];

  return {
    id: 'neon',
    root,
    updatables,
    spawn: { x: 19.5, z: 4.5, yaw: 1.305, pitch: 0.02 },
    station: { x: 23.2, z: 5.2, yaw: Math.PI * 0.62 },
    projects,
    obstacles: [
      [6, 9.5, 6.2], [0, 0, 4.4], [0, -19, 5.2],
    ],
    colliders: [
      // 星港大厅（12×7 平台）
      { t: 'r', x: 6, z: 9.5, hx: 6.05, hz: 3.55, rot: 0 },
      // 全息中继站基座
      { t: 'c', x: 0, z: 0, r: 4.6 },
      // 反重力塔基座
      { t: 'c', x: 0, z: -19, r: 5.25 },
      // 码头
      { t: 'r', x: 24, z: 7.6, hx: 1.65, hz: 3.55, rot: 0 },
      // 磁浮环道支柱（16 根）
      ...Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return { t: 'c', x: Math.cos(a) * 21.5, z: Math.sin(a) * 21.5, r: 0.5 };
      }),
    ],
    env: {
      sunColor: '#a8e8ff', sunIntensity: 2.0, sunDir: [0.4, 0.35, 0.5],
      hemiSky: '#8ad8f0', hemiGround: '#1a2a48', hemiIntensity: 0.9,
      fogColor: '#7a6aa8', fogDensity: 0.0036, exposure: 0.96,
    },
    sport: { kind: 'maglev', maglev },
    snapshots: () => ({}),
  };
}
