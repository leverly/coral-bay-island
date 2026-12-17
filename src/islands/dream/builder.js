import * as THREE from 'three';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';
import {
  M, uniqueMat, canvasTex, roofTileTexture, plasterTexture, stoneBrickTexture, plankTexture,
  rockTexture, groundPathTexture, pavingTexture, bakeStatic, hipRoofGeometry, addRoofDetails,
  ropeBetween, rockClusterGeometry, ticker,
} from '../../shared/island-kit/kit.js';
import {
  scatterSpots, createConifers, createBroadleafForest, createGrassTufts,
  createFlowerField, createRockScatter, createCloudBank, makeInstanced, bigRock,
} from '../../shared/island-kit/nature.js';
import { buildRibbon, samplePath } from '../../shared/core/pathBuilder.js';

/* ================================================================== */
/*  星梦浮岛 DREAMWEAVER ISLES —— 奇幻想象主题                           */
/*  晶语森林 / 浮空王城 / 幻月湖 / 御风台                                */
/* ================================================================== */

const h = (x, z) => islandHeightAt('dream', x, z);

/* 水晶几何：尖顶六棱晶柱（带晶面明暗） */
function crystalGeom(radius, height, sides = 6) {
  const g = new THREE.CylinderGeometry(radius * 0.55, radius, height * 0.78, sides, 1);
  g.translate(0, height * 0.39, 0);
  const tip = new THREE.ConeGeometry(radius * 0.55, height * 0.22, sides);
  tip.translate(0, height * 0.89, 0);
  const merged = new THREE.BufferGeometry();
  const pos = [], norm = [];
  for (const geo of [g, tip]) {
    const ng = geo.toNonIndexed();
    pos.push(...ng.attributes.position.array);
    norm.push(...ng.attributes.normal.array);
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  return merged;
}

/* 漂浮小浮岛（倒锥岩盘 + 草皮顶 + 少量水晶体/树） */
function makeFloatingIsle(rng, {
  radius = 3.2, depth = 2.6, color = '#6b5a9a', grassColor = '#6fae68', crystals = 0, crystalColors = ['#b78cff', '#ff8ad8'], tree = false,
} = {}) {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true, map: rockTexture('floatRock', { base: '#5f5590', dark: '#3a3166', light: '#8a80bc', moss: 0.4 }) });
  // 倒锥岩体
  const under = new THREE.Mesh(new THREE.ConeGeometry(radius, depth, 7), rockMat);
  under.rotation.x = Math.PI;
  under.position.y = -depth / 2 + 0.18;
  under.castShadow = true; under.receiveShadow = true;
  g.add(under);
  // 参差倒石
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.6;
    const s = radius * rng.range(0.28, 0.5);
    const rk = new THREE.Mesh(new THREE.ConeGeometry(s * 0.8, depth * rng.range(0.6, 1.1), 5), rockMat);
    rk.rotation.x = Math.PI;
    rk.position.set(Math.cos(a) * radius * 0.46, -depth * 0.62 - rng() * depth * 0.25, Math.sin(a) * radius * 0.46);
    rk.castShadow = true;
    g.add(rk);
  }
  // 顶面草皮圆盘（略隆起）
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.97, radius * 0.99, 0.34, 9), new THREE.MeshStandardMaterial({ color: grassColor, roughness: 0.92 }));
  top.position.y = 0.2;
  top.receiveShadow = true; top.castShadow = true;
  g.add(top);
  // 表面晶簇
  for (let i = 0; i < crystals; i++) {
    const a = rng() * Math.PI * 2, rr = rng() * radius * 0.55;
    const ch = radius * rng.range(0.45, 0.95);
    const c = new THREE.Mesh(crystalGeom(radius * 0.1, ch, 5), glowMat(crystalColors[i % crystalColors.length], 1.3));
    c.position.set(Math.cos(a) * rr, 0.34, Math.sin(a) * rr);
    c.rotation.z = (rng() - 0.5) * 0.4;
    c.rotation.x = (rng() - 0.5) * 0.4;
    c.castShadow = true;
    g.add(c);
  }
  if (tree) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 1.5, 6), M('#5a4a7a', { roughness: 0.9 }));
    trunk.position.set(radius * 0.3, 1.1, -radius * 0.2);
    g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72 - i * 0.14, 1), M(['#4d8c5e', '#5ea06c', '#3f7c52'][i], { roughness: 0.85, flatShading: true }));
      crown.position.set(radius * 0.3 + (rng() - 0.5) * 0.4, 1.9 + i * 0.45, -radius * 0.2 + (rng() - 0.5) * 0.4);
      g.add(crown);
    }
  }
  return g;
}

