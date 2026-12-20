import * as THREE from 'three';
import { highlinePoint } from './sport.js';
import { createHighlineWorld } from './extreme.js';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { createRng } from '../../shared/core/rng.js';
import {
  M, uniqueMat, canvasTex, roofTileTexture, plasterTexture, stoneBrickTexture, plankTexture,
  groundPathTexture, pavingTexture, bakeStatic, hipRoofGeometry, octagonalRoofGeometry, addRoofDetails,
  ropeBetween,
} from '../../shared/island-kit/kit.js';
import {
  scatterSpots, createConifers, createBroadleafForest, createBambooGrove,
  createGrassTufts, createFlowerField, createRockScatter, createCloudBank,
} from '../../shared/island-kit/nature.js';
import {
  lanternExperience, teaExperience, bellExperience,
  gardenViewExperience, stoneGardenExperience, printExperience, kunquExperience,
} from './experiences.js';
import { createCloudveilCrowd } from './crowd.js';
import { META } from './meta.js';
import { potteryWheel, shadowPlay } from './crafts.js';
import { buildRibbon, samplePath } from '../../shared/core/pathBuilder.js';

/* ================================================================== */
/*  云阙古洲 CLOUDVEIL HERITAGE —— 人文古迹主题                          */
/*  灯笼古街 / 茶山梯田 / 云阙阁 / 天峡高线                              */
/* ================================================================== */

const h = (x, z) => islandHeightAt('cloudveil', x, z);

// 同一批木料、青瓦和錾石在阁、牌坊与沿街店面复用；不改动全局 M 缓存。
function heritageMaterials() {
  const finish = (color, kind, repeat, opts = {}) => applySurface(
    uniqueMat(color, opts), kind, { repeat, strength: 0.8 },
  );
  return {
    red: finish('#913c2b', 'wood', [1, 2.6]),
    timber: finish('#63402c', 'wood', [1, 2.2]),
    dark: finish('#402a21', 'wood', [1, 1.5]),
    bronze: finish('#b78b4c', 'metal', [1, 1], { metalness: 0.55, roughness: 0.46 }),
    stone: finish('#bbb5a5', 'stone', [2, 1], { roughness: 0.89 }),
    masonry: finish('#ede8dc', 'stone', [3, 2], {
      roughness: 0.94,
      map: stoneBrickTexture('cvStone', { base: [155, 151, 135], mortar: '#635e52', moss: 0.85, rows: 4, cols: 7 }),
    }),
    tile: finish('#deded8', 'rock', [2, 2], {
      map: roofTileTexture('cvRoof', { base: '#495158', light: '#6c7679', dark: '#272e32' }), roughness: 0.67,
    }),
    white: finish('#f5f0e5', 'stone', [2, 1.4], { map: plasterTexture('cvWhite', { base: '#ede3cd' }), roughness: 0.91 }),
    ochre: finish('#f6eee2', 'stone', [2, 1.4], { map: plasterTexture('cvOchre', { base: '#d6bd97' }), roughness: 0.91 }),
    paper: uniqueMat('#dfbd86', { emissive: '#f9a44c', emissiveIntensity: 0.36, roughness: 0.9 }),
    ceramic: M('#375658', { roughness: 0.28 }),
    clay: M('#955b41', { roughness: 0.82 }),
  };
}

