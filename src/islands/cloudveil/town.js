import * as THREE from 'three';
import {
  M,
  canvasTex,
  bakeStatic,
  cylBetween,
  ropeBetween,
  hipRoofGeometry,
  addRoofDetails,
  pavingTexture,
} from '../../shared/island-kit/kit.js';
import { makeLabelTexture } from '../../shared/island-kit/index.js';
import { makeInstanced } from '../../shared/island-kit/nature.js';
import { createRng } from '../../shared/core/rng.js';
import { height } from './terrain.js';
import { MIRROR_LAYER } from './canal.js';
import { routes, nearStreet } from './routes.js';

const V = THREE.Vector3;

// 在弧形枝梢上画花序，使用有透明轮廓的五瓣花，颜色由每个枝簇的实例提供。
function blossomMap() {
  return canvasTex('cv-plum-flowers', 384, 384, (c) => {
    const rng = createRng(637);
    for (let i = 0; i < 208; i++) {
      const angle = i * 2.4,
        d = Math.sqrt(rng()) * 157;
      const x = 192 + d * Math.sin(angle),
        y = 193 + d * Math.cos(angle);
      const light = Math.round(148 + (1 - y / 384) * 56 + rng.range(-26, 55));
      c.fillStyle = 'rgb(' + light + ',' + light + ',' + light + ')';
      c.beginPath();
      c.ellipse(x, y, 19, rng.range(6, 12), angle, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 108; i++) {
      const a = i * 2.4,
        d = Math.sqrt(rng()) * 165;
      const x = 192 + d * Math.sin(a),
        y = 194 + d * Math.cos(a),
        r = rng.range(5, 14);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      for (let k = 0; k < 5; k++) {
        const b = Math.floor(185 + (0.96 - y / 384) * 53 + rng.range(-25, 46));
        c.fillStyle = 'rgb(' + b + ',' + b + ',' + b + ')';
        c.rotate(Math.PI * 0.4);
        c.beginPath();
        c.ellipse(0, r * 0.81, r * 0.66, r * 0.96, 0.13, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#ffbc6b';
      c.beginPath();
      c.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });
}

// 折枝和细梢按同一个分枝方向生长。花簇使用多组带颜色的实例，水面可见临岸花枝倒影。
function blossoms(ctx, town, rng) {
  const { m, colliders, circle, root, updatables } = ctx;
  const puffs = [];
  function tree(x, z, sc, palette) {
    const y = height(x, z);
    colliders.push(circle(x, z, 0.18 * sc));
    const local = (a, b, c) => new V(x + a * sc, y + b * sc, z + c * sc);
    const trunk = local(rng.range(-0.45, 0.45), 1.68, 0);
    town.add(cylBetween(local(0, -0.35, 0), trunk, 0.135 * sc, 0.22 * sc, m.dark, 9));
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4 + x;
      const tip = local(1.14 * Math.cos(a), rng.range(2.13, 3.36), 1.14 * Math.sin(a));
      town.add(cylBetween(trunk, tip, 0.062 * sc, 0.111 * sc, m.dark, 7));
      for (let k = 0; k < 4; k++) {
        const b = a + k * 1.7;
        const end = new V(0.89 * Math.cos(b), rng.range(0.22, 1.17), 0.89 * Math.sin(b)).multiplyScalar(sc).add(tip);
        town.add(cylBetween(tip, end, 0.024 * sc, 0.065 * sc, m.timber, 5));
        for (let l = 0; l < 7; l++) {
          const r = rng.range(0.31, 0.75) * sc;
          const px = end.x + sc * rng.range(-0.5, 0.5),
            pz = end.z + sc * rng.range(-0.5, 0.5);
          const py = end.y + sc * rng.range(-0.28, 0.25);
          puffs.push({
            x: px,
            y: py,
            z: pz,
            sx: r,
            sy: r * 0.81,
            sz: r,
            rot: b + l,
            rx: rng.range(-1.16, 1.16),
            rz: rng.range(-0.55, 0.55),
            col: rng.pick(palette),
          });
        }
      }
    }
  }
  const rose = ['#fc919c', '#e78b97', '#ffccc5', '#ee8390', '#f9acaf'];
  const peach = ['#ffe4c9', '#fff2d4', '#ffb29c', '#f6c6ad'];
  const green = ['#63893e', '#5e8437', '#a2b354', '#739644', '#8caa45'];
  const trees = [
    [-45, 19.25],
    [-32, 19.25],
    [-17, 19.25],
    [-9.5, 19.25],
    [8, 19.25],
    [27, 19.25],
    [48, 19.25],
    [60, 19.25],
    [-58, 32.81],
    [-31, 32.81],
    [-18, 32.81],
    [-4.5, 32.81],
    [12, 32.81],
    [31, 32.81],
    [47, 32.81],
    [-6, 5],
    [6, 6],
    [-5, -2],
    [5, -7],
    [-5, -14],
    [5, -22],
    [-7, -33],
    [6, -34],
    [-8, -38],
    [8, -36],
    [-45, 45],
    [-14, 55],
    [11, 52],
    [23, 55],
    [36, 49],
    [55, 51],
    [-30, 52],
    [-66, -5],
    [-60, 7],
    [-43, -3.6],
    [-51, -2],
    [-51.6, 4.3],
    [56, 4],
    [41, 5],
  ];
  trees.forEach(([x, z], i) => tree(x, z, rng.range(0.83, 1.21), i % 4 === 2 ? green : i % 4 === 0 ? peach : rose));
  const geo = new THREE.PlaneGeometry(2.46, 2.34, 2, 1);
  const vertices = geo.attributes.position;
  for (let i = 0; i < vertices.count; i++) vertices.setZ(i, 0.34 - 0.52 * Math.abs(vertices.getX(i)));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: blossomMap(),
    alphaTest: 0.34,
    roughness: 0.87,
    side: THREE.DoubleSide,
  });
  const batch = makeInstanced(geo, mat, puffs, { castShadow: true, receiveShadow: true });
  batch.layers.enable(MIRROR_LAYER);
  root.add(batch);
  const drops = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(540 * 3), 3);
  drops.setAttribute('position', pos);
  const falling = new THREE.Points(
    drops,
    new THREE.PointsMaterial({ color: '#ffb5b6', size: 0.048, transparent: true, opacity: 0.86, depthWrite: false }),
  );
  falling.frustumCulled = false;
  root.add(falling);
  const starts = Array.from({ length: pos.count }, () => ({
    p: rng.pick(puffs),
    phase: rng(),
    speed: rng.range(0.085, 0.2),
  }));
  updatables.push((t) => {
    starts.forEach(({ p, phase, speed }, i) => {
      const f = (phase + t * speed) % 1;
      pos.setXYZ(
        i,
        p.x + Math.sin(2 * t + 6 * i) * 0.33 + 1.7 * f,
        p.y - f * 4.72,
        p.z + 0.5 * Math.sin(i + t * 1.6) - 1.1 * f,
      );
    });
    pos.needsUpdate = true;
  });
}

