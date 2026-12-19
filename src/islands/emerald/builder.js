import * as THREE from 'three';
import { createZiplineWorld } from './extreme.js';
import { META } from './meta.js';
import { buildFieldSites } from './fieldSites.js';
import { ZIP_EYE_Y, ZIP_LANE_SCALE, ziplinePoint } from './sport.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { ancientTreeGeometry, hangingSprays, shrubGeometry, leafMaterial } from '../../shared/island-kit/foliage.js';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';
import {
  M, uniqueMat, canvasTex, thatchTexture, plankTexture, barkTexture,
  groundPathTexture, bakeStatic, ticker, cylBetween,
} from '../../shared/island-kit/kit.js';
import {
  scatterSpots, createBroadleafForest, createConifers, createGrassTufts, createFlowerField,
  createRockScatter, createCloudBank, makeInstanced, weatheredRock, rockMaterial,
} from '../../shared/island-kit/nature.js';
import { buildRibbon, samplePath } from '../../shared/core/pathBuilder.js';
import { plantUnderstory, springExperience, canopyExperience, craterExperience, raftingExperience } from './experiences.js';
import { createRainforestLife } from './rainforestLife.js';

/* ================================================================== */
/*  翡翠原屿 EMERALD WILDS —— 自然风光主题                               */
/*  雨林驿站（飞瀑冷泉） / 古树观景台 / 火山口瞭望 / 飞索营地            */
/* ================================================================== */

const h = (x, z) => islandHeightAt('emerald', x, z);