const unitBox = new THREE.BoxGeometry();
function part(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function block(g, mat, x, y, z, w, height, d) {
  const mesh = part(g, unitBox, mat, x, y, z);
  mesh.scale.set(w, height, d);
  return mesh;
}

// 局部 +Z 朝外。坐斗承短栱，出跳挑梁托住最上层横枋。
function bracket(g, m, x, y, z, reach, lift) {
  block(g, m.dark, x, y - 0.29, z + 0.05, 0.22, 0.15, 0.22);
  block(g, m.red, x, y - 0.185, z + 0.08, 0.48, 0.09, 0.18);
  const arm = block(g, m.timber, x, y - 0.105 + lift / 2, z + reach / 2,
    0.15, 0.14, Math.hypot(reach, lift) + 0.16);
  arm.rotation.x = -Math.atan2(lift, reach);
  block(g, m.red, x, y + lift - 0.035, z + reach, 0.38, 0.11, 0.16);
}

// 窗纸在外框内退进，心屉细棂与加厚的下槛分出虚实。
function lattice(g, m, x, y, z, w, height, paper, fine) {
  part(g, new THREE.PlaneGeometry(w, height), paper, x, y, z + 0.015);
  for (const side of [-1, 1]) {
    block(g, m.dark, x + side * w / 2, y, z + 0.035, 0.065, height, 0.075);
    block(g, m.dark, x, y + side * height / 2, z + 0.045, w + 0.14, 0.075, side < 0 ? 0.15 : 0.095);
  }
  const n = fine ? 4 : 2;
  for (let i = 1; i < n; i++) {
    block(g, m.timber, x + w * (i / n - 0.5), y, z + 0.04, 0.032, height, 0.04);
  }
  block(g, m.timber, x, y + height * 0.22, z + 0.04, w, 0.035, 0.042);
  if (fine) block(g, m.timber, x, y - height * 0.25, z + 0.04, w, 0.032, 0.042);
}

function turned(profile, segments = 10) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
const lanternShape = turned([[0.55, -1.12], [0.89, -0.8], [1, -0.34], [1, 0.34], [0.89, 0.8], [0.55, 1.12]]);
const lampCap = new THREE.CylinderGeometry(0.61, 0.61, 0.21, 8);
function paperLantern(g, m, paper, x, y, z, r, drop) {
  part(g, lanternShape, paper, x, y, z).scale.setScalar(r);
  for (const s of [-1, 1]) part(g, lampCap, m.dark, x, y + s * r * 1.13, z).scale.setScalar(r);
  block(g, m.dark, x, y + 1.2 * r + drop / 2, z, 0.013, drop, 0.013);
  block(g, m.red, x, y - 1.66 * r, z, 0.036, r, 0.036);
}

// 檐廊内的木案和高低不同的陶器，不占用街道或门槛。
function shopGoods(g, m, w, d, wares) {
  const x = -w * 0.32, z = d / 2 + 0.23, span = w * 0.25;
  block(g, m.timber, x, 0.56, z, span, 0.065, 0.38);
  for (const s of [-1, 1]) {
    block(g, m.dark, x + s * span * 0.39, 0.28, z, 0.06, 0.56, 0.29);
  }
  block(g, m.timber, x, 0.18, z, span * 0.82, 0.045, 0.28);
  const jar = turned([[0.105, 0], [0.14, 0.19], [0.13, 0.26], [0.072, 0.31], [0.085, 0.35], [0.058, 0.35], [0.053, 0.26], [0, 0.26]]);
  const cup = turned([[0.04, 0], [0.078, 0.09], [0.067, 0.09], [0.04, 0.025], [0, 0.025]], 8);
  part(g, jar, m.ceramic, x - span * 0.24, 0.592, z);
  if (wares === 'lamps') {
    block(g, m.dark, x + 0.11, 0.81, z, 0.025, 0.44, 0.025);
    block(g, m.dark, x + 0.11, 1.02, z, 0.36, 0.025, 0.025);
  }
  for (const i of [0, 1]) {
    if (wares === 'lamps') paperLantern(g, m, m.cream, x + i * 0.22, 0.84, z, 0.094, 0.07);
    else if (wares === 'tea') part(g, cup, m.stone, x + i * 0.18 + 0.035, 0.592, z + i * 0.07);
    else part(g, jar, i ? m.ceramic : m.clay, x + i * 0.23 + 0.04, 0.592, z).scale.setScalar(0.62 + 0.18 * i);
  }
  part(g, jar, m.clay, w * 0.33, 0, z).scale.setScalar(1.36);
  part(g, jar, m.ceramic, w * 0.33 - 0.34, 0, z + 0.04).scale.setScalar(0.85);
}

function chineseHall(hall, m) {
  const { x, z, w, rot, storeys, name, wares } = hall;
  const base = new THREE.Group(), g = new THREE.Group();
  // 门脸朝向北侧街道，门槛内退给踏步留位，全部留在原碰撞矩形内。
  base.rotation.y = rot + Math.PI;
  const d = hall.d - 0.38;
  g.position.z = -0.19;
  base.add(g);
  const ground = (u, v) => {
    const p = new THREE.Vector3(u, 0, v).applyEuler(base.rotation);
    return h(x + p.x, z + p.z);
  };
  const samples = [];
  for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) {
    samples.push(ground(u * (w / 2 + 0.28), v * (hall.d / 2 + 0.4)));
  }
  const floor = Math.max(...samples) + 0.12, baseH = floor - Math.min(...samples) + 0.24;
  base.position.set(x, floor, z);
  block(g, m.masonry, 0, -baseH / 2 - 0.06, -0.1, w + 0.42, baseH, d + 0.28);
  block(g, m.stone, 0, -0.075, -0.125, w + 0.54, 0.15, d + 0.35);
  const tread = floor - ground(0, hall.d / 2 + 0.42);
  const steps = THREE.MathUtils.clamp(Math.ceil(tread / 0.245), 1, 5);
  for (let i = 0; i < steps; i++) {
    const top = -tread * i / steps;
    block(g, m.stone, 0, (top - baseH) / 2, d / 2 + 0.05 + (i + 0.5) * 0.75 / steps,
      Math.min(w * 0.43, 1.54), baseH + top, 0.75 / steps);
  }
  for (const sign of [-1, 1]) {
    const wing = (w + 0.48 - Math.min(w * 0.43, 1.54)) / 2;
    const center = sign * (w + 0.48 - wing) / 2;
    block(g, m.masonry, center, -baseH / 2 - 0.06, d / 2 + 0.22, wing - 0.04, baseH, 0.38);
    block(g, m.stone, center, -0.075, d / 2 + 0.24, wing, 0.15, 0.38);
  }
  const wood = storeys === 2 ? m.red : m.timber;
  let y = 0;
  for (let s = 0; s < storeys; s++) {
    const width = s ? w * 0.82 : w, depth = s ? d * 0.81 : d;
    const hh = s ? 2.12 : hall.h, eave = y + hh + 0.13;
    const upper = s === storeys - 1;
    block(g, hall.wall, 0, y + hh / 2, 0, width, hh + 0.08, depth);
    block(g, wood, 0, y + 0.1, 0, width + 0.12, 0.18, depth + 0.12);
    block(g, wood, 0, y + hh - 0.075, 0, width + 0.18, 0.24, depth + 0.18);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * width / 2, pz = sz * depth / 2;
      part(g, new THREE.CylinderGeometry(0.086, 0.1, hh, 8), wood, px, y + hh / 2, pz);
      block(g, s ? m.dark : m.stone, px, y + 0.11, pz, 0.255, 0.22, 0.255);
    }
    for (let side = 0; side < 4; side++) {
      const facade = new THREE.Group();
      facade.rotation.y = side * Math.PI / 2;
      g.add(facade);
      const span = side % 2 ? depth : width, out = (side % 2 ? width : depth) / 2;
      block(facade, m.dark, 0, eave - 0.095, out + 0.25, span + 0.56, 0.11, 0.13);
      for (const sign of [-1, 1]) bracket(facade, m, sign * (span / 2 - 0.14), eave - 0.11, out, 0.25, 0.04);
      if (side) {
        lattice(facade, m, 0, y + hh * 0.53, out, span * 0.46, hh * 0.39, m.paper, side !== 2);
        continue;
      }
      for (const sign of [-1, 1]) {
        lattice(g, m, sign * width * 0.323, y + hh * 0.52, out, width * 0.245, hh * 0.42, m.paper, true);
        block(g, wood, sign * width * 0.173, y + hh / 2, out + 0.05, 0.105, hh, 0.115);
        paperLantern(g, m, storeys === 2 ? m.scarlet : m.cream, sign * width * 0.39, eave - 0.49, out + 0.29, 0.16, 0.2);
      }
      if (s) lattice(g, m, 0, y + hh * 0.52, out, width * 0.26, hh * 0.42, m.paper, true);
      else {
        const doorW = Math.min(1.18, width * 0.31);
        block(g, m.dark, 0, 1, out + 0.03, doorW + 0.105, 2, 0.085);
        block(g, m.stone, 0, 0.055, out + 0.14, doorW + 0.14, 0.11, 0.28);
        for (const sign of [-1, 1]) {
          const dx = sign * doorW * 0.25;
          block(g, wood, dx, 1, out + 0.075, doorW / 2 - 0.018, 1.85, 0.06);
          lattice(g, m, dx, 1.42, out + 0.105, doorW * 0.38, 0.72, m.paper, false);
          block(g, m.bronze, sign * 0.068, 0.9, out + 0.12, 0.045, 0.15, 0.045);
          block(g, m.dark, dx, 0.24, out + 0.11, doorW / 2 - 0.018, 0.075, 0.04);
        }
        const label = makeLabelTexture(name, { bg: '#30251d', fg: '#ebcf91', w: 384, h: 120, border: '#b79152' });
        block(g, m.dark, 0, 2.21, out + 0.16, 1.38, 0.435, 0.1);
        part(g, new THREE.PlaneGeometry(1.3, 0.39), M('#ffffff', { map: label }), 0, 2.21, out + 0.216);
      }
    }
    const roofW = width + 0.84, roofD = depth + 1.12;
    const rh = upper ? depth * 0.39 : 0.88;
    const options = { ridgeRatio: 0.48, curve: 1.5, upturn: 0.22, segV: 4, tilePitch: 0.245 };
    const roof = part(g, hipRoofGeometry(roofW, roofD, rh, options), m.tile, 0, eave, 0);
    if (upper) addRoofDetails(roof, roofW, roofD, rh, m.tile, options);
    y += hh + 0.34;
  }
  shopGoods(g, m, w, d, wares);
  return base;
}

