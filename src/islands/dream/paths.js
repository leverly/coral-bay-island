import * as THREE from 'three';
import { samplePath, buildRibbon } from '../../shared/core/pathBuilder.js';
import { bakeStatic, pavingTexture, cylBetween, M } from '../../shared/island-kit/kit.js';
import { makeLabelTexture } from '../../shared/island-kit/index.js';
import { CASTLE, height } from './terrain.js';
import { crystalGeom } from './minerals.js';

// 月湖内环、海岸外环和四个方向的山径。林木避让、路灯、步道和可达性测试共用采样点。
// prettier-ignore
const trails=[
 [[0,63],[0,54],[0,45],[0,33],[0,28]],
 [[-12,25],[-8,33],[0,33],[12,29],[23,20],[29,8],[27,-9]],
 [[-12,25],[-22,19],[-29,12],[-32,4],[-27,-9]],
 [[-27,-9],[-24,-21],[-13,-29],[0,-31],[15,-27],[24,-20],[27,-9]],
 [[-8,33],[-16,36],[-23,33],[-31,31],[-34,19],[-32,4]],
 [[-31,31],[-38,32],[-44,34],[-45,31],[-52,28],[-50,18],[-50,10],[-40,7],[-35,7],[-32,4]],
 [[-50,10],[-47,-3],[-46,-20],[-39,-37],[-24,-36],[-13,-29]],
 [[-27,-9],[-35,-17],[-39,-27],[-39,-37]],
 [[-39,-37],[-43,-36],[-46,-46],[-38,-55],[-23,-60],[-11,-58],[0,-52]],
 [[0,-31],[3,-42],[0,-52],[14,-53],[22,-50],[32,-44],[45,-39],[51,-26],[51,-13],[39,-10],[27,-9]],
 [[32,-44],[23,-36],[15,-27]],
 [[51,-13],[57,-2],[55,12],[47,19],[38,16],[29,8]],
 [[39,-10],[39,0],[38,16],[40,32],[39,43],[36,47],[31,47],[21,51],[10,54],[0,54]],
 [[23,20],[26,32],[25,42],[27,46],[31,47]],
 [[-16,36],[-12,46],[0,45],[13,46],[22,38],[23,20]],
 [[10,54],[14,57],[16,62]],
 [[-12,46],[-23,46],[-35,45],[-44,34]],
 [[0,54],[-10,57],[-21,64],[-32,75]],
 [[-35,45],[-43,54],[-40,65],[-32,75]],
 [[-43,54],[-53,48],[-57,35],[-52,28]],
 [[-50,18],[-68,5],[-68,-10],[-63,-26],[-55,-38],[-46,-46]],
 [[45,-39],[59,-34],[68,-22],[70,-8],[67,9],[55,12]],
 [[55,12],[60,24],[55,37],[42,46],[31,47]],
 [[-21,64],[-10,70],[-5,68],[-4,63],[0,63],[8,65],[16,62]],
];
export const routes = trails.map((path) => samplePath(path, 18));
const cells = new Map();
for (const route of routes)
  for (const pt of route) {
    const key = 128 * Math.floor(pt[0] / 5) + Math.floor(pt[1] / 5);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(pt);
  }
