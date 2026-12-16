import * as THREE from 'three';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, createThemePaths, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';

/* ================================================================== */
/*  云阙古洲 CLOUDVEIL HERITAGE —— 人文古迹主题                          */
/*  灯笼古街 / 茶山梯田 / 云阙阁 / 天峡高线                              */
/* ================================================================== */

const h = (x, z) => islandHeightAt('cloudveil', x, z);

export function buildCloudveil() {
  const root = new THREE.Group();
  root.name = 'island-cloudveil';
  const updatables = [];
  const rng = createRng(6602);

  const terrain = createThemeTerrain('cloudveil');
  root.add(terrain);
  const water = createThemeWater('cloudveil', {
    deep: '#1e4d68', shallow: '#3d93a4', lagoon: '#8fd6c8', foam: '#fff6ea', size: 540,
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#5273b8', mid: '#c9a6b4', horizon: '#ffd9b0', sun: '#ffe2b0', sunDir: [0.48, 0.32, 0.45],
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 小径
  root.add(createThemePaths('cloudveil', [
    [[22, 10], [18, 8], [13, 7], [9, 9], [5, 10], [0, 10], [-5, 11], [-9, 13]],
    // 古街 → 北侧云阙阁
    [[5, 10], [3, 5], [1, -1], [0, -7], [0, -14]],
    // 古街 → 茶山梯田
    [[13, 7], [15, 11], [17, 15]],
    // 茶山 → 天峡东端
    [[13, 7], [9, 4], [4, 1], [1, -4]],
    // 天峡西端
    [[0, 10], [-4, 6], [-7, 1], [-10, -3]],
  ], { color: '#e7d6b6', edge: '#a3825a', halfWidth: 0.95 }));

  // ---- 灯笼古街（南侧临海台地） ----
  {
    const houses = [
      [2.0, 11.5, 0.25], [6.5, 13.2, -0.15], [11.5, 11.0, 0.1], [-2.5, 12.6, 0.4],
    ];
    const wallA = new THREE.MeshStandardMaterial({ color: '#f2ead8', roughness: 0.86 });
    const wallB = new THREE.MeshStandardMaterial({ color: '#c9a27a', roughness: 0.88 });
    const tile = new THREE.MeshStandardMaterial({ color: '#3a4352', roughness: 0.7 });
    const red = new THREE.MeshStandardMaterial({ color: '#a82f26', roughness: 0.65 });
    const gold = new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 0.4, metalness: 0.4, emissive: '#c8962a', emissiveIntensity: 0.25 });
    const lanterns = [];
    for (let i = 0; i < houses.length; i++) {
      const [x, z, rot] = houses[i];
      const y = h(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z); g.rotation.y = rot;
      // 台基
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 3.6), wallB);
      base.position.y = 0.25; base.receiveShadow = true; base.castShadow = true; g.add(base);
      // 一层墙身
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 3.0), i % 2 ? wallB : wallA);
      body.position.y = 1.8; body.castShadow = true; g.add(body);
      // 二层
      const upper = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.9, 2.4), wallA);
      upper.position.y = 4.05; upper.castShadow = true; g.add(upper);
      // 两层飞檐（四角上翘用斜置檐板近似）
      for (const [w, d, yy] of [[5.2, 4.0, 3.2], [4.2, 3.2, 5.15]]) {
        const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.62, 1.1, 4), tile);
        eave.position.y = yy + 0.4; eave.rotation.y = Math.PI / 4; eave.scale.set(w / 3.2, 1, d / 3.2);
        eave.castShadow = true; g.add(eave);
      }
      // 红柱与匾额
      for (const s of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.6, 8), red);
        col.position.set(s * 1.7, 1.8, 1.62); col.castShadow = true; g.add(col);
      }
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55), new THREE.MeshStandardMaterial({
        map: makeLabelTexture(['古街茶肆', '灯笼坊', '云阙客栈', '南渡码头'][i], { bg: '#3a2618', fg: '#ffe6a8', w: 384, h: 120 }),
        roughness: 0.6, side: THREE.DoubleSide,
      }));
      plaque.position.set(0, 3.25, 1.66); g.add(plaque);
      // 门前灯笼串
      for (let k = 0; k < 3; k++) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), glowMat('#ff5a3c', 1.5));
        lan.scale.set(0.9, 1.15, 0.9);
        lan.position.set(-1.0 + k * 1.0, 3.0, 2.1);
        g.add(lan); lanterns.push(lan);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), gold);
        cap.position.set(lan.position.x, 3.3, 2.1); g.add(cap);
      }
      root.add(g);
    }
    // 河灯水池（古街中央）
    const px = 7.2, pz = 9.0, py = h(px, pz);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(2.0, 32), new THREE.MeshStandardMaterial({ color: '#2d5f7a', roughness: 0.12, metalness: 0.3, emissive: '#163a4e', emissiveIntensity: 0.35 }));
    pond.rotation.x = -Math.PI / 2; pond.position.set(px, py + 0.14, pz);
    const pondRim = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.18, 8, 30), new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 0.9 }));
    pondRim.rotation.x = Math.PI / 2; pondRim.position.set(px, py + 0.2, pz);
    root.add(pond, pondRim);
    const riverLanterns = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), glowMat('#ffb347', 1.8));
      l.position.set(px + Math.cos(a) * 1.1, py + 0.3, pz + Math.sin(a) * 1.1);
      root.add(l); riverLanterns.push(l);
    }
    // 古街牌坊（入口）
    {
      const fx = 16.4, fz = 7.6, fy = h(fx, fz);
      const g = new THREE.Group(); g.position.set(fx, fy, fz); g.rotation.y = -0.5;
      const pillarM = new THREE.MeshStandardMaterial({ color: '#a8322a', roughness: 0.65 });
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 4.6, 8), pillarM);
        p.position.set(s * 1.7, 2.3, 0); p.castShadow = true; g.add(p);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 0.3), pillarM);
      beam.position.y = 4.4; g.add(beam);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 1.0), tile);
      roof.position.y = 4.85; roof.castShadow = true; g.add(roof);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), new THREE.MeshStandardMaterial({
        map: makeLabelTexture('云阙古洲', { bg: '#3a2618', fg: '#ffe6a8', w: 512, h: 140 }),
        side: THREE.DoubleSide, roughness: 0.6,
      }));
      board.position.set(0, 4.05, 0.2); g.add(board);
      root.add(g);
    }
    updatables.push((t) => {
      for (let i = 0; i < lanterns.length; i++) {
        lanterns[i].material.emissiveIntensity = 1.2 + 0.45 * Math.sin(t * 1.8 + i * 0.9);
        lanterns[i].rotation.z = Math.sin(t * 1.1 + i) * 0.12;
      }
      riverLanterns.forEach((l, i) => {
        l.position.y = py + 0.24 + Math.sin(t * 1.4 + i * 1.3) * 0.04;
        l.material.emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 2.3 + i);
      });
    });
  }

  // ---- 茶山梯田（东南坡） ----
  {
    const teaMat = new THREE.MeshStandardMaterial({ color: '#3f7a45', roughness: 0.92 });
    const teaMat2 = new THREE.MeshStandardMaterial({ color: '#5a9a55', roughness: 0.92 });
    const center = [14, 12];
    for (let r = 0; r < 4; r++) {
      const rad = 2.2 + r * 1.5;
      const y = h(center[0], center[1]) + r * 0.1;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.34, 6, 28), r % 2 ? teaMat2 : teaMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(center[0], y, center[1]);
      ring.scale.set(1, 0.92, 1);
      ring.receiveShadow = true;
      root.add(ring);
    }
    // 茶亭
    const tx = 14, tz = 12, ty = h(tx, tz);
    const g = new THREE.Group(); g.position.set(tx, ty + 0.2, tz);
    const woodM = new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.85 });
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 2.5, 8), woodM);
      p.position.set(dx, 1.25, dz); g.add(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 6), new THREE.MeshStandardMaterial({ color: '#4a5a4a', roughness: 0.75 }));
    roof.position.y = 3.1; roof.castShadow = true; g.add(roof);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.66, 0.12, 14), woodM);
    table.position.y = 0.9; g.add(table);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.26, 10), new THREE.MeshStandardMaterial({ color: '#d9d2c2', roughness: 0.4 }));
    pot.position.y = 1.1; g.add(pot);
    root.add(g);
  }

  // ---- 云阙阁（北侧高台，九层塔） ----
  {
    const x = 0, z = -17;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const wall = new THREE.MeshStandardMaterial({ color: '#e9ddc8', roughness: 0.85 });
    const red = new THREE.MeshStandardMaterial({ color: '#9c2f27', roughness: 0.65 });
    const tile = new THREE.MeshStandardMaterial({ color: '#37404c', roughness: 0.65 });
    const gold = new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 0.35, metalness: 0.55, emissive: '#b8841e', emissiveIntensity: 0.3 });
    // 石台
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 1.4, 8), new THREE.MeshStandardMaterial({ color: '#b8b2a4', roughness: 0.9 }));
    base.position.y = 0.7; base.receiveShadow = true; base.castShadow = true; g.add(base);
    // 九层塔身逐层收分
    let yy = 1.4;
    for (let i = 0; i < 7; i++) {
      const w = 3.2 - i * 0.28;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.5, w), i % 2 ? wall : red);
      body.position.y = yy + 0.75; body.castShadow = true; g.add(body);
      // 飞檐
      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 0.8, 4), tile);
      eave.position.y = yy + 1.75; eave.rotation.y = Math.PI / 4; eave.scale.set(1, 1, 1);
      eave.castShadow = true; g.add(eave);
      // 每层窗
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.42, 0.62), glowMat('#ffcf7a', 0.9));
      win.position.set(0, yy + 0.82, w / 2 + 0.012); g.add(win);
      yy += 1.95;
    }
    // 塔刹
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 8), gold);
    spire.position.y = yy + 0.9; spire.castShadow = true; g.add(spire);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), gold);
    orb.position.y = yy + 2.05; g.add(orb);
    // 悬钟架
    const bellM = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.8, 12), new THREE.MeshStandardMaterial({ color: '#8a7440', roughness: 0.4, metalness: 0.6, emissive: '#6a5018', emissiveIntensity: 0.25 }));
    bellM.position.set(0, 2.5, 4.2);
    const beamM = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.14), red);
    beamM.position.set(0, 3.2, 4.2);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), red);
      p.position.set(s * 0.8, 1.6, 4.2); g.add(p);
    }
    g.add(bellM, beamM);
    updatables.push((t) => {
      spire.rotation.y = t * 0.25;
      bellM.rotation.z = Math.sin(t * 0.9) * 0.05;
    });
    root.add(g);
    root.userData.bell = bellM;
  }

  // ---- 天峡高线（东西两山之间，64m 钢索） ----
  const highline = { start: [-8.2, -1.6], end: [7.4, -3.4] };
  {
    const [sx, sz] = highline.start;
    const [ex, ez] = highline.end;
    const sy = h(sx, sz), ey = h(ex, ez);
    const topY = sy + 14.5, endY = ey + 14.5;
    highline.startPos = new THREE.Vector3(sx, topY, sz);
    highline.endPos = new THREE.Vector3(ex, endY, ez);
    const wood = new THREE.MeshStandardMaterial({ color: '#7a5539', roughness: 0.85 });
    for (const [x, z, y0, label] of [[sx, sz, sy, '西', 'left'], [ex, ez, ey, '东', 'right']]) {
      const g = new THREE.Group(); g.position.set(x, y0, z);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 14.5, 6), wood);
        leg.position.set(dx * 0.85, 7.25, dz * 0.85); leg.castShadow = true; g.add(leg);
      }
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 3.2), wood);
      plat.position.y = 14.35; plat.castShadow = true; g.add(plat);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.3, 4), new THREE.MeshStandardMaterial({ color: '#37404c', roughness: 0.7 }));
      roof.position.y = 16.0; roof.rotation.y = Math.PI / 4; g.add(roof);
      root.add(g);
    }
    // 悬索桥钢缆 + 护栏
    const cableMat = new THREE.MeshStandardMaterial({ color: '#2f3540', metalness: 0.6, roughness: 0.4 });
    for (const off of [-0.6, 0.6]) {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const k = i / 24;
        pts.push(new THREE.Vector3(
          sx + (ex - sx) * k,
          topY + (endY - topY) * k - Math.sin(k * Math.PI) * 1.1,
          sz + (ez - sz) * k + off
        ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.035, 6, false), cableMat));
    }
    // 扁带（玩家走的那根）
    const band = new THREE.Mesh(new THREE.BoxGeometry(sx > ex ? sx - ex : ex - sx, 0.05, 0.2), new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 0.5 }));
    band.position.set((sx + ex) / 2, (topY + endY) / 2 - 1.1, (sz + ez) / 2);
    band.rotation.y = Math.atan2(-(ez - sz), ex - sx);
    band.rotation.z = Math.atan2((endY - topY), ex - sx) * (sx > ex ? -1 : 1);
    root.add(band);
    highline.midY = (topY + endY) / 2 - 1.1;
  }
  // 码头 / 隧道站（东南）
  const dock = { x: 22, z: 10 };
  {
    const y = h(dock.x, dock.z);
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 7), new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.9 }));
    dockM.position.set(dock.x, Math.max(y, 0.1) + 0.26, dock.z + 2.0); dockM.castShadow = true; dockM.receiveShadow = true;
    root.add(dockM);
  }

  const projects = [
    {
      key: 'cloudveil_lantern', name: '点亮河灯', icon: '🏮', type: 'experience', reward: 20,
      desc: '在古街河畔放一盏许愿灯',
      x: 7.2, z: 9.0, radius: 2.6, bg: '#c94a35', fg: '#fff3d6', ring: '#ffd166',
    },
    {
      key: 'cloudveil_tea', name: '云雾品茶', icon: '🍵', type: 'experience', reward: 20,
      desc: '在茶亭品尝新采山茶',
      x: 14, z: 12, radius: 2.6, bg: '#4f7a4a', fg: '#f4ffea', ring: '#cfe8a0',
    },
    {
      key: 'cloudveil_bell', name: '撞响云阙钟', icon: '🔔', type: 'experience', reward: 25,
      desc: '登阁撞钟，钟声传遍全岛',
      x: 0, z: -12.8, radius: 2.6, bg: '#8a6a2f', fg: '#fff3d6', ring: '#ffe08a',
    },
    {
      key: 'highline', name: '云峡走钢丝', icon: '🌉', type: 'sport', cost: 45,
      desc: '64 m 高空走钢丝：A/D 稳住重心，抵抗山谷横风',
      x: 7.4, z: -3.4, radius: 2.6, bg: '#b8862f', fg: '#2a1a05', ring: '#ffe08a',
    },
  ];

  return {
    id: 'cloudveil',
    root,
    updatables,
    spawn: { x: 18.4, z: 8.3, yaw: 1.339, pitch: 0.02 },
    station: { x: 21, z: 9.6, yaw: Math.PI * 0.62 },
    projects,
    obstacles: [
      [2.0, 11.5, 2.9], [6.5, 13.2, 2.9], [11.5, 11.0, 2.9], [-2.5, 12.6, 2.9],
      [7.2, 9.0, 2.1], [14, 12, 2.4], [0, -17, 3.4], [-8.2, -1.6, 1.8], [7.4, -3.4, 1.8],
    ],
    colliders: [
      // 古街民居（4 座，旋转矩形）
      { t: 'r', x: 2.0, z: 11.5, hx: 2.35, hz: 1.95, rot: 0.25 },
      { t: 'r', x: 6.5, z: 13.2, hx: 2.35, hz: 1.95, rot: -0.15 },
      { t: 'r', x: 11.5, z: 11.0, hx: 2.35, hz: 1.95, rot: 0.1 },
      { t: 'r', x: -2.5, z: 12.6, hx: 2.35, hz: 1.95, rot: 0.4 },
      // 河灯水池
      { t: 'c', x: 7.2, z: 9.0, r: 2.15 },
      // 古街牌坊两根立柱（局部 ±1.7，rot=-0.5）
      { t: 'c', x: 16.4 + Math.cos(-0.5) * 1.7, z: 7.6 - Math.sin(-0.5) * 1.7, r: 0.32 },
      { t: 'c', x: 16.4 - Math.cos(-0.5) * 1.7, z: 7.6 + Math.sin(-0.5) * 1.7, r: 0.32 },
      // 茶亭
      { t: 'c', x: 14, z: 12, r: 2.35 },
      // 云阙阁石台
      { t: 'c', x: 0, z: -17, r: 5.15 },
      // 天峡钢索两端塔架
      { t: 'c', x: -8.2, z: -1.6, r: 1.65 },
      { t: 'c', x: 7.4, z: -3.4, r: 1.65 },
      // 码头甲板
      { t: 'r', x: 22, z: 12, hx: 1.55, hz: 3.55, rot: 0 },
    ],
    env: {
      sunColor: '#ffe0b5', sunIntensity: 2.5, sunDir: [0.48, 0.36, 0.45],
      hemiSky: '#d8d2ee', hemiGround: '#6a5a4c', hemiIntensity: 0.82,
      fogColor: '#e8cfc2', fogDensity: 0.0034, exposure: 0.93,
    },
    sport: { kind: 'highline', highline },
    snapshots: () => ({}),
  };
}
