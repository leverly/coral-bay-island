import * as THREE from 'three';
import { highlinePoint } from './sport.js';
import { createHighlineWorld } from './extreme.js';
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
  scatterSpots, createConifers, createBroadleafForest, createBambooGrove,
  createGrassTufts, createFlowerField, createRockScatter, createCloudBank, makeInstanced,
} from '../../shared/island-kit/nature.js';
import { lanternExperience, teaExperience, bellExperience } from './experiences.js';
import { buildRibbon, samplePath } from '../../shared/core/pathBuilder.js';

/* ================================================================== */
/*  云阙古洲 CLOUDVEIL HERITAGE —— 人文古迹主题                          */
/*  灯笼古街 / 茶山梯田 / 云阙阁 / 天峡高线                              */
/* ================================================================== */

const h = (x, z) => islandHeightAt('cloudveil', x, z);

/* 单个中式飞檐构件：墙身 + 门柱 + 窗棂 + 歇山瓦顶 + 匾额 */
function chineseHall({
  w = 3.6, d = 3.0, wallH = 2.4, storeys = 1, roofH = 1.5, roofMat, wallMat, woodMat, stoneMat,
  trimMat, windows = 2, door = true, plaque = null, plaqueTex = null, lanternMat = null, baseH = 0.42, cols = false,
}) {
  const g = new THREE.Group();
  // 台基
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, baseH, d + 0.9), stoneMat);
  base.position.y = baseH / 2;
  base.castShadow = true; base.receiveShadow = true;
  g.add(base);
  const step = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.55, 1.8), baseH * 0.55, 0.55), stoneMat);
  step.position.set(0, baseH * 0.275, d / 2 + 0.66);
  step.castShadow = true; step.receiveShadow = true;
  g.add(step);
  let y = baseH;
  let curW = w, curD = d;
  for (let s = 0; s < storeys; s++) {
    const hh = s === 0 ? wallH : wallH * 0.82;
    const body = new THREE.Mesh(new THREE.BoxGeometry(curW, hh, curD), wallMat);
    body.position.y = y + hh / 2;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    // 木构框柱与腰枋
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, hh, 8), woodMat);
      p.position.set(sx * (curW / 2 - 0.04), y + hh / 2, sz * (curD / 2 - 0.04));
      p.castShadow = true;
      g.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(curW + 0.22, 0.16, curD + 0.22), woodMat);
    beam.position.y = y + hh - 0.04;
    beam.castShadow = true;
    g.add(beam);
    // 柱间竖框（正面）
    const bw = curW / (windows + 1);
    for (let i = 1; i <= windows; i++) {
      const vp = new THREE.Mesh(new THREE.BoxGeometry(0.11, hh - 0.2, 0.08), woodMat);
      vp.position.set(-curW / 2 + i * bw, y + hh / 2, curD / 2 + 0.01);
      g.add(vp);
    }
    // 正窗（发光暖纸）
    for (let i = 0; i < windows; i++) {
      const wx = -curW / 2 + (i + 0.5) * bw;
      const isDoor = door && i === Math.floor(windows / 2) && s === 0;
      if (isDoor) {
        const doorway = new THREE.Mesh(new THREE.PlaneGeometry(0.66, Math.min(1.55, hh * 0.68)), uniqueMat('#3a2414', { roughness: 0.85 }));
        doorway.position.set(wx, y + Math.min(1.55, hh * 0.68) / 2 + 0.04, curD / 2 + 0.03);
        g.add(doorway);
        const half1 = new THREE.Mesh(new THREE.PlaneGeometry(0.3, Math.min(1.45, hh * 0.64)), uniqueMat('#8a5a30', { emissive: '#5a3410', emissiveIntensity: 0.4, roughness: 0.7 }));
        half1.position.set(wx - 0.16, y + Math.min(1.45, hh * 0.64) / 2 + 0.04, curD / 2 + 0.035);
        g.add(half1);
        const half2 = half1.clone(); half2.position.x = wx + 0.16; g.add(half2);
        const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), uniqueMat('#ffd9a0', { emissive: '#ffb050', emissiveIntensity: 1.1, roughness: 0.5 }));
        doorGlow.position.set(wx, y + 1.62, curD / 2 + 0.04);
        g.add(doorGlow);
      } else {
        const winMat = uniqueMat('#ffdca2', { emissive: '#ffb454', emissiveIntensity: 0.95, roughness: 0.45 });
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.64, hh * 0.36), winMat);
        win.position.set(wx, y + hh * 0.58, curD / 2 + 0.03);
        g.add(win);
        // 窗棂十字 + 边框
        for (const xx of [-0.16, 0.16]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, hh * 0.38, 0.05), woodMat);
          bar.position.set(wx + xx, y + hh * 0.58, curD / 2 + 0.045);
          g.add(bar);
        }
        const barH = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.045, 0.05), woodMat);
        barH.position.set(wx, y + hh * 0.58, curD / 2 + 0.045);
        g.add(barH);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.07, 0.07), woodMat);
        frame.position.set(wx, y + hh * 0.58 + hh * 0.19, curD / 2 + 0.045);
        g.add(frame);
        const frameB = frame.clone(); frameB.position.y = y + hh * 0.58 - hh * 0.19; g.add(frameB);
      }
    }
    // 券门/侧窗（侧面）
    for (const sx of [-1, 1]) {
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, hh * 0.34), uniqueMat('#ffd396', { emissive: '#ffa848', emissiveIntensity: 0.85, roughness: 0.5 }));
      w2.rotation.y = sx * Math.PI / 2;
      w2.position.set(sx * (curW / 2 + 0.012), y + hh * 0.56, 0);
      g.add(w2);
    }
    // 檐口歇山顶（第一层大，二层收分）
    const eW = curW + (s === 0 ? 2.05 : 1.55), eD = curD + (s === 0 ? 1.85 : 1.35);
    const rh = s === 0 ? roofH : roofH * 0.76;
    const roofGeo = hipRoofGeometry(eW, eD, rh, {
      ridgeRatio: storeys > 1 && s === 0 ? 0.86 : 0.5, curve: 1.35, upturn: 0.55,
    });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = y + hh + 0.02;
    roof.castShadow = true; roof.receiveShadow = true;
    g.add(roof);
    if (s === storeys - 1) {
      // 顶层屋脊 + 翘角 + 宝顶
      const rg = new THREE.Group();
      rg.position.y = y + hh + 0.02;
      addRoofDetails(rg, eW, eD, rh, roofMat, {
        ridgeRatio: 0.5, upturn: 0.55,
        finial: { geo: new THREE.SphereGeometry(0.3, 12, 10), mat: trimMat, lift: 0.62 },
      });
      g.add(rg);
    } else {
      // 下层檐口一圈滴水瓦与翘角
      const rg = new THREE.Group();
      rg.position.y = y + hh + 0.02;
      addRoofDetails(rg, eW, eD, rh, roofMat, { ridgeRatio: 0.86, upturn: 0.55 });
      g.add(rg);
    }
    // 二层腰檐下的小斗拱点缀
    if (s > 0) {
      for (let i = -2; i <= 2; i++) {
        const dg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), woodMat);
        dg.position.set(i * (curW / 4 * 0.75), y + 0.32, curD / 2 + 0.1);
        g.add(dg);
      }
    }
    // 藏檐灯（一圈小灯笼）
    if (lanternMat) {
      const n = Math.max(3, Math.floor(curW / 1.1));
      for (let i = 0; i < n; i++) {
        const lx = -curW / 2 + (i + 0.5) * (curW / n);
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lanternMat);
        lan.scale.y = 1.25;
        lan.position.set(lx, y + hh - 0.28, curD / 2 + 0.48);
        g.add(lan);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4), woodMat);
        cord.position.set(lx, y + hh - 0.08, curD / 2 + 0.48);
        g.add(cord);
      }
    }
    y += hh + (s === storeys - 1 ? 0 : 0.5);
    curW *= 0.74; curD *= 0.74;
  }
  // 匾额
  if (plaqueTex) {
    const pg = new THREE.Group();
    const py = baseH + wallH + roofH * 0.74;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.46), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.55, side: THREE.DoubleSide }));
    pl.position.set(0, py, d / 2 + 0.24);
    pl.rotation.x = -0.12;
    pg.add(pl);
    const pb = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 0.07), woodMat);
    pb.position.set(0, py, d / 2 + 0.2);
    pb.rotation.x = -0.12;
    pb.castShadow = true;
    pg.add(pb);
    g.add(pg);
  }
  return g;
}