// 柴窑朝街开火门，右侧木架上的坯体按层由素胎到青釉。
function kilnAndRack(g, m) {
  const brick = applySurface(uniqueMat('#e2ac86', { map: m.masonry.map, roughness: .94 }), 'stone');
  const dome = turned([[.75, 0], [.73, .67], [.68, .9], [.54, 1.14], [.32, 1.31], [0, 1.33]], 24);
  part(g, dome, brick, -1.43, 0, -.17);
  block(g, brick, -1.43, 1.7, -.47, .42, 1.25, .42);
  block(g, m.dark, -1.43, 2.31, -.47, .52, .09, .52);
  const fire = part(g, new THREE.CircleGeometry(.325, 18, 0, Math.PI), new THREE.MeshBasicMaterial({
    map: canvasTex('cv-kiln', 128, 128, ctx => {
      const ember = ctx.createRadialGradient(64, 64, 5, 64, 64, 64);
      ember.addColorStop(0, '#ffd870'); ember.addColorStop(.4, '#dc501c'); ember.addColorStop(1, '#27120e');
      ctx.fillStyle = ember; ctx.fillRect(0, 0, 128, 128);
    }),
  }), -1.43, .2, .59);
  for (let i = 0; i < 11; i++) {
    const a = (i + .5) * Math.PI / 11;
    block(g, m.clay, -1.43 + .395 * Math.cos(a), fire.position.y + .395 * Math.sin(a), .56, .17, .117, .32).rotation.z = a;
  }
  block(g, m.stone, -1.43, .095, .55, 1.08, .19, .54);
  for (let i = 0; i < 5; i++) {
    part(g, new THREE.CylinderGeometry(.038, .049, .43, 7), m.dark, -1.64 + i * .1, .23, .71 + .03 * (i % 2)).rotation.x = Math.PI / 2;
  }
  const jar = turned([[.105, 0], [.14, .12], [.17, .26], [.145, .33], [.07, .38], [.08, .43], [.058, .43], [.051, .37], [0, .29]], 14);
  for (const x of [.59, 2.12]) for (const z of [-.8, -.35]) block(g, m.dark, x, 1, z, .07, 2, .07);
  for (let tier = 0; tier < 3; tier++) {
    const top = .24 + tier * .58;
    block(g, m.timber, 1.36, top - .03, -.575, 1.76, .06, .55);
    for (let i = 0; i < 4; i++) {
      const pot = part(g, jar, tier === 2 && i % 2 ? m.ceramic : m.clay, .79 + i * .38, top, -.56);
      pot.scale.y = [1.08, .62, .88][(tier + i) % 3];
    }
  }
  block(g, m.timber, 0, .665, .52, 1.61, .11, 1.19);
  for (const x of [-.65, .65]) for (const z of [.09, .95]) block(g, m.dark, x, .32, z, .11, .64, .11);
}

function stageDrapes(g, m) {
  const brocade = applySurface(uniqueMat('#922122', { side: THREE.DoubleSide, roughness: .96 }), 'fabric', { repeat: [1, 3] });
  block(g, m.dark, 0, .35, .59, 4.65, .7, .45);
  block(g, m.red, 0, .62, .84, 4.69, .14, .12);
  block(g, m.bronze, 0, .7, .84, 4.7, .028, .13);
  for (const side of [-1, 1]) {
    const folds = new THREE.PlaneGeometry(.69, 2.4, 24, 10);
    const p = folds.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), gather = Math.exp(-5 * (y + .28) ** 2);
      p.setXYZ(i, x * (1 - gather * .6) + side * gather * .15, y, .075 * Math.cos(x * 38));
    }
    folds.computeVertexNormals();
    part(g, folds, brocade, side * 1.96, 1.32, .99);
    block(g, m.bronze, side * 2.11, 1.04, .99, .35, .085, .19);
    block(g, m.timber, side * 1.78, 1.55, .58, .08, 1.76, .11);
  }
  // 幕后灯架；烘暖的幕布与影偶投影不需要实时阴影贴图。
  block(g, m.dark, 0, 1.15, -.92, .085, 2.3, .085);
  block(g, m.bronze, 0, 1.24, -.84, .43, .055, .36);
  paperLantern(g, m, m.cream, 0, 1.48, -.74, .175, .6);
  block(g, m.dark, 0, 2.29, -.8, .1, .08, .45);
}