function market({ m, block, part, paperLantern, colliders, rect }, town, rng) {
  // 两岸的铺石延伸到店门口，留出桥头和上下客的台阶。
  const paving = new THREE.MeshStandardMaterial({
    map: pavingTexture('cv-quay', { base: [170, 159, 141], joint: '#736453', moss: 0.74 }),
    roughness: 0.88,
  });
  for (const [z, d] of [
    [16.93, 6.22],
    [35.12, 6.19],
  ]) {
    for (let i = -32; i < 32; i++) {
      const x = 2 * i + 1;
      if (z < 20 && Math.abs(x) > 33) continue;
      block(town, paving, x, 2.162, z, 1.997, 0.127, d);
    }
  }
  for (const [x, z, tint] of [
    [-45, 12, '#305660'],
    [-23.6, 11.9, '#ad5336'],
    [33.72, 12.4, '#bc7e31'],
    [61, 12, '#7b4042'],
    [-40.94, 40, '#b05230'],
    [-5.4, 40.4, '#304e61'],
    [4.1, 40, '#aa4331'],
    [21, 40.2, '#407662'],
    [50.9, 40, '#a77033'],
  ]) {
    const g = new THREE.Group();
    g.position.set(x, height(x, z), z);
    if (z > 26) g.rotation.y = Math.PI;
    town.add(g);
    block(g, m.timber, 0, 0.43, 0, 2.56, 0.86, 1.1);
    for (const s of [-1, 1]) {
      block(g, m.dark, s * 1.15, 1.25, -0.36, 0.082, 2.5, 0.082);
      paperLantern(g, m, m.scarlet, s * 1.17, 1.79, 0.56, 0.14, 0.18);
    }
    for (let i = -4; i <= 4; i++) {
      const cover = i % 2 ? M(tint) : M('#ebd1a1');
      block(g, cover, 0.314 * i, 2.41, 0, 0.315, 0.053, 1.85).rotation.x = 0.25;
      block(g, cover, 0.314 * i, 2.08, 0.89, 0.316, 0.27, 0.05);
    }
    for (let i = -1; i <= 1; i++) {
      part(g, new THREE.CylinderGeometry(0.35, 0.28, 0.13, 12), m.bronze, i * 0.76, 0.92, 0);
      const fruit = [M('#eb9e2b'), M('#d64d22'), M('#a9ba46')][i + 1];
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4,
          r = 0.27 * Math.sqrt(j / 12);
        part(
          g,
          new THREE.IcosahedronGeometry(0.093, 0),
          fruit,
          i * 0.76 + r * Math.cos(a),
          1.17 - (0.18 * j) / 12 + rng.range(-0.026, 0.026),
          r * Math.sin(a),
        );
      }
    }
    colliders.push(rect(x, z, 1.31, 0.58));
  }
}

