import * as THREE from 'three';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, createThemePaths, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';

/* ================================================================== */
/*  翡翠原屿 EMERALD WILDS —— 自然风光主题                              */
/*  雨林驿站（飞瀑冷泉） / 古树观景台 / 火山口瞭望 / 飞索营地            */
/* ================================================================== */

const h = (x, z) => islandHeightAt('emerald', x, z);

export function buildEmerald() {
  const root = new THREE.Group();
  root.name = 'island-emerald';
  const updatables = [];
  const rng = createRng(7701);

  // 地形 / 海 / 天
  const terrain = createThemeTerrain('emerald');
  root.add(terrain);
  const water = createThemeWater('emerald', {
    deep: '#0a5068', shallow: '#19a3a8', lagoon: '#5fe0b8', foam: '#f3fff8', size: 560,
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#2c78c9', mid: '#8fd0e8', horizon: '#daf4e6', sun: '#fff4cf', sunDir: [-0.44, 0.6, 0.48],
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 小径
  const paths = createThemePaths('emerald', [
    // 码头 → 雨林驿站 → 古树 → 火山口
    [[24, 18], [19, 15], [15, 11], [12, 6], [10, 0], [8, -6], [5, -11], [2, -15]],
    // 驿站 → 古树（东侧）
    [[15, 11], [17, 7], [18, 2], [16, -3]],
    // 驿站 → 飞索营地（西侧）
    [[12, 6], [6, 7], [0, 8], [-5, 10], [-8, 13]],
    // 西侧环线
    [[-8, 13], [-14, 8], [-16, 1], [-12, -4]],
  ], { color: '#dcc79c', edge: '#9c7a4e', halfWidth: 0.9 });
  root.add(paths);

  // 植被：雨林树（InstancedMesh 简化）与蕨类
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a3f2c', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2f7d42', roughness: 0.9 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#3f9b52', roughness: 0.9 });
  const spots = [];
  for (let i = 0; i < 260; i++) {
    const a = rng() * Math.PI * 2;
    const r = 8 + rng() * 22;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = h(x, z);
    if (y < 1.6 || y > 12) continue;
    // 避开小径与据点
    if (Math.hypot(x - 12, z - 6) < 6 || Math.hypot(x - 16, z - 1) < 5) continue;
    if (Math.abs(x) < 3 && z < -6 && z > -16) continue;
    spots.push([x, y, z, 0.7 + rng() * 0.8]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 3.4, 6);
  trunkGeo.translate(0, 1.7, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.5, 1);
  crownGeo.scale(1, 0.75, 1);
  crownGeo.translate(0, 3.8, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, leafMat, spots.length);
  const crowns2 = new THREE.InstancedMesh(crownGeo, leafMat2, spots.length);
  const d = new THREE.Object3D();
  spots.forEach(([x, y, z, s], i) => {
    d.position.set(x, y, z); d.rotation.set(0, rng() * 6.28, 0); d.scale.set(s, s * (0.85 + rng() * 0.4), s);
    d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix);
    crowns.setMatrixAt(i, d.matrix);
    d.position.y = y + 0.6 * s; d.scale.set(s * 0.85, s * 0.7, s * 0.85); d.updateMatrix();
    crowns2.setMatrixAt(i, d.matrix);
  });
  trunks.castShadow = true; crowns.castShadow = true; crowns2.castShadow = true;
  root.add(trunks, crowns, crowns2);

  // ---- 雨林驿站 + 飞瀑冷泉（南侧台地，登岛点） ----
  {
    const x = 10.5, z = 9.5;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    // 木质驿站小屋
    const wood = new THREE.MeshStandardMaterial({ color: '#8c5f3d', roughness: 0.9 });
    const roof = new THREE.MeshStandardMaterial({ color: '#3a7a4e', roughness: 0.8 });
    const house = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 3.2), wood);
    house.position.y = 1.3; house.castShadow = true; house.receiveShadow = true;
    const roofM = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.0, 4), roof);
    roofM.position.y = 3.5; roofM.rotation.y = Math.PI / 4; roofM.castShadow = true;
    g.add(house, roofM);
    // 驿站招牌
    const labelTex = makeLabelTexture('雨林驿站', { bg: '#2f6b45', fg: '#fff3d0', sub: 'EMERALD CAMP', icon: '🌿', w: 512, h: 160 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6, side: THREE.DoubleSide }));
    sign.position.set(0, 2.9, 1.72);
    g.add(sign);
    // 冷泉池（按池心实测地形落地，避免边缘悬空）
    const px = 4.6, pz = 0.4;
    const poolBase = Math.max(h(x + px, z + pz) - y, -2.2);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.4, 36), new THREE.MeshStandardMaterial({ color: '#3fd0c8', roughness: 0.15, metalness: 0.2, emissive: '#1b8f96', emissiveIntensity: 0.25 }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(px, poolBase + 0.1, pz);
    // 池壁：一圈石质矮沿，顺着地面高差下沉
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.22, 8, 36), new THREE.MeshStandardMaterial({ color: '#7d7f7a', roughness: 0.95 }));
    rim.rotation.x = Math.PI / 2; rim.position.set(px, poolBase + 0.16, pz);
    // 池底托座，遮住池面与坡地间的缝隙
    const poolBed = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.75, 1.4, 28), new THREE.MeshStandardMaterial({ color: '#4a6b5a', roughness: 0.95 }));
    poolBed.position.set(px, poolBase - 0.62, pz);
    g.add(pool, rim, poolBed);
    // 飞瀑：上游岩石 + 垂直水带
    const rockMat = new THREE.MeshStandardMaterial({ color: '#6f7772', roughness: 0.95 });
    const cliffBase = h(x + 7.4, z - 2.6) - y;
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 4.2, 7), rockMat);
    cliff.position.set(7.4, cliffBase + 1.6, -2.6); cliff.castShadow = true;
    const fallMat = new THREE.MeshStandardMaterial({ color: '#dff8ff', emissive: '#9fe8ff', emissiveIntensity: 0.6, transparent: true, opacity: 0.8 });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 4.0), fallMat);
    fall.position.set(6.0, cliffBase + 1.8, -1.2); fall.rotation.y = -0.7;
    g.add(cliff, fall);
    updatables.push((t) => {
      fallMat.emissiveIntensity = 0.45 + 0.35 * Math.sin(t * 3.1);
      pool.material.emissiveIntensity = 0.2 + 0.12 * Math.sin(t * 1.7);
    });
    root.add(g);
  }

  // ---- 古树观景台（东侧高地） ----
  {
    const x = 16.5, z = -2.0;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const bark = new THREE.MeshStandardMaterial({ color: '#6d4c33', roughness: 0.95 });
    const leaves = new THREE.MeshStandardMaterial({ color: '#2e8a4c', roughness: 0.85 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 9.5, 10), bark);
    trunk.position.y = 4.75; trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 5.2, 6), bark);
      limb.position.set(Math.cos(a) * 2.4, 9.0, Math.sin(a) * 2.4);
      limb.rotation.z = -Math.cos(a) * 0.8; limb.rotation.x = Math.sin(a) * 0.8;
      limb.castShadow = true;
      g.add(limb);
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(3.1, 1), leaves);
      canopy.position.set(Math.cos(a) * 4.8, 11.4, Math.sin(a) * 4.8);
      canopy.scale.set(1.2, 0.68, 1.2); canopy.castShadow = true;
      g.add(canopy);
    }
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(3.8, 1), leaves);
    top.position.y = 12.8; top.scale.set(1.15, 0.7, 1.15); top.castShadow = true;
    g.add(top);
    // 环绕树干的观景平台
    const deck = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.22, 8, 30), new THREE.MeshStandardMaterial({ color: '#a8794f', roughness: 0.85 }));
    deck.rotation.x = Math.PI / 2; deck.position.y = 4.6;
    g.add(deck);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.07, 6, 30), new THREE.MeshStandardMaterial({ color: '#d9b27c', roughness: 0.7 }));
    rail.rotation.x = Math.PI / 2; rail.position.y = 5.5;
    g.add(rail);
    updatables.push((t) => { top.rotation.y = Math.sin(t * 0.4) * 0.04; });
    root.add(g);
  }

  // ---- 火山口边缘（北侧火山主峰） ----
  {
    const x = 0.5, z = -10.5;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const boardMat = new THREE.MeshStandardMaterial({ color: '#b58a5c', roughness: 0.85 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 2.2), boardMat);
    board.position.y = 0.3; board.receiveShadow = true;
    g.add(board);
    // 熔岩池（发光）
    const lavaMat = new THREE.MeshStandardMaterial({ color: '#ff7b2e', emissive: '#ff4b1a', emissiveIntensity: 1.5, roughness: 0.4 });
    const lava = new THREE.Mesh(new THREE.CircleGeometry(3.0, 30), lavaMat);
    lava.rotation.x = -Math.PI / 2; lava.position.set(0, -0.6, -4.2); lava.scale.set(1.3, 1, 0.8);
    g.add(lava);
    // 观景栏杆与望远镜
    const postMat = new THREE.MeshStandardMaterial({ color: '#4a4038', roughness: 0.8 });
    for (let i = -2; i <= 2; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), postMat);
      post.position.set(i * 1.0, 0.9, -1.0);
      g.add(post);
    }
    const railM = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.08), postMat);
    railM.position.set(0, 1.45, -1.0);
    g.add(railM);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.9, 10), new THREE.MeshStandardMaterial({ color: '#2e3440', metalness: 0.5, roughness: 0.4 }));
    scope.position.set(1.2, 1.25, -0.4); scope.rotation.x = 1.1;
    g.add(scope);
    updatables.push((t) => { lavaMat.emissiveIntensity = 1.2 + 0.45 * Math.sin(t * 1.3) + 0.15 * Math.sin(t * 4.1); });
    root.add(g);
  }

  // ---- 飞索营地（西侧台地，双塔 + 钢索） ----
  const zipline = { start: [-8, 14], end: [2, -6] };
  {
    const towerMat = new THREE.MeshStandardMaterial({ color: '#6d5136', roughness: 0.85 });
    const [sx, sz] = zipline.start;
    const [ex, ez] = zipline.end;
    const sy = h(sx, sz), ey = h(ex, ez);
    const topY = sy + 15, endY = ey + 7;
    zipline.startPos = new THREE.Vector3(sx, topY, sz);
    zipline.endPos = new THREE.Vector3(ex, endY, ez);
    // 出发点高塔（木架）
    const tower = new THREE.Group();
    tower.position.set(sx, sy, sz);
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 15, 6), towerMat);
      leg.position.set(dx * 0.75, 7.5, dz * 0.75); leg.rotation.z = -dx * 0.04; leg.rotation.x = dz * 0.04;
      leg.castShadow = true; tower.add(leg);
    }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 3.4), towerMat);
    platform.position.y = 14.8; platform.castShadow = true; tower.add(platform);
    const roofT = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.5, 4), new THREE.MeshStandardMaterial({ color: '#2f6b45', roughness: 0.8 }));
    roofT.position.y = 16.6; roofT.rotation.y = Math.PI / 4; tower.add(roofT);
    root.add(tower);
    // 终点回收塔（较矮）
    const endTower = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 7, 6), towerMat);
    endTower.position.set(ex, ey + 3.5, ez); endTower.castShadow = true;
    root.add(endTower);
    // 钢索（带垂度的样条）
    const cablePts = [];
    for (let i = 0; i <= 20; i++) {
      const k = i / 20;
      const x = sx + (ex - sx) * k, z = sz + (ez - sz) * k;
      const y = topY + (endY - topY) * k - Math.sin(k * Math.PI) * 2.4;
      cablePts.push(new THREE.Vector3(x, y, z));
    }
    const cableCurve = new THREE.CatmullRomCurve3(cablePts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 40, 0.05, 6, false), new THREE.MeshStandardMaterial({ color: '#2f3540', metalness: 0.6, roughness: 0.4 }));
    root.add(cable);
    // 靶环（与模拟 rings 对齐）
    const ringMat = glowMat('#ffd166', 1.4);
    for (let i = 0; i < 11; i++) {
      const k = (12 + i * 13) / 152;
      const p = cableCurve.getPointAt(Math.min(1, k));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 22), ringMat);
      ring.position.copy(p);
      // 朝向钢索切线
      const tan = cableCurve.getTangentAt(Math.min(1, k));
      ring.lookAt(p.clone().add(tan));
      root.add(ring);
    }
    zipline.curve = cableCurve;
  }

  // 码头（南侧登岛点）与隧道站
  const dock = { x: 24, z: 18 };
  {
    const y = h(dock.x, dock.z);
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 8), new THREE.MeshStandardMaterial({ color: '#8c5f3d', roughness: 0.9 }));
    dockM.position.set(dock.x, Math.max(y, 0.1) + 0.25, dock.z + 2.5);
    dockM.castShadow = true; dockM.receiveShadow = true;
    root.add(dockM);
  }

  const projects = [
    {
      key: 'emerald_spring', name: '林间冷泉', icon: '💧', type: 'experience', reward: 20,
      desc: '在瀑布下的天然冷泉泡脚听水声',
      x: 14.8, z: 9.6, radius: 2.4, bg: '#2f8f8a', fg: '#f2fffd', ring: '#8ff2ea',
    },
    {
      key: 'emerald_canopy', name: '树冠观景台', icon: '🌳', type: 'experience', reward: 25,
      desc: '登上巨树平台俯瞰雨林与海岸',
      x: 13.6, z: 0.8, radius: 2.4, bg: '#2f7d42', fg: '#f6ffef', ring: '#a6e8a0',
    },
    {
      key: 'emerald_crater', name: '火山口边缘', icon: '🌋', type: 'experience', reward: 25,
      desc: '沿栈道走到火山口边，感受地热气流',
      x: 0.5, z: -7.4, radius: 2.4, bg: '#c2542c', fg: '#fff3e0', ring: '#ffb08a',
    },
    {
      key: 'zipline', name: '火山飞索', icon: '🪂', type: 'sport', cost: 55,
      desc: '152 m 高空飞索：A/D 压身过环，终点前按 S 制动',
      x: -8, z: 14, radius: 2.6, bg: '#e58f2a', fg: '#3a2208', ring: '#ffd166',
    },
  ];

  return {
    id: 'emerald',
    root,
    updatables,
    spawn: { x: 19.5, z: 15.0, yaw: 0.844, pitch: 0.02 },
    station: { x: 22.8, z: 17.6, yaw: Math.PI * 0.75 },
    projects,
    obstacles: [
      [10.5, 9.5, 3.2], [13.7, 9.9, 2.7], [16.5, -2.0, 3.0], [0.5, -10.5, 3.0], [-8, 14, 2.0],
    ],
    colliders: [
      // 雨林驿站小屋、冷泉池、飞瀑岩壁
      { t: 'r', x: 10.5, z: 9.5, hx: 2.15, hz: 1.65, rot: 0 },
      { t: 'c', x: 15.1, z: 9.9, r: 2.62 },
      { t: 'c', x: 17.9, z: 6.9, r: 2.6 },
      // 古树树干+观景平台
      { t: 'c', x: 16.5, z: -2.0, r: 2.75 },
      // 火山口观景板与熔岩池
      { t: 'r', x: 0.5, z: -10.5, hx: 2.25, hz: 1.15, rot: 0 },
      { t: 'c', x: 0.5, z: -14.6, r: 3.1 },
      // 飞索营地出发塔/回收塔
      { t: 'c', x: -8, z: 14, r: 1.75 },
      { t: 'c', x: 2, z: -6, r: 0.7 },
      // 码头甲板
      { t: 'r', x: 24, z: 20.5, hx: 1.65, hz: 4.05, rot: 0 },
    ],
    env: {
      sunColor: '#fff1cf', sunIntensity: 2.7, sunDir: [-0.44, 0.62, 0.5],
      hemiSky: '#cdeeff', hemiGround: '#395c3a', hemiIntensity: 0.85,
      fogColor: '#cfe8dc', fogDensity: 0.0032, exposure: 0.94,
    },
    sport: {
      kind: 'zipline', zipline,
      startPos: zipline.startPos,
    },
    snapshots: () => ({}),
  };
}