export function nearTrail(x, z, gap = 1.4) {
  for (let a = Math.floor((x - gap) / 5); a <= Math.floor((x + gap) / 5); a++)
    for (let b = Math.floor((z - gap) / 5); b <= Math.floor((z + gap) / 5); b++)
      if (cells.get(a * 128 + b)?.some(([u, v]) => (x - u) ** 2 + (z - v) ** 2 < gap * gap)) return true;
  return false;
}
const V = THREE.Vector3;
export function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export const box = (g, m, x, y, z, w, h, d) => part(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
export const glow = (color) => new THREE.MeshBasicMaterial({ color });
export const gold = M('#f8c573', {
  roughness: 0.28,
  metalness: 0.54,
  emissive: '#7a380e',
  emissiveIntensity: 0.28,
});
export const slate = M('#302950', { roughness: 0.63 });
export const ivory = M('#d7cfeb', { roughness: 0.7 });
export const ice = glow('#b5ffff'),
  warm = glow('#fff0b3');

export function buildTrails(ctx) {
  const { root, minerals } = ctx;
  const pg = new THREE.Group();
  pg.name = 'dream-paths';
  const map = pavingTexture('dreamPave', { base: [205, 195, 225], joint: '#776590', moss: 0 });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const paveMat = new THREE.MeshStandardMaterial({ map, roughness: 0.79 });
  const edgeMat = M('#816caf', { roughness: 0.68 });
  const gem = crystalGeom(0.135, 0.46);
  const checkpoints = [];
  for (const [i, pts] of routes.entries()) {
    pg.add(
      buildRibbon(pts, {
        halfWidth: i < 4 ? 1.33 : 0.98,
        lift: 0.067 + i * 0.0005,
        yAt: height,
        material: paveMat,
        edgeMaterial: edgeMat,
        edgeWidth: 0.14,
        edgeHeight: 0.1,
        uScale: 0.28,
      }),
    );
    for (let j = 8; j < pts.length - 3; j += 15) {
      const [x, z] = pts[j],
        [u, v] = pts[j + 1],
        a = Math.atan2(v - z, u - x);
      const offset = (i < 4 ? 1.68 : 1.39) * (j % 2 ? 1 : -1);
      const tx = x + offset * Math.sin(a),
        tz = z - offset * Math.cos(a),
        ty = height(tx, tz);
      if (nearTrail(tx, tz, 1.05) || checkpoints.some(([cx, cz]) => Math.hypot(tx - cx, tz - cz) < 4.7)) continue;
      checkpoints.push([tx, tz]);
      part(pg, new THREE.CylinderGeometry(0.109, 0.156, 0.78, 7), slate, tx, ty + 0.24, tz);
      part(pg, new THREE.CylinderGeometry(0.184, 0.136, 0.105, 7), gold, tx, ty + 0.65, tz);
      part(pg, gem, i < 4 ? warm : ice, tx, ty + 0.67, tz);
    }
  }
  bakeStatic(pg);
  root.add(pg);
  const signs = new THREE.Group();
  for (const [x, z, title, sub, rot] of [
    [2.4, 32, '星桥  ·  王城', '← 矿车   |   鲸港 →', 0],
    [-30, 15, '热气球  ·  西桥', '← 彗星矿车', 0.35],
    [31, 10, '水晶树  ·  东桥', '浮鲸巡游 →', -0.45],
    [2, -32, '北岭  ·  翼行', '← 风车   |   蘑菇谷 →', 0],
    [-2, 53, '南岸  ·  月湾', '← 风弦琴台   |   垂钓 →', Math.PI],
    [23, 35, '星花田  ·  南岸', '← 鲸港', Math.PI],
  ]) {
    const s = new THREE.Group();
    s.position.set(x, height(x, z), z);
    s.rotation.y = rot;
    signs.add(s);
    part(s, new THREE.CylinderGeometry(0.075, 0.114, 2.6, 10), slate, 0, 1.18);
    box(s, gold, 0, 1.92, 0, 2.64, 0.9, 0.115);
    for (const sign of [1, -1]) {
      const reverse = sub
        .split(' | ')
        .reverse()
        .join(' | ')
        .replace(/[←→]/g, (a) => (a === '←' ? '→' : '←'));
      const label = makeLabelTexture(title, {
        bg: '#26204e',
        fg: '#fff4cd',
        sub: sign === 1 ? sub : reverse,
        border: '#ecd597',
        w: 512,
        h: 174,
      });
      part(
        s,
        new THREE.PlaneGeometry(2.58, 0.852),
        new THREE.MeshBasicMaterial({ map: label }),
        0,
        1.92,
        0.059 * sign,
      ).rotation.y = sign === 1 ? 0 : Math.PI;
    }
    part(s, new THREE.OctahedronGeometry(0.22), minerals.quartz('#93ebfe'), 0, 2.7).scale.y = 1.6;
  }
  bakeStatic(signs);
  root.add(signs);
}

// 桥台与广场相交处保留水平段，桥身用余弦曲线缓和两端坡度。
export const crossings = [
  { x: 0, z: 28, end: 1, y: 3, side: 0 },
  { x: -27, z: CASTLE.z, end: 10, y: 7, side: -1 },
  { x: 27, z: CASTLE.z, end: 10, y: 7, side: 1 },
];
export function bridgeY(c, x, z) {
  const d = c.side ? Math.abs(x) : z;
  const t = THREE.MathUtils.clamp((d - c.end) / (Math.hypot(c.x, c.side ? 0 : c.z) - c.end), 0, 1);
  return CASTLE.y - (CASTLE.y - c.y) * (t - (0.66 * Math.sin(t * Math.PI * 2)) / (2 * Math.PI));
}
export function buildBridges({ root, walkDecks }) {
  const bridges = new THREE.Group();
  bridges.name = 'dream-bridges';
  for (const c of crossings) {
    const len = c.side ? 17 : 27,
      half = c.side ? 1.53 : 2.04;
    const frame = new THREE.Group();
    frame.position.set(c.x - (c.side * len) / 2, 0, c.side ? c.z : c.z - len / 2);
    frame.rotation.y = (c.side * Math.PI) / 2;
    bridges.add(frame);
    const surface = (d) => bridgeY(c, c.side * (d + c.end), d + c.end);
    const bounds = new THREE.Mesh(new THREE.BoxGeometry(half * 2 - 0.35, 0.12, len));
    walkDecks.push({ group: frame, mesh: bounds, material: 'stone', heightAt: (x, z) => bridgeY(c, x, z) });
    const count = len * 2;
    for (let i = 0; i < count; i++) {
      const a = i / 2,
        b = a + 0.5,
        mid = (a + b) / 2 - len / 2,
        y = (surface(a) + surface(b)) / 2,
        pitch = Math.atan2(surface(a) - surface(b), 0.5),
        span = 0.5 / Math.cos(pitch);
      const plank = new THREE.Group();
      plank.position.set(0, y, mid);
      plank.rotation.x = pitch;
      frame.add(plank);
      box(plank, i % 4 ? ivory : slate, 0, -0.19, 0, 2 * half, 0.38, span + 0.014);
      for (const s of [-1, 1]) {
        box(plank, slate, s * half, -0.19, 0, 0.28, 0.61, span + 0.02);
        box(plank, gold, s * (half - 0.25), 0.008, 0, 0.081, 0.025, span);
        box(plank, ice, s * (half + 0.14), -0.16, 0, 0.044, 0.076, span + 0.01);
        if (i % 4 === 0) box(plank, gold, s * 0.62, 0.01, 0, 0.26, 0.035, 0.26).rotation.y = Math.PI / 4;
      }
    }
    for (const s of [-1, 1]) {
      const n = c.side ? 9 : 14;
      for (let i = 0; i <= n; i++) {
        const d = (len * i) / n,
          y = surface(d),
          x = half * s,
          z = d - len / 2;
        box(frame, slate, x, y + 0.51, z, 0.17, 1.25, 0.17);
        part(frame, new THREE.CylinderGeometry(0.18, 0.13, 0.14, 8), gold, x, y + 1.13, z);
        part(frame, new THREE.OctahedronGeometry(0.153), i % 2 ? warm : ice, x, y + 1.4, z).scale.y = 1.57;
        if (i === n) continue;
        const e = (len * (i + 1)) / n,
          r = e - len / 2;
        for (const k of [0.29, 1]) {
          frame.add(cylBetween(new V(x, y + k, z), new V(x, surface(e) + k, r), 0.043, 0.043, gold));
        }
        frame.add(cylBetween(new V(x, y + 0.29, z), new V(x, surface(e) + 1, r), 0.026, 0.026, gold));
        frame.add(cylBetween(new V(x, y + 1, z), new V(x, surface(e) + 0.29, r), 0.026, 0.026, gold));
        if (i % 3 === 1) {
          part(frame, new THREE.CylinderGeometry(0.165, 0.018, 1.55, 6), gold, x, y - 1.17, z);
          part(frame, new THREE.OctahedronGeometry(0.17), ice, x, y - 2, z).scale.y = 2;
        }
      }
    }
  }
  bakeStatic(bridges);
  root.add(bridges);
  const group = new THREE.Group();
  group.position.set(0, CASTLE.y, CASTLE.z);
  const r = CASTLE.r - 0.58;
  walkDecks.push({
    group,
    mesh: new THREE.Mesh(new THREE.BoxGeometry(2 * r, 0.1, 2 * r)),
    contains: (x, z) => Math.hypot(x, z - CASTLE.z) <= r,
    heightAt: () => CASTLE.y,
    material: 'stone',
  });
  return bridges;
}