export function buildDream() {
  const root = new THREE.Group();
  root.name = 'island-dream';
  const updatables = [];
  const rng = createRng(5503);
  const crystalMats = [];

  // ---------------- 地形 / 海 / 天 ----------------
  root.add(createThemeTerrain('dream'));
  const water = createThemeWater('dream', {
    deep: '#2b2468', shallow: '#5b58b8', lagoon: '#a99cf0', foam: '#f4eaff', size: 520,
    sunColor: '#ffe0f4', skyTop: '#2a1e6b', skyMid: '#7a4fb8', horizon: '#ff9ad6',
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#2a1e6b', mid: '#7a4fb8', horizon: '#ff9ad6', sun: '#ffe0f4', sunDir: [-0.3, 0.42, 0.55],
    clouds: 0.5, cloudColor: '#ffe8fa', stars: 0.7, bands: 0.55, ring: 0.5,
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 双月（悬于天空的发光球，带月晕环）
  const moons = [];
  for (const [x, y, z, r, col] of [[-40, 54, -84, 5.6, '#ffd6f2'], [26, 40, -98, 3.4, '#b6e4ff']]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(x, y, z);
    root.add(m);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(r * 1.28, 20, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.BackSide }));
    halo.position.copy(m.position);
    root.add(halo);
    moons.push(m);
  }

  // 环形银河星带（绕岛空中弧带）
  {
    const bandMat = new THREE.MeshBasicMaterial({ color: '#ffe6ff', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 46, 44 + Math.sin(a * 2.0) * 7, Math.sin(a) * 46 - 12));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const band = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.55, 5, true), bandMat);
    root.add(band);
    for (let i = 0; i < 44; i++) {
      const p = curve.getPointAt(i / 44);
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.2 + (i % 3) * 0.1, 6, 5), new THREE.MeshBasicMaterial({ color: i % 3 ? '#fff0ff' : '#9ad8ff' }));
      star.position.copy(p);
      root.add(star);
    }
  }

  // 浮空云团（岛屿四周中空飘浮）
  const cloudA = createCloudBank({ count: 7, spread: 34, y: 17, size: 2.0, center: [0, -2], drift: 0.18, seed: 17, opacity: 0.18, color: '#f6e6ff', flat: 0.38 });
  const cloudB = createCloudBank({ count: 5, spread: 28, y: 30, size: 2.4, center: [0, -6], drift: 0.24, seed: 29, opacity: 0.15, color: '#ffe0f8', flat: 0.38 });
  root.add(cloudA.group, cloudB.group);
  updatables.push((t, dt) => { cloudA.update(t, dt); cloudB.update(t, dt); });

  // ---------------- 关键点 ----------------
  const P = {
    spawn: { x: 14.4, z: 10.4, yaw: 1.217 },
    station: { x: 17, z: 11.2, yaw: Math.PI * 0.68 },
    crystal: { x: 12.5, z: -7.5 },
    crystalMarker: { x: 12.5, z: -5.2 },
    castle: { x: -10, z: -4 },
    balloon: { x: -1.5, z: 1.5 },
    lake: { x: 9, z: 11 },
    glide: { x: 0, z: -15 },
  };
  const avoidSpots = [
    { x: 12.5, z: -7.5, r: 5.2 }, { x: 12.5, z: -5.2, r: 3 }, { x: -10, z: -4, r: 9.5 },
    { x: 9, z: 11, r: 6.6 }, { x: 0, z: -15, r: 4.6 }, { x: 17, z: 11.2, r: 4.2 }, { x: 14.4, z: 10.4, r: 2.6 },
    { x: -1.5, z: 1.5, r: 3.4 },
  ];
  const trails = [
    [[18, 12], [15.6, 11.2], [13.2, 10.6], [10.4, 9.6], [8.4, 7.2], [7.6, 4.0], [7.4, 1.6], [5.6, 0.2], [3.4, 0.0], [1.6, 0.2]],
    [[7.6, 4.0], [5.6, 5.4], [4.2, 6.6], [2.4, 7.2], [0, 7.6], [-2.6, 8.4], [-5.4, 10.4], [-7.2, 12.6]],
    [[7.4, 1.6], [8.0, -1.8], [8.8, -5.0], [10.4, -7.6], [11.8, -8.2]],
    [[5.6, 0.2], [4.2, -2.6], [3.0, -6.0], [1.8, -10.0], [0.6, -12.4], [0.2, -13.8]],
    [[1.6, 0.2], [-1.0, 0.6], [-2.0, 1.8], [-3.4, 4.4], [-5.0, 7.2], [-7.2, 9.4]],
    [[3.4, 0.0], [1.4, -2.6], [-2.0, -2.8], [-4.4, -2.4]],
    [[10.4, 9.6], [10.2, 11.0], [9.6, 12.6], [9.2, 14.2]],
    [[0.6, -12.4], [2.4, -12.0], [4.4, -11.4]],
  ];
  const nearTrail = (x, z, gap = 1.4) => {
    for (const line of trails) {
      const pts = samplePath(line, 8);
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const tt = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if (Math.hypot(x - (ax + dx * tt), z - (az + dz * tt)) < gap) return true;
      }
    }
    return false;
  };

  // ---------------- 小径：星辉石板（淡紫） ----------------
  {
    const paveTex = pavingTexture('dreamPave', { base: [218, 203, 232], joint: '#6f5c90', moss: 0 });
    paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping;
    const paveMat = new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.82, emissive: '#3d2c68', emissiveIntensity: 0.15 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#7a5fb0', roughness: 0.85, emissive: '#4a3585', emissiveIntensity: 0.2 });
    const yAt = (x, z) => Math.max(h(x, z), 0.2);
    const pg = new THREE.Group();
    pg.name = 'dream-paths';
    for (const raw of trails) {
      const pts = samplePath(raw, 20);
      pg.add(buildRibbon(pts, { halfWidth: 0.95, lift: 0.075, yAt, material: paveMat, edgeMaterial: edgeMat, edgeWidth: 0.18, edgeHeight: 0.15, uScale: 0.28 }));
    }
    root.add(pg);
  }

  // ---------------- 植被（紫调奇幻森林） ----------------
  // 紫叶阔叶树
  const treeSpots = scatterSpots('dream', rng, {
    count: 150, minH: 1.1, maxH: 9.2, minR: 6, maxR: 0.95, avoid: avoidSpots, minGap: 2.0,
    reject: (x, z) => nearTrail(x, z, 2.2) || Math.hypot(x - P.lake.x, z - P.lake.z) < 7.5,
  });
  root.add(createBroadleafForest('dream', rng, treeSpots, {
    palette: ['#6a5a9e', '#7d63b8', '#5a4a90', '#9270c8', '#4f6f8e', '#8268c0'],
    trunkColor: '#4a3a6a', scale: 1.0, heightScale: 1.1, radius: 1.65, height: 3.4, variants: 3,
  }));
  // 远景针叶（蓝紫冷杉）
  const pineSpots = scatterSpots('dream', rng, {
    count: 60, minH: 4.5, maxH: 12, minR: 10, maxR: 0.95, avoid: avoidSpots, minGap: 2.0,
    reject: (x, z) => nearTrail(x, z, 2.0),
  });
  root.add(createConifers('dream', rng, pineSpots, { palette: ['#3d4f8f', '#4a5f9e', '#34447e', '#566ab0'], trunkColor: '#3f3458', scale: 0.95 }));
  // 荧光草丛（青蓝/粉紫点缀）
  const grassSpots = scatterSpots('dream', rng, {
    count: 1100, minH: 1.0, maxH: 10, minR: 4, maxR: 0.95, avoid: avoidSpots, minGap: 0.32,
    reject: (x, z) => nearTrail(x, z, 1.0),
  });
  const grassIM = createGrassTufts('dream', rng, grassSpots, {
    palette: ['#5a6fb0', '#6f7fc8', '#4a5f9e', '#8a6fc0', '#5a8fb8'],
    height: 0.52, width: 0.07, scale: 1.05,
  });
  if (grassIM) {
    root.add(grassIM);
    updatables.push((t) => { if (grassIM.userData.windU) grassIM.userData.windU.value = t; });
  }
  // 发光花（粉/青）
  const flowerSpots = scatterSpots('dream', rng, {
    count: 230, minH: 0.9, maxH: 8, minR: 5, maxR: 0.94, avoid: avoidSpots, minGap: 0.36,
    reject: (x, z) => nearTrail(x, z, 1.4),
  });
  root.add(createFlowerField('dream', rng, flowerSpots, {
    palette: ['#ff8ad8', '#b78cff', '#7fe4ff', '#ffe08a', '#ffffff', '#ff9ad6'],
    height: 0.42, flowerSize: 0.085,
  }));
  // 岩石（紫灰）
  const rockSpots = scatterSpots('dream', rng, {
    count: 60, minH: 1.2, maxH: 12, minR: 6, maxR: 0.95, avoid: avoidSpots, minGap: 1.7,
    reject: (x, z) => nearTrail(x, z, 1.6),
  });
  root.add(createRockScatter(rng, rockSpots, { color: '#7d6fa8', color2: '#62568c', size: 0.95 }));

  // ==================================================================
  //  1) 晶语森林（东北丘陵：巨型水晶树 + 环绕晶簇 + 浮空小晶岛）
  // ==================================================================
  {
    const tx = P.crystal.x, tz = P.crystal.z;
    const ty = h(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, ty, tz);
    // 根部岩台（按地形落地）
    const rootRock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.3, 1), new THREE.MeshStandardMaterial({ map: rockTexture('crystalRoot', { base: '#6a5f96', dark: '#3f3668', light: '#9a8fc8', moss: 0.5 }), roughness: 0.94, color: '#d8d0f0' }));
    rootRock.scale.set(1.15, 0.45, 1.15);
    rootRock.position.y = -0.4;
    rootRock.receiveShadow = true;
    g.add(rootRock);
    // 水晶树干（发光的晶体主干 + 分叉）
    const trunkMat = uniqueMat('#b8a8ff', { emissive: '#7a5ce8', emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.25 });
    crystalMats.push(trunkMat);
    const trunk = new THREE.Mesh(crystalGeom(1.15, 7.2, 6), trunkMat);
    trunk.position.y = -0.2;
    trunk.castShadow = true;
    g.add(trunk);
    // 主枝晶（五条大晶棱向外斜出）
    const cols = ['#b78cff', '#ff8ad8', '#7fe4ff', '#ffe08a', '#c8f5ff'];
    const branchMats = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const bm = uniqueMat(cols[i % cols.length], { emissive: cols[i % cols.length], emissiveIntensity: 0.95, roughness: 0.22, metalness: 0.18 });
      branchMats.push(bm);
      const len = 3.4 + (i % 3) * 1.1;
      const br = new THREE.Mesh(crystalGeom(0.5 + (i % 2) * 0.14, len, 5), bm);
      br.position.set(Math.cos(a) * 0.7, 4.2 + (i % 2) * 0.6, Math.sin(a) * 0.7);
      br.rotation.z = -Math.cos(a) * 0.72;
      br.rotation.x = Math.sin(a) * 0.72;
      br.castShadow = true;
      g.add(br);
      // 枝头小晶簇（3 颗）
      for (let k = 0; k < 3; k++) {
        const sub = new THREE.Mesh(crystalGeom(0.18 + rng() * 0.12, 0.8 + rng() * 0.7, 5), bm);
        const aa = a + (k - 1) * 0.55;
        const rr = len * 0.82;
        sub.position.set(
          Math.cos(a) * 0.7 + Math.cos(a) * rr * 0.66 + Math.cos(aa) * 0.5,
          4.2 + (i % 2) * 0.6 + rr * 0.66,
          Math.sin(a) * 0.7 + Math.sin(a) * rr * 0.66 + Math.sin(aa) * 0.5
        );
        sub.rotation.z = -Math.cos(aa) * 0.5;
        sub.rotation.x = Math.sin(aa) * 0.5;
        g.add(sub);
      }
    }
    // 树心悬浮晶体 + 环
    const coreMat = uniqueMat('#ffe9ff', { emissive: '#ff9ae8', emissiveIntensity: 1.6, roughness: 0.2 });
    crystalMats.push(coreMat);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0), coreMat);
    core.position.y = 8.3;
    core.userData.noBake = true;
    g.add(core);
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3 + i * 0.7, 0.07, 6, 44), new THREE.MeshBasicMaterial({ color: i ? '#8fe4ff' : '#ff8ad8', transparent: true, opacity: 0.8 }));
      ring.position.y = 8.3;
      ring.rotation.x = Math.PI / 2 + (i ? 0.5 : -0.35);
      ring.userData.noBake = true;
      g.add(ring);
      rings.push(ring);
    }
    // 地面环绕晶簇（两圈大小晶柱，按地面高度贴合）
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rng() * 0.3;
      const rr = 3.2 + rng() * 3.0;
      const cx = tx + Math.cos(a) * rr, cz = tz + Math.sin(a) * rr;
      const cy = h(cx, cz) - ty;
      const col = cols[i % cols.length];
      const m = new THREE.Mesh(crystalGeom(0.3 + rng() * 0.28, 1.2 + rng() * 1.7, 5), glowMat(col, 1.15));
      m.position.set(Math.cos(a) * rr, cy - 0.15, Math.sin(a) * rr);
      m.rotation.z = (rng() - 0.5) * 0.5;
      m.rotation.x = (rng() - 0.5) * 0.5;
      m.castShadow = true;
      g.add(m);
      crystalMats.push(m.material);
    }
    // 晶簇基座小石
    for (let i = 0; i < 10; i++) {
      const a = rng() * Math.PI * 2, rr = 2.2 + rng() * 3.4;
      const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
      const rock = bigRock(rng, 0.35 + rng() * 0.25, '#7d72a8');
      rock.position.set(cx, h(tx + cx, tz + cz) - ty, cz);
      g.add(rock);
    }
    // 树根处的林间木平台（微景观）
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.2, 9), M('#6f5a8e', { roughness: 0.9 }));
    plat.position.set(0, 0.1, 2.9);
    g.add(plat);
    bakeStatic(g, { except: [core, ...rings] });
    root.add(g);
    // 林间小水晶簇（散布在周边）
    const clusterSpots = scatterSpots('dream', rng, {
      count: 26, minH: 3.6, maxH: 9, minR: 3, maxR: 0.9, avoid: avoidSpots, minGap: 1.8,
      reject: (x, z) => nearTrail(x, z, 1.6),
    });
    clusterSpots.forEach((p, i) => {
      const col = cols[i % cols.length];
      const cm = new THREE.Mesh(crystalGeom(0.22 + (i % 3) * 0.1, 0.9 + (i % 4) * 0.35, 5), glowMat(col, 1.25));
      cm.position.set(p.x, h(p.x, p.z) - 0.1, p.z);
      cm.rotation.set(rng.range(-0.3, 0.3), rng() * 6, rng.range(-0.3, 0.3));
      root.add(cm);
      crystalMats.push(cm.material);
    });
    void crystalMats;

    // 浮空小晶岛（绕水晶树缓缓旋转的三个小浮岛，带晶簇）
    const floaters = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.7;
      const rr = 8.5 + (i % 2) * 2.5;
      const isle = makeFloatingIsle(rng, { radius: 1.4 + (i % 2) * 0.5, depth: 1.7, crystals: 3, crystalColors: cols, tree: i % 2 === 0 });
      const fx = tx + Math.cos(a) * rr, fz = tz + Math.sin(a) * rr;
      const fy = ty + 12.5 + (i % 3) * 1.8;
      isle.position.set(fx, fy, fz);
      isle.rotation.y = a;
      isle.userData = { a, rr, fy, ph: i * 1.4, sp: 0.05 + i * 0.012, cx: tx, cz: tz };
      root.add(isle);
      floaters.push(isle);
    }
    updatables.push((t) => {
      core.rotation.y = t * 0.55;
      core.position.y = 8.3 + Math.sin(t * 1.1) * 0.28;
      coreMat.emissiveIntensity = 1.45 + 0.35 * Math.sin(t * 2.1);
      rings[0].rotation.z = t * 0.35;
      rings[1].rotation.z = -t * 0.28;
      for (const bm of branchMats) bm.emissiveIntensity = 0.8 + 0.25 * Math.sin(t * 1.6 + bm.uuid.length * 0.01);
      for (const f of floaters) {
        const u = f.userData;
        const aa = u.a + t * u.sp;
        f.position.set(u.cx + Math.cos(aa) * u.rr, u.fy + Math.sin(t * 0.5 + u.ph) * 0.6, u.cz + Math.sin(aa) * u.rr);
        f.rotation.y = aa + 0.4;
      }
      for (let i = 0; i < crystalMats.length; i++) {
        const m = crystalMats[i];
        if (m === coreMat || m === trunkMat || branchMats.includes(m)) continue;
        m.emissiveIntensity = 1.0 + 0.4 * Math.sin(t * 1.5 + i * 0.7);
      }
    });
    // 林间光尘（上升的小光点）
    const moteCount = 26;
    const motePos = new Float32Array(moteCount * 3);
    const moteGeo = new THREE.BufferGeometry();
    for (let i = 0; i < moteCount; i++) {
      const a = rng() * Math.PI * 2, rr = 2 + rng() * 6.5;
      motePos[i * 3] = tx + Math.cos(a) * rr;
      motePos[i * 3 + 1] = ty + 1 + rng() * 9;
      motePos[i * 3 + 2] = tz + Math.sin(a) * rr;
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({ color: '#d9b8ff', size: 0.28, transparent: true, opacity: 0.8, depthWrite: false });
    const motes = new THREE.Points(moteGeo, moteMat);
    root.add(motes);
    const moteBase = motePos.slice();
    updatables.push((t) => {
      const arr = moteGeo.attributes.position.array;
      for (let i = 0; i < moteCount; i++) {
        arr[i * 3 + 1] = moteBase[i * 3 + 1] + Math.sin(t * 0.6 + i * 1.7) * 0.9 + ((t * 0.35 + i * 0.37) % 3) * 0.4;
      }
      moteGeo.attributes.position.needsUpdate = true;
    });
  }

  // ==================================================================
  //  2) 浮空王城（西南高地：悬浮岩盘 + 城堡 + 光环 + 热气球）
  // ==================================================================
  const castle = { x: P.castle.x, z: P.castle.z };
  {
    const x = castle.x, z = castle.z;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y - 0.8, z);
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('castleStone', { base: [216, 206, 234], mortar: '#8a7aa8', moss: 0.2, rows: 5, cols: 4 }), roughness: 0.82, color: '#f0eaff' });
    const wallMat = new THREE.MeshStandardMaterial({ map: plasterTexture('castleWall', { base: '#e9defa', stain: '#b8a6d8' }), roughness: 0.78 });
    const roofMats = [
      new THREE.MeshStandardMaterial({ map: roofTileTexture('castleRoof1', { base: '#5a4aa0', light: '#8878d8', dark: '#30286a' }), roughness: 0.55, color: '#e8e0ff', metalness: 0.15 }),
      new THREE.MeshStandardMaterial({ map: roofTileTexture('castleRoof2', { base: '#8a4fa8', light: '#c47fd8', dark: '#4a2868' }), roughness: 0.5, color: '#f0e4ff', metalness: 0.15 }),
    ];
    const goldM = M('#ffd166', { roughness: 0.3, metalness: 0.6, emissive: '#9a6e14', emissiveIntensity: 0.3 });
    const winMat = uniqueMat('#ffd98a', { emissive: '#ffb44a', emissiveIntensity: 1.15, roughness: 0.4 });
    // 悬浮基座：双层倒锥岩盘（下层岩石 + 上层石砌广场）
    const underside = new THREE.Mesh(new THREE.ConeGeometry(7.6, 7.2, 9), new THREE.MeshStandardMaterial({ map: rockTexture('castleUnder', { base: '#5a4a88', dark: '#372b60', light: '#8878b8', moss: 0.3 }), roughness: 0.94, color: '#e0d8f4', flatShading: true }));
    underside.position.y = -3.0; underside.rotation.y = Math.PI / 9;
    underside.castShadow = true;
    g.add(underside);
    // 倒挂碎岩
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const rk = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.4, 5), underside.material);
      rk.rotation.x = Math.PI;
      rk.position.set(Math.cos(a) * 3.6, -6.2 - (i % 2), Math.sin(a) * 3.6);
      rk.castShadow = true;
      g.add(rk);
    }
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.4, 1.5, 9), stoneMat);
    deck.position.y = 1.35; deck.rotation.y = Math.PI / 9;
    deck.receiveShadow = true; deck.castShadow = true;
    g.add(deck);
    // 广场外圈垛墙（九边城垛 + 入口留缺）
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.PI / 9;
      if (Math.abs(Math.atan2(Math.sin(a - 1.15), Math.cos(a - 1.15))) < 0.35) continue;
      const bx = Math.cos(a) * 6.5, bz = Math.sin(a) * 6.5;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.62, 0.5), stoneMat);
      merlon.position.set(bx, 2.35, bz);
      merlon.rotation.y = -a + Math.PI / 2;
      merlon.castShadow = true;
      g.add(merlon);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.58), stoneMat);
      cap.position.set(bx, 2.82, bz);
      cap.rotation.y = -a + Math.PI / 2;
      g.add(cap);
    }
    // 主楼（三层阶梯城堡）
    const keep = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 4.0), wallMat);
    keep.position.y = 4.1; keep.castShadow = true;
    g.add(keep);
    const keep2 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.9, 3.0), wallMat);
    keep2.position.y = 7.4; keep2.castShadow = true;
    g.add(keep2);
    // 主楼墙垛
    for (let i = 0; i < 5; i++) {
      const mm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.3), stoneMat);
      mm.position.set(-1.8 + i * 0.9, 6.42, 2.0);
      g.add(mm);
    }
    // 主楼屋顶 + 旗杆
    const keepRoof = new THREE.Mesh(hipRoofGeometry(4.9, 4.4, 2.7, { ridgeRatio: 0.2, curve: 1.45, upturn: 0.18 }), roofMats[0]);
    keepRoof.position.y = 8.82; keepRoof.rotation.y = Math.PI / 4; keepRoof.castShadow = true;
    g.add(keepRoof);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 5), goldM);
    pole.position.y = 12.3; g.add(pole);
    // 四角塔楼（圆柱 + 尖锥顶 + 长窗 + 金旗）
    for (const [dx, dz, th, tr] of [[-2.7, -2.6, 8.6, 1.05], [2.7, -2.6, 9.6, 1.12], [-2.7, 2.5, 8.2, 1.0], [2.7, 2.5, 9.0, 1.05]]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(tr * 0.9, tr * 1.04, th, 12), wallMat);
      tower.position.set(dx, 1.6 + th / 2, dz);
      tower.castShadow = true; tower.receiveShadow = true;
      g.add(tower);
      // 塔身箍环
      const belt = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.98, 0.09, 6, 12), stoneMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.set(dx, 1.6 + th - 0.15, dz);
      g.add(belt);
      const trRoof = new THREE.Mesh(new THREE.ConeGeometry(tr * 1.32, 3.1, 12), roofMats[(Math.abs(dx) + Math.abs(dz)) % 2 ? 1 : 0]);
      trRoof.position.set(dx, 1.6 + th + 1.55, dz);
      trRoof.castShadow = true;
      g.add(trRoof);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), goldM);
      finial.position.set(dx, 1.6 + th + 3.2, dz);
      g.add(finial);
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), goldM);
      fp.position.set(dx, 1.6 + th + 3.85, dz);
      g.add(fp);
      // 长窗
      for (let k = 0; k < 3; k++) {
        const wy = 1.6 + th * (0.38 + k * 0.24);
        const wa = k * 2.2 + 0.4;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.72), winMat);
        win.position.set(dx + Math.sin(wa) * tr * 0.98, wy, dz + Math.cos(wa) * tr * 0.98);
        win.rotation.y = wa;
        g.add(win);
      }
    }
    // 城门（拱形门洞 + 石阶 + 火把）
    const gate = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.5, 0.35), uniqueMat('#2c2044', { roughness: 0.8 }));
    gate.position.set(0, 3.15, 2.1);
    g.add(gate);
    const gateArch = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.35, 12, 1, false, 0, Math.PI), stoneMat);
    gateArch.rotation.x = Math.PI / 2;
    gateArch.rotation.z = Math.PI / 2;
    gateArch.position.set(0, 4.4, 2.1);
    g.add(gateArch);
    const gateGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.95), uniqueMat('#ffcf8a', { emissive: '#ffa844', emissiveIntensity: 1.15, roughness: 0.5 }));
    gateGlow.position.set(0, 3.05, 2.29);
    g.add(gateGlow);
    // 城墙台阶（从广场入口上到主楼）
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.62), stoneMat);
      st.position.set(0, 2.1 - i * 0.2, 3.6 + i * 0.5);
      st.castShadow = true;
      g.add(st);
    }
    // 主楼正面窗
    for (const [dx, dy2] of [[-1.2, 4.6], [0, 5.0], [1.2, 4.6], [0, 8.0]]) {
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.86), winMat);
      w2.position.set(dx, dy2, 2.03);
      g.add(w2);
    }
    // 塔楼间连桥（悬浮小拱桥）
    for (const [x0, z0, x1, z1, yy] of [[-2.7, -2.6, 0, -2.2, 7.6], [2.7, -2.6, 0, -2.2, 8.0]]) {
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, z1 - z0), 0.35, 0.9), stoneMat);
      bridge.position.set((x0 + x1) / 2, yy, (z0 + z1) / 2);
      bridge.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      bridge.castShadow = true;
      g.add(bridge);
    }
    bakeStatic(g);
    root.add(g);
    // 光环（独立动画）
    const haloMat = uniqueMat('#ffd6f8', { emissive: '#ff8ad8', emissiveIntensity: 1.5, roughness: 0.3 });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(8.3, 0.14, 8, 56), haloMat);
    halo.rotation.x = Math.PI / 2; halo.position.set(x, y + 4.0, z);
    root.add(halo);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.07, 6, 56), uniqueMat('#8fe4ff', { emissive: '#6fd4ff', emissiveIntensity: 1.2, roughness: 0.3 }));
    halo2.rotation.x = Math.PI / 2 + 0.14; halo2.position.set(x, y + 4.0, z);
    root.add(halo2);
    // 王城底部垂落的浮石（绕城缓慢漂浮的小石块）
    const floatRocks = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + rng() * 0.4;
      const rr = 8.2 + rng() * 2.4;
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + rng() * 0.4, 0), new THREE.MeshStandardMaterial({ color: '#6a5a96', roughness: 0.92, flatShading: true }));
      rk.position.set(x + Math.cos(a) * rr, y - 3 - rng() * 4, z + Math.sin(a) * rr);
      rk.userData = { a, rr, y0: rk.position.y, ph: rng() * 6 };
      root.add(rk);
      floatRocks.push(rk);
    }
    // 云顶热气球（王城东侧可互动）
    const balloon = new THREE.Group();
    const bx = P.balloon.x + 8.5, bz = P.balloon.z + 5.5, by = h(bx, bz) + 13;
    balloon.position.set(bx, by, bz);
    const env = new THREE.Mesh(new THREE.SphereGeometry(2.6, 22, 16), uniqueMat('#ff8ad8', { roughness: 0.5, emissive: '#b0468a', emissiveIntensity: 0.3 }));
    env.scale.set(1, 1.22, 1); env.castShadow = true; balloon.add(env);
    const stripeMats = [uniqueMat('#ffe08a', { roughness: 0.5 }), uniqueMat('#9b6bff', { roughness: 0.5 }), uniqueMat('#8fe4ff', { roughness: 0.5 })];
    for (let i = 0; i < 3; i++) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(2.35 - i * 0.15, 0.14, 8, 26), stripeMats[i]);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = -0.6 + i * 0.72;
      balloon.add(stripe);
    }
    // 彩色布片（球体下部纵向）
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 2.2), i % 2 ? stripeMats[0] : stripeMats[2]);
      panel.position.set(Math.cos(a) * 1.95, -1.55, Math.sin(a) * 1.95);
      panel.rotation.y = -a + Math.PI / 2;
      panel.rotation.x = -0.3;
      balloon.add(panel);
    }
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.82, 1.1), new THREE.MeshStandardMaterial({ map: plankTexture('basket', { base: '#8a5a36', dark: '#4d3118', light: '#b88a5a', planks: 6 }), roughness: 0.85 }));
    basket.position.y = -3.7; basket.castShadow = true; balloon.add(basket);
    for (const [dx, dz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 4), M('#e9d8b8', { roughness: 0.8 }));
      rope.position.set(dx, -2.4, dz); balloon.add(rope);
    }
    // 火焰喷口
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), uniqueMat('#ffd27a', { emissive: '#ff9a2a', emissiveIntensity: 2.0, roughness: 0.3 }));
    flame.position.y = -2.85;
    balloon.add(flame);
    balloon.userData.baseY = by; balloon.userData.phase = 1.2;
    root.add(balloon);
    // 王城广场两座灯柱
    const lampMat = uniqueMat('#ffe6b0', { emissive: '#ffb44a', emissiveIntensity: 1.7, roughness: 0.4 });
    const lamps = [];
    for (const [lx, lz] of [[-4.6, 3.6], [4.6, 3.6], [-1.9, 5.0], [1.9, 5.0]]) {
      const px = x + lx, pz = z + lz, py = h(px, pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.8, 8), M('#3d2f66', { roughness: 0.5, metalness: 0.4 }));
      pole.position.set(px, py + 1.4, pz);
      pole.castShadow = true;
      root.add(pole);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMat.clone());
      orb.position.set(px, py + 2.95, pz);
      root.add(orb);
      lamps.push(orb);
    }
    updatables.push((t) => {
      halo.rotation.z = t * 0.25;
      halo2.rotation.z = -t * 0.18;
      halo.position.y = y + 4.0 + Math.sin(t * 0.9) * 0.18;
      balloon.position.y = balloon.userData.baseY + Math.sin(t * 0.55 + balloon.userData.phase) * 0.85;
      balloon.rotation.y = Math.sin(t * 0.2) * 0.22;
      flame.scale.y = 0.85 + 0.3 * Math.sin(t * 8.0);
      for (const rk of floatRocks) {
        const u = rk.userData;
        rk.position.y = u.y0 + Math.sin(t * 0.5 + u.ph) * 0.55;
        rk.rotation.y = t * 0.1 + u.ph;
        rk.position.x = x + Math.cos(u.a + t * 0.03) * u.rr;
        rk.position.z = z + Math.sin(u.a + t * 0.03) * u.rr;
      }
      for (const l of lamps) l.material.emissiveIntensity = 1.45 + 0.4 * Math.sin(t * 1.9 + l.position.x);
    });
  }

  // ==================================================================
  //  3) 幻月湖（东南，双月倒影：星形围石 + 倒木栈桥 + 湖心小浮岛）
  // ==================================================================
  {
    const x = P.lake.x, z = P.lake.z;
    const y = h(x, z);
    const lakeY = Math.max(y, 0.15) + 0.24;
    const lakeMat = uniqueMat('#3a3a9a', { roughness: 0.06, metalness: 0.5, emissive: '#2a2470', emissiveIntensity: 0.48 });
    const lake = new THREE.Mesh(new THREE.CircleGeometry(4.6, 44), lakeMat);
    lake.rotation.x = -Math.PI / 2; lake.position.set(x, lakeY, z);
    root.add(lake);
    // 湖底（暗紫，托住湖面与坡地缝隙）
    const lakeBed = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.95, 1.6, 36), new THREE.MeshStandardMaterial({ map: rockTexture('lakeBed', { base: '#3a3468', dark: '#221d48', light: '#5c5494', moss: 0.3 }), roughness: 0.96, color: '#cfc8ec' }));
    lakeBed.position.set(x, lakeY - 0.85, z);
    lakeBed.receiveShadow = true;
    root.add(lakeBed);
    // 环湖石（一圈大小不一的白石/紫石，营造星环）
    const rimMat = new THREE.MeshStandardMaterial({ map: rockTexture('lakeRim', { base: '#c8c0e0', dark: '#8a80ac', light: '#ece6ff', moss: 0.2 }), roughness: 0.9, color: '#f4f0ff' });
    const rimDark = new THREE.MeshStandardMaterial({ map: rockTexture('lakeRimD', { base: '#7d72a8', dark: '#4c4478', light: '#a99ed4', moss: 0.4 }), roughness: 0.92, color: '#d8d2f0' });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rng() * 0.08;
      const rr = 4.72 + rng() * 0.28;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), i % 3 === 0 ? rimDark : rimMat);
      const s = rng.range(0.24, 0.5);
      stone.position.set(x + Math.cos(a) * rr, lakeY + 0.06 + s * 0.1, z + Math.sin(a) * rr);
      stone.scale.set(s * 1.3, s * 0.75, s * 1.05);
      stone.rotation.set(rng() * 3, rng() * 6, rng() * 3);
      stone.castShadow = true; stone.receiveShadow = true;
      root.add(stone);
    }
    // 湖面双月光斑
    const moonRefs = [];
    for (const [dx2, dz2, r, col] of [[-1.2, -0.6, 1.2, '#ffd6f2'], [0.75, 0.42, 0.72, '#b6e4ff']]) {
      const moonRef = new THREE.Mesh(new THREE.CircleGeometry(r, 26), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72 }));
      moonRef.rotation.x = -Math.PI / 2;
      moonRef.position.set(x + dx2, lakeY + 0.03, z + dz2);
      moonRef.userData.phase = dx2;
      root.add(moonRef);
      moonRefs.push(moonRef);
    }
    // 湖面星光点
    const starPts = [];
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * 4.1;
      const sx = x + Math.cos(a) * rr, sz = z + Math.sin(a) * rr;
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.045 + rng() * 0.03, 5, 4), new THREE.MeshBasicMaterial({ color: rng() > 0.5 ? '#fff0ff' : '#9ad8ff' }));
      sp.position.set(sx, lakeY + 0.03, sz);
      sp.userData.ph = rng() * 6.28;
      root.add(sp);
      starPts.push(sp);
    }
    // 湖心小浮岛（一棵发光小树 + 月光石）
    {
      const ix = x + 0.4, iz = z - 0.3;
      const isle = makeFloatingIsle(rng, { radius: 1.15, depth: 1.2, crystals: 2, crystalColors: ['#ff8ad8', '#8fe4ff'], tree: true });
      // 注意：湖心岛在这里是「露出水面」的，改用石盘 + 草顶
      isle.position.set(ix, lakeY + 0.42, iz);
      isle.scale.setScalar(0.82);
      root.add(isle);
      const moonStone = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), uniqueMat('#ffe0fa', { emissive: '#ff9ae8', emissiveIntensity: 1.9, roughness: 0.2 }));
      moonStone.position.set(ix, lakeY + 1.9, iz);
      moonStone.userData.noBake = true;
      root.add(moonStone);
      updatables.push((t) => { moonStone.rotation.y = t * 0.6; moonStone.position.y = lakeY + 1.9 + Math.sin(t * 1.0) * 0.12; });
    }
    // 倒木/星石栈桥（北岸通向湖边）
    {
      const deckTex = plankTexture('lakeDeck', { base: '#8f7ab8', dark: '#544878', light: '#bca8e0', planks: 8 });
      deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
      const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 });
      const house = new THREE.Group();
      const p0 = [x - 1.9, z + 6.6], p1 = [x - 0.6, z + 4.1];
      const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
      house.position.set(mid[0], Math.max(h(mid[0], mid[1]), lakeY) + 0.28, mid[1]);
      house.rotation.y = yaw;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, len), deckMat);
      plank.castShadow = true; plank.receiveShadow = true;
      house.add(plank);
      for (const s of [-1, 1]) {
        for (const k of [-0.42, 0.42]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 6), M('#574a7e', { roughness: 0.85 }));
          post.position.set(k, -0.55, s * (len / 2 - 0.1));
          house.add(post);
        }
      }
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 5), M('#574a7e', { roughness: 0.85 }));
      rail.rotation.x = Math.PI / 2; rail.position.set(0.52, 0.52, 0);
      house.add(rail);
      bakeStatic(house);
      root.add(house);
    }
    // 湖岸白色灯塔状「月柱」两座
    const pillarMat = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('moonPillar', { base: [222, 214, 240], mortar: '#948ab4', moss: 0.2, rows: 5, cols: 2 }), roughness: 0.82, color: '#f4f0ff' });
    for (const [px, pz] of [[x - 5.5, z + 1.6], [x + 4.6, z - 4.2]]) {
      const py = h(px, pz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 2.6, 8), pillarMat);
      post.position.set(px, py + 1.3, pz);
      post.castShadow = true;
      root.add(post);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), uniqueMat('#ffe6fb', { emissive: '#ff8ad8', emissiveIntensity: 1.8, roughness: 0.25 }));
      orb.position.set(px, py + 2.9, pz);
      root.add(orb);
    }
    updatables.push((t) => {
      lakeMat.emissiveIntensity = 0.38 + 0.18 * Math.sin(t * 0.9);
      for (const r of moonRefs) r.scale.setScalar(1 + Math.sin(t * 1.2 + r.userData.phase) * 0.07);
      for (const sp of starPts) sp.material.opacity = 0.55 + 0.45 * Math.sin(t * 2.0 + sp.userData.ph);
    });
  }

  // ==================================================================
  //  4) 御风台（北侧高台，翼装起飞平台 + 风向标 + 浮空环）
  // ==================================================================
  const glide = { x: P.glide.x, z: P.glide.z };
  {
    const x = glide.x, z = glide.z;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    // 多边星台（两阶石台）
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('glideStone', { base: [214, 204, 236], mortar: '#8a7aa8', moss: 0.2, rows: 4, cols: 3 }), roughness: 0.85, color: '#f2edff' });
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.9, 0.7, 8), stoneMat);
    plat.position.y = 0.35; plat.rotation.y = Math.PI / 8;
    plat.receiveShadow = true; plat.castShadow = true;
    g.add(plat);
    const plat2 = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.8, 0.55, 8), stoneMat);
    plat2.position.y = 0.95; plat2.rotation.y = Math.PI / 8;
    g.add(plat2);
    // 台阶（朝南入口）
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.55), stoneMat);
      st.position.set(0, 0.12 + i * 0.16, 3.6 - i * 0.36);
      st.castShadow = true; st.receiveShadow = true;
      g.add(st);
    }
    // 四根翼柱 + 飞翼徽记（抽象翼展造型）
    const goldM = M('#ffd166', { roughness: 0.3, metalness: 0.6, emissive: '#9a6e14', emissiveIntensity: 0.3 });
    for (const [dx, dz] of [[-2.0, -2.0], [2.0, -2.0], [-2.0, 2.0], [2.0, 2.0]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 3.6, 8), M('#c8bce8', { roughness: 0.55, metalness: 0.2 }));
      col.position.set(dx, 2.6, dz);
      col.castShadow = true;
      g.add(col);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), goldM);
      cap.position.set(dx, 4.5, dz);
      g.add(cap);
      const glowTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), uniqueMat('#ffd6f8', { emissive: '#ff8ad8', emissiveIntensity: 1.8, roughness: 0.25 }));
      glowTip.position.set(dx, 4.86, dz);
      g.add(glowTip);
    }
    bakeStatic(g);
    root.add(g);
    // 中央风车/翼饰（独立旋转）
    const wing = new THREE.Group();
    wing.position.set(x, y + 5.35, z);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.6, 8), M('#4a3a7a', { roughness: 0.55 }));
    mast.position.y = -2.3;
    wing.add(mast);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), goldM);
    wing.add(hub);
    for (let i = 0; i < 3; i++) {
      const holder = new THREE.Group();
      holder.rotation.z = (i / 3) * Math.PI * 2;
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.1, 0.78), uniqueMat('#ff8ad8', { roughness: 0.45, emissive: '#c04aa8', emissiveIntensity: 0.45 }));
      w1.position.x = 1.6;
      w1.rotation.z = 0.22;
      w1.castShadow = true;
      holder.add(w1);
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.62), uniqueMat('#8fe4ff', { roughness: 0.45, emissive: '#4ac0e8', emissiveIntensity: 0.45 }));
      w2.position.x = -1.35;
      w2.rotation.z = 0.18;
      holder.add(w2);
      wing.add(holder);
    }
    root.add(wing);
    // 台边风向标（指风袋）
    const vane = new THREE.Group();
    vane.position.set(x + 2.8, y + 3.4, z - 1.2);
    const vPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.4, 6), goldM);
    vane.add(vPole);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5, 8, 1, true), uniqueMat('#ff9ad6', { roughness: 0.6, side: THREE.DoubleSide }));
    sock.rotation.x = Math.PI / 2;
    sock.position.set(0, 1.5, 0.75);
    vane.add(sock);
    const sockRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 5, 12), M('#ffe08a', { roughness: 0.5 }));
    sockRing.position.set(0, 1.5, 0.02);
    vane.add(sockRing);
    root.add(vane);
    // 台周浮空石 + 上升气流光环
    const upRings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6 - i * 0.45, 0.05, 5, 36), new THREE.MeshBasicMaterial({ color: '#c8f0ff', transparent: true, opacity: 0.55 - i * 0.12 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y + 0.6 + i * 1.6, z);
      root.add(ring);
      upRings.push(ring);
    }
    const glideRocks = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const rk = makeFloatingIsle(rng, { radius: 0.9 + (i % 2) * 0.35, depth: 1.1, crystals: 1 + (i % 2), crystalColors: ['#8fe4ff', '#ff8ad8'] });
      rk.position.set(x + Math.cos(a) * (7.0 + i * 0.8), y + 3.5 + (i % 3) * 1.6, z + Math.sin(a) * (6.0 + i * 0.6));
      rk.scale.setScalar(0.85);
      rk.userData = { bx: rk.position.x, by: rk.position.y, bz: rk.position.z, ph: i * 1.3 };
      root.add(rk);
      glideRocks.push(rk);
    }
    updatables.push((t) => {
      wing.rotation.y = t * 0.55;
      sock.rotation.z = Math.sin(t * 1.7) * 0.15;
      sock.scale.set(1, 1, 0.85 + Math.sin(t * 1.3) * 0.15);
      for (let i = 0; i < upRings.length; i++) {
        upRings[i].scale.setScalar(1 + Math.sin(t * 1.2 + i * 0.8) * 0.06);
        upRings[i].material.opacity = 0.42 - i * 0.1 + 0.12 * Math.sin(t * 1.5 + i);
      }
      for (const rk of glideRocks) {
        const u = rk.userData;
        rk.position.y = u.by + Math.sin(t * 0.5 + u.ph) * 0.55;
        rk.rotation.y = t * 0.1;
      }
    });
  }

  // ---------------- 码头 / 隧道站 ----------------
  {
    const dg = new THREE.Group();
    const dx = 18, dz = 12.7;
    const dy = Math.max(h(dx, dz), 0.25);
    dg.position.set(dx, dy, dz);
    dg.rotation.y = 0.15;
    const deckTex = plankTexture('dreamDock', { base: '#9a86c4', dark: '#5c4e86', light: '#c4b0e8', planks: 10 });
    deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 });
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.26, 7), deckMat);
    dockM.position.y = 0.26; dockM.castShadow = true; dockM.receiveShadow = true;
    dg.add(dockM);
    for (let i = 0; i < 4; i++) {
      for (const s of [-1.25, 1.25]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.4, 7), M('#4f4478', { roughness: 0.92 }));
        pile.position.set(s, -0.6, 2.9 - i * 1.95);
        dg.add(pile);
      }
    }
    // 星梦风格门柱（弯月）
    for (const s of [-1.15, 1.15]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 7), M('#c8bce8', { roughness: 0.5 }));
      post.position.set(s, 1.6, 2.9);
      post.castShadow = true;
      dg.add(post);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), uniqueMat('#ffe6fb', { emissive: '#ff8ad8', emissiveIntensity: 1.7, roughness: 0.3 }));
      orb.position.set(s, 3.0, 2.9);
      dg.add(orb);
    }
    const signTex = makeLabelTexture('星梦浮岛', { bg: '#2e1f5c', fg: '#ffe6fb', sub: 'DREAMWEAVER ISLES', icon: '🪁', w: 512, h: 140, border: '#ff8ad8' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.68), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55, side: THREE.DoubleSide }));
    sign.position.set(0, 2.55, 3.0);
    dg.add(sign);
    bakeStatic(dg);
    root.add(dg);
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
      x: 9, z: 16.0, radius: 2.8, bg: '#4a4ab0', fg: '#eef0ff', ring: '#b6e4ff',
    },
    {
      key: 'skyglider', name: '星穹翼行', icon: '🪁', type: 'sport', cost: 70,
      desc: '360 m 三维翼行：A/D 横滚、W/S 升降、Shift 冲刺穿环',
      x: 0, z: -15, radius: 4.2, bg: '#c04fa8', fg: '#fff0fb', ring: '#ffd6f2',
    },
  ];

  return {
    id: 'dream',
    root,
    updatables,
    spawn: { x: P.spawn.x, z: P.spawn.z, yaw: P.spawn.yaw, pitch: 0.02 },
    station: { x: P.station.x, z: P.station.z, yaw: P.station.yaw },
    projects,
    obstacles: [
      [12.5, -7.5, 4.2], [-10, -4, 7.4], [-1.5, 1.5, 1.6], [9, 11, 4.9], [0, -15, 3.7],
    ],
    colliders: [
      // 水晶树根
      { t: 'c', x: 12.5, z: -7.5, r: 3.4 },
      // 浮空王城基座（平台外沿）
      { t: 'c', x: -10, z: -4, r: 7.3 },
      // 幻月湖
      { t: 'c', x: 9, z: 11, r: 4.8 },
      // 御风台
      { t: 'c', x: 0, z: -15, r: 3.25 },
      // 码头甲板
      { t: 'r', x: 18, z: 14.2, hx: 1.55, hz: 3.55, rot: 0.15 },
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