function craftPavilion({ footprint: { x, z, hx, hz, rot }, pottery, project, post }, m, shops) {
  const g = new THREE.Group();
  g.name = project.key;
  g.rotation.y = rot;
  let floor = 0;
  for (const u of [-hx, 0, hx]) for (const v of [-hz, 0, hz]) {
    const p = new THREE.Vector3(u, 0, v).applyEuler(g.rotation);
    floor = Math.max(floor, h(x + p.x, z + p.z));
  }
  g.position.set(x, floor + .13, z);
  block(g, pottery ? m.stone : m.timber, 0, -.08, 0, hx * 2, .16, hz * 2);
  if (pottery) {
    block(g, m.masonry, 0, -.44, 0, 5.06, .63, 2.29);
    block(g, m.ochre, 0, 1.32, -1.11, 4.86, 2.64, .13);
    kilnAndRack(g, m);
  } else {
    for (const u of [-2.3, 0, 2.3]) for (const v of [-.98, .98]) {
      block(g, m.dark, u, -.77, v, .21, 1.4, .21);
    }
    stageDrapes(g, m);
  }
  for (const side of [-1, 1]) {
    for (const v of [-1.02, 1.02]) {
      block(g, m.red, side * 2.39, 1.39, v, .17, 2.78, .17);
      block(g, m.stone, side * 2.39, .11, v, .32, .22, .32);
    }
    bracket(g, m, side * 2.39, 2.76, 1, .39, .09);
    block(g, m.timber, side * 2.39, 2.57, 1.2, .17, .13, .43);
    block(g, m.dark, 0, 2.62, side * 1.02, 5.16, .29, .24);
    paperLantern(g, m, m.scarlet, side * 2.04, 2.07, 1.36, .17, .28);
  }
  block(g, m.dark, 0, 2.57, 1.36, 4.89, .095, .1);
  const roof = part(g, hipRoofGeometry(5.94, 3.36, 1.03, { ridgeRatio: .54, upturn: .25, segV: 4 }), m.tile, 0, 2.79, 0);
  addRoofDetails(roof, 5.94, 3.36, 1.03, m.tile, { ridgeRatio: .54, upturn: .25 });
  const sign = M('#fff', { map: makeLabelTexture(project.name, { bg: '#30231c', fg: '#ffdc94', border: '#c19354' }) });
  block(g, m.dark, 0, 2.59, 1.416, 2.14, .54, .14);
  part(g, new THREE.PlaneGeometry(2.06, .49), sign, 0, 2.59, 1.494);
  const base = h(post.x, post.z);
  block(shops, m.stone, post.x, base + .06, post.z, .29, .36, .29);
  block(shops, m.timber, post.x, base + .96, post.z, .1, 1.92, .1);
  block(shops, m.dark, post.x, base + 1.59, post.z, .15, .41, 1.43);
  part(shops, new THREE.PlaneGeometry(1.37, .35), sign, post.x + .08, base + 1.59, post.z).rotation.y = Math.PI / 2;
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
    garden: { x: -13.2, z: -8.2 },
    stoneGarden: { x: -22.8, z: -6.2 },
    print: { x: -29.0, z: 5.4 },
    kunqu: { x: 8.8, z: -18.2 },
  };
  // 入口在路心；铺面沿朝向退到路外，模型、植被留白和实体共用这组落位。
  const crafts = META.zones.flatMap(zone => zone.projects)
    .filter(p => p.key === 'cloudveil_pottery' || p.key === 'cloudveil_shadow')
    .map(project => {
      const pottery = project.key === 'cloudveil_pottery';
      const rot = pottery ? Math.PI : Math.PI / 2;
      const x = project.x - Math.sin(rot) * 2.55, z = project.z - Math.cos(rot) * 2.55;
      const post = { t: 'r', x: project.x + 2.25, z: project.z - 1.88, hx: .14, hz: .71, rot: 0 };
      return { project, pottery, post, footprint: { t: 'r', x, z, hx: 2.6, hz: 1.2, rot } };
    });
  const avoidSpots = [
    ...crafts.flatMap(({ footprint, post }) => [
      { x: footprint.x, z: footprint.z, r: 4.5 }, { x: post.x, z: post.z, r: 1.85 },
    ]),
    { x: 16.4, z: 7.6, r: 6.0 }, { x: 7.2, z: 9.0, r: 4.2 }, { x: 14, z: 12, r: 6.2 },
    { x: 0, z: -17, r: 6.4 }, { x: 2, z: 12, r: 5.0 }, { x: 6.5, z: 13, r: 4.6 },
    { x: -7.6, z: 15.5, r: 4.0 }, { x: -2.5, z: 12.6, r: 4.0 }, { x: 21, z: 9.6, r: 4.2 },
    { x: 18.4, z: 8.3, r: 3.0 }, { x: -8.2, z: -1.6, r: 3.6 }, { x: 7.4, z: -3.4, r: 3.6 },
    { x: P.garden.x, z: P.garden.z, r: 5.2 }, { x: P.stoneGarden.x, z: P.stoneGarden.z, r: 4.4 },
    { x: P.print.x, z: P.print.z, r: 3.6 }, { x: P.kunqu.x, z: P.kunqu.z, r: 4.0 },
    { x: -13.2, z: -8.2, r: 8.0 }, { x: -18.7, z: -7.8, r: 4.0 },
  ];
  // 园林主轴 + 环湖游线 + 分区支路；所有景点共用这份路线数据。
  const streets = [
    [[22, 10], [19.5, 8.8], [17.4, 8.0], [15.4, 7.0], [13.2, 7.2], [11.2, 8.2], [9.4, 8.8], [7.2, 9.2], [5.0, 10.2], [2.4, 11.0], [0, 9.3], [-3, 9.5], [-6.4, 11.3], [-9.6, 11.6],
      ...crafts.map(({ project: { x, z } }) => [x, z]).sort((a, b) => b[0] - a[0])],
    // 入园迎宾轴，贯穿古街、水院与北阁
    [[16.6, 13.4], [14.2, 11.7], [11.2, 9.8], [7.6, 7.5], [3.2, 4.2], [-1.5, 0.2], [-6.1, -4.0], [-10.2, -6.7], [-13.2, -8.2]],
    // 留园水院环湖步道，西侧接假山园，东侧接北阁登高路
    [[-18.7, -7.8], [-16.3, -10.2], [-13.2, -12.1], [-9.5, -12.4], [-6.7, -10.4], [-7.5, -6.8], [-10.8, -4.8], [-14.8, -5.1], [-18.7, -7.8]],
    [[-13.2, -8.2], [-16.7, -7.0], [-20.1, -6.0], [-22.8, -6.2], [-25.7, -7.7]],
    // 西侧苏作工坊支路
    [[-9.6, 11.6], [-14.5, 10.6], [-19.3, 9.2], [-24.2, 7.2], [-29.0, 5.4]],
    // 北阁与水榭之间的曲桥游线
    [[-1.5, 0.2], [0.1, -4.4], [2.8, -9.0], [5.9, -13.2], [8.8, -18.2], [0, -17]],
    [[5.0, 10.2], [3.6, 8.0], [2.6, 5.6], [1.4, 2.4], [0.4, -2.0], [0, -7], [0, -12.4]],
    [[13.2, 7.2], [14.6, 9.0], [15.6, 11.0], [16.6, 13.4]],
    [[11.2, 8.2], [9.6, 6.4], [7.0, 4.4], [4.2, 2.4], [1.8, -0.6], [0.4, -1.4]],
    [[0, 9.3], [-3.6, 7.65], [-6.4, 5.0], [-8.0, 2.4], [-9.6, -0.8], [-8.2, -1.6]],
    [[0.4, -2.0], [-4, -3.6], [-7.6, -3.2], [-9.6, -0.8]],
    [[7.4, -3.4], [4.4, -4.4], [0.4, -4.6], [-4, -3.6]],
  ];
  const streetSamples = streets.map(line => samplePath(line, 8));
  const nearStreet = (x, z, gap = 1.4) => {
    for (const pts of streetSamples) {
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

  // ---------------- 园路游客 ----------------
  const crowd = createCloudveilCrowd({
    paths: streets.filter((line) => line.length >= 4).map((line) => line.map(([x, z]) => [x, z])),
  });
  root.add(crowd);
  updatables.push((t, dt) => crowd.userData.update(t, dt));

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
  const materials = heritageMaterials();
  {
    const { tile: tileMat, dark: woodDark, masonry: stoneBase, white, ochre } = materials;
    for (const mat of [stoneBase, white]) mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
    const silk = canvasTex('cvLanternSilk', 256, 128, (ctx, w, height) => {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#a36b4f'); grad.addColorStop(0.45, '#fff7dd'); grad.addColorStop(1, '#ab7454');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, height);
      ctx.fillStyle = 'rgba(69,31,11,0.35)';
      for (let j = 0; j < height; j += 8) ctx.fillRect(0, j, w, 1.5);
      for (let i = 0; i < w; i += 32) ctx.fillRect(i, 0, 2, height);
    });
    const silkMat = (color, emissive) => uniqueMat(color, { map: silk, emissiveMap: silk, emissive, emissiveIntensity: 0.8, roughness: 0.9 });
    materials.scarlet = silkMat('#c5412b', '#ec461c');
    materials.cream = silkMat('#edc48a', '#ff9e41');
    lanternMats.push(materials.scarlet, materials.cream);

    const hallDefs = [
      { x: 2.6, z: 12.2, w: 4.2, d: 3.2, h: 2.68, storeys: 2, wall: white, rot: 0.16, name: '古街茶肆', wares: 'tea' },
      { x: 7.4, z: 13.6, w: 3.8, d: 3.1, h: 2.61, storeys: 1, wall: ochre, rot: -0.1, name: '灯笼坊', wares: 'lamps' },
      { x: -7.6, z: 15.5, w: 4.4, d: 3.3, h: 2.78, storeys: 2, wall: white, rot: -0.2, name: '云阙客栈', wares: 'tea' },
      { x: -2.4, z: 13.2, w: 4.2, d: 3.2, h: 2.65, storeys: 1, wall: ochre, rot: 0.34, name: '南渡码头', wares: 'jars' },
      { x: 18.2, z: 11.6, w: 2.9, d: 2.45, h: 2.58, storeys: 1, wall: white, rot: -0.15, name: '云阙酒家', wares: 'jars' },
    ];
    const shops = new THREE.Group();
    shops.name = 'cloudveil-shops';
    for (const hd of hallDefs) shops.add(chineseHall(hd, materials));
    for (const site of crafts) {
      site.venue = craftPavilion(site, materials, shops);
      shops.add(site.venue);
    }
    bakeStatic(shops);
    // 静态铺面已和古街合批；只把需活动的陶轮、影偶等挂回各自的局部坐标系。
    for (const { venue, pottery, project } of crafts) {
      experiences[project.key] = pottery ? potteryWheel(venue, materials) : shadowPlay(venue);
    }
    root.add(shops);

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
      const redP = materials.red;
      const stoneP = materials.stone;
      for (const s of [-1, 1]) {
        // 柱础
        const foot = new THREE.Vector3(s * 1.8, 0, 0).applyEuler(g.rotation);
        const low = h(fx + foot.x, fz + foot.z) - fy - 0.2;
        block(g, stoneP, s * 1.8, (0.42 + low) / 2, 0, 0.56, 0.42 - low, 0.56);
        const pill = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 12), redP);
        pill.position.set(s * 1.8, 2.6, 0);
        pill.castShadow = true;
        g.add(pill);
        part(g, new THREE.CylinderGeometry(0.18, 0.24, 0.17, 10), stoneP, s * 1.8, 0.49, 0);
        block(g, woodDark, s * 1.54, 3.72, 0, 0.14, 0.83, 0.16).rotation.z = s * 0.72;
        bracket(g, materials, s * 1.8, 4.83, 0, 0.4, 0.03);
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
        ctx.fillStyle = '#294848'; ctx.fillRect(0, 0, w, hh);
        ctx.strokeStyle = '#ba9354'; ctx.lineWidth = 4;
        ctx.strokeRect(5, 5, w - 10, hh - 10);
        for (let i = 0; i < 6; i++) {
          ctx.save(); ctx.translate(46 + 84 * i, hh / 2); ctx.rotate(Math.PI / 4);
          ctx.strokeRect(-24, -24, 48, 48); ctx.strokeRect(-14, -14, 28, 28); ctx.restore();
        }
      });
      const bandMat = M('#ffffff', { map: caiTex });
      for (const dir of [1, -1]) {
        const band = part(g, new THREE.PlaneGeometry(3.4, 0.34), bandMat, 0, 4.3, dir * 0.14);
        if (dir < 0) band.rotation.y = Math.PI;
        block(g, woodDark, 0, 4.81, dir * 0.39, 4.5, 0.16, 0.16);
      }
      // 上檐由短楼身托住，不让两层屋面互相穿插。
      block(g, redP, 0, 5.23, 0, 2.95, 0.61, 0.53);
      for (const [w, d, rh, y, ratio] of [[5.4, 1.7, 0.53, 4.91, 0.63], [3.65, 1.22, 0.55, 5.56, 0.56]]) {
        const options = { ridgeRatio: ratio, curve: 1.45, upturn: 0.21, segV: 3, tilePitch: 0.22 };
        const roof = part(g, hipRoofGeometry(w, d, rh, options), tileMat, 0, y, 0);
        if (y > 5) addRoofDetails(roof, w, d, rh, tileMat, options);
      }
      // 匾额
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.68), new THREE.MeshStandardMaterial({
        map: makeLabelTexture('云阙古洲', { bg: '#3a2618', fg: '#ffe6a8', w: 512, h: 140, border: '#d8a83a' }),
        side: THREE.DoubleSide, roughness: 0.55,
      }));
      board.position.set(0, 4.3, 0.29);
      g.add(board);
      const bb = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.8, 0.1), woodDark);
      bb.position.set(0, 4.3, 0.22);
      g.add(bb);
      for (const s of [-1, 1]) {
        paperLantern(g, materials, materials.scarlet, s * 1.21, 3.47, 0.2, 0.235, 0.23);
      }
      bakeStatic(g);
      root.add(g);
    }

    // 街边灯笼串（沿主街两侧的立柱 + 悬链小灯）
    {
      const strands = new THREE.Group();
      strands.name = 'cloudveil-lanterns';
      const line = [[15.4, 7.0], [13.2, 7.2], [11.2, 8.2], [9.4, 8.8], [7.2, 9.6], [5.0, 10.6], [2.4, 11.6], [0, 9.3], [-3, 9.5], [-6.4, 11.3], [-9.6, 11.6]];
      const anchors = [];
      for (let i = 0; i < line.length; i++) {
        const [x, z] = line[i];
        for (const side of [-1, 1]) {
          const nx = i < line.length - 1 ? line[i + 1][1] - z : z - line[i - 1][1];
          const nz = i < line.length - 1 ? x - line[i + 1][0] : line[i - 1][0] - x;
          const len = Math.hypot(nx, nz) || 1;
          const ox = x + (nx / len) * 1.9 * side, oz = z + (nz / len) * 1.9 * side;
          if (ox < 1 && nearStreet(ox, oz, 1.1)) continue;
          const gy = h(ox, oz);
          const toPond = Math.hypot(ox - px, oz - pz);
          if (toPond < 2.25) continue;
          // 临街侧若已有檐廊，不在墙内重复竖杆。
          if (hallDefs.some(({ x, z, w, d, rot }) => {
            const c = Math.cos(rot), s = Math.sin(rot);
            return Math.abs((ox - x) * c - (oz - z) * s) < w / 2 + 0.46 &&
              Math.abs((ox - x) * s + (oz - z) * c) < d / 2 + 0.6;
          })) continue;
          const poleH = toPond < 4.6 ? Math.max(3.52, pondY + 3.1 - gy) : 3.52;
          part(strands, new THREE.CylinderGeometry(0.052, 0.077, poleH, 7), woodDark, ox, gy + poleH / 2, oz);
          block(strands, materials.stone, ox, gy + 0.14, oz, 0.22, 0.32, 0.22);
          block(strands, materials.timber, ox, gy + poleH - 0.08, oz, 0.43, 0.076, 0.085);
          anchors.push(new THREE.Vector3(ox, gy + poleH - 0.1, oz));
        }
      }
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i], b = anchors[i + 1];
        const dist = a.distanceTo(b);
        if (dist > 10) continue;
        const sag = Math.min(0.65, 0.22 + dist * 0.06);
        const { mesh: rope, curve } = ropeBetween(a, b, sag, 0.013, woodDark, 10, 3);
        strands.add(rope);
        const n = Math.max(2, Math.round(dist / 1.16));
        for (let k = 1; k < n; k++) {
          const p = curve.getPoint(k / n);
          const lamp = (i + k) % 3 ? materials.scarlet : materials.cream;
          paperLantern(strands, materials, lamp, p.x, p.y - 0.22, p.z, 0.12, 0.08);
        }
      }
      bakeStatic(strands);
      root.add(strands);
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
  //  3) 云阙阁（北侧高台，八角重檐七层塔）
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
    g.name = 'cloudveil-pagoda';
    const { red: redMat, tile: tileMat, bronze: goldMat, masonry: stoneMat, stone, dark, timber } = materials;
    const winMat = uniqueMat('#c9a778', { emissive: '#ffae56', emissiveIntensity: 0.52, roughness: 0.87 });
    const angle = Math.PI / 8, apothem = Math.cos(angle), halfFace = Math.sin(angle);
    function octagon(top, bottom, low, high, mat) {
      const geo = new THREE.CylinderGeometry(top, bottom, high - low, 8).toNonIndexed();
      geo.computeVertexNormals(); // 八面平墙，不要圆柱的平滑明暗
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * Math.max(1, (high - low) / 1.4));
      }
      part(g, geo, mat, 0, (low + high) / 2, 0).rotation.y = angle;
    }
    // 石裙、束腰、挑出的压顶石。每面按直线排栏，柱脚不悬在八角台外。
    octagon(5.48, 5.86, -skirtH, 0.66, stoneMat);
    octagon(5.6, 5.47, 0.64, 0.79, stone);
    octagon(5.68, 5.68, 0.79, 0.92, stone);
    octagon(4.46, 4.61, 0.92, 1.09, stone);
    octagon(4.34, 4.42, 1.09, 1.44, stoneMat);
    octagon(4.53, 4.39, 1.44, 1.6, stone);
    for (let f = 0; f < 8; f++) {
      const face = new THREE.Group();
      face.rotation.y = f * Math.PI / 4;
      g.add(face);
      const out = 5.39 * apothem, half = 5.39 * halfFace;
      for (let i = 0; i < 3; i++) {
        const u = half * (2 * i / 3 - 1);
        if (!f && i) continue; // 正南悬钟台开口
        block(face, stone, u, 1.26, out, 0.14, 0.69, 0.14);
        block(face, stone, u, 1.59, out, 0.19, 0.09, 0.19);
        if (!f) continue;
        block(face, stone, u + half / 3, 1.12, out, half * 2 / 3, 0.29, 0.085);
        block(face, stone, u + half / 3, 1.47, out, half * 2 / 3, 0.085, 0.11);
      }
    }
    // 塔身各层在腰檐内交接。窗框沿面法线排，角柱与起翘的垂脊同轴。
    let yy = 1.6;
    const floors = 7;
    for (let i = 0; i < floors; i++) {
      const r = 3.45 - i * 0.3, fh = i ? 1.72 : 2.15;
      const top = i === floors - 1, eave = yy + fh + 0.06;
      const overhang = 1.8 - 0.1 * i, out = r * apothem;
      octagon(r, r, yy - (i ? 0.2 : 0), yy + fh, materials.white);
      octagon(r + 0.07, r + 0.07, yy, yy + 0.16, dark);
      octagon(r + 0.12, r + 0.12, yy + fh - 0.22, yy + fh - 0.045, redMat);
      octagon(r + 0.04, r + 0.04, yy + fh - 0.045, yy + fh + 0.34, dark);
      for (let f = 0; f < 8; f++) {
        const face = new THREE.Group();
        face.rotation.y = f * Math.PI / 4;
        face.position.y = yy;
        g.add(face);
        const px = -r * halfFace;
        part(face, new THREE.CylinderGeometry(0.083, 0.099, fh + 0.09, 8), redMat, px, fh / 2, out);
        block(face, i ? dark : stone, px, 0.12, out, 0.245, 0.24, 0.245);
        const width = r * halfFace * 1.08;
        if (!i && !f) {
          block(face, dark, 0, 0.94, out + 0.02, 1.54, 1.88, 0.13);
          for (const sign of [-1, 1]) {
            block(face, redMat, sign * 0.35, 0.92, out + 0.09, 0.68, 1.74, 0.075);
            lattice(face, materials, sign * 0.35, 1.26, out + 0.125, 0.5, 0.66, winMat, true);
            block(face, goldMat, sign * 0.12, 0.77, out + 0.15, 0.075, 0.15, 0.045);
          }
        } else {
          lattice(face, materials, 0, fh * 0.47, out, width, fh * 0.45, winMat, i < 3);
        }
        // 柱头斜出角栱与补间铺作承托外檩。挑出距离随层收分。
        const reach = overhang * 0.63;
        const corner = new THREE.Group();
        corner.rotation.y = -angle;
        face.add(corner);
        bracket(corner, materials, 0, fh - 0.12, r, reach, 0.25);
        bracket(face, materials, 0, fh - 0.12, out, reach * apothem, 0.12);
        block(face, timber, 0, fh + 0.015, (r + reach) * apothem, 2 * (r + reach) * halfFace + 0.05, 0.115, 0.14);
      }
      const roof = octagonalRoofGeometry(r + overhang, top ? 0.27 : r - 0.43, top ? 1.18 : 0.57, {
        curve: 1.55, upturn: 0.34 - 0.015 * i, thickness: 0.13, tilePitch: i < 3 ? 0.24 : 0.29, segV: i < 3 || top ? 4 : 3,
      });
      part(g, roof, tileMat, 0, eave, 0);
      yy = top ? eave + 1.12 : yy + fh + 0.42;
    }
    // 覆钵压住顶层内口，相轮从中轴挑出，不留浮空金环。
    part(g, turned([[0.49, -0.11], [0.49, 0], [0.35, 0.12], [0.26, 0.27], [0.14, 0.29]], 12), goldMat, 0, yy, 0);
    part(g, new THREE.CylinderGeometry(0.043, 0.17, 2.09, 10), goldMat, 0, yy + 1.26, 0);
    for (let i = 0; i < 5; i++) {
      const radius = 0.43 - i * 0.056;
      part(g, new THREE.CylinderGeometry(radius * 0.88, radius, 0.082, 12), goldMat, 0, yy + 0.38 + i * 0.24, 0);
    }
    part(g, new THREE.SphereGeometry(0.155, 10, 7), goldMat, 0, yy + 2.36, 0);
    // 悬钟架（阁前）
    const bellBeam = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.14, 0.24), redMat);
    bellBeam.position.set(0, 3.28, 5.2);
    g.add(bellBeam);
    const dais = new THREE.BoxGeometry(2.54, 5.18, 2.56);
    const uv = dais.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 4);
    part(g, dais, stoneMat, 0, -1.84, 5.86);
    block(g, stone, 0, 0.83, 5.86, 2.62, 0.18, 2.64);
    block(g, stone, 0, 0.54, 5.86, 2.59, 0.09, 2.61);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 3.2, 8), redMat);
      p.position.set(s * 0.82, 1.65, 5.2);
      p.castShadow = true;
      g.add(p);
      block(g, stone, s * 0.82, 0.99, 5.2, 0.34, 0.14, 0.34);
      block(g, dark, s * 0.82, 3.38, 5.2, 0.3, 0.15, 0.53);
      for (const y of [1.08, 3.09]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(.142, .142, .13, 12), goldMat);
        collar.position.set(s * .82, y, 5.2);
        g.add(collar);
      }
    }
    const hood = part(g, hipRoofGeometry(2.47, 1, 0.39, { ridgeRatio: 0.58, upturn: 0.14, segV: 3, tilePitch: 0.2 }), tileMat, 0, 3.47, 5.2);
    addRoofDetails(hood, 2.47, 1, 0.39, tileMat, { ridgeRatio: 0.58 });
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
    experiences.cloudveil_bell = bellExperience(g, bellBeam, timber, redMat);
    root.add(g);
    // 塔身窗光呼吸
    updatables.push((t) => {
      winMat.emissiveIntensity = 0.52 + 0.08 * Math.sin(t * 1.3) + 0.035 * Math.sin(t * 3.7);
    });
    // 塔顶金辉（点光）
    const topLight = new THREE.PointLight('#ffd98a', 1.2, 16, 2);
    topLight.position.set(x, y + yy + 2, z);
    root.add(topLight);
  }

  // ==================================================================
  //  4) 留园水院 / 狮子林假山 / 苏作工坊 / 昆曲水榭
  // ==================================================================
  {
    const m = materials;
    // 留园水院：浅水、曲桥、漏窗廊和借景框，作为扩建区的中心节点。
    const gx = P.garden.x, gz = P.garden.z, gy = h(gx, gz);
    const court = new THREE.Group();
    court.name = 'cloudveil-liuyuan-water-court';
    court.position.set(gx, gy + 0.12, gz);
    const waterMat = uniqueMat('#2d7780', { roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.78, emissive: '#123d45', emissiveIntensity: 0.32 });
    const water = new THREE.Mesh(new THREE.CircleGeometry(4.7, 48), waterMat);
    water.rotation.x = -Math.PI / 2; water.position.y = 0.08; court.add(water);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.72, 0.16, 8, 48), m.stone);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.16; court.add(rim);
    // 曲桥留出一条完整可行走的石板面。
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(0, 0.32, -0.05);
    bridgeGroup.rotation.y = Math.PI / 2;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 7.8), m.stone);
    bridge.castShadow = true; bridge.receiveShadow = true; bridgeGroup.add(bridge);
    for (let i = -4; i <= 4; i++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 0.56), m.masonry);
      slab.position.z = i * 0.78; slab.position.y = 0.16 + Math.max(0, 1 - Math.abs(i) / 4) * 0.12;
      bridgeGroup.add(slab);
    }
    court.add(bridgeGroup);
    walkDecks.push({ group: court, mesh: bridge, material: 'stone' });
    // 三面花窗漏景廊，入口一侧留出桥口。
    for (const [lx, lz, rot] of [[-4.45, -1.9, 0], [4.45, -1.9, 0], [0, 4.55, Math.PI / 2]]) {
      const gallery = new THREE.Group(); gallery.position.set(lx, 0, lz); gallery.rotation.y = rot;
      block(gallery, m.white, 0, 1.05, 0, 0.36, 2.1, 5.1);
      block(gallery, m.tile, 0, 2.25, 0, 0.72, 0.18, 5.42);
      for (const zc of [-1.65, 0, 1.65]) {
        const window = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), m.paper);
        window.position.set(0, 1.18, zc); window.rotation.y = Math.PI / 2; gallery.add(window);
        for (const s of [-1, 1]) block(gallery, m.dark, 0, 1.18 + s * 0.43, zc, 0.08, 0.055, 0.74);
      }
      court.add(gallery);
    }
    for (const [lx, lz] of [[-3.9, -3.9], [3.9, -3.9], [-3.9, 3.9], [3.9, 3.9]]) {
      part(court, new THREE.CylinderGeometry(0.09, 0.12, 2.32, 8), m.red, lx, 1.16, lz);
      part(court, new THREE.SphereGeometry(0.16, 8, 6), m.bronze, lx, 2.36, lz);
    }
    bakeStatic(court, { except: [water] });
    root.add(court);
    experiences.cloudveil_garden = gardenViewExperience(court);

    // 狮子林假山园：太湖石群、月洞门和矮墙形成可穿行的框景节点。
    const sx = P.stoneGarden.x, sz = P.stoneGarden.z, sy = h(sx, sz);
    const rockGarden = new THREE.Group(); rockGarden.name = 'cloudveil-lion-grove'; rockGarden.position.set(sx, sy + 0.08, sz);
    const rockMat = M('#777d78', { roughness: 0.94, flatShading: true });
    for (let i = 0; i < 11; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + (i % 3) * 0.2, 1), rockMat);
      const a = i * 1.7, rr = 1.0 + (i % 4) * 0.62;
      rock.position.set(Math.cos(a) * rr, 0.34 + (i % 3) * 0.28, Math.sin(a) * rr);
      rock.scale.set(0.78, 1.25 + (i % 2) * 0.3, 0.66); rock.rotation.y = a; rock.castShadow = true; rockGarden.add(rock);
    }
    const moonDoor = new THREE.Group(); moonDoor.position.set(0, 0, -2.15);
    const doorWall = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.55, 0.28), m.white); doorWall.position.y = 1.28; moonDoor.add(doorWall);
    const hole = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.12, 10, 32), m.stone); hole.position.set(0, 1.2, 0.2); hole.rotation.x = Math.PI / 2; moonDoor.add(hole);
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 4.9), m.white); sideWall.position.set(-2.15, 1.25, 0.8); moonDoor.add(sideWall);
    const sideWall2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 4.9), m.white); sideWall2.position.set(2.15, 1.25, 0.8); moonDoor.add(sideWall2);
    rockGarden.add(moonDoor);
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 0.26), m.masonry); lowWall.position.set(0, 0.28, 2.55); rockGarden.add(lowWall);
    bakeStatic(rockGarden);
    root.add(rockGarden);
    experiences.cloudveil_stone = stoneGardenExperience(rockGarden);

    // 苏作工坊：粉墙黛瓦的木版印花屋，西侧工艺支路终点。
    const printG = new THREE.Group(); printG.name = 'cloudveil-suzuo-workshop'; printG.position.set(P.print.x, h(P.print.x, P.print.z) + 0.12, P.print.z);
    block(printG, m.masonry, 0, 1.18, 0, 5.1, 2.36, 3.2);
    block(printG, m.white, 0, 1.05, 1.67, 4.74, 2.14, 0.12);
    for (const side of [-1, 1]) {
      block(printG, m.dark, side * 1.58, 1.16, 1.78, 0.11, 2.32, 0.16);
      lattice(printG, m, side * 0.72, 1.2, 1.76, 1.22, 1.28, m.paper, true);
    }
    block(printG, m.dark, 0, 0.96, 1.78, 1.12, 1.92, 0.12);
    block(printG, m.red, 0, 2.42, 0, 5.45, 0.16, 3.48);
    const printRoof = part(printG, hipRoofGeometry(6.0, 4.0, 0.95, { ridgeRatio: 0.48, curve: 1.5, upturn: 0.22, segV: 4, tilePitch: 0.24 }), m.tile, 0, 2.62, 0);
    addRoofDetails(printRoof, 6.0, 4.0, 0.95, m.tile, { ridgeRatio: 0.48, upturn: 0.22 });
    block(printG, m.timber, 0, 0.48, 0.56, 1.95, 0.08, 0.98);
    for (const x of [-0.72, 0, 0.72]) part(printG, turned([[0.08, 0], [0.14, 0.15], [0.07, 0.31], [0, 0.31]], 12), x, 0.58, 0.56);
    bakeStatic(printG);
    root.add(printG);
    experiences.cloudveil_print = printExperience(printG);

    // 水榭昆曲台：临北阁水线的小亭、帷幕与观众席。
    const kunG = new THREE.Group(); kunG.name = 'cloudveil-kunqu-pavilion'; kunG.position.set(P.kunqu.x, h(P.kunqu.x, P.kunqu.z) + 0.12, P.kunqu.z);
    block(kunG, m.stone, 0, -0.04, 0, 5.6, 0.16, 3.4);
    for (const [x, z] of [[-2.35, -1.25], [2.35, -1.25], [-2.35, 1.25], [2.35, 1.25]]) part(kunG, new THREE.CylinderGeometry(0.1, 0.13, 2.8, 8), m.red, x, 1.4, z);
    block(kunG, m.dark, 0, 2.62, 0, 5.1, 0.18, 3.05);
    const kunRoof = part(kunG, hipRoofGeometry(6.1, 4.0, 1.0, { ridgeRatio: 0.48, curve: 1.5, upturn: 0.27, segV: 4, tilePitch: 0.24 }), m.tile, 0, 2.78, 0);
    addRoofDetails(kunRoof, 6.1, 4.0, 1.0, m.tile, { ridgeRatio: 0.48, upturn: 0.27 });
    block(kunG, m.red, 0, 1.23, 1.52, 4.6, 2.0, 0.08);
    block(kunG, m.bronze, 0, 1.28, 1.61, 3.3, 0.08, 0.05);
    for (let i = 0; i < 5; i++) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.11, 0.38), m.timber);
      bench.position.set(0, 0.44, -2.1 + i * 0.5); kunG.add(bench);
    }
    bakeStatic(kunG);
    root.add(kunG);
    experiences.cloudveil_kunqu = kunquExperience(kunG);
  }

  // ==================================================================
  //  5) 天峡高线（东西两山之间，64m 钢索）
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
      lanternMats[i].emissiveIntensity = 0.81 + 0.13 * Math.sin(t * 1.7 + i * 0.8);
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
    ...crafts.map(({ project, pottery }) => ({
      ...project, bg: pottery ? '#984c33' : '#822e30', fg: '#fff3d6', ring: '#ffd166',
    })),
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
      key: 'cloudveil_garden', name: '游园寻景', icon: '🌿', type: 'experience', reward: 25,
      desc: '沿曲桥寻找三处花窗借景，完成一段园林漫游',
      x: P.garden.x, z: P.garden.z + 4.9, radius: 3.2, bg: '#4e7c5b', fg: '#f4ffea', ring: '#d7e9aa',
    },
    {
      key: 'cloudveil_stone', name: '太湖石叠景', icon: '🪨', type: 'experience', reward: 25,
      desc: '调整园石与花窗的视线，叠出一幅山水框景',
      x: P.stoneGarden.x, z: P.stoneGarden.z + 2.7, radius: 2.8, bg: '#6f766e', fg: '#f2f5e8', ring: '#d6e0b5',
    },
    {
      key: 'cloudveil_print', name: '苏作木版印花', icon: '🖌️', type: 'experience', reward: 25,
      desc: '推动木版完成一张园林窗花印样',
      x: P.print.x, z: P.print.z + 2.2, radius: 2.9, bg: '#9a5c3f', fg: '#fff0dc', ring: '#e5b56f',
    },
    {
      key: 'cloudveil_kunqu', name: '水榭听昆曲', icon: '🎶', type: 'experience', reward: 30,
      desc: '在水榭跟随水袖节拍完成一折昆曲身段',
      x: P.kunqu.x, z: P.kunqu.z + 2.6, radius: 2.9, bg: '#7a3f5c', fg: '#fff0f4', ring: '#f2b9c8',
    },
    {
      key: 'highline', name: '云峡走钢丝', icon: '🌉', type: 'sport', cost: 45,
      desc: '64 m 高空走钢丝：轻推 A/D 修正重心，更宽容地抵抗山谷横风',
      x: 7.4, z: -3.4, radius: 2.6, bg: '#b8862f', fg: '#2a1a05', ring: '#ffe08a',
    },
  ];

  return {
    id: 'cloudveil',
    root,
    updatables,
    spawn: { x: P.spawn.x, z: P.spawn.z, yaw: P.spawn.yaw, pitch: 0.02 },
    station: { x: P.station.x, z: P.station.z, yaw: P.station.yaw },
    projects, experiences, walkDecks, crowd,
    obstacles: [
      [2.6, 12.2, 3.2], [7.4, 13.6, 3.0], [-7.6, 15.5, 3.2], [-2.4, 13.2, 3.0], [18.2, 11.6, 2.3],
      [7.2, 9.0, 2.7], [14, 12, 2.9], [0, -17, 4.2], [-8.2, -1.6, 2.0], [7.4, -3.4, 2.0],
      [P.garden.x, P.garden.z, 4.8], [P.stoneGarden.x, P.stoneGarden.z, 3.3], [P.print.x, P.print.z, 3.0], [P.kunqu.x, P.kunqu.z, 3.1],
    ],
    colliders: [
      ...crafts.flatMap(({ footprint, post }) => [footprint, post]),
      { t: 'r', x: 2.6, z: 12.2, hx: 2.65, hz: 2.1, rot: 0.16 },
      { t: 'r', x: 7.4, z: 13.6, hx: 2.45, hz: 2.05, rot: -0.1 },
      { t: 'r', x: -7.6, z: 15.5, hx: 2.75, hz: 2.15, rot: -0.2 },
      { t: 'r', x: -2.4, z: 13.2, hx: 2.65, hz: 2.1, rot: 0.34 },
      { t: 'r', x: 18.2, z: 11.6, hx: 1.9, hz: 1.68, rot: -0.15 },
      // 河灯水池与石栏
      { t: 'c', x: 7.2, z: 9.0, r: 2.05 },
      // 留园水院、假山园、苏作工坊与昆曲水榭
      { t: 'c', x: P.garden.x, z: P.garden.z, r: 4.85 },
      { t: 'c', x: P.stoneGarden.x, z: P.stoneGarden.z, r: 2.95 },
      { t: 'r', x: P.print.x, z: P.print.z, hx: 2.75, hz: 1.95, rot: 0 },
      { t: 'r', x: P.kunqu.x, z: P.kunqu.z, hx: 3.0, hz: 2.0, rot: 0 },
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