function lights({ m, block, paperLantern, colliders, circle }, town) {
  for (const z of [19.62, 32.46]) {
    const anchors = [-62, -55, -47, -41, -35, -28, -21, -14, -7, -3, 3, 10, 17, 24, 31, 35, 41, 48, 55, 62];
    let prev;
    for (const x of anchors) {
      if (z > 26 && x === -47) continue;
      const y = height(x, z);
      const top = new V(x, y + 3.34, z);
      block(town, m.dark, x, y + 1.73, z, 0.11, 3.56, 0.11);
      block(town, m.stone, x, y + 0.25, z, 0.27, 0.59, 0.27);
      block(town, m.tile, x, y + 3.52, z, 0.38, 0.107, 0.39);
      colliders.push(circle(x, z, 0.12));
      // 放灯案上方留出升空的缺口。
      const launch = z > 26 && x === -7;
      if (prev && !launch && top.x - prev.x < 9 && x !== 3 && x !== 41 && x !== -35) {
        const { mesh, curve } = ropeBetween(prev, top, 0.48, 0.019, m.dark, 16, 4);
        town.add(mesh);
        for (let j = 1; j <= 4; j++) {
          const p = curve.getPointAt(j / 5),
            r = j % 2 ? 0.19 : 0.166;
          paperLantern(town, m, j === 2 ? m.cream : m.scarlet, p.x, p.y - r * 1.2 - 0.14, p.z, r, 0.14);
        }
      }
      prev = top;
    }
  }
  // 登阁石径、山后与沿海小路有灯可循。
  for (const i of [2, 4, 5, 6, 15, 18, 19, 20, 21, 24, 27, 28]) {
    const line = routes[i];
    for (let j = 14; j < line.length - 5; j += 24) {
      const [a, b] = line[j - 1],
        [c, d] = line[j + 1];
      const n = 1.75 / Math.hypot(c - a, d - b);
      const x = line[j][0] + n * (d - b),
        z = line[j][1] - n * (c - a);
      if (nearStreet(x, z, 1.48) || (z > 9 && z < 44)) continue;
      const y = height(x, z);
      block(town, m.masonry, x, y + 0.19, z, 0.24, 1.24, 0.24);
      block(town, m.stone, x, y + 0.78, z, 0.51, 0.12, 0.51);
      block(town, m.cream, x, y + 1.016, z, 0.29, 0.4, 0.29);
      block(town, m.tile, x, y + 1.25, z, 0.56, 0.12, 0.56);
      colliders.push(circle(x, z, 0.175));
    }
  }
}

function pavilions(ctx, town) {
  const { m, block, part, paperLantern, colliders, circle } = ctx;
  for (const [x, z] of [
    [-44, 54],
    [43, 51],
    [-73, 7],
    [72, -8],
    [-30, -56],
    [26, -53],
    [6, -71],
    [-16, -30],
    [22, -27],
  ]) {
    if (nearStreet(x, z, 3)) continue;
    const y = height(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    town.add(g);
    block(g, m.masonry, 0, -0.87, 0, 4.89, 2.21, 4.4);
    for (const s of [-1, 1])
      for (const v of [-1, 1]) {
        block(g, m.red, s * 1.89, 1.61, v * 1.69, 0.165, 2.9, 0.165);
        block(g, m.bronze, s * 1.89, 2.9, v * 1.69, 0.42, 0.24, 0.42);
        paperLantern(g, m, m.cream, s * 2, 2.45, v * 2, 0.21, 0.31);
      }
    block(g, m.dark, 0, 3.12, 0, 4.62, 0.24, 4.15);
    const roof = part(g, hipRoofGeometry(5.8, 5.22, 1.89, { ridgeRatio: 0.14, upturn: 0.42 }), m.tile, 0, 3.3, 0);
    addRoofDetails(roof, 5.8, 5.22, 1.89, m.tile, { ridgeRatio: 0.14, upturn: 0.42 });
    colliders.push(circle(x, z, 2.53));
  }
  for (const [x, z, label, rot] of [
    [-2.68, 15, '西园  ←    北阁  ↑    →  茶山', 0],
    [-2.68, 37, '西埠  ←    古街  ↑    →  南滩', 0],
    [-35.5, 14.5, '水院  ←    高线  ↑    →  戏台', 0],
    [40.5, 14, '云阙阁  ←    茶山  ↑    →  东岸', 0],
    [-30.8, -15.8, '西峰观星台  ↖', 0],
    [37.3, -22, '东岭校场  ↗', 0],
  ]) {
    const y = height(x, z);
    block(town, m.dark, x, y + 0.89, z, 0.13, 2.1, 0.13);
    block(town, m.timber, x, y + 1.76, z, 2.66, 0.49, 0.11).rotation.y = rot;
    const sign = M('#ffffff', {
      map: makeLabelTexture(label, { w: 768, h: 140, bg: '#283d38', border: '#d69b60', fg: '#ffedba' }),
    });
    part(town, new THREE.PlaneGeometry(2.59, 0.45), sign, x, y + 1.76, z + 0.061).rotation.y = rot;
    colliders.push(circle(x, z, 0.13));
  }
}

export function dressTown(ctx) {
  const town = new THREE.Group(),
    rng = createRng(823);
  blossoms(ctx, town, rng);
  market(ctx, town, rng);
  lights(ctx, town);
  pavilions(ctx, town);
  bakeStatic(town);
  town.traverse((o) => o.layers.enable(MIRROR_LAYER));
  ctx.root.add(town);
}