/* 河灯（浮在池中） */
function lotusLantern(color = '#ffb347') {
  const g = new THREE.Group();
  const petals = [];
  const paper = uniqueMat('#ffddbf', { emissive: color, emissiveIntensity: 1.15, roughness: .62 });
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), paper);
    const a = i * Math.PI / 4;
    p.scale.set(.072, .122, .021);
    p.position.set(Math.cos(a) * .124, .094, Math.sin(a) * .124);
    p.rotation.set(.63, Math.PI / 2 - a, 0, 'YXZ');
    g.add(p);
    petals.push(p);
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.05, 8), M('#6a9a4a', { roughness: 0.7 }));
  g.add(base);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), uniqueMat('#fff0c0', { emissive: color, emissiveIntensity: 2.0, roughness: 0.3 }));
  core.position.y = 0.14;
  g.add(core);
  return { group: g, core, petals };
}

export function buildCloudveil() {
  const root = new THREE.Group();
  root.name = 'island-cloudveil';
  const updatables = [];
  const rng = createRng(6602);
  const experiences = {};
  const walkDecks = [];
  const dockPosts = [];

  // ---------------- 地形 / 海 / 天 ----------------
  root.add(createThemeTerrain('cloudveil'));
  const water = createThemeWater('cloudveil', {
    deep: '#1e4d68', shallow: '#3d93a4', lagoon: '#8fd6c8', foam: '#fff6ea', size: 540,
    sunColor: '#ffd9b0', skyTop: '#3d5fa8', skyMid: '#c9a6b4', horizon: '#ffd9b0',
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#3d5fa8', mid: '#c9a6b4', horizon: '#ffd9b0', sun: '#ffe2b0', sunDir: [0.48, 0.32, 0.45],
    clouds: 0.62, cloudColor: '#fff4e6',
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // 山腰云海（绕山与天峡崖壁的云团）
  const cloudA = createCloudBank({ count: 5, spread: 34, y: 11.5, size: 2.3, center: [0, -4], drift: 0.22, seed: 23, opacity: 0.24, color: '#fff2e4' });
  const cloudB = createCloudBank({ count: 4, spread: 26, y: 27, size: 2.8, center: [0, -12], drift: 0.28, seed: 41, opacity: 0.2, color: '#ffe9d8' });
  root.add(cloudA.group, cloudB.group);
  updatables.push((t, dt) => { cloudA.update(t, dt); cloudB.update(t, dt); });

  // ---------------- 关键点 ----------------
  const P = {
    spawn: { x: 16.8, z: 9.7, yaw: 1.0 },
    station: { x: 21, z: 9.6, yaw: Math.PI * 0.62 },
    gate: { x: 16.4, z: 7.6 },
    pond: { x: 7.2, z: 9.0 },
    tea: { x: 14, z: 12 },
    pagoda: { x: 0, z: -17 },
    highlineStart: [-8.2, -1.6],
    highlineEnd: [7.4, -3.4],
  };
  const avoidSpots = [
    { x: 16.4, z: 7.6, r: 6.0 }, { x: 7.2, z: 9.0, r: 4.2 }, { x: 14, z: 12, r: 6.2 },
    { x: 0, z: -17, r: 6.4 }, { x: 2, z: 12, r: 5.0 }, { x: 6.5, z: 13, r: 4.6 },
    { x: -7.6, z: 15.5, r: 4.0 }, { x: -2.5, z: 12.6, r: 4.0 }, { x: 21, z: 9.6, r: 4.2 },
    { x: 18.4, z: 8.3, r: 3.0 }, { x: -8.2, z: -1.6, r: 3.6 }, { x: 7.4, z: -3.4, r: 3.6 },
  ];
  const streets = [
    [[22, 10], [19.5, 8.8], [17.4, 8.0], [15.4, 7.0], [13.2, 7.2], [11.2, 8.2], [9.4, 8.8], [7.2, 9.2], [5.0, 10.2], [2.4, 11.0], [0, 10.6], [-3, 11.2], [-6.4, 12.4], [-9, 13.2]],
    [[5.0, 10.2], [3.6, 8.0], [2.6, 5.6], [1.4, 2.4], [0.4, -2.0], [0, -7], [0, -12.4]],
    [[13.2, 7.2], [14.6, 9.0], [15.6, 11.0], [16.6, 13.4]],
    [[11.2, 8.2], [9.6, 6.4], [7.0, 4.4], [4.2, 2.4], [1.8, -0.6], [0.4, -1.4]],
    [[0, 10.6], [-3.6, 8.4], [-6.4, 5.0], [-8.0, 2.4], [-9.6, -0.8], [-8.2, -1.6]],
    [[0.4, -2.0], [-4, -3.6], [-7.6, -3.2], [-9.6, -0.8]],
    [[7.4, -3.4], [4.4, -4.4], [0.4, -4.6], [-4, -3.6]],
  ];
  const nearStreet = (x, z, gap = 1.4) => {
    for (const line of streets) {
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

  // ---------------- 小径：青石板 + 石缘 ----------------
  {
    const paveTex = pavingTexture('cloudveilPave', { base: [206, 190, 158], joint: '#6c6048', moss: 0.7 });
    paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping;
    const paveMat = new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.93 });
    const edgeMat = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('cloudveilEdge', { base: [150, 140, 120], mortar: '#5c5444', moss: 1, rows: 2, cols: 3 }), roughness: 0.9 });
    const yAt = (x, z) => Math.max(h(x, z), 0.2);
    const pg = new THREE.Group();
    pg.name = 'cloudveil-paths';
    for (const raw of streets) {
      const pts = samplePath(raw, 20);
      pg.add(buildRibbon(pts, { halfWidth: 1.0, lift: 0.075, yAt, material: paveMat, edgeMaterial: edgeMat, edgeWidth: 0.2, edgeHeight: 0.17, uScale: 0.3 }));
    }
    root.add(pg);
  }

  // ---------------- 植被 ----------------
  // 山岭松柏（高海拔）
  const pineSpots = scatterSpots('cloudveil', rng, {
    count: 150, minH: 5.0, maxH: 16, minR: 7, maxR: 0.95, avoid: avoidSpots, minGap: 1.8,
    reject: (x, z) => nearStreet(x, z, 2.0) || Math.hypot(x - 14, z - 12) < 6.5,
  });
  root.add(createConifers('cloudveil', rng, pineSpots, {
    palette: ['#2c5c44', '#356d4c', '#27503c', '#437a54', '#1f4636'], trunkColor: '#5f4634', scale: 1.0,
  }));
  // 阔叶树（低坡与村落周边）
  const treeSpots = scatterSpots('cloudveil', rng, {
    count: 90, minH: 1.2, maxH: 6.5, minR: 5, maxR: 0.92, avoid: avoidSpots, minGap: 2.2,
    reject: (x, z) => nearStreet(x, z, 2.4) || Math.hypot(x - 14, z - 12) < 6.5,
  });
  root.add(createBroadleafForest('cloudveil', rng, treeSpots, {
    palette: ['#3d7a48', '#4d8e54', '#346b40', '#5aa060'], trunkColor: '#59422e', scale: 0.92, radius: 1.55, height: 3.2, variants: 2,
  }));
  // 古街与茶山周边竹丛
  const bambooSpots = scatterSpots('cloudveil', rng, {
    count: 46, minH: 1.0, maxH: 8, minR: 8, maxR: 0.94, avoid: avoidSpots, minGap: 0.7,
    reject: (x, z) => nearStreet(x, z, 1.8),
  });
  root.add(createBambooGrove('cloudveil', rng, bambooSpots, { color: '#84b062', leaf: '#5f9e50', height: 5.6 }));
  // 草丛与野花
  const grassSpots = scatterSpots('cloudveil', rng, {
    count: 900, minH: 1.0, maxH: 10, minR: 4, maxR: 0.95, avoid: avoidSpots, minGap: 0.32,
    reject: (x, z) => nearStreet(x, z, 1.0),
  });
  const grassIM = createGrassTufts('cloudveil', rng, grassSpots, {
    palette: ['#5c9450', '#70a75e', '#4c8045', '#82b56c'], height: 0.5, width: 0.07, scale: 1.05,
  });
  if (grassIM) {
    root.add(grassIM);
    updatables.push((t) => { if (grassIM.userData.windU) grassIM.userData.windU.value = t; });
  }
  const flowerSpots = scatterSpots('cloudveil', rng, {
    count: 160, minH: 0.9, maxH: 6.5, minR: 6, maxR: 0.93, avoid: avoidSpots, minGap: 0.4,
    reject: (x, z) => nearStreet(x, z, 1.5),
  });
  root.add(createFlowerField('cloudveil', rng, flowerSpots, {
    palette: ['#ffd166', '#ff8fb1', '#ffffff', '#ffb347', '#e58ad8'],
    height: 0.4, flowerSize: 0.08,
  }));
  // 岩石
  const rockSpots = scatterSpots('cloudveil', rng, {
    count: 60, minH: 2.0, maxH: 16, minR: 8, maxR: 0.95, avoid: avoidSpots, minGap: 1.6,
    reject: (x, z) => nearStreet(x, z, 1.8),
  });
  root.add(createRockScatter(rng, rockSpots, { color: '#8a8f84', color2: '#6f7469', size: 1.0 }));

  // ==================================================================
  //  1) 灯笼古街（南侧临海台地）
  // ==================================================================
  const lanternMats = [];
  const riverLanterns = [];
  const kois = [];
  const pondY = h(P.pond.x, P.pond.z) + 1.5;
  {
    const tileMat = new THREE.MeshStandardMaterial({ map: roofTileTexture('cvRoof', { base: '#3c4654', light: '#67768a', dark: '#1f2630' }), roughness: 0.62, metalness: 0.08, color: '#d8dde4' });
    const tileGold = new THREE.MeshStandardMaterial({ map: roofTileTexture('cvRoofGold', { base: '#b8892f', light: '#f0c25a', dark: '#6e4e14', accent: 'rgba(255,230,150,0.35)' }), roughness: 0.42, metalness: 0.4, color: '#ffe9b8' });
    const wallWhite = new THREE.MeshStandardMaterial({ map: plasterTexture('cvWhite', { base: '#f2e9d6', stain: '#c9b48c' }), roughness: 0.88 });
    const wallOchre = new THREE.MeshStandardMaterial({ map: plasterTexture('cvOchre', { base: '#d9b98a', stain: '#a58356' }), roughness: 0.88 });
    const woodRed = M('#8f2f26', { roughness: 0.6 });
    const woodDark = M('#4a2f1e', { roughness: 0.78 });
    const woodBrown = M('#6d4526', { roughness: 0.8 });
    const stoneBase = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('cvStone', { base: [168, 160, 146], mortar: '#6a6356', moss: 1.2, rows: 4, cols: 3 }), roughness: 0.92 });
    const lanternRed = uniqueMat('#ff5a3c', { emissive: '#ff4a26', emissiveIntensity: 1.6, roughness: 0.4 });
    const lanternWarm = uniqueMat('#ffcf7a', { emissive: '#ffb040', emissiveIntensity: 1.5, roughness: 0.4 });
    lanternMats.push(lanternRed, lanternWarm);

    // 主街：沿街排开的联排商铺（3 座重檐 + 2 座单檐）
    const hallDefs = [
      { x: 2.6, z: 12.2, w: 4.2, d: 3.2, h: 2.5, storeys: 2, roof: tileMat, wall: wallWhite, rot: 0.16, name: '古街茶肆', icon: '🍵' },
      { x: 7.4, z: 13.6, w: 3.8, d: 3.1, h: 2.45, storeys: 1, roof: tileMat, wall: wallOchre, rot: -0.1, name: '灯笼坊', icon: '🏮' },
      { x: -7.6, z: 15.5, w: 4.4, d: 3.3, h: 2.55, storeys: 2, roof: tileMat, wall: wallWhite, rot: -0.2, name: '云阙客栈', icon: '🏯' },
      { x: -2.4, z: 13.2, w: 4.2, d: 3.2, h: 2.45, storeys: 1, roof: tileMat, wall: wallOchre, rot: 0.34, name: '南渡码头', icon: '⛵' },
      { x: 18.2, z: 11.6, w: 2.9, d: 2.45, h: 2.3, storeys: 1, roof: tileMat, wall: wallWhite, rot: -0.15, name: '云阙酒家', icon: '🍶' },
    ];
    for (const hd of hallDefs) {
      const gy = h(hd.x, hd.z);
      const g = chineseHall({
        w: hd.w, d: hd.d, wallH: hd.h, storeys: hd.storeys, roofH: 1.55, storeys_gap: 0.4,
        roofMat: hd.roof, wallMat: hd.wall, woodMat: hd.storeys === 2 ? woodRed : woodDark, stoneMat: stoneBase,
        trimMat: M('#d8a83a', { roughness: 0.32, metalness: 0.55, emissive: '#8a5e10', emissiveIntensity: 0.22 }),
        windows: hd.storeys === 2 ? 3 : 2, plaqueTex: makeLabelTexture(hd.name, { bg: '#3a2618', fg: '#ffe6a8', w: 384, h: 120, border: '#d8a83a' }),
        lanternMat: hd.storeys === 2 ? lanternRed : lanternWarm,
      });
      g.position.set(hd.x, gy - 0.05, hd.z);
      g.rotation.y = hd.rot;
      // 门前石狮/石墩
      for (const s of [-1, 1]) {
        const lion = new THREE.Group();
        const plat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.36), stoneBase);
        plat.position.y = 0.14;
        lion.add(plat);
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 7), stoneBase);
        body.scale.set(0.9, 1.1, 1.2);
        body.position.set(0, 0.42, 0);
        lion.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 7), stoneBase);
        head.position.set(0, 0.62, 0.07);
        lion.add(head);
        lion.position.set(s * (hd.w / 2 + 0.1), 0.02, hd.d / 2 + 0.5);
        g.add(lion);
      }
      bakeStatic(g);
      root.add(g);

      // 门前对联灯笼杆（独立发光小灯笼，随主街整体动画）
      for (const s of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 6), woodDark);
        const lx = hd.x + Math.cos(hd.rot) * (s * (hd.w / 2 + 0.35)) + Math.sin(hd.rot) * (hd.d / 2 + 0.7);
        const lz = hd.z - Math.sin(hd.rot) * (s * (hd.w / 2 + 0.35)) + Math.cos(hd.rot) * (hd.d / 2 + 0.7);
        const py = h(lx, lz);
        pole.position.set(lx, py + 1.1, lz);
        pole.castShadow = true;
        root.add(pole);
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), lanternRed.clone());
        lan.scale.set(0.95, 1.15, 0.95);
        lan.position.set(lx, py + 2.05, lz);
        root.add(lan);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), M('#e9c46a', { roughness: 0.35, metalness: 0.5 }));
        cap.position.set(lx, py + 2.33, lz);
        root.add(cap);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.24, 5), M('#c0201c', { roughness: 0.6 }));
        tassel.position.set(lx, py + 1.76, lz);
        root.add(tassel);
        lanternMats.push(lan.material);
      }
    }

    // 河灯水池：青石围栏 + 池水 + 锦鲤 + 荷叶 + 漂浮河灯
    const { x: px, z: pz } = P.pond;
    const py = pondY - .16;
    const pondG = new THREE.Group();
    pondG.position.set(px, py, pz);
    const pondWaterMat = uniqueMat('#205b67', { roughness: .16, metalness: .15, emissive: '#124554', emissiveIntensity: .36, transparent: true, opacity: .78 });
    const pond = new THREE.Mesh(new THREE.CircleGeometry(2.0, 40), pondWaterMat);
    pond.rotation.x = -Math.PI / 2;
    pond.position.y = 0.16;
    pondG.add(pond);
    // 池壁与石栏
    const rimMat = stoneBase;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.2, 8, 36), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.22;
    pondG.add(rim);
    const bedPond = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.4, 3, 40), rimMat);
    bedPond.position.y = -1.53;
    pondG.add(bedPond);
    // 石柱栏板，南面留出放灯口
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), rimMat);
      post.position.set(Math.cos(a) * 2.04, .55, Math.sin(a) * 2.04);
      post.castShadow = true;
      pondG.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), rimMat);
      cap.position.set(Math.cos(a) * 2.04, .92, Math.sin(a) * 2.04);
      pondG.add(cap);
      const a2 = ((i + 1) / 12) * Math.PI * 2 + 0.26;
      if (i % 2 === 0 || Math.sin(a) > .45) continue;
      const mx = (Math.cos(a) + Math.cos(a2)) * 1.02, mz = (Math.sin(a) + Math.sin(a2)) * 1.02;
      const len = Math.hypot(Math.cos(a2) - Math.cos(a), Math.sin(a2) - Math.sin(a)) * 2.04;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.36, 0.08), rimMat);
      panel.position.set(mx, 0.42, mz);
      panel.rotation.y = -Math.atan2(Math.sin(a2) - Math.sin(a), Math.cos(a2) - Math.cos(a));
      pondG.add(panel);
    }
    // 石桥（横跨水池，正对古街）
    {
      for (let i = -5; i <= 5; i++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(.38, .16, .72), rimMat);
        slab.position.set(i * .37, .61 - i * i * .009, 0);
        slab.rotation.z = -.048 * i;
        pondG.add(slab);
      }
    }
    bakeStatic(pondG);
    root.add(pondG);
    experiences.cloudveil_lantern = lanternExperience(pondG, pond.position.y, lotusLantern('#ffa12d'));
    // 桥北的常明灯与桥南的放灯水道分开。
    for (let i = 0; i < 5; i++) {
      const ll = lotusLantern(i % 2 ? '#ffb347' : '#ff8a5b');
      const x = (i - 2) * .61, z = -.83 - (2 - Math.abs(i - 2)) * .27;
      ll.group.position.set(px + x, pondY + .02, pz + z);
      ll.group.userData = { x, z, ph: i * 1.1 };
      bakeStatic(ll.group, { except: [ll.core] });
      root.add(ll.group);
      riverLanterns.push(ll);
    }
    // 荷叶与锦鲤
    const lotusLeafMat = M('#3f8a4c', { roughness: 0.75, side: THREE.DoubleSide });
    const lotusLeafGeo = new THREE.CircleGeometry(0.22, 12, 0, Math.PI * 1.75);
    for (let i = 0; i < 7; i++) {
      const a = i * .31 + .58, rr = 1.62 + rng() * .04;
      const leaf = new THREE.Mesh(lotusLeafGeo, lotusLeafMat);
      leaf.rotation.x = -Math.PI / 2;
      leaf.rotation.z = rng() * 6;
      leaf.position.set(px + Math.cos(a) * rr, pondY + .009, pz + Math.sin(a) * rr);
      leaf.scale.setScalar(.54 + rng() * .19);
      root.add(leaf);
    }
    const koiMatA = uniqueMat('#ff7a3c', { roughness: 0.5, emissive: '#a33a10', emissiveIntensity: 0.2 });
    const koiMatB = uniqueMat('#fff2e0', { roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const k = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), i % 2 ? koiMatA : koiMatB);
      body.scale.set(1.9, 0.6, 0.8);
      k.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), i % 2 ? koiMatA : koiMatB);
      tail.rotation.z = Math.PI / 2;
      tail.position.x = -0.2;
      k.add(tail);
      k.position.set(px, pondY - .083, pz);
      k.userData = { a: i * 1.6, rr: 0.6 + (i % 3) * 0.45, sp: 0.35 + i * 0.08 };
      root.add(k);
      kois.push(k);
    }

    // 古街牌坊（入口）：红柱 + 彩绘额枋 + 重檐琉璃顶 + 匾额
    {
      const fx = P.gate.x, fz = P.gate.z, fy = h(fx, fz);
      const g = new THREE.Group();
      g.position.set(fx, fy, fz);
      g.rotation.y = -0.5;
      const redP = M('#a8322a', { roughness: 0.62 });
      const stoneP = stoneBase;
      for (const s of [-1, 1]) {
        // 柱础
        const bs = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.56), stoneP);
        bs.position.set(s * 1.8, 0.21, 0);
        bs.castShadow = true;
        g.add(bs);
        const pill = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 12), redP);
        pill.position.set(s * 1.8, 2.6, 0);
        pill.castShadow = true;
        g.add(pill);
        // 雀替（柱头斜撑）
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 4), tileMat);
        sp.rotation.z = s * 0.6;
        sp.position.set(s * 1.48, 4.42, 0);
        g.add(sp);
      }
      // 额枋（上下两道）
      for (const [yy, hh] of [[4.55, 0.24], [4.05, 0.18]]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(4.3, hh, 0.24), redP);
        beam.position.y = yy;
        beam.castShadow = true;
        g.add(beam);
      }
      // 彩绘枋心
      const caiTex = canvasTex('cvPaiFang', 512, 128, (ctx, w, hh) => {
        ctx.fillStyle = '#1f4a5e'; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = '#e9c46a';
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.arc(32 + i * 64, hh / 2, 18, 0, 7);
          ctx.fill();
        }
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(0, hh * 0.42, w, hh * 0.16);
      });
      for (const dir of [1, -1]) {
        const band = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.34), new THREE.MeshStandardMaterial({ map: caiTex, roughness: 0.6 }));
        band.position.set(0, 4.3, dir * 0.14);
        if (dir < 0) band.rotation.y = Math.PI;
        g.add(band);
      }
      // 主檐 + 次檐
      const mainRoof = new THREE.Mesh(hipRoofGeometry(5.4, 1.7, 0.95, { ridgeRatio: 0.66, curve: 1.3, upturn: 0.48, segU: 10, segV: 6 }), tileMat);
      mainRoof.position.y = 4.85;
      mainRoof.castShadow = true;
      g.add(mainRoof);
      const rg1 = new THREE.Group();
      rg1.position.y = 4.85;
      addRoofDetails(rg1, 5.4, 1.7, 0.95, tileMat, { ridgeRatio: 0.66, upturn: 0.48 });
      g.add(rg1);
      const topRoof = new THREE.Mesh(hipRoofGeometry(3.6, 1.1, 0.68, { ridgeRatio: 0.6, curve: 1.3, upturn: 0.4, segU: 8, segV: 5 }), tileMat);
      topRoof.position.y = 5.38;
      topRoof.castShadow = true;
      g.add(topRoof);
      const rg2 = new THREE.Group();
      rg2.position.y = 5.38;
      addRoofDetails(rg2, 3.6, 1.1, 0.68, tileMat, { ridgeRatio: 0.6, upturn: 0.4 });
      g.add(rg2);
      // 匾额
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.68), new THREE.MeshStandardMaterial({
        map: makeLabelTexture('云阙古洲', { bg: '#3a2618', fg: '#ffe6a8', w: 512, h: 140, border: '#d8a83a' }),
        side: THREE.DoubleSide, roughness: 0.55,
      }));
      board.position.set(0, 4.72, 0.26);
      g.add(board);
      const bb = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.8, 0.1), woodDark);
      bb.position.set(0, 4.72, 0.22);
      g.add(bb);
      // 牌坊两侧灯笼
      for (const s of [-1, 1]) {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), lanternRed.clone());
        lan.scale.set(0.95, 1.2, 0.95);
        lan.position.set(s * 1.3, 3.55, 0.28);
        g.add(lan);
        lanternMats.push(lan.material);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), woodDark);
        rope.position.set(s * 1.3, 3.95, 0.28);
        g.add(rope);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.26, 5), M('#c0201c', { roughness: 0.6 }));
        tassel.position.set(s * 1.3, 3.26, 0.28);
        g.add(tassel);
      }
      bakeStatic(g);
      root.add(g);
    }

    // 街边灯笼串（沿主街两侧的立柱 + 悬链小灯）
    {
      const postMat = woodDark;
      const bulbGeo = new THREE.SphereGeometry(0.11, 8, 6);
      const bulbMats = ['#ff5a3c', '#ffcf7a', '#ff8a5b'].map((c) => uniqueMat('#fff2d8', { emissive: c, emissiveIntensity: 1.6, roughness: 0.4 }));
      const dummy = new THREE.Object3D();
      const spots = [];
      const line = [[17.2, 7.4], [15.4, 7.0], [13.2, 7.2], [11.2, 8.2], [9.4, 8.8], [7.2, 9.6], [5.0, 10.6], [2.4, 11.6], [0.2, 11.2], [-3, 11.8], [-6.4, 12.8]];
      const anchors = [];
      for (let i = 0; i < line.length; i++) {
        const [x, z] = line[i];
        for (const side of [-1, 1]) {
          const nx = i < line.length - 1 ? line[i + 1][1] - z : 0;
          const nz = i < line.length - 1 ? -(line[i + 1][0] - x) : 0;
          const len = Math.hypot(nx, nz) || 1;
          const ox = x + (nx / len) * 1.9 * side, oz = z + (nz / len) * 1.9 * side;
          if (i === 0 && side === -1) continue;
          if (Math.abs(ox) < 0.5 && oz > 9 && oz < 11) continue;
          const gy = h(ox, oz);
          const toPond = Math.hypot(ox - px, oz - pz);
          if (toPond < 2.25) continue;
          const poleH = toPond < 4.6 ? Math.max(3.1, pondY + 2.68 - gy) : 3.1;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, poleH, 7), postMat);
          post.position.set(ox, gy + poleH / 2, oz);
          post.castShadow = true;
          root.add(post);
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 5), postMat);
          arm.rotation.z = Math.PI / 2;
          arm.position.set(ox, gy + poleH - .02, oz);
          root.add(arm);
          anchors.push(new THREE.Vector3(ox, gy + poleH - .1, oz));
        }
      }
      // 相邻锚点悬挂灯串
      const ropeMat = M('#3a2a1c', { roughness: 0.8 });
      const bulbLists = bulbMats.map(() => []);
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i], b = anchors[i + 1];
        if (a.distanceTo(b) > 10) continue;
        const dist = a.distanceTo(b);
        const sag = 0.35 + dist * 0.07;
        const { mesh: rope } = ropeBetween(a, b, sag, 0.02, ropeMat, 12, 4);
        root.add(rope);
        const n = Math.max(3, Math.round(dist / 1.25));
        for (let k = 1; k < n; k++) {
          const tt = k / n;
          const p = new THREE.Vector3().lerpVectors(a, b, tt);
          p.y -= Math.sin(tt * Math.PI) * sag + 0.16;
          bulbLists[(i + k) % bulbLists.length].push(p);
        }
      }
      bulbLists.forEach((list, idx) => {
        if (!list.length) return;
        const im = new THREE.InstancedMesh(bulbGeo, bulbMats[idx], list.length);
        list.forEach((p, i) => {
          dummy.position.copy(p);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.95, 1.2, 0.95);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        });
        im.frustumCulled = false;
        root.add(im);
        lanternMats.push(bulbMats[idx]);
      });
    }
  }

  // ==================================================================
  //  2) 茶山梯田（东南坡）
  // ==================================================================
  {
    const { x: cx, z: cz } = P.tea;
    const baseY = h(cx, cz);
    const soilMat = new THREE.MeshStandardMaterial({ map: groundPathTexture('teaSoil', { base: '#8a6e48', dark: '#5c4630', light: '#b0905f' }), roughness: 0.95 });
    // 沿南坡逐层降低，田面、石埂和茶垄共用同一扇区，北面让出入亭路。
    const teaG = new THREE.Group();
    teaG.position.set(cx, baseY, cz);
    const teaSpots = [];
    const TEA_GAP_START = .71, TEA_GAP_LEN = 1.56;
    for (let r = 0; r < 3; r++) {
      const rIn = 2.18 + r * 1.36, rOut = rIn + 1.36;
      const y = .24 - r * .55;
      const terrace = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 40, 2, -TEA_GAP_START - TEA_GAP_LEN, TEA_GAP_LEN), soilMat);
      terrace.rotation.x = -Math.PI / 2;
      terrace.position.y = y + .02;
      terrace.receiveShadow = true;
      teaG.add(terrace);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(rOut, rOut, 2.8, 40, 1, true,
        Math.PI / 2 - TEA_GAP_START - TEA_GAP_LEN, TEA_GAP_LEN), M('#77674d', { side: THREE.DoubleSide }));
      face.position.y = y - 1.39;
      teaG.add(face);
      // 田埂石坎（两圈矮石沿）
      for (const rr of [rIn, rOut]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(rr, .072, 6, 40, TEA_GAP_LEN), M('#9a9282', { roughness: 0.94 }));
        rim.rotation.x = Math.PI / 2;
        rim.rotation.z = TEA_GAP_START;
        rim.position.y = y + 0.1;
        teaG.add(rim);
      }
      // 端头挡墙（扇区两端各一小段径向石墙）
      for (const endA of [TEA_GAP_START, TEA_GAP_START + TEA_GAP_LEN]) {
        const wallLen = rOut - rIn;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(wallLen, 2.9, .14), M('#948c7c', { roughness: 0.94 }));
        wall.position.set(Math.cos(endA) * (rIn + wallLen / 2), y - 1.32, Math.sin(endA) * (rIn + wallLen / 2));
        wall.rotation.y = -endA;
        wall.receiveShadow = true;
        teaG.add(wall);
      }
      // 茶垄：每层 2 圈灌木条带
      const rows = 2;
      for (let k = 0; k < rows; k++) {
        const rr = rIn + 0.36 + k * ((rOut - rIn - 0.72) / Math.max(1, rows - 1));
        const seg = Math.ceil(rr * TEA_GAP_LEN / .51);
        for (let sIdx = 0; sIdx < seg; sIdx++) {
          const a = TEA_GAP_START + (sIdx + 0.5) / seg * TEA_GAP_LEN;
          const wx = cx + Math.cos(a) * rr, wz = cz + Math.sin(a) * rr;
          teaSpots.push({ x: wx, z: wz, y: baseY + y + 0.16, rot: a, scale: 0.92 });
        }
      }
    }
    bakeStatic(teaG);
    root.add(teaG);
    // 茶垄灌木实例（拉长的圆顶绿篱段）
    {
      const geo = new THREE.IcosahedronGeometry(0.42, 1);
      geo.scale(0.72, 0.62, 1.35);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true }), teaSpots.length);
      const dummy = new THREE.Object3D();
      const cols = ['#2f7a3c', '#3d8f48', '#4aa254', '#2a6f36', '#58b060'];
      teaSpots.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, -p.rot, 0);
        dummy.scale.set(p.scale, p.scale * (1.08 + .12 * Math.sin(i * 4)), p.scale * .82);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, new THREE.Color(cols[(i * 3) % cols.length]));
      });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = true; im.frustumCulled = false;
      root.add(im);
    }
    // 茶亭：六角攒尖 + 美人靠 + 石桌茶具 + 挂灯
    {
      const ty = h(cx, cz) + 0.62;
      const tg = new THREE.Group();
      tg.position.set(cx, ty, cz);
      const stoneM = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('teaStone', { base: [172, 164, 148], mortar: '#6a6356', moss: 1.3, rows: 3, cols: 3 }), roughness: 0.92 });
      const woodM = new THREE.MeshStandardMaterial({ map: plankTexture('teaWood', { base: '#8a5f36', dark: '#4e3218', light: '#b78a55', planks: 6, vertical: true }), roughness: 0.85 });
      const roofM = new THREE.MeshStandardMaterial({ map: roofTileTexture('teaRoof', { base: '#45514a', light: '#72857a', dark: '#232b26' }), roughness: 0.68, color: '#d4ded6' });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.15, 2.66, 6), stoneM);
      base.position.y = -.97;
      base.receiveShadow = true; base.castShadow = true;
      tg.add(base);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.5, 8), M('#9a3228', { roughness: 0.6 }));
        col.position.set(Math.cos(a) * 1.62, 1.6, Math.sin(a) * 1.62);
        col.castShadow = true;
        tg.add(col);
        // 美人靠
        if (i !== 4) {
          const a2 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
          const mx = (Math.cos(a) + Math.cos(a2)) * 0.81, mz = (Math.sin(a) + Math.sin(a2)) * 0.81;
          const len = Math.hypot(Math.cos(a2) - Math.cos(a), Math.sin(a2) - Math.sin(a)) * 1.62;
          const seat = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.09, 0.34), woodM);
          seat.position.set(mx, 0.62, mz);
          seat.rotation.y = -Math.atan2(Math.sin(a2) - Math.sin(a), Math.cos(a2) - Math.cos(a));
          seat.castShadow = true;
          tg.add(seat);
          const back = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.34, 0.06), woodM);
          back.position.set(mx * 0.93, 0.86, mz * 0.93);
          back.rotation.y = -Math.atan2(Math.sin(a2) - Math.sin(a), Math.cos(a2) - Math.cos(a));
          back.rotation.x = 0.2;
          tg.add(back);
        }
      }
      // 六角檐梁 + 六角攒尖顶
      const beamRing = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.09, 6, 6), M('#7a2a22', { roughness: 0.6 }));
      beamRing.rotation.x = Math.PI / 2;
      beamRing.rotation.z = Math.PI / 6;
      beamRing.position.y = 2.82;
      tg.add(beamRing);
      const roofGeo = hipRoofGeometry(3.4, 3.4, 1.3, { ridgeRatio: 0.02, curve: 1.5, upturn: 0.5, segU: 12, segV: 7 });
      const roof = new THREE.Mesh(roofGeo, roofM);
      roof.position.y = 2.84;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      tg.add(roof);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), M('#d8a83a', { roughness: 0.32, metalness: 0.55, emissive: '#6a4a10', emissiveIntensity: 0.25 }));
      finial.position.y = 2.84 + 1.3 + 0.36;
      tg.add(finial);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 6), M('#d8a83a', { roughness: 0.32, metalness: 0.55 }));
      spire.position.y = 2.84 + 1.3 + 0.76;
      tg.add(spire);
      // 石桌 + 茶具
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.12, 16), stoneM);
      table.position.y = 0.98;
      table.castShadow = true;
      tg.add(table);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.4, 0.8, 10), stoneM);
      stem.position.y = 0.52;
      tg.add(stem);
      bakeStatic(tg);
      experiences.cloudveil_tea = teaExperience(tg, table.position.y + table.geometry.parameters.height / 2, woodM);
      root.add(tg);
      // 茶亭挂灯（独立发光）
      const teaLanMat = uniqueMat('#ffd996', { emissive: '#ffb448', emissiveIntensity: 1.6, roughness: 0.4 });
      const teaLans = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.16, 9, 7), teaLanMat.clone());
        lan.scale.y = 1.2;
        lan.position.set(cx + Math.cos(a) * 1.2, ty + 2.55, cz + Math.sin(a) * 1.2);
        root.add(lan);
        teaLans.push({ m: lan, ph: i * 1.3 });
      }
      updatables.push((t) => {
        for (const l of teaLans) l.m.material.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 1.7 + l.ph);
      });
    }
    // 梯田边水车（乡村意象）
    {
      const wx = cx - 3.38, wz = cz + 1.64;
      const wy = h(wx, wz);
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = 0.7;
      const wheel = new THREE.Group();
      wheel.position.set(0, 1.65, 0);
      const woodM = M('#7a5634', { roughness: 0.85 });
      for (const zz of [-0.34, 0.34]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.07, 6, 24), woodM);
        rim.position.z = zz;
        wheel.add(rim);
        const rim2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 5, 20), woodM);
        rim2.position.z = zz;
        wheel.add(rim2);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.45, 5), woodM);
          spoke.rotation.z = a - Math.PI / 2;
          spoke.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, zz);
          wheel.add(spoke);
        }
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.8), M('#8a6540', { roughness: 0.85 }));
        paddle.position.set(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0);
        paddle.rotation.z = a;
        paddle.castShadow = true;
        wheel.add(paddle);
      }
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8), woodM);
      axle.rotation.x = Math.PI / 2;
      wheel.add(axle);
      wg.add(wheel);
      // 支架
      for (const s of [-0.7, 0.7]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), woodM);
        leg.position.set(0, 1.1, s);
        leg.rotation.x = s * 0.15;
        wg.add(leg);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 2.0), woodM);
        beam.position.set(0, 0.2, 0);
        wg.add(beam);
      }
      // 水槽
      const trough = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 2.4), M('#6b4a2c', { roughness: 0.85 }));
      trough.position.set(0.9, 2.3, 0);
      trough.rotation.z = -0.25;
      wg.add(trough);
      bakeStatic(wheel);
      bakeStatic(wg, { except: [wheel] });
      root.add(wg);
      updatables.push((t) => { wheel.rotation.z = t * 0.75; });
    }
  }

  // ==================================================================
  //  3) 云阙阁（北侧高台，八角重檐九层塔）
  // ==================================================================
  {
    const x = P.pagoda.x, z = P.pagoda.z;
    const y = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    // 台基下方裙座：按四周最低地面落地，避免坡地露出悬空底面
    let groundMin = y;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      groundMin = Math.min(groundMin, h(x + Math.cos(a) * 6.3, z + Math.sin(a) * 6.3));
    }
    const skirtH = (y - groundMin) + 1.4;
    const wallMat = new THREE.MeshStandardMaterial({ map: plasterTexture('pagodaWall', { base: '#f0e4cc', stain: '#c4a878' }), roughness: 0.86 });
    const redMat = M('#9c2f27', { roughness: 0.62 });
    const tileMat = new THREE.MeshStandardMaterial({ map: roofTileTexture('pagodaRoof', { base: '#39424f', light: '#65758c', dark: '#1d232b' }), roughness: 0.58, metalness: 0.1, color: '#dbe1e8' });
    const goldMat = M('#e9c46a', { roughness: 0.3, metalness: 0.6, emissive: '#9a6e14', emissiveIntensity: 0.28 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('pagodaStone', { base: [176, 168, 152], mortar: '#6a6356', moss: 1.4, rows: 5, cols: 4 }), roughness: 0.92 });
    const winMat = uniqueMat('#ffcf7a', { emissive: '#ffb040', emissiveIntensity: 1.0, roughness: 0.45 });
    // 八角石台（两层须弥座）
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.4, 0.9 + skirtH, 8), stoneMat);
    base1.position.y = 0.45 - skirtH / 2; base1.rotation.y = Math.PI / 8;
    base1.receiveShadow = true; base1.castShadow = true;
    g.add(base1);
    const base2 = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.3, 0.7, 8), stoneMat);
    base2.position.y = 1.25; base2.rotation.y = Math.PI / 8;
    g.add(base2);
    // 汉白玉栏杆（台基边缘一圈）
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.PI / 8;
      const r = 5.75;
      if (Math.sin(a) > 0.82) continue; // 正南入口留口
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.16), M('#e4dcc8', { roughness: 0.82 }));
      post.position.set(Math.cos(a) * r, 1.28, Math.sin(a) * r);
      g.add(post);
      const a2 = ((i + 1) / 24) * Math.PI * 2 + Math.PI / 8;
      if (Math.sin(a2) > 0.82) continue;
      const mx = (Math.cos(a) + Math.cos(a2)) * (r / 2), mz = (Math.sin(a) + Math.sin(a2)) * (r / 2);
      const len = Math.hypot(Math.cos(a2) - Math.cos(a), Math.sin(a2) - Math.sin(a)) * r;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(len - 0.08, 0.34, 0.08), M('#ddd4be', { roughness: 0.82 }));
      panel.position.set(mx, 1.12, mz);
      panel.rotation.y = -Math.atan2(Math.sin(a2) - Math.sin(a), Math.cos(a2) - Math.cos(a));
      g.add(panel);
    }
    // 九层塔身（七层视觉 + 收分）
    let yy = 1.6;
    const floors = 7;
    const spireG = new THREE.Group();
    for (let i = 0; i < floors; i++) {
      const w = 3.45 - i * 0.3;
      const fh = i === 0 ? 2.15 : 1.72;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.94, w, fh, 8), i % 2 ? redMat : wallMat);
      body.position.y = yy + fh / 2;
      body.rotation.y = Math.PI / 8;
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      // 每层木柱与阑额
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.99, w * 1.01, 0.16, 8), redMat);
      rail.position.y = yy + fh - 0.05;
      rail.rotation.y = Math.PI / 8;
      g.add(rail);
      // 每面小窗（八面各一扇）
      for (let f = 0; f < 8; f++) {
        const a = (f / 8) * Math.PI * 2 + Math.PI / 8;
        if (f % 2 === 0) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.34, fh * 0.44), winMat);
          win.position.set(Math.sin(a) * (w * 0.975), yy + fh * 0.56, Math.cos(a) * (w * 0.975));
          win.rotation.y = a;
          g.add(win);
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, fh * 0.46, 0.05), redMat);
          bar.position.set(Math.sin(a) * (w * 0.985), yy + fh * 0.56, Math.cos(a) * (w * 0.985));
          bar.rotation.y = a;
          g.add(bar);
        }
      }
      // 八角飞檐
      const rw = w + 2.0 - i * 0.12;
      const roofGeo = new THREE.ConeGeometry(rw, 0.95, 8, 2, true);
      roofGeo.rotateY(Math.PI / 8);
      const roof = new THREE.Mesh(roofGeo, tileMat);
      roof.position.y = yy + fh + 0.38;
      roof.castShadow = true;
      g.add(roof);
      // 檐口环 + 翘角
      const eaveRing = new THREE.Mesh(new THREE.TorusGeometry(rw * 0.985, 0.07, 5, 8), tileMat);
      eaveRing.rotation.x = Math.PI / 2;
      eaveRing.rotation.z = Math.PI / 8;
      eaveRing.position.y = yy + fh + 0.04;
      g.add(eaveRing);
      for (let c = 0; c < 8; c++) {
        const a = (c / 8) * Math.PI * 2 + Math.PI / 8;
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 4), tileMat);
        horn.position.set(Math.cos(a) * rw * 0.95, yy + fh + 0.15, Math.sin(a) * rw * 0.95);
        horn.rotation.z = -Math.cos(a) * 0.6;
        horn.rotation.x = Math.sin(a) * 0.6;
        g.add(horn);
      }
      yy += fh + 0.42;
    }
    // 塔刹（覆钵 + 相轮 + 宝珠）
    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.95, 0.5, 12), goldMat);
    spireBase.position.y = yy + 0.2;
    g.add(spireBase);
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58 - i * 0.075, 0.06, 6, 16), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = yy + 0.55 + i * 0.28;
      g.add(ring);
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.1, 8), goldMat);
    spire.position.y = yy + 2.25;
    spire.castShadow = true;
    g.add(spire);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), goldMat);
    orb.position.y = yy + 3.42;
    g.add(orb);
    // 悬钟架（阁前）
    const bellBeam = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.14, 0.24), redMat);
    bellBeam.position.set(0, 3.28, 5.2);
    g.add(bellBeam);
    const dais = new THREE.Mesh(new THREE.BoxGeometry(2.62, 5.3, 2.64), stoneMat);
    dais.position.set(0, -1.73, 5.86);
    g.add(dais);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 3.2, 8), redMat);
      p.position.set(s * 0.82, 1.65, 5.2);
      p.castShadow = true;
      g.add(p);
      const roofP = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 4), tileMat);
      roofP.position.set(s * 0.82, 3.58, 5.2);
      for (const y of [1.08, 3.09]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(.142, .142, .13, 12), goldMat);
        collar.position.set(s * .82, y, 5.2);
        g.add(collar);
      }
      roofP.rotation.y = Math.PI / 4;
      g.add(roofP);
    }
    // 阁前香炉
    const censer = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.56, 8), goldMat);
    censer.position.set(0, 1.2, 4.5);
    g.add(censer);
    for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [0, 0.4]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.24, 5), goldMat);
      leg.position.set(dx, 0.86, dz + 4.5);
      g.add(leg);
    }
    bakeStatic(g);
    experiences.cloudveil_bell = bellExperience(g, bellBeam, M('#804221'), redMat);
    root.add(g);
    // 塔身窗光呼吸
    updatables.push((t) => {
      winMat.emissiveIntensity = 0.86 + 0.22 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 3.7);
      spireG.rotation.y = t * 0.2;
    });
    // 塔顶金辉（点光）
    const topLight = new THREE.PointLight('#ffd98a', 1.2, 16, 2);
    topLight.position.set(x, y + yy + 2, z);
    root.add(topLight);
  }

  // ==================================================================
  //  4) 天峡高线（东西两山之间，64m 钢索）
  // ==================================================================
  const highline = { start: [P.highlineStart[0], P.highlineStart[1]], end: [P.highlineEnd[0], P.highlineEnd[1]] };
  {
    const [sx, sz] = highline.start;
    const [ex, ez] = highline.end;
    const sy = h(sx, sz), ey = h(ex, ez);
    const topY = sy + 14.5, endY = ey + 14.5;
    const forward = new THREE.Vector3(ex - sx, 0, ez - sz).normalize();
    highline.startPos = new THREE.Vector3(sx, topY, sz).addScaledVector(forward, 1.65);
    highline.endPos = new THREE.Vector3(ex, endY, ez).addScaledVector(forward, -1.65);
    const wood = new THREE.MeshStandardMaterial({ map: plankTexture('hlWood', { base: '#8a6238', dark: '#4a3018', light: '#b88a55', planks: 5, vertical: true }), roughness: 0.86 });
    const roofM = new THREE.MeshStandardMaterial({ map: roofTileTexture('hlRoof', { base: '#3a4350', light: '#66768a', dark: '#1d232c' }), roughness: 0.62, color: '#d8dee6' });
    const stoneBase = new THREE.MeshStandardMaterial({ map: stoneBrickTexture('hlStone', { base: [168, 160, 146], mortar: '#6a6356', moss: 1.2, rows: 4, cols: 3 }), roughness: 0.92 });
    for (const [x, z, y0, label] of [[sx, sz, sy, '西'], [ex, ez, ey, '东']]) {
      const g = new THREE.Group(); g.position.set(x, y0, z);
      // 木构高塔（四柱 + 交叉撑 + 平台 + 歇山小顶）
      for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 14.5, 7), wood);
        leg.position.set(dx, 7.25, dz);
        leg.rotation.z = -dx * 0.018;
        leg.rotation.x = dz * 0.018;
        leg.castShadow = true;
        g.add(leg);
      }
      for (let lv = 0; lv < 4; lv++) {
        const y = 2.0 + lv * 3.5;
        for (const s of [-1.1, 1.1]) {
          const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 5), wood);
          b1.rotation.z = Math.PI / 2; b1.position.set(0, y, s); g.add(b1);
          const b2 = b1.clone(); b2.rotation.z = 0.7; b2.rotation.y = 0; b2.position.set(s, y + 0.8, 0); b2.rotation.x = 0.7; g.add(b2);
        }
        if (lv < 3) {
          for (const s of [-1.1, 1.1]) {
            const d1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 5), wood);
            d1.position.set(0, y + 1.6, s); d1.rotation.z = 0.72; g.add(d1);
            const d2 = d1.clone(); d2.rotation.z = -0.72; g.add(d2);
            const d3 = d1.clone(); d3.rotation.x = 0.72; d3.rotation.z = 0; d3.position.set(s, y + 1.6, 0); g.add(d3);
            const d4 = d3.clone(); d4.rotation.x = -0.72; g.add(d4);
          }
        }
      }
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 3.3), wood);
      plat.position.y = 14.35; plat.castShadow = true; g.add(plat);
      for (const [px2, pz2] of [[-1.5, -1.5], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.05, 6), wood);
        post.position.set(px2, 15.0, pz2);
        g.add(post);
      }
      const roof = new THREE.Mesh(hipRoofGeometry(4.0, 4.0, 1.15, { ridgeRatio: 0.4, curve: 1.3, upturn: 0.45, segU: 10, segV: 6 }), roofM);
      roof.position.y = 17.05; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
      for (const [px2, pz2] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]]) {
        const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.85, 6), wood);
        cp.position.set(px2, 15.9, pz2); g.add(cp);
      }
      // 塔脚石墩
      for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
        const bs = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.4, 8), stoneBase);
        bs.position.set(dx, 0.2, dz);
        g.add(bs);
      }
      bakeStatic(g);
      root.add(g);
    }
    // 悬索桥钢缆 + 扁带（与模拟起点对齐）
    const cableMat = M('#2f3540', { metalness: 0.6, roughness: 0.4 });
    const side = new THREE.Vector3(-forward.z, 0, forward.x);
    const path = Array.from({ length: 33 }, (_, i) => highlinePoint(highline, i / 32));
    for (const off of [-0.6, 0.6]) {
      const curve = new THREE.CatmullRomCurve3(path.map(p => p.clone().addScaledVector(side, off)));
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.035, 6, false), cableMat));
    }
    const band = new THREE.Group();
    const bandMat = M('#e9c46a', { roughness: 0.5 });
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, a.distanceTo(b) + 0.002), bandMat);
      strip.position.lerpVectors(a, b, 0.5);
      strip.lookAt(b);
      band.add(strip);
    }
    const sim = createHighlineWorld();
    for (const cp of sim.checkpoints) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.16), glowMat('#ffbe4b', 1.2));
      highlinePoint(highline, cp.s / sim.LENGTH, marker.position);
      marker.rotation.y = Math.atan2(forward.x, forward.z);
      band.add(marker);
    }
    bakeStatic(band);
    root.add(band);
    highline.midY = highlinePoint(highline, 0.5).y;
    // 跨中垂挂的平安符旗串
    const flagColors = ['#c0392b', '#e9c46a', '#2e86ab', '#e8e2d0'];
    for (let i = 1; i < 12; i++) {
      const k = i / 12;
      const { x: fx, y: fy, z: fz } = highlinePoint(highline, k);
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.3),
        uniqueMat(flagColors[i % flagColors.length], { roughness: 0.75, side: THREE.DoubleSide })
      );
      flag.position.set(fx, fy - 0.18, fz);
      flag.rotation.y = 0.5;
      flag.userData.noBake = true;
      root.add(flag);
    }
  }

  // ---------------- 码头 / 隧道站 ----------------
  const dock = { x: 22, z: 10 };
  {
    const dg = new THREE.Group();
    const baseY = Math.max(h(22, 11), 0.3);
    dg.position.set(22, baseY, 11.2);
    dg.rotation.y = 0.2;
    const deckTex = plankTexture('cvDock', { base: '#9a7044', dark: '#57391c', light: '#c79860', planks: 10 });
    deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
    const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.88 });
    const dockM = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.26, 7.5), deckMat);
    dockM.position.y = 0.28; dockM.castShadow = true; dockM.receiveShadow = true;
    dg.add(dockM);
    walkDecks.push({ group: dg, mesh: dockM, material: 'wood' });
    for (let i = 0; i < 4; i++) {
      for (const s of [-1.25, 1.25]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.4, 7), M('#5a3c22', { roughness: 0.92 }));
        pile.position.set(s, -0.6, 3.1 - i * 2.05);
        dg.add(pile);
      }
    }
    // 木牌楼（小巧）
    for (const s of [-1.15, 1.15]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.8, 7), M('#8f2f26', { roughness: 0.62 }));
      post.position.set(s, 1.65, 3.2);
      post.castShadow = true;
      dg.add(post);
      const { x, z } = dg.localToWorld(post.position.clone());
      dockPosts.push({ t: 'c', x, z, r: 0.12 });
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 0.24), M('#8f2f26', { roughness: 0.62 }));
    beam.position.set(0, 2.65, 3.2);
    dg.add(beam);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.58, 4), new THREE.MeshStandardMaterial({ map: roofTileTexture('cvDockRoof', { base: '#3c4654', light: '#67768a', dark: '#1f2630' }), roughness: 0.62 }));
    rf.rotation.y = Math.PI / 4;
    rf.position.set(0, 3.05, 3.2);
    dg.add(rf);
    const sTex = makeLabelTexture('云阙古洲', { bg: '#3a2618', fg: '#ffe6a8', w: 512, h: 128, border: '#d8a83a' });
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.52), new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.55, side: THREE.DoubleSide }));
    sf.position.set(0, 2.4, 3.34);
    dg.add(sf);
    bakeStatic(dg, { except: [dockM] });
    root.add(dg);
    // 码头挂灯
    const dlMat = uniqueMat('#ffcf7a', { emissive: '#ffb040', emissiveIntensity: 1.6, roughness: 0.4 });
    for (const s of [-1.0, 1.0]) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), dlMat);
      lan.position.set(22 + s * 1.0, baseY + 2.9, 11.2 + 3.2);
      root.add(lan);
    }
  }

  // 动画：灯笼呼吸 + 河灯漂移 + 锦鲤游弋
  updatables.push((t) => {
    for (let i = 0; i < lanternMats.length; i++) {
      lanternMats[i].emissiveIntensity = 1.3 + 0.45 * Math.sin(t * 1.7 + i * 0.8);
    }
    for (const ll of riverLanterns) {
      const u = ll.group.userData;
      ll.group.position.x = P.pond.x + u.x + .09 * Math.sin(t * .46 + u.ph);
      ll.group.position.z = P.pond.z + u.z + .063 * Math.cos(t * .38 + u.ph);
      ll.group.position.y = pondY + .019 + Math.sin(t * 1.5 + u.ph) * .008;
      ll.group.rotation.y = u.ph + t * .12;
      ll.core.material.emissiveIntensity = 1.7 + 0.5 * Math.sin(t * 2.2 + u.ph);
    }
    for (const k of kois) {
      const u = k.userData;
      const a = u.a + t * u.sp;
      k.position.x = P.pond.x + Math.cos(a) * u.rr;
      k.position.z = P.pond.z + Math.sin(a) * u.rr;
      k.position.y = pondY - .083 + .014 * Math.sin(3 * a);
      k.rotation.y = -a - Math.PI / 2;
    }
  });

  const projects = [
    {
      key: 'cloudveil_lantern', name: '点亮河灯', icon: '🏮', type: 'experience', reward: 20,
      desc: '在古街河畔放一盏许愿灯',
      x: P.pond.x, z: P.pond.z, radius: 3.4, bg: '#c94a35', fg: '#fff3d6', ring: '#ffd166',
    },
    {
      key: 'cloudveil_tea', name: '云雾品茶', icon: '🍵', type: 'experience', reward: 20,
      desc: '在茶亭品尝新采山茶',
      x: P.tea.x, z: P.tea.z - 2.25, radius: 2.85, bg: '#4f7a4a', fg: '#f4ffea', ring: '#cfe8a0',
    },
    {
      key: 'cloudveil_bell', name: '撞响云阙钟', icon: '🔔', type: 'experience', reward: 25,
      desc: '登阁撞钟，钟声传遍全岛',
      x: P.pagoda.x, z: P.pagoda.z + 7.84, radius: 2.6, bg: '#8a6a2f', fg: '#fff3d6', ring: '#ffe08a',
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
    spawn: { x: P.spawn.x, z: P.spawn.z, yaw: P.spawn.yaw, pitch: 0.02 },
    station: { x: P.station.x, z: P.station.z, yaw: P.station.yaw },
    projects, experiences, walkDecks,
    obstacles: [
      [2.6, 12.2, 3.2], [7.4, 13.6, 3.0], [-7.6, 15.5, 3.2], [-2.4, 13.2, 3.0], [18.2, 11.6, 2.3],
      [7.2, 9.0, 2.7], [14, 12, 2.9], [0, -17, 4.2], [-8.2, -1.6, 2.0], [7.4, -3.4, 2.0],
    ],
    colliders: [
      { t: 'r', x: 2.6, z: 12.2, hx: 2.65, hz: 2.1, rot: 0.16 },
      { t: 'r', x: 7.4, z: 13.6, hx: 2.45, hz: 2.05, rot: -0.1 },
      { t: 'r', x: -7.6, z: 15.5, hx: 2.75, hz: 2.15, rot: -0.2 },
      { t: 'r', x: -2.4, z: 13.2, hx: 2.65, hz: 2.1, rot: 0.34 },
      { t: 'r', x: 18.2, z: 11.6, hx: 1.9, hz: 1.68, rot: -0.15 },
      // 河灯水池与石栏
      { t: 'c', x: 7.2, z: 9.0, r: 2.05 },
      // 古街牌坊立柱
      { t: 'c', x: 16.4 + Math.cos(-0.5) * 1.8, z: 7.6 - Math.sin(-0.5) * 1.8, r: 0.32 },
      { t: 'c', x: 16.4 - Math.cos(-0.5) * 1.8, z: 7.6 + Math.sin(-0.5) * 1.8, r: 0.32 },
      // 茶亭
      { t: 'c', x: 14, z: 12, r: 2.05 },
      // 云阙阁台基
      { t: 'c', x: 0, z: -17, r: 5.9 },
      { t: 'r', x: P.pagoda.x, z: P.pagoda.z + 5.86, hx: 1.31, hz: 1.32, rot: 0 },
      // 天峡钢索两端塔架
      { t: 'c', x: -8.2, z: -1.6, r: 1.8 },
      { t: 'c', x: 7.4, z: -3.4, r: 1.8 },
      ...dockPosts,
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
