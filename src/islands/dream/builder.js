import * as THREE from 'three';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, createThemePaths, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';

/* ================================================================== */
/*  星梦浮岛 DREAMWEAVER ISLES —— 奇幻想象主题                           */
/*  晶语森林 / 浮空王城 / 幻月湖 / 御风台                                */
/* ================================================================== */

const h = (x, z) => islandHeightAt('dream', x, z);

export function buildDream() {
  const root = new THREE.Group();
  root.name = 'island-dream';
  const updatables = [];
  const rng = createRng(5503);

  const terrain = createThemeTerrain('dream');
  root.add(terrain);
  const water = createThemeWater('dream', {
    deep: '#2b2468', shallow: '#5b58b8', lagoon: '#a99cf0', foam: '#f4eaff', size: 520,
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#2a1e6b', mid: '#7a4fb8', horizon: '#ff9ad6', sun: '#ffe0f4', sunDir: [-0.3, 0.42, 0.55],
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 双月（悬于天空的发光球）
  const moons = [];
  for (const [x, y, z, r, col] of [[-40, 52, -80, 5.6, '#ffd6f2'], [26, 38, -95, 3.4, '#b6e4ff']]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(x, y, z);
    root.add(m); moons.push(m);
  }

  // 悬浮碎石（空中缓慢浮动）
  const floaters = [];
  const rockMat = new THREE.MeshStandardMaterial({ color: '#5a4a8a', roughness: 0.9, emissive: '#3a2a6a', emissiveIntensity: 0.25 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rr = 14 + rng() * 6;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 + rng() * 1.2, 0), rockMat);
    rock.position.set(Math.cos(a) * rr, 17 + rng() * 8, Math.sin(a) * rr);
    rock.rotation.set(rng() * 3, rng() * 3, 0);
    rock.castShadow = true;
    rock.userData.baseY = rock.position.y;
    rock.userData.phase = i * 1.4;
    root.add(rock); floaters.push(rock);
  }
  updatables.push((t) => {
    for (const f of floaters) {
      f.position.y = f.userData.baseY + Math.sin(t * 0.6 + f.userData.phase) * 0.7;
      f.rotation.y += 0.002;
    }
    moons[0].material.color.setHSL(0.92, 0.35, 0.82 + 0.05 * Math.sin(t * 0.7));
  });

  // 小径
  root.add(createThemePaths('dream', [
    [[18, 12], [13, 10], [8, 8], [4, 4], [1, 0], [-3, -1], [-7, -3]],
    // 王城 → 幻月湖
    [[4, 4], [6, 8], [8, 10], [9, 11]],
    // 王城 → 晶语森林
    [[1, 0], [5, -2], [9, -4], [12, -7]],
    // 御风台（北侧）
    [[1, 0], [0, -6], [0, -11], [0, -15]],
  ], { color: '#d9c9ee', edge: '#8a6fb8', halfWidth: 0.95 }));

  // ---- 晶语森林（东北，巨型发光水晶树） ----
  {
    const x = 12.5, z = -7.5;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunkM = new THREE.MeshStandardMaterial({ color: '#3a2c6a', roughness: 0.85 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 8, 8), trunkM);
    trunk.position.y = 4; trunk.castShadow = true; g.add(trunk);
    const crystals = [];
    const cols = ['#b78cff', '#ff8ad8', '#7fe4ff', '#ffe08a'];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const len = 3.2 + rng() * 3.6;
      const cry = new THREE.Mesh(new THREE.ConeGeometry(0.62 + rng() * 0.4, len, 5), glowMat(cols[i % cols.length], 1.35));
      const r = 1.2 + rng() * 2.4;
      cry.position.set(Math.cos(a) * r, 7.4 + rng() * 2.6, Math.sin(a) * r);
      cry.rotation.z = Math.cos(a) * 0.9; cry.rotation.x = -Math.sin(a) * 0.9;
      cry.castShadow = true;
      g.add(cry); crystals.push(cry);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.9, 0), glowMat('#ffe9ff', 1.9));
    core.position.y = 9.6; g.add(core); crystals.push(core);
    // 林间小水晶簇
    for (let i = 0; i < 14; i++) {
      const a = rng() * Math.PI * 2, r = 4 + rng() * 4.5;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const cy0 = h(x + cx, z + cz) - y;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.2 + rng() * 0.25, 0.9 + rng() * 1.2, 5), glowMat(cols[i % cols.length], 1.1));
      c.position.set(cx, cy0 + 0.7, cz);
      c.rotation.z = rng.range(-0.3, 0.3);
      g.add(c); crystals.push(c);
    }
    updatables.push((t) => {
      core.rotation.y = t * 0.5;
      core.position.y = 9.6 + Math.sin(t * 1.1) * 0.25;
      for (let i = 0; i < crystals.length; i++) {
        crystals[i].material.emissiveIntensity = 1.0 + 0.45 * Math.sin(t * 1.6 + i * 0.7);
      }
    });
    root.add(g);
  }

  // ---- 浮空王城（西南高地，城堡 + 漂浮环 + 热气球） ----
  const castle = { x: -10, z: -4 };
  {
    const x = castle.x, z = castle.z;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y - 1.2, z);
    const stone = new THREE.MeshStandardMaterial({ color: '#d8cdea', roughness: 0.8 });
    const wallM = new THREE.MeshStandardMaterial({ color: '#e9defa', roughness: 0.75 });
    const roofM = new THREE.MeshStandardMaterial({ color: '#7a4fc4', roughness: 0.55, metalness: 0.2 });
    const goldM = new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.3, metalness: 0.6, emissive: '#b8841e', emissiveIntensity: 0.3 });
    // 浮空基座（倒锥台 + 下方悬岩）
    const underside = new THREE.Mesh(new THREE.ConeGeometry(7.4, 6.5, 8), new THREE.MeshStandardMaterial({ color: '#4a3a7a', roughness: 0.9 }));
    underside.position.y = -2.6; underside.rotation.y = Math.PI / 8; underside.castShadow = true; g.add(underside);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.2, 1.6, 10), stone);
    deck.position.y = 1.2; deck.receiveShadow = true; deck.castShadow = true; g.add(deck);
    // 主楼
    const keep = new THREE.Mesh(new THREE.BoxGeometry(4.6, 7.5, 4.6), wallM);
    keep.position.y = 5.6; keep.castShadow = true; g.add(keep);
    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 3.8, 4), roofM);
    keepRoof.position.y = 11.2; keepRoof.rotation.y = Math.PI / 4; keepRoof.castShadow = true; g.add(keepRoof);
    // 四角塔楼
    for (const [dx, dz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 8.4, 10), wallM);
      t.position.set(dx, 5.0, dz); t.castShadow = true; g.add(t);
      const tr = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.0, 10), roofM);
      tr.position.set(dx, 10.6, dz); tr.castShadow = true; g.add(tr);
      const flag = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 4), goldM);
      flag.position.set(dx, 12.4, dz); g.add(flag);
    }
    // 城门与发光窗
    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.2), new THREE.MeshStandardMaterial({ color: '#4a2e5e', roughness: 0.4, emissive: '#ffb347', emissiveIntensity: 0.7 }));
    gate.position.set(0, 3.0, 2.32); g.add(gate);
    for (const [dx, yy] of [[-1.2, 7.6], [1.2, 7.6], [0, 9.2]]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1), glowMat('#ffd98a', 1.2));
      win.position.set(dx, yy, 2.32); g.add(win);
    }
    // 浮空光环
    const halo = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.14, 8, 48), glowMat('#ff8ad8', 1.4));
    halo.rotation.x = Math.PI / 2; halo.position.y = 4.2; g.add(halo);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.07, 6, 48), glowMat('#8fe4ff', 1.2));
    halo2.rotation.x = Math.PI / 2 + 0.12; halo2.position.y = 4.2; g.add(halo2);
    updatables.push((t) => {
      halo.rotation.z = t * 0.25;
      halo2.rotation.z = -t * 0.18;
      halo.position.y = 4.2 + Math.sin(t * 0.9) * 0.18;
    });
    root.add(g);

    // 云顶热气球（王城旁，可看可互动）
    const balloon = new THREE.Group();
    const bx = x + 8.5, bz = z + 5.5, by = h(bx, bz) + 13;
    balloon.position.set(bx, by, bz);
    const env = new THREE.Mesh(new THREE.SphereGeometry(2.6, 18, 14), new THREE.MeshStandardMaterial({ color: '#ff8ad8', roughness: 0.55, emissive: '#b0468a', emissiveIntensity: 0.25 }));
    env.scale.set(1, 1.22, 1); env.castShadow = true; balloon.add(env);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.16, 8, 24), new THREE.MeshStandardMaterial({ color: '#ffe08a', roughness: 0.5 }));
    stripe.rotation.x = Math.PI / 2; stripe.position.y = 0.3; balloon.add(stripe);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.85 }));
    basket.position.y = -3.7; balloon.add(basket);
    for (const [dx, dz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 4), new THREE.MeshStandardMaterial({ color: '#e9d8b8' }));
      rope.position.set(dx, -2.4, dz); balloon.add(rope);
    }
    balloon.userData.baseY = by; balloon.userData.phase = 1.2;
    root.add(balloon); floaters.push(balloon);
  }

  // ---- 幻月湖（东南，双月倒影） ----
  {
    const x = 9, z = 11;
    const y = h(x, z);
    const lakeMat = new THREE.MeshStandardMaterial({ color: '#3a3a9a', roughness: 0.08, metalness: 0.45, emissive: '#2a2470', emissiveIntensity: 0.45 });
    const lake = new THREE.Mesh(new THREE.CircleGeometry(4.6, 40), lakeMat);
    lake.rotation.x = -Math.PI / 2; lake.position.set(x, Math.max(y, 0.15) + 0.22, z);
    root.add(lake);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.34, 8, 40), new THREE.MeshStandardMaterial({ color: '#8a7ab8', roughness: 0.8 }));
    rim.rotation.x = Math.PI / 2; rim.position.set(x, Math.max(y, 0.15) + 0.28, z);
    root.add(rim);
    // 湖面双月光斑
    for (const [dx, dz, r] of [[-1.1, -0.6, 1.15], [0.7, 0.4, 0.7]]) {
      const moonRef = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: '#ffd6f2', transparent: true, opacity: 0.72 }));
      moonRef.rotation.x = -Math.PI / 2; moonRef.position.set(x + dx, Math.max(y, 0.15) + 0.25, z + dz);
      moonRef.userData.phase = dx;
      root.add(moonRef);
      updatables.push((t) => { moonRef.scale.setScalar(1 + Math.sin(t * 1.2 + dx) * 0.07); });
    }
    updatables.push((t) => { lakeMat.emissiveIntensity = 0.35 + 0.18 * Math.sin(t * 0.9); });
  }

  // 御风台（北侧高台，起飞平台）
  const glide = { x: 0, z: -15 };
  {
    const y = h(glide.x, glide.z);
    const g = new THREE.Group(); g.position.set(glide.x, y, glide.z);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#d9c9ee', roughness: 0.7 }));
    plat.position.y = 0.25; plat.receiveShadow = true; g.add(plat);
    // 风车/翼饰
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6, 8), new THREE.MeshStandardMaterial({ color: '#4a3a7a', roughness: 0.6 }));
    mast.position.y = 3.2; g.add(mast);
    const wing = new THREE.Group(); wing.position.y = 5.4;
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.8), glowMat('#ff8ad8', 1.2));
      w.position.x = s * 1.4; w.rotation.z = s * 0.25; wing.add(w);
    }
    g.add(wing);
    updatables.push((t) => { wing.rotation.y = t * 0.6; });
    root.add(g);
  }

  // 码头 / 隧道站（东南）
  const dock = { x: 18, z: 12 };
  {
    const y = h(dock.x, dock.z);
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 7), new THREE.MeshStandardMaterial({ color: '#6a5a9a', roughness: 0.85 }));
    dockM.position.set(dock.x, Math.max(y, 0.1) + 0.26, dock.z + 2.0); dockM.castShadow = true;
    root.add(dockM);
  }

  const projects = [
    {
      key: 'dream_crystal', name: '唤醒水晶树', icon: '🔮', type: 'experience', reward: 25,
      desc: '触碰水晶树，听它回应一段旋律',
      x: 12.5, z: -5.2, radius: 2.6, bg: '#7a4fc4', fg: '#f8f0ff', ring: '#ff8ad8',
    },
    {
      key: 'dream_balloon', name: '云顶热气球', icon: '🎈', type: 'experience', reward: 25,
      desc: '乘热气球绕浮空城堡一圈',
      x: -1.5, z: 1.5, radius: 2.6, bg: '#d95a9a', fg: '#fff2fb', ring: '#ffd6f2',
    },
    {
      key: 'dream_moon', name: '幻月倒影', icon: '🌙', type: 'experience', reward: 20,
      desc: '在湖边找到双月同框的瞬间',
      x: 9, z: 11, radius: 2.8, bg: '#4a4ab0', fg: '#eef0ff', ring: '#b6e4ff',
    },
    {
      key: 'skyglider', name: '星穹翼行', icon: '🪁', type: 'sport', cost: 70,
      desc: '360 m 三维翼行：A/D 横滚、W/S 升降、Shift 冲刺穿环',
      x: 0, z: -15, radius: 3.0, bg: '#c04fa8', fg: '#fff0fb', ring: '#ffd6f2',
    },
  ];

  return {
    id: 'dream',
    root,
    updatables,
    spawn: { x: 14.4, z: 10.4, yaw: 1.217, pitch: 0.02 },
    station: { x: 17, z: 11.2, yaw: Math.PI * 0.68 },
    projects,
    obstacles: [
      [12.5, -7.5, 3.2], [-10, -4, 6.4], [-1.5, 1.5, 1.6], [9, 11, 4.9], [0, -15, 3.6],
    ],
    colliders: [
      // 晶语森林水晶树
      { t: 'c', x: 12.5, z: -7.5, r: 3.35 },
      // 浮空王城基座（半径 7.2）
      { t: 'c', x: -10, z: -4, r: 7.25 },
      // 幻月湖
      { t: 'c', x: 9, z: 11, r: 4.95 },
      // 御风台
      { t: 'c', x: 0, z: -15, r: 3.75 },
      // 码头甲板
      { t: 'r', x: 18, z: 14, hx: 1.55, hz: 3.55, rot: 0 },
    ],
    env: {
      sunColor: '#ffd9f0', sunIntensity: 2.2, sunDir: [-0.32, 0.45, 0.55],
      hemiSky: '#c9b3ff', hemiGround: '#5a4a8a', hemiIntensity: 0.95,
      fogColor: '#b99ad8', fogDensity: 0.0032, exposure: 0.95,
    },
    sport: { kind: 'skyglider', glide },
    snapshots: () => ({}),
  };
}
