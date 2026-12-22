import { highSky } from './highSky.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSkygliderWorld } from './extreme.js';
import { glidePoint, GLIDE_SCALE } from './sport.js';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain,
  createThemeWater,
  createThemeSky,
  makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';
import {
  M,
  uniqueMat,
  roofTileTexture,
  plasterTexture,
  stoneBrickTexture,
  plankTexture,
  bakeStatic,
  hipRoofGeometry,
} from '../../shared/island-kit/kit.js';
import {
  scatterSpots,
  createConifers,
  createBroadleafForest,
  createGrassTufts,
  createFlowerField,
  createRockScatter,
  bigRock,
} from '../../shared/island-kit/nature.js';
import { CASTLE, SPAWN, TREE } from './terrain.js';
import { buildTrails, buildBridges, routes, nearTrail } from './paths.js';
import { buildLake, decorateCastle, decorateSky } from './sky.js';
import { buildMagic } from './magic.js';
import { buildJourneys, cartTrack } from './journeys.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { createMinerals, crystalGeom } from './minerals.js';
import { crystalChords, makeBalloon } from './experiences.js';
import { META } from './meta.js';
import { buildInstruments } from './instruments.js';

/* ================================================================== */
/*  星梦浮岛 DREAMWEAVER ISLES —— 奇幻想象主题                           */
/*  晶语森林 / 浮空王城 / 幻月湖 / 御风台                                */
/* ================================================================== */

const h = (x, z) => islandHeightAt('dream', x, z);

/* 漂浮小岛与王城使用同一套下锥岩层。 */
function makeFloatingIsle(rng, minerals, { radius, depth, crystals, crystalColors, tree = false }) {
  const g = new THREE.Group();
  const rock = minerals.bedrock(radius, depth, rng.int(1, 100000));
  rock.position.y = 0.15;
  g.add(rock);
  // 岩层上方的草甸
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.97, radius * 0.99, 0.34, 24),
    M('#77a575', { roughness: 0.92 }),
  );
  top.position.y = 0.2;
  top.receiveShadow = true;
  top.castShadow = true;
  g.add(top);
  // 表面晶簇
  for (let i = 0; i < crystals; i++) {
    const a = rng() * Math.PI * 2,
      rr = rng() * radius * 0.55;
    const ch = radius * rng.range(0.45, 0.95);
    const c = new THREE.Mesh(
      crystalGeom(radius * 0.14, ch),
      minerals.quartz(crystalColors[i % crystalColors.length]),
    );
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
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.72 - i * 0.14, 1),
        M(['#4d8c5e', '#5ea06c', '#3f7c52'][i], { roughness: 0.85, flatShading: true }),
      );
      crown.position.set(radius * 0.3 + (rng() - 0.5) * 0.4, 1.9 + i * 0.45, -radius * 0.2 + (rng() - 0.5) * 0.4);
      g.add(crown);
    }
  }
  // 浮礁整座运动。把小树与草甸合成一层顶点色，把晶簇色调写入共享的石英贴图。
  const batches = [[], []];
  for (const child of g.children.slice()) {
    if (child === rock) continue;
    child.updateMatrix();
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    geo.applyMatrix4(child.matrix);
    const count = geo.attributes.position.count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++)
      colors.setXYZ(i, child.material.color.r, child.material.color.g, child.material.color.b);
    geo.setAttribute('color', colors);
    batches[child.material.map ? 1 : 0].push(geo);
    g.remove(child);
  }
  for (const [i, geos] of batches.entries()) {
    const mat = i ? minerals.quartz('#ffffff') : M('#ffffff', { roughness: 0.87, vertexColors: true });
    mat.vertexColors = true;
    const layer = new THREE.Mesh(mergeGeometries(geos), mat);
    layer.castShadow = layer.receiveShadow = true;
    g.add(layer);
  }
  return g;
}