export function buildEmerald() {
  const root = new THREE.Group();
  root.name = 'island-emerald';
  const updatables = [];
  const rng = createRng(7701);
  const experiences = {};
  const walkDecks = [];
  const dockPosts = [];

  // ---------------- 地形 / 海 / 天 ----------------
  root.add(createThemeTerrain('emerald', { size: 180, seg: 300, texSize: 1024 }));
  const water = createThemeWater('emerald', {
    deep: '#0a5068', shallow: '#19a3a8', lagoon: '#5fe0b8', foam: '#f3fff8', size: 560,
    sunColor: '#ffd9a0', skyTop: '#2c78c9', skyMid: '#8fd0e8', horizon: '#daf4e6',
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#2c78c9', mid: '#8fd0e8', horizon: '#daf4e6', sun: '#fff4cf', sunDir: [-0.44, 0.6, 0.48],
    clouds: 0.72, cloudColor: '#ffffff',
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 高层云雾：绕火山腰与林间缓缓飘移
  const clouds = createCloudBank({ count: 9, spread: 58, y: 25.5, size: 3.2, center: [2, -4], drift: 0.3, seed: 31, opacity: 0.3 });
  root.add(clouds.group);
  updatables.push((t, dt) => clouds.update(t, dt));

  // ---------------- 关键点（保留圆牌/线路坐标） ----------------
  const P = {
    spawn: { x: 19.5, z: 15.0, yaw: 0.844 },
    station: { x: 22.8, z: 17.6, yaw: Math.PI * 0.75 },
    camp: { x: 10.5, z: 9.5 },
    spring: { x: 14.8, z: 9.6 },
    canopy: { x: 13.6, z: 0.8 },
    crater: { x: 4.5, z: -21.4 },
    craterCore: { x: 4.5, z: -24.0 },
    lava: { x: 4.5, z: -27.5 },
    ziplineStart: { x: -18, z: 18 },
    ziplineEnd: { x: 4, z: -22 },
    rafting: { x: -8, z: 24.0 },
    riverLookout: { x: 10, z: -8 },
    northRainforest: { x: -12, z: -48 },
    westCliff: { x: -40, z: -8 },
    eastWetland: { x: 42, z: 18 },
  };
  const siteProjects = META.zones.flatMap(zone => zone.projects);
  const birds = siteProjects.find(p => p.key === 'emerald_birds');
  const geyser = siteProjects.find(p => p.key === 'emerald_geyser');
  const rafting = siteProjects.find(p => p.key === 'emerald_rafting');
  // 圆牌立在入径外侧，不占用屋顶下方、阀门前和漂流下水口的操作空间。
  const birdSign = { x: birds.x + 2.5, z: birds.z - 1.55 };
  const ventSign = { x: geyser.x + 1.5, z: geyser.z - 1.55 };
  const raftingSign = { x: rafting.x + 2.1, z: rafting.z - 1.25 };
  const signPosts = [birdSign, ventSign, raftingSign].map(p => ({ t: 'c', ...p, r: .15 }));
  const riverPath = [[-4.4, 31], [-3.4, 26], [-1.9, 24], [-.4, 16], [.8, 8], [-.8, 0], [-2.4, -9], [-.5, -18], [2.1, -29], [1.4, -39]];
  const riverSamples = samplePath(riverPath, 14);
  const riverY = (x, z) => h(x, z) - .62;
  const avoidSpots = [
    ...signPosts.map(({ x, z }) => ({ x, z, r: 2.1 })),
    // 甲板前留出进场空间，后方留出落枝航线、泉池和漂流下水口。
    { x: birds.x - 1, z: birds.z, r: 4.5 },
    { x: geyser.x, z: geyser.z, r: 3.4 }, { x: geyser.x, z: geyser.z + 3.8, r: 3.8 },
    { x: rafting.x, z: rafting.z, r: 5.2 },
    { x: 10.5, z: 9.5, r: 8.2 }, { x: 16.2, z: 7.2, r: 4.2 }, { x: 16.5, z: -2, r: 5.6 },
    { x: 4.5, z: -24, r: 8.5 }, { x: -18, z: 18, r: 6.8 }, { x: 4, z: -22, r: 4.8 },
    { x: 21, z: 17.5, r: 5.0 }, { x: 19.5, z: 15, r: 2.6 }, { x: 13.6, z: 0.8, r: 2.6 },
  ];

  // 营地周边保持开阔、小径两侧留空
  // 清晰的游览网络：一条外圈主环线 + 三条生态支线，避免旧版跨岛长跳和重复交叉。
  const pathPolylines = [
    // 外圈主环线：入口 → 东台地 → 南河口 → 西岸 → 北峡壁 → 入口
    [[24, 18], [35, 15], [45, 5], [46, -9], [38, -22], [25, -35], [8, -45], [-10, -48], [-28, -39], [-42, -25], [-48, -10], [-47, 6], [-39, 20], [-25, 31], [-6, 36], [14, 31], [24, 18]],
    // 峡谷河岸线：沿河左岸进入漂流站，再接中央观景台。
    [[-22, 30], [-15, 25], [-10, 18], [-7, 9], [-5, 0], [-5, -12], [-3, -23], [0, -35], [2, -45]],
    [[-3, -45], [5, -36], [10, -24], [10, -10], [10, -8]],
    // 南侧雨林驿站支线与西岸鸟屋支线。
    [[24, 18], [19, 15], [15, 11], [12, 7], [10, 4], [13.6, .8]],
    [[13.6, .8], [5, 2], [-4, 4], [-13, 4], [-20, 4]],
    // 东侧地热台地支线。
    [[15, 11], [23, 10], [31, 12], [38, 16], [42, 18]],
    // 北部峡壁支线与西侧飞行营地支线。
    [[10, -8], [6, -18], [2, -27], [-4, -36], [-12, -44]],
    [[-46, 18], [-35, 18], [-25, 18], [-18, 18]],
    // 河口湿地观景支线。
    [[-22, 30], [-30, 27], [-38, 24], [-46, 18]],
  ];
  const pathSamples = pathPolylines.map(line => samplePath(line, 22));
  const nearPath = (x, z, gap = 1.5) => {
    for (const pts of pathSamples) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const tt = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const px = ax + dx * tt, pz = az + dz * tt;
        if (Math.hypot(x - px, z - pz) < gap) return true;
      }
    }
    return false;
  };

  // ---------------- 小径：夯土带 + 石板镶边 ----------------
  {
    const trailTex = groundPathTexture('emeraldTrail', { base: '#d9c397', dark: '#a38458', light: '#f0dfb8', stone: 16 });
    trailTex.wrapS = trailTex.wrapT = THREE.RepeatWrapping;
    const trailMat = new THREE.MeshStandardMaterial({ map: trailTex, roughness: 0.95 });
    const edgeMat = new THREE.MeshStandardMaterial({ map: groundPathTexture('emeraldEdge', { base: '#9c8460', dark: '#6f5a3c', light: '#bda67c' }), roughness: 0.92 });
    const yAt = (x, z) => h(x, z) + .09;
    const pathGroup = new THREE.Group();
    pathGroup.name = 'emerald-paths';
    for (const raw of pathPolylines) {
      const pts = samplePath(raw, 22);
      pathGroup.add(buildRibbon(pts, {
        halfWidth: 0.88, lift: 0.07, yAt, material: trailMat, edgeMaterial: edgeMat,
        edgeWidth: 0.16, edgeHeight: 0.13, uScale: 0.22,
      }));
    }
    root.add(pathGroup);
  }

  // ---------------- 峡谷主河流：河床、白沫和瀑布落差 ----------------
  {
    const riverMat = new THREE.MeshStandardMaterial({
      color: '#287f8d', emissive: '#073844', emissiveIntensity: .34,
      roughness: .18, metalness: .08, transparent: true, opacity: .92,
    });
    const foamMat = new THREE.MeshBasicMaterial({ color: '#d8fff4', transparent: true, opacity: .58, depthWrite: false });
    const bankMat = new THREE.MeshStandardMaterial({ color: '#596d57', roughness: .98 });
    const river = buildRibbon(riverSamples, {
      halfWidth: 2.25, lift: .015, yAt: riverY, material: riverMat,
      edgeMaterial: bankMat, edgeWidth: .44, edgeHeight: .18, uScale: .075,
    });
    river.name = 'emerald-canyon-river';
    root.add(river);
    const foam = buildRibbon(riverSamples, {
      halfWidth: .16, lift: .07, yAt: (x, z) => riverY(x, z) + .05,
      material: foamMat, uScale: .42,
    });
    foam.name = 'emerald-river-foam';
    root.add(foam);
    // 河流弯道与落差处用深色岩块压住水面边缘，形成真实浅滩尺度。
    const riverRocks = riverSamples.filter((_, i) => i % 7 === 0).map(([x, z], i) => ({
      x: x + (i % 2 ? 1.8 : -1.7), z, y: h(x, z), scale: .55 + (i % 3) * .18,
    }));
    root.add(createRockScatter(rng, riverRocks, { color: '#52645f', color2: '#374944', size: .9 }));
    updatables.push((t) => {
      riverMat.emissiveIntensity = .25 + .1 * (1 + Math.sin(t * 1.7));
      foamMat.opacity = .42 + .18 * (1 + Math.sin(t * 2.4));
      foam.rotation.y = Math.sin(t * .08) * .012;
    });
  }

  // ---------------- 峡谷断崖、瀑布与河口湿地地标 ----------------
  {
    const cliffSpots = [];
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -42 + (i % 17) * 4.8 + rng.range(-.8, .8);
      const x = side * (10.5 + rng.range(-1.8, 1.8));
      cliffSpots.push({ x, z, y: h(x, z), scale: rng.range(1.2, 2.8) });
    }
    root.add(createRockScatter(rng, cliffSpots, { color: '#5f625a', color2: '#3d4944', size: 1.65 }));

    const wetland = new THREE.Group();
    wetland.name = 'emerald-river-mouth-wetland';
    const reedMat = M('#5c9d4c', { side: THREE.DoubleSide, roughness: .9 });
    const mudMat = M('#5b4936', { roughness: 1 });
    for (let i = 0; i < 44; i++) {
      const a = rng() * Math.PI * 2, r = 4 + rng() * 16;
      const x = -4 + Math.cos(a) * r, z = 30 + Math.sin(a) * r * .55;
      const y = h(x, z) + .04;
      const reed = new THREE.Mesh(new THREE.ConeGeometry(.025, rng.range(.7, 1.5), 4), reedMat);
      reed.position.set(x, y + .35, z); reed.rotation.z = rng.range(-.25, .25); wetland.add(reed);
      if (i % 5 === 0) {
        const mud = new THREE.Mesh(new THREE.CylinderGeometry(.3, .42, .12, 7), mudMat);
        mud.position.set(x, y + .01, z); mud.scale.z = 1.8; wetland.add(mud);
      }
    }
    root.add(wetland);

    const fallMat = new THREE.MeshBasicMaterial({ color: '#b9f4f1', transparent: true, opacity: .58, depthWrite: false, side: THREE.DoubleSide });
    const fallFoam = new THREE.MeshBasicMaterial({ color: '#f4fffc', transparent: true, opacity: .72, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, z, height] of [[-10, 18, 7], [9, -28, 5], [12, 20, 4]]) {
      const y = h(x, z);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.6, height), fallMat);
      sheet.position.set(x, y + height * .5, z); sheet.rotation.y = Math.PI * .5; root.add(sheet);
      const foam = new THREE.Mesh(new THREE.CircleGeometry(.8, 18), fallFoam);
      foam.position.set(x, y + .06, z + .35); foam.rotation.x = -Math.PI / 2; root.add(foam);
    }

    // 河谷木桥：作为主环线的明确跨河节点，不再让道路带状网格悬浮过水面。
    const bridge = new THREE.Group();
    bridge.name = 'emerald-river-bridge';
    bridge.position.set(-.8, Math.max(h(-4.2, 8), h(2.2, 8)) + .72, 8);
    const bridgeMat = new THREE.MeshStandardMaterial({ map: plankTexture('emeraldBridge', { base: '#966b40', dark: '#5a3b24', light: '#c3945e', planks: 12 }), roughness: .9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, .18, 1.35), bridgeMat);
    deck.castShadow = deck.receiveShadow = true; bridge.add(deck);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(6.8, .08, .08), bridgeMat);
      rail.position.set(0, 1.05, side * .58); bridge.add(rail);
      for (let i = -3; i <= 3; i++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, 1.05, 6), bridgeMat);
        post.position.set(i, .52, side * .58); bridge.add(post);
      }
    }
    root.add(bridge);
    walkDecks.push({ group: bridge, mesh: deck, material: 'wood' });
  }

  // ---------------- 雨林植被（全岛批量实例） ----------------
  const wind = { value: 0 };
  updatables.push(t => { wind.value = t; });
  const forestSpots = scatterSpots('emerald', rng, {
    count: 340, minH: 1.3, maxH: 13.5, minR: 7, maxR: 1.0, spread: 62, avoid: avoidSpots, minGap: 1.9,
    reject: (x, z, hh) => nearPath(x, z, 1.35) || (hh > 13 && rng() < 0.35),
  });
  root.add(createBroadleafForest('emerald', rng, forestSpots, {
    palette: ['#456e38', '#527d3e', '#689345', '#385f39', '#799f53', '#3c6942'],
    trunkColor: '#6c5540', wind, scale: 1.05, heightScale: 1.15, radius: 1.75, height: 3.9, variants: 3,
  }));

  // 高海拔松林（火山肩部）
  const pineSpots = scatterSpots('emerald', rng, {
    count: 54, minH: 10, maxH: 18, minR: 10, maxR: 0.85, spread: 62, avoid: avoidSpots, minGap: 1.8,
    reject: (x, z) => nearPath(x, z, 2.0),
  });
  root.add(createConifers('emerald', rng, pineSpots, { palette: ['#366048', '#497557', '#355744', '#557a4c'], wind, scale: 0.92 }));

  // 灌木丛
  const bushSpots = scatterSpots('emerald', rng, {
    count: 190, minH: 0.95, maxH: 10.5, minR: 4, maxR: 0.95, spread: 62, avoid: avoidSpots, minGap: 1.1,
    reject: (x, z) => nearPath(x, z, 1.6),
  });
  {
    const geo = shrubGeometry(), mat = leafMaterial({ wind });
    const items = bushSpots.map((p) => {
      const sc = rng.range(0.55, 1.15);
      return {
        x: p.x, y: p.y, z: p.z, rot: rng() * 6.28,
        sx: sc * rng.range(0.85, 1.2), sy: sc * rng.range(0.7, 1.0), sz: sc * rng.range(0.85, 1.2),
        col: ['#4e7c39', '#5c8a3b', '#739743', '#3c6536'][Math.floor(rng() * 4)],
      };
    });
    const im = makeInstanced(geo, mat, items, { castShadow: true, receiveShadow: true });
    if (im) root.add(im);
  }

  // 草丛
  const grassSpots = scatterSpots('emerald', rng, {
    count: 2200, minH: 1.0, maxH: 12.8, minR: 3, maxR: 0.97, spread: 62, avoid: avoidSpots, minGap: 0.3,
    reject: (x, z) => nearPath(x, z, 1.0),
  });
  const grassIM = createGrassTufts('emerald', rng, grassSpots, {
    palette: ['#66843e', '#7a954b', '#567a3e', '#95a956', '#83934d'],
    height: 0.62, width: 0.08, scale: 1.15,
  });
  if (grassIM) {
    root.add(grassIM);
    updatables.push((t) => { if (grassIM.userData.windU) grassIM.userData.windU.value = t; });
  }

  // 野花
  const flowerSpots = scatterSpots('emerald', rng, {
    count: 360, minH: 0.85, maxH: 8, minR: 5, maxR: 0.95, spread: 62, avoid: avoidSpots, minGap: 0.34,
    reject: (x, z) => nearPath(x, z, 1.3) || Math.sin(x * 0.6) * Math.cos(z * 0.55) < 0.05,
  });
  root.add(createFlowerField('emerald', rng, flowerSpots, {
    palette: ['#ffd166', '#ff9f43', '#ff6b8b', '#ffffff', '#c58bff', '#9bd7ff', '#ffe66d'],
    height: 0.44, flowerSize: 0.085,
  }));

  // 岩石与礁石
  const rockSpots = scatterSpots('emerald', rng, {
    count: 110, minH: 1.2, maxH: 18, minR: 6, maxR: 0.96, spread: 62, avoid: avoidSpots, minGap: 1.5,
    reject: (x, z) => nearPath(x, z, 1.6),
  });
  root.add(createRockScatter(rng, rockSpots, { color: '#88857b', color2: '#696b60', size: 0.9 }));
  // 海岸礁石（沿水线一圈）
  const shoreRocks = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2 + rng.range(-0.06, 0.06);
    let r = 42;
    for (; r < 66; r += 0.4) {
      if (h(Math.cos(a) * r, Math.sin(a) * r) < 0.3) break;
    }
    if (r > 63) continue;
    const rr = r + rng.range(-0.8, 1.5);
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (Math.hypot(x - P.spawn.x, z - P.spawn.z) < 4.5 || Math.hypot(x - P.station.x, z - P.station.z) < 3.5) continue;
    if (Math.hypot(x - 20.5, z - 17.5) < 5) continue;
    shoreRocks.push({ x, z, y: h(x, z), scale: rng.range(0.55, 1.35) });
  }
  root.add(createRockScatter(rng, shoreRocks, { color: '#717471', color2: '#555a57', size: 1.0 }));

  // 热带雨林生态层：香蕉、蕨类、板根树冠动物与河岸彩羽鸟。
  const lifeSpots = scatterSpots('emerald', rng, {
    count: 112, minH: .8, maxH: 15, minR: 7, maxR: .98, spread: 62,
    avoid: avoidSpots, minGap: 1.45, reject: (x, z) => nearPath(x, z, .65),
  });
  const life = createRainforestLife({
    spots: lifeSpots,
    terrainHeight: h,
    riverY,
    rng,
  });
  root.add(life.group);
  updatables.push((t) => life.update(t));

  // ==================================================================
  //  1) 雨林驿站（南侧台地，登岛点）
  // ==================================================================
  {
    const bx = P.camp.x, bz = P.camp.z;
    const by = h(bx, bz);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);
    g.rotation.y = 0.35;

    const woodTex = barkTexture('campWood', { base: '#7a5836', dark: '#4a3220', light: '#a17a4e' });
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
    woodTex.repeat.set(2, 2);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 });
    const plankTex = plankTexture('campFloor', { base: '#8a623c', dark: '#4d321e', light: '#b08555', planks: 8 });
    plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping;
    const floorMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.88 });
    const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTexture('camp', { base: '#9b8450', dark: '#584324', light: '#c9af73' }), roughness: 0.95 });
    const wallTex = plankTexture('campWall', { base: '#97704a', dark: '#5c4028', light: '#bd9362', planks: 10, vertical: true });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: groundPathTexture('campStone', { base: '#9a9588', dark: '#636056', light: '#c0bbaa', stone: 30 }), roughness: 0.95 });
    const darkWood = M('#5b4128', { roughness: 0.9 });

    // 架空木地台
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.32, 5.2), floorMat);
    deck.position.y = 0.34;
    deck.castShadow = true; deck.receiveShadow = true;
    g.add(deck);
    // 地台桩脚
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) {
      const wx = bx + (sx * 2.7) * Math.cos(0.35) + (sz * 2.1) * Math.sin(0.35);
      const wz = bz - (sx * 2.7) * Math.sin(0.35) + (sz * 2.1) * Math.cos(0.35);
      const gy = h(wx, wz);
      const lift = Math.max(0.2, by - gy + 0.25);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, lift + 0.5, 7), darkWood);
      pile.position.set(sx * 2.7, 0.34 - (lift + 0.5) / 2 + 0.16, sz * 2.1);
      pile.castShadow = true;
      g.add(pile);
    }
    // 台阶（朝登岛小径）
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.5), floorMat);
      st.position.set(0.6, 0.28 - i * 0.15, 2.8 + i * 0.36);
      st.castShadow = true; st.receiveShadow = true;
      g.add(st);
    }
    // 主体：架空竹木亭屋（墙裙 + 敞廊立柱 + 内墙窗 + 柜台 + 茅草四坡顶）
    const bodyW = 4.2, bodyD = 3.1, floorTop = 0.5;
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 0.9, bodyD), wallMat);
    wainscot.position.set(-0.35, floorTop + 0.45, -0.3);
    wainscot.castShadow = true; wainscot.receiveShadow = true;
    g.add(wainscot);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.1, 8), woodMat);
        col.position.set(-0.35 + sx * (bodyW / 2 - 0.12), floorTop + 0.9 + 1.05 - 0.1, -0.3 + sz * (bodyD / 2 - 0.12));
        col.castShadow = true;
        g.add(col);
      }
    }
    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.5, 1.9, 0.12), woodMat);
    innerBack.position.set(-0.35, floorTop + 1.75, -0.3 - bodyD / 2 + 0.25);
    g.add(innerBack);
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.9, bodyD - 0.6), woodMat);
    sideWall.position.set(-0.35 - bodyW / 2 + 0.25, floorTop + 1.75, -0.3);
    g.add(sideWall);
    // 窗内暖光与窗棂
    const windowGlow = uniqueMat('#ffdca6', { emissive: '#ffb85c', emissiveIntensity: 0.95, roughness: 0.5 });
    for (const [wx, wy] of [[-1.2, 1.35], [0.0, 1.35], [-1.2, 2.45], [0.0, 2.45]]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.78), windowGlow);
      win.position.set(-0.35 + wx, floorTop + wy, -0.3 - bodyD / 2 + 0.32);
      g.add(win);
      const frameV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.86, 0.08), darkWood);
      frameV.position.set(-0.35 + wx, floorTop + wy, -0.3 - bodyD / 2 + 0.34);
      g.add(frameV);
      const frameH = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.08), darkWood);
      frameH.position.set(-0.35 + wx, floorTop + wy, -0.3 - bodyD / 2 + 0.34);
      g.add(frameH);
    }
    // 柜台
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.7), floorMat);
    counter.position.set(0.35, floorTop + 1.05, 0.95);
    counter.castShadow = true;
    g.add(counter);
    const counterFront = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.12), wallMat);
    counterFront.position.set(0.35, floorTop + 0.5, 1.26);
    g.add(counterFront);
    // 前挑廊架
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8), woodMat);
      post.position.set(1.9 * sx + 0.3, floorTop + 1.3, 1.9);
      post.castShadow = true;
      g.add(post);
    }
    const porchBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.4, 8), woodMat);
    porchBeam.rotation.z = Math.PI / 2;
    porchBeam.position.set(0.3, floorTop + 2.62, 1.9);
    g.add(porchBeam);
    // 屋顶：四坡茅草
    const roofW = 6.1, roofD = 4.7, roofH = 2.15;
    const roofY = floorTop + 2.68;
    const roofGeo = new THREE.ConeGeometry(Math.max(roofW, roofD) * 0.72, roofH, 4, 4, true);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(roofW / (roofW * 0.72 * Math.SQRT2), 1, roofD / (roofD * 0.72 * Math.SQRT2));
    const roof = new THREE.Mesh(roofGeo, thatchMat);
    roof.position.set(-0.1, roofY + roofH / 2, -0.15);
    roof.castShadow = true;
    g.add(roof);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.2, 8), darkWood);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(-0.1, roofY + roofH + 0.02, -0.15);
    g.add(ridge);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 5), darkWood);
      horn.position.set(-0.1 + sx * (roofW / 2 - 0.15), roofY + 0.35, -0.15 + sz * (roofD / 2 - 0.15));
      horn.rotation.z = -sx * 0.5;
      horn.rotation.x = sz * 0.35;
      g.add(horn);
    }
    // 檐下提灯
    const lampMat = uniqueMat('#fff0c8', { emissive: '#ffc25e', emissiveIntensity: 1.7, roughness: 0.4 });
    for (const lx of [-1.6, 0.3, 2.0]) {
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 8), lampMat);
      lantern.position.set(lx, floorTop + 2.3, 1.9);
      g.add(lantern);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 8), darkWood);
      cap.position.set(lx, floorTop + 2.58, 1.9);
      g.add(cap);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 5), darkWood);
      cord.position.set(lx, floorTop + 2.7, 1.9);
      g.add(cord);
    }
    // 招牌
    const labelTex = makeLabelTexture('雨林驿站', { bg: '#2f5d3a', fg: '#fff3d0', sub: 'EMERALD CAMP', icon: '🌿', w: 512, h: 160, border: '#e8d9a8' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.82), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6, side: THREE.DoubleSide }));
    sign.position.set(0.3, floorTop + 2.14, 2.08);
    g.add(sign);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.9, 0.09), woodMat);
    signBack.position.set(0.3, floorTop + 2.14, 2.0);
    g.add(signBack);
    // 前台小物
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), M('#d9cfb8', { roughness: 0.45 }));
    pot.scale.y = 0.8; pot.position.set(-0.4, floorTop + 1.26, 0.95);
    g.add(pot);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.5), woodMat);
    crate.position.set(-1.75, floorTop + 0.3, 0.6);
    crate.rotation.y = 0.3;
    crate.castShadow = true;
    g.add(crate);
    const crate2 = crate.clone(); crate2.position.set(-1.85, floorTop + 0.76, 0.66); crate2.rotation.y = -0.2; crate2.scale.setScalar(0.82);
    g.add(crate2);
    // 石砌地台
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.7, 0.5, 10), stoneMat);
    plinth.position.set(0, -0.05, 0.2);
    plinth.receiveShadow = true;
    g.add(plinth);
    // 屋旁原木堆
    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.5, 7), woodMat);
      log.rotation.x = Math.PI / 2;
      log.position.set(-3.35, 0.18 + (i % 2) * 0.3, 0.3 + Math.floor(i / 2) * 0.34 - 0.2);
      log.rotation.z = 0.06 * (i - 2.5);
      log.castShadow = true;
      g.add(log);
    }
    bakeStatic(g, { except: [] });
    root.add(g);

    // 驿站旁游览图木牌
    {
      const sg = new THREE.Group();
      const sx = bx - 2.4, sz = bz + 3.6;
      sg.position.set(sx, h(sx, sz), sz);
      sg.rotation.y = 0.5;
      for (const s of [-0.62, 0.62]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.7, 7), woodMat);
        post.position.set(s, 0.85, 0);
        post.castShadow = true;
        sg.add(post);
      }
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.86, 0.08), floorMat);
      board.position.set(0, 1.35, 0);
      board.castShadow = true;
      sg.add(board);
      const boardTex = canvasTex('emeraldBoard', 512, 280, (ctx, w, hh) => {
        ctx.fillStyle = '#e5d3a4'; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = '#2f5d3a'; ctx.fillRect(10, 10, w - 20, hh - 20);
        ctx.fillStyle = '#f6e9c4'; ctx.textAlign = 'center';
        ctx.font = 'bold 60px "PingFang SC",sans-serif';
        ctx.fillText('翡翠原屿 · 游览图', w / 2, 78);
        ctx.strokeStyle = '#c9b27a'; ctx.lineWidth = 4;
        ctx.strokeRect(26, 100, w - 52, 156);
        ctx.font = 'bold 28px "PingFang SC",sans-serif';
        ctx.fillStyle = '#f0dfb2';
        ctx.fillText('驿站 · 冷泉 · 古树 · 火山 · 飞索', w / 2, 150);
        ctx.font = 'bold 24px "PingFang SC",sans-serif';
        ctx.fillStyle = '#a8e0a0';
        ctx.fillText('沿「竹石路」步行探索，全程约 1.2 km', w / 2, 198);
        ctx.fillStyle = '#ffd166';
        for (const cx of [80, 200, 320, 430]) { ctx.beginPath(); ctx.arc(cx, 228, 8, 0, 7); ctx.fill(); }
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.82), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 }));
      face.position.set(0, 1.35, 0.05);
      sg.add(face);
      root.add(sg);
    }
  }

  // ==================================================================
  //  2) 飞瀑冷泉（驿站东侧，火山岩绝壁 + 叠瀑 + 冷泉池）
  // ==================================================================
  {
    const px = 15.1, pz = 9.9;
    const gy = h(px, pz) + 0.66; // 北岸高于池心，整池抬至坡面以上

    // —— 冷泉池：下沉石砌池 + 池水 + 岩石池沿 ——
    const poolG = new THREE.Group();
    poolG.position.set(px, gy + 0.02, pz);
    const poolWaterMat = uniqueMat('#419c92', { roughness: 0.14, metalness: 0.06, emissive: '#24695f', emissiveIntensity: 0.32, transparent: true, opacity: 0.86 });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40), poolWaterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.14;
    poolG.add(pool);
    const poolStoneMat = rockMaterial('#536966', [5, 2], .67);
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.28, 1.9, 32), poolStoneMat);
    bed.position.y = -0.86;
    bed.receiveShadow = true;
    poolG.add(bed);
    const rimGeo = [weatheredRock(842), weatheredRock(924), weatheredRock(46)];
    const rimMat = rockMaterial('#787b6d', [1, 1], .68);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rng.range(-0.06, 0.06);
      const rr = 1.98 + rng.range(-0.1, 0.14);
      const m = new THREE.Mesh(rimGeo[i % rimGeo.length], rimMat);
      const s = rng.range(0.2, 0.36);
      m.position.set(Math.cos(a) * rr, 0.1 + s * 0.2, Math.sin(a) * rr);
      m.scale.set(s * 1.45, s * .84, s * 1.1);
      m.rotation.set(rng.range(-.25, .25), -a + 1.57 + rng.range(-.29, .29), rng.range(-.16, .16));
      m.castShadow = true; m.receiveShadow = true;
      poolG.add(m);
    }
    // 池面涟漪
    const ripples = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), new THREE.MeshBasicMaterial({ color: '#d9fff8', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0.28, 0.155, -1.15);
      ring.renderOrder = 2;
      ring.userData.phase = i / 3;
      ring.userData.noBake = true;
      poolG.add(ring);
      ripples.push(ring);
    }
    plantUnderstory(poolG, [[-1.66, 0.15, -0.96], [1.58, 0.18, -1.22], [1.94, 0.1, 0.22], [-1.64, 0.13, 0.98]]);
    bakeStatic(poolG);
    experiences.emerald_spring = springExperience(poolG, pool.position.y);
    root.add(poolG);

    // 崖侧保留干燥的块状断层，落水处以颜色较深的湿岩托住水口。
    const wallG = new THREE.Group();
    const wx = px + .24, wz = pz - 3.1;
    wallG.position.set(wx, gy - .2, wz);
    const basaltMat = rockMaterial('#585952', [1, 1]);
    const wetMat = rockMaterial('#3c4844', [1, 1], .52);
    const wallRng = createRng(426);
    function outcrop(x, y, z, w, hh, d, wet = false) {
      const rock = new THREE.Mesh(weatheredRock(wallRng.int(1, 99999), hh > 1.5 ? 4 : 2, hh > 1.5), wet ? wetMat : basaltMat);
      rock.scale.set(w, hh, d);
      rock.position.set(x, y, z);
      rock.rotation.set(wallRng.range(-.06, .06), wallRng.range(-.28, .28), wallRng.range(-.1, .1));
      wallG.add(rock);
    }
    for (const [x, z, r, height] of [
      [-2.3, 0, 1.05, 4.6], [-1.35, .15, 1.2, 5.4], [-.35, -.1, 1.3, 4.4],
      [.7, .1, 1.2, 5.6], [1.7, 0, 1.05, 4.8], [2.6, -.2, .9, 3.9],
    ]) {
      outcrop(x, height * .45 - .24, z - .53, r, height * .61 + .2, r, Math.abs(x) < 1);
    }
    for (const slab of [
      [-1.4, 4.7, -.9, 1.18, 1.33, 1.15], [.2, 4.9, -1, 1.37, 1.36, 1.3], [1.8, 4.4, -.9, 1.2, 1.13, 1.1],
      [.05, 4.14, .38, .98, .42, .58, true], [-.86, 3.43, .47, .51, .37, .58, true], [.91, 3.08, .51, .42, .37, .5, true],
      [-3.1, .22, .4, 1.1, 1.12, 1], [3.3, .19, .3, 1, 1.04, .88], [-2.9, 1.6, -.2, .82, .66, .75],
      [3, 1.35, -.1, .76, .67, .7], [.5, .25, .4, .54, .6, .5, true],
    ]) outcrop(...slab);
    bakeStatic(wallG);
    // 烘焙后沿崖面采样藤根，防止藤叶离岩悬空。
    const ray = new THREE.Raycaster(), anchors = [];
    for (const [x, y] of [[-2.73, 3.14], [-2.22, 4], [-1.85, 4.5], [-1.23, 3.2], [-1.55, 2.22],
      [-.91, 5.14], [.46, 5], [1.43, 4.42], [1.63, 3.6], [2.08, 3.75], [2.76, 2.65], [2.41, 1.6]]) {
      ray.set(new THREE.Vector3(x, y, 3), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObjects(wallG.children, false)[0];
      if (hit) anchors.push([x, y, hit.point.z, wallRng.range(.64, 1.94)]);
    }
    if (anchors.length) {
      const ivy = new THREE.Mesh(hangingSprays(anchors), leafMaterial({ color: '#63803a', wind }));
      ivy.castShadow = ivy.receiveShadow = true;
      wallG.add(ivy);
    }
    root.add(wallG);

    // —— 叠瀑水帘（三层，独立透明网格 + 滚动贴图） ——
    const fallTex = canvasTex('emeraldFall', 128, 512, (ctx, w, hh) => {
      ctx.clearRect(0, 0, w, hh);
      // 竖向水带（多股细流，间有空隙）
      for (let s = 0; s < 7; s++) {
        const x0 = (s + 0.5) / 7 * w + Math.sin(s * 3.1) * 5;
        const bw = 9 + (s % 3) * 4;
        const g = ctx.createLinearGradient(x0 - bw, 0, x0 + bw, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${0.55 + (s % 2) * 0.3})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x0 - bw, 0, bw * 2, hh);
      }
      // 循环的泡沫细丝；跨上下边界重复绘制，避免整道横带随滚动穿过水帘。
      for (let i = 0; i < 310; i++) {
        const x = wallRng() * w, y = wallRng() * hh;
        const width = wallRng.range(.3, 1.65), len = wallRng.range(3, 31);
        ctx.fillStyle = `rgba(234,250,248,${wallRng.range(.09, .58)})`;
        for (const dy of [-hh, 0, hh]) {
          ctx.beginPath(); ctx.ellipse(x, y + dy, width, len, .012 * Math.sin(i), 0, 6.29); ctx.fill();
        }
      }
    });
    fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
    const falls = [];
    const fallDefs = [
      { x: 0.05, y: 2.3, z: 1.02, w: 1.5, h: 4.4, rot: 0.05, op: 0.82 },
      { x: -0.75, y: 1.95, z: 0.94, w: 0.72, h: 3.6, rot: -0.07, op: 0.68 },
      { x: 0.85, y: 1.78, z: 0.94, w: 0.66, h: 3.3, rot: 0.08, op: 0.68 },
    ];
    for (const fd of fallDefs) {
      const tex = fallTex.clone();
      tex.needsUpdate = true;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 0.8);
      const m = new THREE.MeshStandardMaterial({
        color: '#cfe6e3', emissive: '#b6dcdf', emissiveIntensity: 0.26, transparent: true, opacity: fd.op,
        roughness: 0.15, side: THREE.DoubleSide, depthWrite: false, map: tex,
      });
      m.emissiveMap = tex;
      const veil = new THREE.PlaneGeometry(fd.w, fd.h, 10, 18);
      const { position, uv } = veil.attributes;
      for (let i = 0; i < position.count; i++) {
        const k = 1 - uv.getY(i), u = uv.getX(i);
        position.setZ(i, 1.41 * Math.sqrt(k) - .51 + .074 * Math.sin(20 * u + k * 3));
        position.setX(i, position.getX(i) * (1 + k * 0.14));
      }
      veil.computeVertexNormals();
      const plane = new THREE.Mesh(veil, m);
      plane.position.set(wx + fd.x, gy - 0.2 + fd.y, wz + fd.z);
      plane.rotation.x = -0.03;
      plane.rotation.z = fd.rot;
      plane.renderOrder = 4;
      plane.userData.noBake = true;
      root.add(plane);
      falls.push({ m, tex, op: fd.op });
    }
    // 薄雾从水帘脚下向外卷起，柔边贴图避免近看像实心球。
    const mist = canvasTex('emerald-spray', 96, 96, ctx => {
      const fade = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
      fade.addColorStop(0, '#efffff'); fade.addColorStop(1, '#dbffff00');
      ctx.fillStyle = fade; ctx.fillRect(0, 0, 96, 96);
    });
    const splashes = [];
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, depthWrite: false }));
      sp.renderOrder = 5;
      const sx0 = wx + (rng() - 0.5) * 1.9, sz0 = pz - 1.36 + rng() * 0.38;
      sp.position.set(sx0, gy + 0.25, sz0);
      sp.userData.noBake = true;
      root.add(sp);
      splashes.push({ m: sp, ph: rng() * 6.28, x: sx0, z: sz0 });
    }
    // 瀑底反光斑
    const lightPatch = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshBasicMaterial({ color: '#c8fff6', transparent: true, opacity: 0.14, depthWrite: false }));
    lightPatch.rotation.x = -Math.PI / 2;
    lightPatch.position.set(wx, gy + 0.17, pz - 1.1);
    lightPatch.scale.y = 0.48;
    lightPatch.renderOrder = 1;
    root.add(lightPatch);

    // 泉边踏石与木桥头灯
    const stones = new THREE.Group();
    const stoneMat = rockMaterial('#8a897a');
    for (let i = 0; i < 5; i++) {
      const stone = new THREE.Mesh(rimGeo[i % rimGeo.length], stoneMat);
      stone.position.set(px - 2.5 - i * .08, 0, pz + 1.55 + i * .68);
      stone.position.y = h(stone.position.x, stone.position.z) + .033;
      stone.rotation.y = i * .7;
      stone.scale.set(.47, .145, .34);
      stones.add(stone);
    }
    bakeStatic(stones);
    root.add(stones);

    updatables.push((t) => {
      for (const f of falls) {
        f.tex.offset.y = (t * f.op) % 1;
        f.m.opacity = f.op + 0.07 * Math.sin(t * 3.1 + f.op * 10);
      }
      for (const sp of splashes) {
        const k = (t * 1.25 + sp.ph) % 1;
        sp.m.position.set(sp.x + k * Math.sin(sp.ph) * 0.32, gy + 0.16 + k * 0.95, sp.z + k * 0.46);
        sp.m.scale.setScalar((0.5 + k * 1.3) * (1 - k * 0.4));
        sp.m.material.opacity = Math.max(0, 0.5 * (1 - k));
      }
      for (const r of ripples) {
        const k = (t * 0.3 + r.userData.phase) % 1;
        r.scale.set(0.42 + k * 1.64, 0.25 + k * 0.86, 1);
        r.material.opacity = 0.3 * (1 - k);
      }
      poolWaterMat.emissiveIntensity = 0.36 + 0.1 * Math.sin(t * 1.6);
    });
  }

  // ==================================================================
  //  3) 古树观景台（东侧高地）
  // ==================================================================
  {
    const tx = 16.5, tz = -2.0;
    const ty = h(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, ty, tz);
    const barkMat = applySurface(new THREE.MeshStandardMaterial({ color: '#6c5641', roughness: .93 }), 'bark', { repeat: [1, 1], strength: .8 });
    const { trunk, crown } = ancientTreeGeometry((x, z) => h(tx + x, tz + z) - ty);
    const tree = new THREE.Mesh(trunk, barkMat);
    const canopy = new THREE.Mesh(crown, leafMaterial({ color: '#547e39', wind }));
    for (const mesh of [tree, canopy]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.noBake = true; // 已合批，保留索引和树梢明暗属性。
      g.add(mesh);
    }
    plantUnderstory(g, [0.1, 0.65, 1.33, 1.78, 2.8, 3.05, 4.35, 5.2].map(a => {
      const x = 2.85 * Math.cos(a), z = 2.85 * Math.sin(a);
      return [x, h(tx + x, tz + z) - ty, z];
    }));
    // 观景木平台（环形甲板 + 立柱 + 护栏 + 螺旋梯）
    const deckR0 = 1.95, deckR1 = 4.1, deckY = 4.55;
    const deckTex = plankTexture('canopyDeck', { base: '#a8794a', dark: '#62401f', light: '#c99862', planks: 14 });
    deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.86 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(deckR0, deckR1, 44, 4), deckMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = deckY;
    ring.castShadow = true; ring.receiveShadow = true;
    g.add(ring);
    // 甲板外沿包边
    for (const rr of [deckR0 + 0.05, deckR1 - 0.04]) {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.06, 5, 44), M('#5a3d22', { roughness: 0.85 }));
      trim.rotation.x = Math.PI / 2;
      trim.position.y = deckY + 0.04;
      g.add(trim);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const px = Math.cos(a) * 3.6, pz = Math.sin(a) * 3.6;
      const groundLocal = h(tx + px, tz + pz) - ty;
      const postH = deckY - groundLocal + 0.6;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, postH, 7), barkMat);
      post.position.set(px, deckY - postH / 2 + 0.1, pz);
      post.castShadow = true;
      g.add(post);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 5), barkMat);
      const b0 = new THREE.Vector3(px * 0.72, deckY - 1.5, pz * 0.72);
      const b1 = new THREE.Vector3(px, deckY - 0.1, pz);
      brace.position.copy(b0).lerp(b1, 0.5);
      brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b1.clone().sub(b0).normalize());
      brace.castShadow = true;
      g.add(brace);
    }
    // 护栏（留入口缺口）
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - 2.3), Math.cos(a - 2.3))) < 0.34) continue;
      const px = Math.cos(a) * (deckR1 - 0.12), pz = Math.sin(a) * (deckR1 - 0.12);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.95, 6), M('#6b4a2c', { roughness: 0.85 }));
      post.position.set(px, deckY + 0.48, pz);
      post.castShadow = true;
      g.add(post);
      const a2 = ((i + 1) / 30) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a2 - 2.3), Math.cos(a2 - 2.3))) < 0.34) continue;
      const p2x = Math.cos(a2) * (deckR1 - 0.12), p2z = Math.sin(a2) * (deckR1 - 0.12);
      for (const ry of [0.55, 0.92]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, Math.hypot(p2x - px, p2z - pz), 5), M('#6b4a2c', { roughness: 0.85 }));
        bar.position.set((px + p2x) / 2, deckY + ry, (pz + p2z) / 2);
        bar.rotation.y = -Math.atan2(p2z - pz, p2x - px);
        bar.rotation.z = Math.PI / 2;
        g.add(bar);
      }
    }
    // 螺旋木梯
    const steps = 14, rMid = 1.55;
    for (let i = 0; i < steps; i++) {
      const k = i / (steps - 1);
      const a = 0.4 + k * Math.PI * 1.55;
      const y = 0.5 + k * (deckY - 0.7);
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.42), deckMat);
      st.position.set(Math.cos(a) * rMid, y, Math.sin(a) * rMid);
      st.rotation.y = -a + Math.PI / 2;
      st.castShadow = true;
      g.add(st);
    }
    // 平台小物：望远镜 + 长椅
    {
      const scope = new THREE.Group();
      scope.position.set(-2.6, deckY + 0.06, -1.6);
      scope.rotation.y = -0.7;
      const scPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.0, 7), M('#3b4250', { roughness: 0.5, metalness: 0.4 }));
      scPost.position.y = 0.5;
      scope.add(scPost);
      const scTube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 10), M('#5b8ea8', { roughness: 0.35, metalness: 0.5 }));
      scTube.rotation.x = 1.15;
      scTube.position.set(0, 1.12, 0.14);
      scope.add(scTube);
      g.add(scope);
    }
    {
      const bench = new THREE.Group();
      bench.position.set(2.7, deckY + 0.05, 1.3);
      bench.rotation.y = 2.4;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.42), deckMat);
      seat.position.y = 0.46;
      seat.castShadow = true;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.36, 0.06), deckMat);
      back.position.set(0, 0.76, -0.2);
      back.rotation.x = -0.16;
      bench.add(back);
      for (const sx of [-0.54, 0.54]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.38), M('#5b4128', { roughness: 0.85 }));
        leg.position.set(sx, 0.23, 0);
        bench.add(leg);
      }
      g.add(bench);
    }
    bakeStatic(g, { except: [] });
    root.add(g);

    experiences.emerald_canopy = canopyExperience(g, deckY, deckR1, deckMat, h);
    // 平台灯笼（独立动画：不参与合并）
    const lanternMat = uniqueMat('#ffefc4', { emissive: '#ffb54a', emissiveIntensity: 1.6, roughness: 0.4 });
    const lanterns = [];
    for (let i = 0; i < 7; i++) {
      const a = 2.3 + (i - 3) * 0.34;
      const rr = 4.25;
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), lanternMat.clone());
      lan.scale.y = 1.2;
      lan.position.set(tx + Math.cos(a) * rr, ty + deckY + 2.55, tz + Math.sin(a) * rr);
      root.add(lan);
      lanterns.push({ m: lan, ph: i * 0.7 });
    }
    updatables.push((t) => {
      for (const l of lanterns) {
        l.m.material.emissiveIntensity = 1.35 + 0.45 * Math.sin(t * 1.8 + l.ph);
        l.m.rotation.z = Math.sin(t * 1.1 + l.ph) * 0.1;
      }
    });
  }

  // ==================================================================
  //  4) 火山与火山口瞭望台（北侧主峰）
  // ==================================================================
  {
    const lx = P.lava.x, lz = P.lava.z;
    const ly = h(lx, lz) + 0.74;
    const lavaTex = canvasTex('emeraldLava', 256, 256, (ctx, w, hh) => {
      ctx.fillStyle = '#2a1208'; ctx.fillRect(0, 0, w, hh);
      for (let i = 0; i < 40; i++) {
        const x = (i % 5) * (w / 5) + 20, y = Math.floor(i / 5) * (hh / 8) + 10;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 46);
        g.addColorStop(0, 'rgba(255,180,60,0.95)');
        g.addColorStop(0.4, 'rgba(255,90,20,0.7)');
        g.addColorStop(1, 'rgba(120,20,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 46, y - 46, 92, 92);
      }
      for (let i = 0; i < 90; i++) {
        const x = (i * 37.7) % w, y = (i * 91.3) % hh;
        ctx.fillStyle = 'rgba(20,8,4,0.65)';
        ctx.beginPath();
        ctx.ellipse(x, y, 10 + (i % 4) * 6, 6 + (i % 3) * 4, i, 0, 7);
        ctx.fill();
      }
    });
    lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
    const lavaMat = new THREE.MeshStandardMaterial({
      map: lavaTex, color: '#ffffff', emissive: '#ff5a1c', emissiveIntensity: 1.6,
      emissiveMap: lavaTex, roughness: 0.55,
    });
    const lava = new THREE.Mesh(new THREE.CircleGeometry(3.6, 36), lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(lx, ly + 0.25, lz);
    lava.scale.set(1.15, 0.85, 1);
    lava.userData.noBake = true;
    root.add(lava);
    const lavaLight = new THREE.PointLight('#ff7a2a', 2.2, 15, 2);
    lavaLight.position.set(lx, ly + 1.4, lz);
    root.add(lavaLight);
    // 火山口焦岩一圈
    const basaltMat = rockMaterial('#504943', [10, 3]);
    const charred = rockMaterial('#554b43');
    const rim = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 7.2, 6, 36), basaltMat);
    cone.scale.z = 0.8;
    cone.position.set(lx, lava.position.y - 3.03, lz);
    root.add(cone);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rr = 4.5 + rng.range(-0.25, 0.3);
      const rock = new THREE.Mesh(weatheredRock(771 + i), charred);
      const s = rng.range(0.42, 0.72) * (i % 2 ? 0.85 : 1.1);
      if (Math.sin(a) > 0.72) continue; // 面向观景台方向留出缺口
      rock.position.set(lx + Math.cos(a) * rr, ly + 0.12 + s * 0.2, lz + Math.sin(a) * rr * 0.82);
      rock.scale.set(s * 1.25, s * 0.8, s * 1.1);
      rock.rotation.set(rng() * 3, rng() * 6, rng() * 3);
      rock.castShadow = true; rock.receiveShadow = true;
      rim.add(rock);
    }
    bakeStatic(rim);
    root.add(rim);
    // 烟雾柱
    const smoke = [];
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1, 1),
        new THREE.MeshBasicMaterial({ color: '#d9d4cc', transparent: true, opacity: 0.3, depthWrite: false })
      );
      sp.position.set(lx + (rng() - 0.5) * 1.6, ly + 3.2 + i * 1.6, lz - 0.8 + (rng() - 0.5) * 1.4);
      sp.userData.ph = i / 9;
      sp.userData.x0 = sp.position.x;
      sp.userData.z0 = sp.position.z;
      sp.userData.noBake = true;
      root.add(sp);
      smoke.push(sp);
    }

    // 观景木栈道
    const bx = P.craterCore.x - 1.9, bz = P.craterCore.z + 0.6;
    const by = ly + 0.72;
    const boardTex = plankTexture('craterBoard', { base: '#8f6a44', dark: '#54381f', light: '#b78c5c', planks: 8 });
    boardTex.wrapS = boardTex.wrapT = THREE.RepeatWrapping;
    const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.88 });
    const g = new THREE.Group();
    g.position.set(bx, by, bz);
    g.rotation.y = 0.34;
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 2.4), boardMat);
    board.position.y = 0.28;
    board.castShadow = true; board.receiveShadow = true;
    g.add(board);
    for (const [sx, sz] of [[-2.1, -0.95], [2.1, -0.95], [-2.1, 0.95], [2.1, 0.95], [0, -0.95], [0, 0.95]]) {
      const foot = g.localToWorld(new THREE.Vector3(sx, 0, sz));
      const gy = h(foot.x, foot.z);
      const lift = Math.max(0.2, by - gy + 0.36);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, lift + 0.4, 6), M('#5b4128', { roughness: 0.9 }));
      pile.position.set(sx, 0.28 - (lift + 0.4) / 2 + 0.12, sz);
      g.add(pile);
    }
    const railMat = M('#6d4c2e', { roughness: 0.85 });
    for (let i = -3; i <= 3; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.05, 6), railMat);
      post.position.set(i * 0.72, 0.9, -1.05);
      post.castShadow = true;
      g.add(post);
    }
    const railTop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.5, 6), railMat);
    railTop.rotation.z = Math.PI / 2;
    railTop.position.set(0, 1.4, -1.05);
    g.add(railTop);
    const railMid = railTop.clone(); railMid.position.y = 0.95; railMid.scale.set(0.94, 0.65, 0.65);
    g.add(railMid);
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.05, 6), railMat);
        post.position.set(sx * 2.3, 0.9, -0.8 + k * 0.78);
        g.add(post);
      }
      const sideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), railMat);
      sideRail.rotation.x = Math.PI / 2;
      sideRail.position.set(sx * 2.3, 1.4, -0.05);
      g.add(sideRail);
    }
    // 望远镜
    {
      const scope = new THREE.Group();
      scope.position.set(1.15, 0.42, -0.62);
      scope.rotation.y = -0.18;
      const scPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.1, 8), M('#3b4250', { roughness: 0.45, metalness: 0.45 }));
      scPost.position.y = 0.55;
      scope.add(scPost);
      const scBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1.0, 12), M('#8a6a3a', { roughness: 0.35, metalness: 0.55 }));
      scBody.rotation.x = 1.2;
      scBody.rotation.z = 0.1;
      scBody.position.set(0, 1.2, 0.2);
      scope.add(scBody);
      const scRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 14), M('#d4af5a', { roughness: 0.3, metalness: 0.6 }));
      scRim.position.set(0, 1.52, 0.55);
      scRim.rotation.x = 1.2;
      scope.add(scRim);
      g.add(scope);
    }
    // 解说牌
    {
      const postX = -1.35, postZ = -0.72;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 6), railMat);
      p.position.set(postX, 0.8, postZ);
      g.add(p);
      const tex = canvasTex('craterInfo', 384, 256, (ctx, w, hh) => {
        ctx.fillStyle = '#e9dcb8'; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = '#3a2c1c'; ctx.fillRect(8, 8, w - 16, hh - 16);
        ctx.fillStyle = '#ffe6a8'; ctx.textAlign = 'center';
        ctx.font = 'bold 40px "PingFang SC",sans-serif';
        ctx.fillText('翡翠火山口', w / 2, 66);
        ctx.font = 'bold 24px "PingFang SC",sans-serif'; ctx.fillStyle = '#e0d3ae';
        ctx.fillText('活火山 · 海拔 119 m', w / 2, 112);
        ctx.fillStyle = '#a8d8a0';
        ctx.fillText('地热熔岩仍在缓慢翻涌', w / 2, 152);
        ctx.fillStyle = '#ffb070';
        ctx.fillText('请沿栈道观景，勿越过护栏', w / 2, 195);
      });
      const info = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
      info.position.set(postX, 1.25, postZ + 0.03);
      g.add(info);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 0.05), boardMat);
      back.position.set(postX, 1.25, postZ - 0.01);
      g.add(back);
    }
    bakeStatic(g, { except: [] });
    root.add(g);

    experiences.emerald_crater = craterExperience(g, board.position.y + 0.11, lava);
    updatables.push((t) => {
      lavaMat.emissiveIntensity = 1.45 + 0.35 * Math.sin(t * 1.25) + 0.14 * Math.sin(t * 4.3);
      lavaTex.offset.x = t * 0.012;
      lavaTex.offset.y = Math.sin(t * 0.3) * 0.02;
      lavaLight.intensity = 2.0 + 0.5 * Math.sin(t * 1.25);
      for (const sp of smoke) {
        const k = (sp.userData.ph + t * 0.06) % 1;
        sp.position.y = ly + 3.2 + k * 15;
        sp.position.x = sp.userData.x0 + Math.sin(t * 0.4 + sp.userData.ph * 6) * 1.6 * k + k * 3.5;
        sp.position.z = sp.userData.z0 + Math.cos(t * 0.3 + sp.userData.ph * 5) * 1.2 * k;
        sp.scale.setScalar(0.35 + k * 1.9);
        sp.material.opacity = 0.26 * (1 - k) * Math.min(1, k * 6);
      }
    });
  }

  // ==================================================================
  //  5) 飞索营地（西侧台地 → 火山腰）：双塔 + 钢索 + 靶环 + 棚顶
  // ==================================================================
  const zipline = { start: [P.ziplineStart.x, P.ziplineStart.z], end: [P.ziplineEnd.x, P.ziplineEnd.z] };
  {
    const [sx, sz] = zipline.start;
    const [ex, ez] = zipline.end;
    const sy = h(sx, sz), ey = h(ex, ez);
    const sim = createZiplineWorld();
    const endY = ey + 7;
    const topY = endY + Math.hypot(ex - sx, ez - sz) * sim.DROP / sim.LENGTH;
    const towerScale = (topY - sy) / 15;
    const towerYaw = Math.atan2(sx - ex, sz - ez);
    const forward = new THREE.Vector3(ex - sx, 0, ez - sz).normalize();
    zipline.startPos = new THREE.Vector3(sx, topY, sz).addScaledVector(forward, 1.8);
    zipline.endPos = new THREE.Vector3(ex, endY, ez).addScaledVector(forward, -1.05);

    const woodMat = new THREE.MeshStandardMaterial({ map: barkTexture('zipWood', { base: '#7d5a38', dark: '#4b331d', light: '#a67c50' }), roughness: 0.88 });
    const roofMat = new THREE.MeshStandardMaterial({ map: thatchTexture('zipThatch', { base: '#8f7a48', dark: '#4f3c1e', light: '#c4aa6c' }), roughness: 0.94 });
    const platformTex = plankTexture('zipDeck', { base: '#a67b4c', dark: '#5f3f21', light: '#c99b64', planks: 8 });
    const deckMat = new THREE.MeshStandardMaterial({ map: platformTex, roughness: 0.85 });
    const ironMat = M('#3b4250', { roughness: 0.42, metalness: 0.5 });

    // 出发塔
    const tower = new THREE.Group();
    tower.position.set(sx, sy, sz);
    tower.scale.y = towerScale;
    tower.rotation.y = towerYaw;
    const H = 15;
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, H, 7), woodMat);
      leg.position.set(dx, H / 2, dz);
      leg.rotation.z = -dx * 0.02;
      leg.rotation.x = dz * 0.02;
      leg.castShadow = true;
      tower.add(leg);
    }
    for (let lv = 0; lv < 4; lv++) {
      const y = 1.4 + lv * 3.6;
      const span = 2.9 - lv * 0.05;
      for (const rr of [0.9, 1.0]) {
        const a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, span, 6), woodMat);
        a1.rotation.z = Math.PI / 2;
        a1.position.set(0, y, rr * 1.38);
        tower.add(a1);
        const a2 = a1.clone(); a2.position.z = -rr * 1.38; tower.add(a2);
        const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, span, 6), woodMat);
        b1.rotation.x = Math.PI / 2;
        b1.position.set(rr * 1.38, y, 0);
        tower.add(b1);
        const b2 = b1.clone(); b2.position.x = -rr * 1.38; tower.add(b2);
      }
      if (lv < 3) {
        for (const s2 of [-1.38, 1.38]) {
          const br1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.3, 5), woodMat);
          br1.position.set(0, y + 1.8, s2);
          br1.rotation.z = 0.72;
          tower.add(br1);
          const br2 = br1.clone(); br2.rotation.z = -0.72; tower.add(br2);
        }
        for (const s2 of [-1.38, 1.38]) {
          const br1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.3, 5), woodMat);
          br1.position.set(s2, y + 1.8, 0);
          br1.rotation.x = 0.72;
          tower.add(br1);
          const br2 = br1.clone(); br2.rotation.x = -0.72; tower.add(br2);
        }
      }
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.26, 3.6), deckMat);
    plat.position.y = 14.85;
    plat.castShadow = true; plat.receiveShadow = true;
    tower.add(plat);
    for (const [px, pz] of [[-1.72, -1.72], [1.72, 1.72], [-1.72, 1.72], [1.72, -1.72]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.05, 6), woodMat);
      post.position.set(px, 15.48, pz);
      post.castShadow = true;
      tower.add(post);
    }
    for (const pz of [-1.72, 1.72]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.45, 5), woodMat);
      r.rotation.z = Math.PI / 2; r.position.set(0, 15.98, pz); tower.add(r);
    }
    const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.5, 4, 2), roofMat);
    hutRoof.rotation.y = Math.PI / 4;
    hutRoof.position.y = 16.92;
    hutRoof.castShadow = true;
    tower.add(hutRoof);
    for (const [dx, dz] of [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]]) {
      const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 1.7, 6), woodMat);
      cp.position.set(dx, 15.8, dz);
      tower.add(cp);
    }
    // 爬梯
    for (let i = 0; i < 15; i++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), woodMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, 1.2 + i * 0.92, 1.78);
      tower.add(rung);
    }
    for (const s of [-0.46, 0.46]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 14.4, 6), woodMat);
      rail.position.set(s, 7.6, 1.78);
      tower.add(rail);
    }
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), M('#8a8d84', { roughness: 0.95, flatShading: true }));
      base.position.set(dx, 0.18, dz);
      tower.add(base);
    }
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.2, 5), ironMat);
    flagPole.position.set(1.8, 18.4, 0);
    tower.add(flagPole);
    const zipSign = canvasTex('zipSign', 384, 144, (ctx, w, hh) => {
      ctx.fillStyle = '#3a2a18'; ctx.fillRect(0, 0, w, hh);
      ctx.strokeStyle = '#e8c27a'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, w - 12, hh - 12);
      ctx.fillStyle = '#ffe6a8'; ctx.textAlign = 'center';
      ctx.font = 'bold 44px "PingFang SC",sans-serif';
      ctx.fillText('峡谷飞行 · 出发塔', w / 2, 62);
      ctx.font = 'bold 22px "PingFang SC",sans-serif'; ctx.fillStyle = '#e2c890';
      ctx.fillText('CANYON FLIGHT', w / 2, 106);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), new THREE.MeshStandardMaterial({ map: zipSign, roughness: 0.6, side: THREE.DoubleSide }));
    sign.position.set(0, 13.9, -1.62);
    sign.rotation.y = Math.PI;
    tower.add(sign);
    bakeStatic(tower);
    root.add(tower);
    // 塔顶旗帜（独立动画）
    const flagMat = uniqueMat('#ff8a3c', { emissive: '#c24a10', emissiveIntensity: 0.4, roughness: 0.7, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5, 4, 1), flagMat);
    flag.position.copy(tower.localToWorld(new THREE.Vector3(2.2, 19.25, 0)));
    flag.userData.noBake = true;
    root.add(flag);

    // 终点回收塔
    const endTower = new THREE.Group();
    endTower.position.set(ex, ey, ez);
    endTower.rotation.y = towerYaw;
    const eH = 7;
    for (const [dx, dz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, eH, 6), woodMat);
      leg.position.set(dx, eH / 2, dz);
      leg.castShadow = true;
      endTower.add(leg);
    }
    for (const y of [2.4, 4.6, 6.7]) {
      for (const s2 of [-0.75, 0.75]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 5), woodMat);
        bar.rotation.z = Math.PI / 2; bar.position.set(0, y, s2);
        endTower.add(bar);
      }
      for (const s2 of [-0.75, 0.75]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 5), woodMat);
        bar.rotation.x = Math.PI / 2; bar.position.set(s2, y, 0);
        endTower.add(bar);
      }
    }
    const endPlat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 2.1), deckMat);
    endPlat.position.y = eH - 0.1; endPlat.castShadow = true; endTower.add(endPlat);
    const endRoof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.0, 4, 2), roofMat);
    endRoof.rotation.y = Math.PI / 4; endRoof.position.y = eH + 3.15; endTower.add(endRoof);
    for (const [dx, dz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) {
      const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.75, 5), woodMat);
      cp.position.set(dx, eH + 1.36, dz); endTower.add(cp);
    }
    const hayMat = new THREE.MeshStandardMaterial({ map: thatchTexture('hay', { base: '#c8a950', dark: '#7b642e', light: '#e6cc78' }), roughness: 0.95 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.42, 18), hayMat);
    pad.position.set(0.6, 0.2, 0.9);
    pad.castShadow = true; pad.receiveShadow = true;
    endTower.add(pad);
    bakeStatic(endTower);
    root.add(endTower);

    // 眼点下方的基线负责模拟定位，两条实索架在头顶，避开视线和靶环。
    const points = [];
    for (let i = 0; i <= 24; i++) {
      const k = i / 24;
      const p = new THREE.Vector3().lerpVectors(zipline.startPos, zipline.endPos, k);
      p.y -= Math.sin(k * Math.PI) * 1.2;
      points.push(p);
    }
    const curve = zipline.curve = new THREE.CatmullRomCurve3(points);
    const cableMat = M('#2f3540', { roughness: 0.4, metalness: 0.6 });
    for (const [offset, radius] of [[0.72, 0.055], [1.05, 0.03]]) {
      const line = new THREE.CatmullRomCurve3(points.map(p => p.clone().setY(p.y + ZIP_EYE_Y + offset)));
      root.add(new THREE.Mesh(new THREE.TubeGeometry(line, 56, radius, 6, false), cableMat));
    }
    const ringMat = glowMat('#ffd166', 1.5);
    for (const { s, lane, r } of sim.rings) {
      const u = s / sim.LENGTH;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * ZIP_LANE_SCALE, 0.035, 8, 24), ringMat);
      ziplinePoint(curve, u, lane, ring.position);
      ring.lookAt(ring.position.clone().add(curve.getTangentAt(u)));
      root.add(ring);
    }

    // 塔下集合点：木牌、装备架、木凳
    const campG = new THREE.Group();
    const cy = h(sx, sz);
    campG.position.set(sx, cy, sz);
    for (const s of [-0.72, 0.72]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.5, 6), woodMat);
      post.position.set(s, 0.75, 2.4);
      post.castShadow = true;
      campG.add(post);
    }
    const bTex = canvasTex('zipBoard', 512, 200, (ctx, w, hh) => {
      ctx.fillStyle = '#3d2c1a'; ctx.fillRect(0, 0, w, hh);
      ctx.strokeStyle = '#e2c27a'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, hh - 16);
      ctx.fillStyle = '#ffe6a8'; ctx.textAlign = 'center';
      ctx.font = 'bold 54px "PingFang SC",sans-serif';
      ctx.fillText('峡谷飞行营地', w / 2, 82);
      ctx.font = 'bold 30px "PingFang SC",sans-serif'; ctx.fillStyle = '#e0c890';
      ctx.fillText('峡谷上空滑翔 · 穿环后安全落地', w / 2, 142);
    });
    const bd = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.8, 0.1), woodMat);
    bd.position.set(0, 1.4, 2.4);
    campG.add(bd);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.74), new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.65 }));
    face.position.set(0, 1.4, 2.46);
    campG.add(face);
    // 装备架
    const rack = new THREE.Group();
    rack.position.set(-2.2, 0, 0.6);
    for (const s of [-0.7, 0.7]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 5), woodMat);
      p.position.set(s, 0.75, 0);
      rack.add(p);
    }
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 5), woodMat);
    topBar.rotation.z = Math.PI / 2; topBar.position.y = 1.48;
    rack.add(topBar);
    for (let i = 0; i < 4; i++) {
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.55),
        M(['#ff6b5e', '#ffd166', '#2ec4b6', '#63c7ff'][i], { roughness: 0.5 })
      );
      helmet.position.set(-0.5 + i * 0.34, 1.6, 0);
      rack.add(helmet);
    }
    campG.add(rack);
    bakeStatic(campG);
    root.add(campG);

    updatables.push((t) => {
      flag.rotation.y = Math.sin(t * 2.6) * 0.32;
      flag.scale.x = 1 + Math.sin(t * 3.8) * 0.06;
    });
  }

  // ---------------- 峡谷激流漂流下水口 ----------------
  {
    const g = new THREE.Group();
    const gy = h(P.rafting.x, P.rafting.z);
    g.position.set(P.rafting.x, gy, P.rafting.z);
    const deckMat = new THREE.MeshStandardMaterial({ map: plankTexture('raftingDeck', { base: '#966b3e', dark: '#5a3920', light: '#c0915a', planks: 9 }), roughness: .9 });
    const ropeMat = M('#c39154', { roughness: .84 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, .18, 2.2), deckMat);
    deck.position.set(0, .18, -.4); deck.rotation.y = -.12; deck.castShadow = true; deck.receiveShadow = true; g.add(deck);
    for (const x of [-2, 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 1.8, 7), ropeMat);
      post.position.set(x, .9, -.4); post.castShadow = true; g.add(post);
    }
    const raft = new THREE.Group();
    raft.position.set(riverSamples[0][0] - P.rafting.x, riverY(...riverSamples[0]) - gy + .34, riverSamples[0][1] - P.rafting.z);
    const tubeMat = M('#df6b35', { roughness: .42, metalness: .02 });
    for (const s of [-1, 1]) {
      const tube = new THREE.Mesh(new THREE.CapsuleGeometry(.26, 1.35, 6, 12), tubeMat);
      tube.rotation.z = Math.PI / 2; tube.position.z = s * .58; raft.add(tube);
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.8, .08, 1.35), M('#d7b16c', { roughness: .8 }));
    floor.position.y = -.2; raft.add(floor);
    g.add(raft);
    const label = makeLabelTexture('峡谷激流漂流', { bg: '#165a5a', fg: '#effff0', sub: 'RIVER RAFTING', icon: '🛶', w: 512, h: 160, border: '#9be8d0' });
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.7, .84, .09), ropeMat);
    board.position.set(0, 2.06, .72); g.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.58, .75), new THREE.MeshStandardMaterial({ map: label, roughness: .65, side: THREE.DoubleSide }));
    face.position.set(0, 2.06, .78); g.add(face);
    bakeStatic(g, { except: [raft] });
    root.add(g);
    experiences[rafting.key] = raftingExperience({ raft, path: riverSamples, yAt: riverY, origin: g.position });
  }

  // ---------------- 码头 / 隧道站区域木栈道 ----------------
  {
    const dg = new THREE.Group();
    dg.position.set(20.6, Math.max(h(20.6, 17.2), 0.25), 17.2);
    dg.rotation.y = -0.52;
    const deckTex = plankTexture('emeraldDock', { base: '#a1784c', dark: '#5f3f21', light: '#c99b64', planks: 12 });
    deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.88 });
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.26, 8.5), deckMat);
    dockM.position.y = 0.3; dockM.castShadow = true; dockM.receiveShadow = true;
    dg.add(dockM);
    walkDecks.push({ group: dg, mesh: dockM, material: 'wood' });
    for (let i = 0; i < 5; i++) {
      for (const s of [-1.35, 1.35]) {
        const gy = h(20.6 + s * 1.2, 20.5 - i * 2.1);
        const len = Math.max(0.7, 0.3 - Math.min(0, gy) + 1.2);
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, len + 1.4, 7), M('#5b4128', { roughness: 0.92 }));
        pile.position.set(s, 0.3 - len / 2 - 0.2, 4.0 - i * 2.05);
        pile.castShadow = true;
        dg.add(pile);
      }
    }
    for (const s of [-1.4, 1.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.4, 6), M('#5b4128', { roughness: 0.9 }));
      post.position.set(s, 1.5, 3.7);
      post.castShadow = true;
      dg.add(post);
      const { x, z } = dg.localToWorld(post.position.clone());
      dockPosts.push({ t: 'c', x, z, r: 0.12 });
    }
    const sTex = canvasTex('emeraldDockSign', 512, 160, (ctx, w, hh) => {
      ctx.fillStyle = '#2f5d3a'; ctx.fillRect(0, 0, w, hh);
      ctx.strokeStyle = '#e8d9a8'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, hh - 16);
      ctx.fillStyle = '#fff3d0'; ctx.textAlign = 'center';
      ctx.font = 'bold 56px "PingFang SC",sans-serif';
      ctx.fillText('翡翠原屿 · 登岛栈桥', w / 2, 96);
      ctx.font = 'bold 24px "PingFang SC",sans-serif'; ctx.fillStyle = '#cfe8b0';
      ctx.fillText('EMERALD WILDS', w / 2, 136);
    });
    const sg = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.86, 0.1), deckMat);
    sg.position.set(0, 2.85, 4.2);
    dg.add(sg);
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(2.72, 0.8), new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.65, side: THREE.DoubleSide }));
    sf.position.set(0, 2.85, 4.26);
    dg.add(sf);
    bakeStatic(dg, { except: [dockM] });
    root.add(dg);
    // 栈桥灯（独立发光体）
    const lampMat = uniqueMat('#ffd27a', { emissive: '#ffb44a', emissiveIntensity: 1.5, roughness: 0.4 });
    for (const s of [-1.4, 1.4]) {
      const wx = 20.6 + s * Math.cos(-0.52) * 1.15 + 3.7 * Math.sin(-0.52) * -1;
      const wz = 17.2 + s * Math.sin(-0.52) * 1.15 + 3.7 * Math.cos(-0.52);
      const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.36, 8), lampMat);
      lan.position.set(wx, Math.max(h(20.6, 17.2), 0.25) + 3.02, wz);
      root.add(lan);
    }
  }

  const fieldColliders = buildFieldSites({ root, birds, geyser, h, walkDecks, updatables, experiences });
  const projects = [
    {
      key: 'emerald_spring', name: '林间冷泉', icon: '💧', type: 'experience', reward: 20,
      desc: '俯身触碰冷泉，看涟漪荡开',
      x: 13.4, z: 9.4, radius: 3.4, bg: '#2f8f8a', fg: '#f2fffd', ring: '#8ff2ea',
    },
    {
      key: 'emerald_canopy', name: '树冠观景台', icon: '🌳', type: 'experience', reward: 25,
      desc: '登上巨树平台俯瞰雨林与海岸',
      x: 13.6, z: 0.8, radius: 2.4, bg: '#2f7d42', fg: '#f6ffef', ring: '#a6e8a0',
    },
    {
      key: 'emerald_crater', name: '峡谷玄武岩台地', icon: '🪨', type: 'experience', reward: 25,
      desc: '从峡壁栈道观察地热烟雾与河谷全景',
      x: 4.5, z: -21.4, radius: 2.4, bg: '#c2542c', fg: '#fff3e0', ring: '#ffb08a',
    },
    {
      key: 'zipline', name: '峡谷上空飞行', icon: '🪂', type: 'sport', cost: 55,
      desc: '沿峡谷滑翔穿越 11 个靶环：A/D 横移，W/S 调整高度，末段 S 刹停',
      x: -18, z: 18, radius: 3.0, bg: '#e58f2a', fg: '#3a2208', ring: '#ffd166',
    },
    {
      key: 'emerald_rafting', name: '峡谷激流漂流', icon: '🛶', type: 'experience', reward: 30,
      desc: '坐筏冲过峡谷河流的急弯、落差与白沫浪头',
      x: P.rafting.x, z: P.rafting.z, radius: 3.2, bg: '#167a78', fg: '#effff0', ring: '#9be8d0',
    },
    { ...birds, signAt: birdSign, bg: '#135e51', fg: '#fff6d3', ring: '#f8ce66' },
    { ...geyser, signAt: ventSign, bg: '#176a7a', fg: '#fff9da', ring: '#91f2db' },
  ];

  return {
    id: 'emerald',
    root,
    updatables,
    spawn: { x: P.spawn.x, z: P.spawn.z, yaw: P.spawn.yaw, pitch: 0.02 },
    station: { x: P.station.x, z: P.station.z, yaw: P.station.yaw },
    projects, experiences, walkDecks,
    obstacles: [
      [10.5, 9.5, 3.4], [15.4, 9.9, 2.9], [16.5, -2.0, 3.2], [4.5, -24.0, 3.2], [-18, 18, 2.2],
    ],
    colliders: [
      // 雨林驿站主体
      { t: 'r', x: 10.5, z: 9.5, hx: 3.25, hz: 2.65, rot: 0.35 },
      // 冷泉池
      { t: 'c', x: 15.1, z: 9.9, r: 1.95 },
      // 飞瀑岩壁
      { t: 'c', x: 16.2, z: 7.1, r: 2.75 },
      // 古树树干 + 观景平台
      { t: 'c', x: 16.5, z: -2.0, r: 3.05 },
      // 峡壁观景栈道与玄武岩热雾台地
      { t: 'r', x: P.craterCore.x - 1.9, z: P.craterCore.z + 0.6, hx: 2.45, hz: 1.25, rot: 0.34 },
      { t: 'c', x: P.lava.x, z: P.lava.z, r: 3.6 },
      // 峡谷飞行出发塔 / 终点回收塔与漂流下水平台
      { t: 'c', x: -18, z: 18, r: 2.1 },
      { t: 'c', x: 4, z: -22, r: 1.7 },
      { t: 'c', x: P.rafting.x, z: P.rafting.z, r: 2.4 },
      ...dockPosts,
      ...fieldColliders,
      ...signPosts,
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