export function buildDream() {
  const root = new THREE.Group();
  root.name = 'island-dream';
  const updatables = [];
  const rng = createRng(5503);
  const minerals = createMinerals();
  const experiences = {};
  const walkDecks = [];

  // ---------------- 地形 / 海 / 天 ----------------
  root.add(createThemeTerrain('dream', { size: 218, seg: 348, texSize: 896 }));
  const water = createThemeWater('dream', {
    deep: '#2b2468',
    shallow: '#5b58b8',
    lagoon: '#a99cf0',
    foam: '#f4eaff',
    size: 700,
    sunColor: '#ffe0f4',
    skyTop: '#100e46',
    skyMid: '#493592',
    horizon: '#e5aaf4',
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#100e46',
    mid: '#493592',
    horizon: '#e5aaf4',
    sun: '#ffe0f4',
    sunDir: [-0.3, 0.42, 0.55],
    clouds: 0.5,
    cloudColor: '#ffe8fa',
    stars: 1.3,
    bands: 0.28,
    aurora: 0.25,
    auroraColor: '#95dcff',
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  const projects = META.zones.flatMap((zone) =>
    zone.projects.map((project) => ({
      bg: project.type === 'sport' ? '#9e408e' : '#3f3175',
      fg: '#fffbeb',
      ring: '#ffcd8f',
      ...project,
    })),
  );
  const find = (key) => projects.find((p) => p.key === key);
  const P = {
    spawn: SPAWN,
    castle: CASTLE,
    crystal: TREE,
    glide: { x: 0, z: -58 },
    balloon: find('dream_balloon'),
  };
  const colliders = [];
  const ctx = {
    root,
    updatables,
    walkDecks,
    colliders,
    experiences,
    projects,
    find,
    minerals,
    rng,
    makeFloatingIsle,
  };
  decorateSky(ctx);
  highSky(ctx);
  const instruments = buildInstruments(root, [find('dream_orrery'), find('dream_harp')], h, updatables);
  Object.assign(experiences, instruments.experiences);
  colliders.push(...instruments.colliders);
  buildTrails(ctx);
  const bridges = buildBridges(ctx);
  const avoidSpots = [
    ...instruments.avoid,
    ...projects.map((p) => ({ x: p.x, z: p.z, r: 5 })),
    { ...P.crystal, r: 10 },
    { x: 0, z: 67, r: 6 }, // 南岸码头入口
    { ...P.spawn, r: 5 },
    { ...P.glide, r: 6 },
    { x: -8, z: 43, r: 5 },
    { x: 8, z: 43, r: 5 },
    { x: -39, z: -41, r: 5 },
    { x: 31, z: 43, r: 6 },
    { x: 32, z: -48, r: 6 },
  ];
  // 弯道外侧也要给树冠和车内视线留出空间。
  const railPoints = cartTrack.getSpacedPoints(Math.ceil(cartTrack.getLength()));
  const avoidForest = (x, z) =>
    nearTrail(x, z, 2.5) ||
    Math.hypot(x, z) < 28 ||
    (z > 23 && z < 40 && Math.abs(x) < 14) ||
    railPoints.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 5 ** 2) ||
    (x > 52 && z < 24 && z > 2);
  // ---------------- 植被（紫调奇幻森林） ----------------
  // 紫叶阔叶树
  const treeSpots = scatterSpots('dream', rng, {
    count: 310,
    spread: 96,
    minH: 1.1,
    maxH: 12.2,
    minR: 6,
    maxR: 0.95,
    avoid: avoidSpots,
    minGap: 2.0,
    reject: (x, z) => avoidForest(x, z),
  });
  root.add(
    createBroadleafForest('dream', rng, treeSpots, {
      palette: ['#6a5a9e', '#7d63b8', '#5a4a90', '#9270c8', '#4f6f8e', '#8268c0'],
      trunkColor: '#4a3a6a',
      scale: 1.1,
      heightScale: 1.18,
      radius: 1.9,
      height: 4.1,
      variants: 3,
    }),
  );
  // 远景针叶（蓝紫冷杉）
  const pineSpots = scatterSpots('dream', rng, {
    count: 152,
    spread: 86,
    minH: 5.5,
    maxH: 19,
    minR: 10,
    maxR: 0.95,
    avoid: avoidSpots,
    minGap: 2.0,
    reject: (x, z) => avoidForest(x, z),
  });
  root.add(
    createConifers('dream', rng, pineSpots, {
      palette: ['#3d4f8f', '#4a5f9e', '#34447e', '#566ab0'],
      trunkColor: '#3f3458',
      scale: 0.95,
    }),
  );
  for (const p of [...treeSpots, ...pineSpots]) colliders.push({ t: 'c', x: p.x, z: p.z, r: 0.22 });
  // 荧光草丛（青蓝/粉紫点缀）
  const grassSpots = scatterSpots('dream', rng, {
    count: 2300,
    spread: 90,
    minH: 1.4,
    maxH: 15,
    minR: 4,
    maxR: 0.95,
    avoid: avoidSpots,
    minGap: 0,
    reject: (x, z) => Math.hypot(x, z) < 25.9 || nearTrail(x, z, 1.35),
  });
  const grassIM = createGrassTufts('dream', rng, grassSpots, {
    palette: ['#5a6fb0', '#6f7fc8', '#4a5f9e', '#8a6fc0', '#5a8fb8'],
    height: 0.52,
    width: 0.07,
    scale: 1.05,
  });
  if (grassIM) {
    root.add(grassIM);
    updatables.push((t) => {
      if (grassIM.userData.windU) grassIM.userData.windU.value = t;
    });
  }
  // 发光花（粉/青）
  const flowerSpots = scatterSpots('dream', rng, {
    count: 620,
    spread: 89,
    minH: 1.3,
    maxH: 10,
    minR: 5,
    maxR: 0.94,
    avoid: avoidSpots,
    minGap: 0.36,
    reject: (x, z) => Math.hypot(x, z) < 25.9 || nearTrail(x, z, 1.4),
  });
  root.add(
    createFlowerField('dream', rng, flowerSpots, {
      palette: ['#ff8ad8', '#b78cff', '#7fe4ff', '#ffe08a', '#ffffff', '#ff9ad6'],
      height: 0.42,
      flowerSize: 0.132,
    }),
  );
  // 岩石（紫灰）
  const rockSpots = scatterSpots('dream', rng, {
    count: 165,
    spread: 92,
    minH: 1.25,
    maxH: 22,
    minR: 6,
    maxR: 0.95,
    avoid: avoidSpots,
    minGap: 1.7,
    reject: (x, z) => Math.hypot(x, z) < 26 || nearTrail(x, z, 2.0),
  });
  root.add(createRockScatter(rng, rockSpots, { color: '#7d6fa8', color2: '#62568c', size: 0.95 }));

  // ==================================================================
  //  1) 晶语森林（东北丘陵：巨型水晶树 + 环绕晶簇 + 浮空小晶岛）
  // ==================================================================
  {
    const tx = P.crystal.x,
      tz = P.crystal.z;
    const ty = h(tx, tz);
    const g = new THREE.Group();
    g.position.set(tx, ty, tz);
    // 根部岩台（按地形落地）
    const matrix = applySurface(uniqueMat('#9185af', { roughness: 0.94 }), 'rock', {
      repeat: [5, 3],
      strength: 0.8,
    });
    const rootRock = new THREE.Mesh(new THREE.DodecahedronGeometry(3.3, 1), matrix);
    rootRock.scale.set(1.15, 0.45, 1.15);
    rootRock.position.y = -0.4;
    rootRock.receiveShadow = true;
    g.add(rootRock);
    // 石英主晶与共生晶簇
    const trunk = new THREE.Mesh(crystalGeom(1.15, 7.2), minerals.quartz('#b8a8ff'));
    trunk.position.y = -0.2;
    trunk.castShadow = true;
    g.add(trunk);
    // 六条主枝沿树干向外斜出
    const cols = ['#b78cff', '#ff8ad8', '#7fe4ff', '#ffe08a', '#c8f5ff'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const bm = minerals.quartz(cols[i % cols.length]);
      const len = 3.4 + (i % 3) * 1.1;
      const br = new THREE.Mesh(crystalGeom(0.5 + (i % 2) * 0.14, len), bm);
      br.position.set(Math.cos(a) * 0.7, 4.2 + (i % 2) * 0.6, Math.sin(a) * 0.7);
      br.rotation.z = -Math.cos(a) * 0.72;
      br.rotation.x = Math.sin(a) * 0.72;
      br.castShadow = true;
      g.add(br);
      // 枝头小晶簇（3 颗）
      for (let k = 0; k < 3; k++) {
        const sub = new THREE.Mesh(crystalGeom(0.18 + rng() * 0.12, 0.8 + rng() * 0.7), bm);
        const aa = a + (k - 1) * 0.55;
        sub.position
          .set(Math.cos(aa) * 0.26, len * (0.55 + k * 0.09), Math.sin(aa) * 0.26)
          .applyQuaternion(br.quaternion)
          .add(br.position);
        sub.rotation.z = -Math.cos(aa) * 0.5;
        sub.rotation.x = Math.sin(aa) * 0.5;
        g.add(sub);
      }
    }
    // 树心悬浮晶体 + 环
    const coreMat = uniqueMat('#ffe9ff', {
      emissive: '#ff9ae8',
      emissiveIntensity: 0.42,
      roughness: 0.16,
      flatShading: true,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0), coreMat);
    core.position.y = 8.3;
    core.userData.noBake = true;
    g.add(core);
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.3 + i * 0.7, 0.07, 6, 44),
        new THREE.MeshBasicMaterial({ color: i ? '#8fe4ff' : '#ff8ad8', transparent: true, opacity: 0.8 }),
      );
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
      const cx = tx + Math.cos(a) * rr,
        cz = tz + Math.sin(a) * rr;
      if (Math.abs(a - 1.08) < 0.54 || nearTrail(cx, cz, 1.7)) continue;
      colliders.push({ t: 'c', x: cx, z: cz, r: 0.5 });
      const cy = h(cx, cz) - ty;
      const col = cols[i % cols.length];
      const m = new THREE.Mesh(crystalGeom(0.3 + rng() * 0.28, 1.2 + rng() * 1.7), minerals.quartz(col));
      m.position.set(Math.cos(a) * rr, cy - 0.15, Math.sin(a) * rr);
      m.rotation.z = (rng() - 0.5) * 0.5;
      m.rotation.x = (rng() - 0.5) * 0.5;
      m.castShadow = true;
      g.add(m);
      for (const sign of [-1, 1]) {
        const sibling = new THREE.Mesh(crystalGeom(0.17 + (i % 3) * 0.05, 0.86 + (i % 4) * 0.16), m.material);
        sibling.position.copy(m.position);
        sibling.position.x += sign * 0.22;
        sibling.rotation.set(m.rotation.x + sign * 0.22, a, -sign * 0.48);
        g.add(sibling);
      }
    }
    // 晶簇基座小石
    for (let i = 0; i < 10; i++) {
      const a = rng() * Math.PI * 2,
        rr = 2.2 + rng() * 3.4;
      const cx = Math.cos(a) * rr,
        cz = Math.sin(a) * rr;
      const rock = bigRock(rng, 0.35 + rng() * 0.25, '#7d72a8');
      rock.position.set(cx, h(tx + cx, tz + cz) - ty, cz);
      g.add(rock);
    }
    // 树根处的林间木平台（微景观）
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.2, 9), M('#6f5a8e', { roughness: 0.9 }));
    plat.position.set(0, 0.1, 2.9);
    g.add(plat);
    bakeStatic(g, { except: [core, ...rings] });
    experiences.dream_crystal = crystalChords(g, core, rings);
    root.add(g);
    // 林间小水晶簇（散布在周边）
    const clusterSpots = scatterSpots('dream', rng, {
      count: 81,
      spread: 85,
      minH: 3.6,
      maxH: 17,
      minR: 3,
      maxR: 0.9,
      avoid: avoidSpots,
      minGap: 1.8,
      reject: (x, z) => Math.hypot(x, z) < 26 || nearTrail(x, z, 2.0),
    });
    const outcrops = new THREE.Group();
    clusterSpots.forEach((p, i) => {
      const col = cols[i % cols.length];
      const cm = new THREE.Mesh(crystalGeom(0.22 + (i % 3) * 0.1, 0.9 + (i % 4) * 0.35), minerals.quartz(col));
      cm.position.set(p.x, h(p.x, p.z) - 0.1, p.z);
      cm.rotation.set(rng.range(-0.3, 0.3), rng() * 6, rng.range(-0.3, 0.3));
      outcrops.add(cm);
    });
    bakeStatic(outcrops);
    root.add(outcrops);

    // 浮空小晶岛（绕水晶树缓缓旋转，带晶簇）
    const floaters = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.7;
      const rr = 8.5 + (i % 2) * 2.5;
      const isle = makeFloatingIsle(rng, minerals, {
        radius: 1.4 + (i % 2) * 0.5,
        depth: 1.7,
        crystals: 3,
        crystalColors: cols,
        tree: i % 2 === 0,
      });
      const fx = tx + Math.cos(a) * rr,
        fz = tz + Math.sin(a) * rr;
      const fy = ty + 8.7 + (i % 3) * 1.17;
      isle.position.set(fx, fy, fz);
      isle.rotation.y = a;
      isle.userData = { a, rr, fy, ph: i * 1.4, sp: 0.05 + i * 0.012, cx: tx, cz: tz };
      root.add(isle);
      floaters.push(isle);
    }
    updatables.push((t) => {
      core.rotation.y = t * 0.55;
      core.position.y = 8.3 + Math.sin(t * 1.1) * 0.28;
      coreMat.emissiveIntensity = 0.42 + 0.14 * Math.sin(t * 2.1);
      rings[0].rotation.z = t * 0.35;
      rings[1].rotation.z = -t * 0.28;
      for (const f of floaters) {
        const u = f.userData;
        const aa = u.a + t * u.sp;
        f.position.set(
          u.cx + Math.cos(aa) * u.rr,
          u.fy + Math.sin(t * 0.5 + u.ph) * 0.6,
          u.cz + Math.sin(aa) * u.rr,
        );
        f.rotation.y = aa + 0.4;
      }
    });
    // 林间光尘（上升的小光点）
    const moteCount = 26;
    const motePos = new Float32Array(moteCount * 3);
    const moteGeo = new THREE.BufferGeometry();
    for (let i = 0; i < moteCount; i++) {
      const a = rng() * Math.PI * 2,
        rr = 2 + rng() * 6.5;
      motePos[i * 3] = tx + Math.cos(a) * rr;
      motePos[i * 3 + 1] = ty + 1 + rng() * 9;
      motePos[i * 3 + 2] = tz + Math.sin(a) * rr;
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#d9b8ff',
      size: 0.28,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    root.add(motes);
    const moteBase = motePos.slice();
    updatables.push((t) => {
      const arr = moteGeo.attributes.position.array;
      for (let i = 0; i < moteCount; i++) {
        arr[i * 3 + 1] =
          moteBase[i * 3 + 1] + Math.sin(t * 0.6 + i * 1.7) * 0.9 + ((t * 0.35 + i * 0.37) % 3) * 0.4;
      }
      moteGeo.attributes.position.needsUpdate = true;
    });
  }

  // ==================================================================
  //  2) 浮空王城（湖心：悬浮岩盘 + 城堡 + 光环 + 热气球）
  // ==================================================================
  const castle = P.castle;
  {
    const x = castle.x,
      z = castle.z;
    const y = CASTLE.y;
    const g = new THREE.Group();
    g.name = 'dream-keep';
    g.scale.setScalar(1.5);
    g.position.set(x, y - 2.1 * 1.5, z);
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneBrickTexture('castleStone', {
        base: [216, 206, 234],
        mortar: '#8a7aa8',
        moss: 0.2,
        rows: 5,
        cols: 4,
      }),
      roughness: 0.82,
      color: '#f0eaff',
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: plasterTexture('castleWall', { base: '#e9defa', stain: '#b8a6d8' }),
      roughness: 0.78,
    });
    const roofMats = [
      new THREE.MeshStandardMaterial({
        map: roofTileTexture('castleRoof1', { base: '#5a4aa0', light: '#8878d8', dark: '#30286a' }),
        roughness: 0.55,
        color: '#e8e0ff',
        metalness: 0.15,
      }),
      new THREE.MeshStandardMaterial({
        map: roofTileTexture('castleRoof2', { base: '#8a4fa8', light: '#c47fd8', dark: '#4a2868' }),
        roughness: 0.5,
        color: '#f0e4ff',
        metalness: 0.15,
      }),
    ];
    const goldM = M('#ffd166', { roughness: 0.3, metalness: 0.6, emissive: '#9a6e14', emissiveIntensity: 0.3 });
    const winMat = uniqueMat('#ffd98a', { emissive: '#ffb44a', emissiveIntensity: 1.15, roughness: 0.4 });
    // 广场底面在 0.6，整块岩盘上缘嵌入砌体，底部偏心收尖。
    const underside = minerals.bedrock(7.35, 5.1, 238);
    underside.position.y = 0.71;
    g.add(underside);
    const deckGeo = new THREE.CylinderGeometry(7.2, 6.4, 1.5, 48);
    const { uv, normal } = deckGeo.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(normal.getY(i)) < 0.9) uv.setX(i, uv.getX(i) * 12);
      else uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 5);
    }
    const deckMap = stoneMat.map.clone();
    deckMap.wrapS = deckMap.wrapT = THREE.RepeatWrapping;
    deckMap.needsUpdate = true;
    const deck = new THREE.Mesh(deckGeo, uniqueMat('#e8e0ee', { map: deckMap, roughness: 0.86 }));
    deck.position.y = 1.35;
    deck.rotation.y = Math.PI / 9;
    deck.receiveShadow = true;
    deck.castShadow = true;
    g.add(deck);
    const coping = applySurface(uniqueMat('#e5deef', { roughness: 0.77 }), 'stone', {
      repeat: [9, 1],
      strength: 0.8,
    });
    for (const [r, elevation] of [
      [6.65, 0.85],
      [7.26, 1.98],
    ]) {
      const course = new THREE.Mesh(new THREE.CylinderGeometry(r, r - 0.05, 0.2, 48), coping);
      course.position.y = elevation;
      course.rotation.y = deck.rotation.y;
      g.add(course);
    }
    // 主楼（三层阶梯城堡）
    const keep = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.2, 4.0), wallMat);
    keep.position.y = 4.1;
    keep.castShadow = true;
    g.add(keep);
    const keep2 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.9, 3.0), wallMat);
    keep2.position.y = 7.4;
    keep2.castShadow = true;
    g.add(keep2);
    // 主楼墙垛
    for (let i = 0; i < 5; i++) {
      const mm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.3), stoneMat);
      mm.position.set(-1.8 + i * 0.9, 6.42, 2.0);
      g.add(mm);
    }
    // 主楼屋顶 + 旗杆
    const keepRoof = new THREE.Mesh(
      hipRoofGeometry(4.9, 4.4, 2.7, { ridgeRatio: 0.2, curve: 1.45, upturn: 0.18 }),
      roofMats[0],
    );
    keepRoof.position.y = 8.82;
    keepRoof.castShadow = true;
    g.add(keepRoof);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 5), goldM);
    pole.position.y = 12.3;
    g.add(pole);
    // 四角塔楼（圆柱 + 尖锥顶 + 长窗 + 金旗）
    for (const [dx, dz, th, tr] of [
      [-2.7, -2.6, 8.6, 1.05],
      [2.7, -2.6, 9.6, 1.12],
      [-2.7, 2.5, 8.2, 1.0],
      [2.7, 2.5, 9.0, 1.05],
    ]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(tr * 0.9, tr * 1.04, th, 12), wallMat);
      tower.position.set(dx, 1.6 + th / 2, dz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);
      // 塔身箍环
      const belt = new THREE.Mesh(new THREE.TorusGeometry(tr * 0.98, 0.09, 6, 12), stoneMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.set(dx, 1.6 + th - 0.15, dz);
      g.add(belt);
      const trRoof = new THREE.Mesh(new THREE.ConeGeometry(tr * 1.32, 3.1, 12), roofMats[dx * dz > 0 ? 1 : 0]);
      trRoof.position.set(dx, 1.6 + th + 1.55, dz);
      trRoof.castShadow = true;
      g.add(trRoof);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), goldM);
      finial.position.set(dx, 1.6 + th + 3.2, dz);
      g.add(finial);
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), goldM);
      fp.position.set(dx, 1.6 + th + 3.85, dz);
      g.add(fp);
    }
    decorateCastle(ctx, g, wallMat, roofMats, winMat);
    // 主楼正面窗
    for (const [dx, dy2] of [
      [-1.48, 4.6],
      [1.48, 4.6],
      [-0.68, 8.0],
      [0.68, 8.0],
    ]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.07, 0.04), stoneMat);
      frame.position.set(dx, dy2, dy2 > 6.2 ? 1.51 : 2.01);
      g.add(frame);
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.86), winMat);
      w2.position.set(dx, dy2, dy2 > 6.2 ? 1.54 : 2.04);
      g.add(w2);
    }
    // 塔楼间连桥（悬浮小拱桥）
    for (const [x0, z0, x1, z1, yy] of [
      [-2.7, -2.6, 0, -2.2, 7.6],
      [2.7, -2.6, 0, -2.2, 8.0],
    ]) {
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
    const halo = new THREE.Mesh(new THREE.TorusGeometry(12.3, 0.07, 8, 56), haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(x, y + 6.0, z);
    root.add(halo);
    const halo2 = new THREE.Mesh(
      new THREE.TorusGeometry(13.2, 0.054, 6, 56),
      uniqueMat('#8fe4ff', { emissive: '#6fd4ff', emissiveIntensity: 1.2, roughness: 0.3 }),
    );
    halo2.rotation.x = Math.PI / 2 + 0.14;
    halo2.position.set(x, y + 6.0, z);
    root.add(halo2);
    // 王城底部垂落的浮石（绕城缓慢漂浮的小石块）
    const floatRocks = [];
    const rubble = applySurface(uniqueMat('#9186b0', { roughness: 0.9, flatShading: true }), 'rock', {
      repeat: [1, 1],
      strength: 0.8,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + rng() * 0.4;
      const rr = 11.2 + rng() * 1.4;
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + rng() * 0.4, 0), rubble);
      rk.position.set(x + Math.cos(a) * rr, y - 8 - rng() * 2, z + Math.sin(a) * rr);
      rk.userData = { a, rr, y0: rk.position.y, ph: rng() * 6 };
      root.add(rk);
      floatRocks.push(rk);
    }
    // 云顶热气球（西岸）
    // 吊篮停在圆牌西侧，起飞后再转入王城外圈。
    const launch = new THREE.Vector3(P.balloon.x - 2.6, h(P.balloon.x, P.balloon.z) + 7.6, P.balloon.z);
    experiences.dream_balloon = makeBalloon(root, updatables, launch, new THREE.Vector3(x, y + 7, z));
    // 王城广场灯柱与铺面齐平
    const lampMat = uniqueMat('#ffe6b0', { emissive: '#ffb44a', emissiveIntensity: 1.7, roughness: 0.4 });
    const lamps = [];
    for (const [lx, lz] of [
      [-5.2, 3.85],
      [5.2, 3.85],
      [-2.2, 6.05],
      [2.2, 6.05],
    ]) {
      const px = x + lx * 1.5,
        pz = z + lz * 1.5,
        py = y;
      colliders.push({ t: 'c', x: px, z: pz, r: 0.11 });
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.09, 2.8, 8),
        M('#3d2f66', { roughness: 0.5, metalness: 0.4 }),
      );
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
      halo.position.y = y + 6.0 + Math.sin(t * 0.9) * 0.18;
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
  //  3) 幻月湖、城门、蘑菇谷和环岛体验
  buildLake(ctx, bridges, sky.mesh);
  buildMagic(ctx);
  buildJourneys(ctx);

  //  4) 御风台（北侧高台，翼装起飞平台 + 风向标 + 浮空环）
  // ==================================================================
  const glide = { x: P.glide.x, z: P.glide.z };
  {
    const x = glide.x,
      z = glide.z;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    // 多边星台（两阶石台）
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stoneBrickTexture('glideStone', {
        base: [214, 204, 236],
        mortar: '#8a7aa8',
        moss: 0.2,
        rows: 4,
        cols: 3,
      }),
      roughness: 0.85,
      color: '#f2edff',
    });
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.9, 0.7, 8), stoneMat);
    plat.position.y = 0.35;
    plat.rotation.y = Math.PI / 8;
    plat.receiveShadow = true;
    plat.castShadow = true;
    g.add(plat);
    const plat2 = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.8, 0.55, 8), stoneMat);
    plat2.position.y = 0.95;
    plat2.rotation.y = Math.PI / 8;
    g.add(plat2);
    // 台阶（朝南入口）
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.55), stoneMat);
      st.position.set(0, 0.12 + i * 0.16, 3.6 - i * 0.36);
      st.castShadow = true;
      st.receiveShadow = true;
      g.add(st);
    }
    // 四根翼柱 + 飞翼徽记（抽象翼展造型）
    const goldM = M('#ffd166', { roughness: 0.3, metalness: 0.6, emissive: '#9a6e14', emissiveIntensity: 0.3 });
    for (const [dx, dz] of [
      [-2.0, -2.0],
      [2.0, -2.0],
      [-2.0, 2.0],
      [2.0, 2.0],
    ]) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.15, 3.6, 8),
        M('#c8bce8', { roughness: 0.55, metalness: 0.2 }),
      );
      col.position.set(dx, 2.6, dz);
      col.castShadow = true;
      g.add(col);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), goldM);
      cap.position.set(dx, 4.5, dz);
      g.add(cap);
      const glowTip = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        uniqueMat('#ffd6f8', { emissive: '#ff8ad8', emissiveIntensity: 1.8, roughness: 0.25 }),
      );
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
      const w1 = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 0.1, 0.78),
        uniqueMat('#ff8ad8', { roughness: 0.45, emissive: '#c04aa8', emissiveIntensity: 0.45 }),
      );
      w1.position.x = 1.6;
      w1.rotation.z = 0.22;
      w1.castShadow = true;
      holder.add(w1);
      const w2 = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.09, 0.62),
        uniqueMat('#8fe4ff', { roughness: 0.45, emissive: '#4ac0e8', emissiveIntensity: 0.45 }),
      );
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
    const sock = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.5, 8, 1, true),
      uniqueMat('#ff9ad6', { roughness: 0.6, side: THREE.DoubleSide }),
    );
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
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.6 - i * 0.45, 0.05, 5, 36),
        new THREE.MeshBasicMaterial({ color: '#c8f0ff', transparent: true, opacity: 0.55 - i * 0.12 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, y + 0.6 + i * 1.6, z);
      root.add(ring);
      upRings.push(ring);
    }
    // 航线目标和御风台周围的装饰浮岛分开；判定平面垂直于水平航向。
    const sim = createSkygliderWorld();
    const gateMat = new THREE.MeshBasicMaterial({ color: '#ffdf78' });
    const course = new THREE.Group();
    for (const { s, x, y, r } of sim.rings) {
      const gate = new THREE.Mesh(new THREE.TorusGeometry(r * GLIDE_SCALE, 0.078, 8, 40), gateMat);
      glidePoint(s, x, y, gate.position);
      const tangent = glidePoint(s + 0.1)
        .sub(glidePoint(s - 0.1))
        .setY(0);
      gate.lookAt(tangent.add(gate.position));
      course.add(gate);
    }
    bakeStatic(course);
    root.add(course);
    glide.course = course;
    course.visible = false;
    const hazardMat = M('#74314f', { flatShading: true, emissive: '#af2340', emissiveIntensity: 0.56 });
    const warningMat = new THREE.MeshBasicMaterial({ color: '#ff755d', wireframe: true });
    glide.obstacles = sim.rocks.map(({ s, x, y, r }) => {
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(r * GLIDE_SCALE, 1), hazardMat);
      glidePoint(s, x, y, rock.position);
      const shell = new THREE.Mesh(rock.geometry, warningMat);
      shell.scale.setScalar(1.01);
      rock.add(shell);
      course.add(rock);
      return rock;
    });
    const glideRocks = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const rk = makeFloatingIsle(rng, minerals, {
        radius: 0.9 + (i % 2) * 0.35,
        depth: 1.1,
        crystals: 1 + (i % 2),
        crystalColors: ['#8fe4ff', '#ff8ad8'],
      });
      rk.position.set(
        x + Math.cos(a) * (7.0 + i * 0.8),
        y + 3.5 + (i % 3) * 1.6,
        z + Math.sin(a) * (6.0 + i * 0.6),
      );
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

  // ---------------- 南岸码头 ----------------
  {
    const dg = new THREE.Group();
    const dx = 0,
      dz = 70;
    const dy = Math.max(h(dx, dz), 0.25);
    dg.position.set(dx, dy, dz);
    dg.rotation.y = 0;
    const deckTex = plankTexture('dreamDock', { base: '#9a86c4', dark: '#5c4e86', light: '#c4b0e8', planks: 10 });
    deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 });
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.26, 7), deckMat);
    dockM.position.y = 0.26;
    dockM.castShadow = true;
    dockM.receiveShadow = true;
    dg.add(dockM);
    walkDecks.push({ group: dg, mesh: dockM, material: 'wood' });
    for (let i = 0; i < 4; i++) {
      for (const s of [-1.25, 1.25]) {
        const pile = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.16, 2.4, 7),
          M('#4f4478', { roughness: 0.92 }),
        );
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
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        uniqueMat('#ffe6fb', { emissive: '#ff8ad8', emissiveIntensity: 1.7, roughness: 0.3 }),
      );
      orb.position.set(s, 3.0, 2.9);
      dg.add(orb);
    }
    const signTex = makeLabelTexture('星梦浮岛', {
      bg: '#2e1f5c',
      fg: '#ffe6fb',
      sub: 'DREAMWEAVER ISLES',
      icon: '🪁',
      w: 512,
      h: 140,
      border: '#ff8ad8',
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.68),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55, side: THREE.DoubleSide }),
    );
    sign.position.set(0, 2.55, 3.0);
    dg.add(sign);
    bakeStatic(dg);
    root.add(dg);
  }

  for (const [x, z, r] of [
    [TREE.x, TREE.z, 3.55],
    [0, -58, 3.65],
    [-34.6, 4, 1.15],
  ])
    colliders.push({ t: 'c', x, z, r });
  for (const p of projects) {
    if (p.key === 'dream_gate') p.signAt = { x: 1.86, z: -1.5 };
    else if (p.key === 'dream_moon') p.signAt = { x: -14, z: 25 };
  }
  return {
    id: 'dream',
    root,
    updatables,
    spawn: SPAWN,
    projects,
    experiences,
    walkDecks,
    colliders,
    routes,
    markerHeight: (x, z) => (Math.hypot(x, z - CASTLE.z) <= CASTLE.r ? CASTLE.y : h(x, z)),
    env: {
      sunColor: '#ffd9f0',
      sunIntensity: 2.2,
      sunDir: [-0.32, 0.45, 0.55],
      hemiSky: '#e1d6ff',
      hemiGround: '#8d79b6',
      hemiIntensity: 1.38,
      fogColor: '#b99ad8',
      fogDensity: 0.0031,
      exposure: 1.02,
    },
    sport: { kind: 'skyglider', glide },
    snapshots: () => ({}),
  };
}
