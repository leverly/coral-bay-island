import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from '../../../config.js';
import { heightAt, coastEdge, radialT } from '../terrain.js';
import { createRng } from '../../../shared/core/rng.js';
import { toon } from '../../../shared/core/materials.js';
import { LAYOUT } from '../layout.js';
import { samplePath } from '../../../shared/core/pathBuilder.js';
import { zoneIdAt } from '../zoneMap.js';

/* ------------------------------------------------------------------ */
/*  棕榈树：弯曲树干（带环纹）+ 棕榈叶，支持共享几何的 InstancedMesh   */
/* ------------------------------------------------------------------ */

function buildPalmGeometry(seed) {
  const rng = createRng(seed);
  const trunkParts = [];
  const leafParts = [];
  const nutParts = [];
  const heartParts = [];

  // 树干：由多个略微错位的短节组成，节间有一圈圈叶痕环（更接近真实棕榈）
  const segs = 12;
  const totalH = 5.4;
  const lean = rng.range(0.35, 0.9);
  const leanAng = rng() * TAU;
  const baseR = rng.range(0.24, 0.28);
  const topR = 0.1;
  const bendAt = (t) => Math.pow(t, 1.9) * lean;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const r0 = baseR + (topR - baseR) * t0;
    const r1 = baseR + (topR - baseR) * t1;
    const h = totalH / segs;
    // 每节略微外鼓 → 形成环状节纹；下粗上细
    const bulge = 1 + (i % 2 === 0 ? 0.075 : -0.03);
    const g = new THREE.CylinderGeometry(r1 * bulge, r0 * bulge, h + 0.02, 9, 1);
    g.translate(0, t0 * totalH + h / 2, 0);
    g.translate(Math.cos(leanAng) * bendAt(t0 + 1 / segs / 2), 0, Math.sin(leanAng) * bendAt(t0 + 1 / segs / 2));
    trunkParts.push(g);
  }
  // 树冠下方的绿色冠鞘（crownshaft）：过渡到叶冠
  {
    const gs = new THREE.CylinderGeometry(topR * 0.75, topR * 1.5, 0.62, 9, 1);
    gs.translate(Math.cos(leanAng) * bendAt(1), totalH - 0.18, Math.sin(leanAng) * bendAt(1));
    heartParts.push(gs);
  }
  const trunk = mergeGeometries(trunkParts, false);
  const heart = mergeGeometries(heartParts, false);

  // 树冠中心（弯曲顶端）
  const crownX = Math.cos(leanAng) * lean;
  const crownZ = Math.sin(leanAng) * lean;

  // 棕榈叶：两层羽状叶，叶缘带锯齿缺口模拟羽片
  const layers = [
    { count: 7, lenMin: 2.7, lenMax: 3.5, liftMin: 1.15, liftMax: 1.55, droopMin: 1.35, droopMax: 1.85, aOff: 0 },
    { count: 6, lenMin: 2.2, lenMax: 2.9, liftMin: 0.55, liftMax: 0.95, droopMin: 1.7, droopMax: 2.25, aOff: 0.4 },
  ];
  for (const layer of layers) {
    for (let f = 0; f < layer.count; f++) {
      const a = (f / layer.count) * TAU + layer.aOff + rng.range(-0.18, 0.18);
      const len = rng.range(layer.lenMin, layer.lenMax);
      const lift = rng.range(layer.liftMin, layer.liftMax);
      const droop = rng.range(layer.droopMin, layer.droopMax);
      const seg = 9;
      const verts = [];
      const idx = [];
      const cosA = Math.cos(a), sinA = Math.sin(a);
      const px = -sinA, pz = cosA; // 横向
      for (let s = 0; s <= seg; s++) {
        const t = s / seg;
        // 羽片宽度轮廓：中段最宽，末端收尖；偶数段略收窄形成锯齿叶缘
        const saw = s % 2 === 0 ? 1.0 : 0.8;
        const w = (0.66 * Math.sin(Math.PI * Math.pow(t, 0.68)) + 0.025) * (s === 0 || s === seg ? 1 : saw);
        // 叶脉曲线：向上拱起后明显下垂
        const y = lift * t - droop * t * t * 1.5;
        const r = len * t;
        const cx = cosA * r, cz = sinA * r;
        // 中脉略高，两侧羽片向下折出 V 形剖面的立体感
        const fold = w * 0.34;
        verts.push(cx + px * w, y - fold, cz + pz * w);
        verts.push(cx, y + 0.02, cz);
        verts.push(cx - px * w, y - fold, cz - pz * w);
        if (s < seg) {
          const o = s * 3;
          idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4);
          idx.push(o + 1, o + 4, o + 2, o + 2, o + 4, o + 5);
        }
      }
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      fg.setIndex(idx);
      fg.computeVertexNormals();
      fg.translate(crownX, totalH - 0.05, crownZ);
      leafParts.push(fg);
    }
  }
  const leaves = mergeGeometries(leafParts, false);

  // 椰子（一簇 5 颗，带小果柄）
  const nutGeoBase = new THREE.SphereGeometry(0.16, 8, 6);
  for (let n = 0; n < 5; n++) {
    const a = (n / 5) * TAU + 0.4;
    const g = nutGeoBase.clone();
    g.scale(1, 1.12, 1);
    g.translate(crownX + Math.cos(a) * 0.3, totalH - 0.42, crownZ + Math.sin(a) * 0.3);
    nutParts.push(g);
  }
  const nuts = mergeGeometries(nutParts, false);

  return { trunk, leaves, nuts, heart, height: totalH, crownX, crownZ };
}

export function createPalms({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'palms';
  const rng = createRng(2024);

  // 3 种树形变体
  const variants = [
    buildPalmGeometry(11),
    buildPalmGeometry(29),
    buildPalmGeometry(47),
  ];

  const trunkMat = toon('#a9784f', { roughness: 0.9 });
  const trunkTopMat = toon('#8f623d', { roughness: 0.92 });
  // 棕榈叶：带一点透光感（低强度暖色 emissive）与高光，逆光下不再是一整块死绿
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#48b45c',
    roughness: 0.62,
    metalness: 0.0,
    emissive: '#2f6a1e',
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    flatShading: false,
  });
  const leafMat2 = new THREE.MeshStandardMaterial({
    color: '#6ccb6a',
    roughness: 0.66,
    metalness: 0.0,
    emissive: '#3d7a24',
    emissiveIntensity: 0.32,
    side: THREE.DoubleSide,
  });
  // 叶片轻摆（共享时间 uniform，顶点级风动）
  const windUniform = { value: 0 };
  const coatLeaf = (mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLeafWind = windUniform;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uLeafWind;'
      ).replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float leafH = clamp((position.y - 3.4) * 0.38, 0.0, 1.0);
           float ph = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
           transformed.x += sin(uLeafWind * 1.4 + ph + leafH * 5.0) * 0.09 * leafH;
           transformed.z += cos(uLeafWind * 1.1 + ph * 1.3 + leafH * 4.0) * 0.07 * leafH;
         #endif`
      );
    };
    mat.customProgramCacheKey = () => 'palm-leaf-wind';
  };
  coatLeaf(leafMat);
  coatLeaf(leafMat2);
  const nutMat = toon('#6d4a2f', { roughness: 0.8 });
  const heartMat = toon('#7aa63f', { roughness: 0.85 });

  // 布置：沿着海滩内缘 + 园区内点缀 + 广场装饰
  const spots = [];

  // 1) 环岛沙滩（避开水上栈桥与灯塔）
  const beachCount = 74;
  for (let i = 0; i < beachCount; i++) {
    const a = (i / beachCount) * TAU + rng.range(-0.05, 0.05);
    const rt = rng.range(0.82, 0.93);
    // 从原点沿角度 a 向外找到 radialT = rt 的位置
    let lo = 5, hi = 92;
    for (let k = 0; k < 22; k++) {
      const mid = (lo + hi) / 2;
      const x = Math.cos(a) * mid, z = Math.sin(a) * mid;
      const edge = islandEdgeAt(x, z);
      if (mid / edge < rt) lo = mid; else hi = mid;
    }
    const r = (lo + hi) / 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isReservedZone(x, z, 2.2)) continue;
    if (inPlazaSightCorridor(x, z)) continue;
    // 避开主路径、栈桥与新海滨支路
    if (distToPolyline(x, z, LAYOUT.mainPath) < 3.6) continue;
    if (distToPolyline(x, z, LAYOUT.pier) < 4.2) continue;
    if (distToPolyline(x, z, LAYOUT.paths.eastBeach) < 3.2) continue;
    if (distToPolyline(x, z, LAYOUT.paths.toLighthouse) < 3.2) continue;
    // 入口拱门附近的视线：留给抵达视角一条清爽的前景
    if (Math.hypot(x - LAYOUT.entrance.x, z - LAYOUT.entrance.z) < 4.4) continue;
    spots.push({ x, z, s: rng.range(0.85, 1.25), v: rng.int(0, 2) });
  }

  // 2) 园区内部点缀（草坪边缘、小径旁）+ 扩大岛屿新增的开阔草坪
  const inner = [
    [-16.5, 9.0], [-17.2, 11.8], [-9.6, 17.6], [-6.4, 19.6],
    [10.8, 21.6], [12.5, 16.6], [16.8, 12.0], [17.2, 8.2], [14.0, -0.5],
    [11.0, -3.6], [6.2, -12.2], [3.0, -13.2], [-1.5, -15.2], [-10.5, -13.2],
    [-16.5, -5.6], [-18.5, 2.0], [-12.8, 5.2], [12.2, 2.2],
    // 新增陆地：东侧海滨长廊与内侧草坪
    [19.5, 15.8], [24.5, 14.6], [30.0, 12.2], [35.5, 9.8], [39.6, 8.8],
    [22.5, 22.0], [27.5, 20.8], [32.5, 18.2],
    // 新增陆地：南侧海滩与入口外侧
    [10.8, 27.2], [15.5, 30.4], [21.5, 27.4], [23.0, 30.6],
    // 新增陆地：北岬引道两侧与西北草坪
    [-3.6, -22.0], [-7.0, -31.5], [-1.2, -34.0], [-13.5, -38.5],
    [-18.5, -30.0], [-24.0, -22.0], [-26.5, -12.0], [-25.0, 3.0],
    [-22.5, 20.0], [-12.0, 30.0], [-2.5, 33.2],
    // 新增陆地：东北开阔草地
    [17.5, -19.0], [22.5, -14.5], [26.5, -8.0], [12.5, -14.0],
    // 西南漫游大草坪（外扩新陆地）
    [-33.4, 18.2], [-28.8, 16.4], [-31.4, 12.6], [-36.0, 8.6], [-39.6, 12.6],
    [-43.0, 18.0], [-42.0, 24.0], [-37.2, 27.2], [-30.6, 27.4], [-25.2, 24.0],
    [-24.6, 17.6], [-25.8, 11.0], [-39.4, 5.8], [-44.2, 12.4], [-42.8, 20.4], [-34.6, 4.8],
    // 东北花海草甸（外扩新陆地）
    [15.0, -15.4], [19.2, -17.4], [25.6, -21.0], [28.8, -20.6], [23.8, -25.4],
    [28.2, -25.8], [33.6, 2.6], [30.8, 8.8], [11.4, -14.4], [21.8, -19.6],
  ];
  for (const [x, z] of inner) {
    if (isReservedZone(x, z, 2.0)) continue;
    if (inPlazaSightCorridor(x, z)) continue;
    if (distToPolyline(x, z, LAYOUT.mainPath) < 3.6) continue;
    if (distToPolyline(x, z, LAYOUT.pier) < 4.2) continue;
    if (distToPolyline(x, z, LAYOUT.paths.eastBeach) < 3.6) continue;
    if (distToPolyline(x, z, LAYOUT.paths.toLighthouse) < 3.4) continue;
    if (distToPolyline(x, z, LAYOUT.paths.toWestMeadow) < 3.0) continue;
    if (distToPolyline(x, z, LAYOUT.paths.westMeadow) < 3.0) continue;
    if (distToPolyline(x, z, LAYOUT.paths.northMeadow) < 3.0) continue;
    spots.push({ x, z, s: rng.range(0.9, 1.3), v: rng.int(0, 2) });
  }

  // 按区域过滤：只创建属于该区域的棕榈
  const zoneSpots = zone ? spots.filter((s) => zoneIdAt(s.x, s.z) === zone) : spots;

  // 用 InstancedMesh 渲染三种变体
  for (let v = 0; v < variants.length; v++) {
    const varSpots = zoneSpots.filter((s) => s.v === v);
    if (!varSpots.length) continue;
    const { trunk, leaves, nuts, heart, height } = variants[v];

    const trunkIM = new THREE.InstancedMesh(trunk, trunkMat, varSpots.length);
    const leafIM = new THREE.InstancedMesh(leaves, v % 2 === 0 ? leafMat : leafMat2, varSpots.length);
    const nutIM = new THREE.InstancedMesh(nuts, nutMat, varSpots.length);
    const heartIM = new THREE.InstancedMesh(heart, heartMat, varSpots.length);
    trunkIM.castShadow = leafIM.castShadow = nutIM.castShadow = heartIM.castShadow = true;
    trunkIM.receiveShadow = true;
    leafIM.receiveShadow = false;
    const dummy = new THREE.Object3D();

    varSpots.forEach((s, i) => {
      const y = heightAt(s.x, s.z);
      dummy.position.set(s.x, y - 0.1, s.z);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.setScalar(s.s);
      dummy.updateMatrix();
      trunkIM.setMatrixAt(i, dummy.matrix);
      leafIM.setMatrixAt(i, dummy.matrix);
      nutIM.setMatrixAt(i, dummy.matrix);
      heartIM.setMatrixAt(i, dummy.matrix);
    });
    trunkIM.instanceMatrix.needsUpdate = true;
    leafIM.instanceMatrix.needsUpdate = true;
    nutIM.instanceMatrix.needsUpdate = true;
    heartIM.instanceMatrix.needsUpdate = true;
    trunkIM.frustumCulled = false;
    leafIM.frustumCulled = false;
    nutIM.frustumCulled = false;
    heartIM.frustumCulled = false;
    group.add(trunkIM, leafIM, nutIM, heartIM);
  }

  // 记录树的位置用于其他物体避让
  group.userData.palmSpots = zoneSpots;
  // 棕榈树干碰撞体（基部半径约 0.24~0.28，按比例缩放）
  group.userData.colliders = zoneSpots.map((sp) => ({ t: 'c', x: sp.x, z: sp.z, r: 0.3 * sp.s + 0.06 }));
  group.userData.palmHeight = 5.2;
  group.userData.updateWind = (t) => { windUniform.value = t; };
  return group;
}

/* ---------------- 布置辅助 ---------------- */

function islandEdgeAt(x, z) {
  return coastEdge(x, z);
}

export function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - x1) * dx + (z - z1) * dz) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = x1 + dx * t, pz = z1 + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) best = d;
  }
  return best;
}

/** 广场南侧中轴视线走廊：让从沙滩/广场方向看向喷泉的视野不被棕榈叶遮挡 */
export function inPlazaSightCorridor(x, z) {
  return z > 12.0 && z < 27.0 && x > -2.6 && x < 7.8;
}

/** 保留区域：广场、栈桥、灯塔、建筑与轨道 */
export function isReservedZone(x, z, margin = 1.5) {
  const { plaza } = LAYOUT;
  if (Math.hypot(x - plaza.x, z - plaza.z) < plaza.r + 1.6 + margin) return true;
  if (Math.hypot(x - LAYOUT.wheel.x, z - LAYOUT.wheel.z) < 7.5 + margin) return true;
  if (Math.hypot(x - LAYOUT.lighthouse.x, z - LAYOUT.lighthouse.z) < 3.4 + margin) return true;
  for (const s of LAYOUT.stalls) {
    if (Math.hypot(x - s.x, z - s.z) < (s.type === 'tent' ? 2.7 : 2.3) + margin) return true;
  }
  for (const [px, pz] of LAYOUT.coaster.points) {
    if (Math.hypot(x - px, z - pz) < 2.6 + margin) return true;
  }
  for (const raw of Object.values(LAYOUT.paths)) {
    if (distToPolyline(x, z, raw) < 1.3 + margin * 0.5) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/*  灌木、花丛、岩石等低矮植被（InstancedMesh）                          */
/* ------------------------------------------------------------------ */

export function createShrubsAndRocks({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'shrubbery';
  const rng = createRng(404);
  const dummy = new THREE.Object3D();

  // 灌木：三团小圆冠拼成一簇，比单个球体更自然
  const bushGeo = (() => {
    const a = new THREE.IcosahedronGeometry(0.78, 1).scale(1, 0.82, 1);
    const b = new THREE.IcosahedronGeometry(0.58, 1).translate(0.55, -0.08, 0.18);
    const c = new THREE.IcosahedronGeometry(0.52, 1).translate(-0.42, -0.12, -0.36);
    const g = mergeGeometries([a, b, c], false);
    a.dispose(); b.dispose(); c.dispose();
    return g;
  })();
  const bushIM = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: '#4caf50', roughness: 0.95, flatShading: true }), 420);
  // 花丛
  const flowerGeo = new THREE.SphereGeometry(0.12, 8, 6);
  const FLOWER_CAP = 120;
  const flowerColors = ['#ff6b8b', '#ffd166', '#ff8a5b', '#ffffff', '#c58bff', '#ff5e5e', '#ffb3d1'];
  const flowerIMs = flowerColors.map((c) => ({
    im: new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, emissive: c, emissiveIntensity: 0.15 }), 120),
    n: 0,
  }));
  // 岩石：细分一层的二十面体，带更多切面
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rockIM = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: '#98999e', roughness: 0.95, flatShading: true }), 180);

  let bushN = 0, rockN = 0;
  const tryPlace = (minT, maxT, count) => {
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU;
      const r = rng.range(4, 52);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = heightAt(x, z);
      if (h < 0.7) continue;
      if (zone && zoneIdAt(x, z) !== zone) continue;
      if (isReservedZone(x, z, 1.4)) continue;
      if (distToPolyline(x, z, LAYOUT.mainPath) < 4.2) continue;
      const which = rng.int(0, 2);
      if (which === 0 && bushN < 420) {
        const s = rng.range(0.42, 0.85);
        dummy.position.set(x, h + s * 0.35, z);
        dummy.rotation.set(rng.range(-0.2, 0.2), rng() * TAU, rng.range(-0.2, 0.2));
        dummy.scale.set(s * rng.range(0.9, 1.3), s * rng.range(0.6, 0.85), s * rng.range(0.9, 1.3));
        dummy.updateMatrix();
        bushIM.setMatrixAt(bushN++, dummy.matrix);
      } else if (which === 1) {
        // 花丛：3-5 朵一簇
        const k = rng.int(3, 5);
        for (let f = 0; f < k; f++) {
          const fi = flowerIMs[rng.int(0, flowerIMs.length - 1)];
          if (fi.n >= 120) continue;
          const fx = x + rng.range(-0.3, 0.3), fz = z + rng.range(-0.3, 0.3);
          dummy.position.set(fx, heightAt(fx, fz) + rng.range(0.1, 0.3), fz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(rng.range(0.8, 1.4));
          dummy.updateMatrix();
          fi.im.setMatrixAt(fi.n++, dummy.matrix);
        }
      }
      if (rockN < 180 && rng() < 0.28) {
        const s = rng.range(0.35, 0.85);
        dummy.position.set(x + rng.range(-1, 1), h + s * 0.25, z + rng.range(-1, 1));
        dummy.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU);
        dummy.scale.set(s * rng.range(0.9, 1.5), s * rng.range(0.6, 0.95), s * rng.range(0.9, 1.4));
        dummy.updateMatrix();
        rockIM.setMatrixAt(rockN++, dummy.matrix);
      }
    }
  };
  tryPlace(0, 0, 2200);

  bushIM.count = bushN;
  rockIM.count = rockN;
  bushIM.castShadow = rockIM.castShadow = true;
  bushIM.receiveShadow = rockIM.receiveShadow = true;
  for (const f of flowerIMs) { f.im.count = f.n; f.im.frustumCulled = false; }
  bushIM.frustumCulled = rockIM.frustumCulled = false;
  group.add(bushIM, rockIM);
  for (const f of flowerIMs) if (f.n) group.add(f.im);

  // 海滩边的礁石群（浅水处）
  const beachRocks = [
    // 新海岸线沿线的礁石群（贴着水线）
    [47.8, 6.7, 1.4], [45.6, 8.8, 0.9],
    [37.0, 21.4, 1.2], [39.2, 19.6, 0.8],
    [26.5, 29.4, 1.3], [28.6, 29.8, 0.8],
    [15.6, 35.0, 1.1], [13.4, 34.0, 0.7],
    [3.8, 36.2, 1.3], [6.0, 35.0, 0.8],
    [-10.0, 37.3, 1.2], [-7.8, 36.0, 0.8],
    [-24.1, 30.8, 1.3], [-22.0, 29.4, 0.8],
    [-40.1, 25.1, 1.1], [-38.0, 26.2, 0.7],
    [-41.4, 8.8, 1.4], [-39.6, 6.8, 0.9],
    [-32.1, -6.8, 1.2], [-31.0, -8.8, 0.8],
    [-34.0, -21.2, 1.0], [-31.8, -22.0, 0.7],
    [-27.6, -39.5, 1.3], [-25.4, -37.8, 0.8],
    [-14.2, -52.8, 1.2], [-16.4, -51.6, 0.8],
    [4.5, -51.2, 1.1], [6.4, -49.8, 0.7],
    [17.1, -42.3, 1.3], [19.0, -41.2, 0.8],
    [25.7, -28.6, 1.2], [27.8, -29.6, 0.8],
    [27.8, -16.0, 1.0], [29.2, -14.6, 0.7],
    [36.8, -7.8, 1.2], [38.4, -6.0, 0.8],
  ];
  // 外扩后部分原礁石已深入草坪：只保留仍贴水线的礁石，并沿新海岸线补一圈浅水礁石
  const shorelineRocks = [
    [-55.5, 37.3, 1.2], [-64.1, 31.9, 0.9], [-68.6, 24.4, 1.3], [-69.4, 15.6, 0.9],
    [-67.7, 6.9, 1.2], [-65.1, -1.2, 0.8], [-63.0, -8.8, 1.3], [-61.3, -17.5, 0.9],
    [42.3, -23.1, 1.2], [42.9, -30.6, 0.8], [42.6, -38.9, 1.2], [40.1, -46.5, 0.8],
    [35.1, -52.3, 1.1], [28.4, -55.8, 0.8],
  ];
  const allRocks = [
    ...beachRocks.filter(([x, z]) => radialT(x, z) > 0.93),
    ...shorelineRocks,
  ];
  const zoneRocks = zone ? allRocks.filter(([x, z]) => zoneIdAt(x, z) === zone) : allRocks;
  const brIM = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: '#8f959e', roughness: 0.95, flatShading: true }),
    Math.max(1, zoneRocks.length)
  );
  zoneRocks.forEach(([x, z, s], i) => {
    dummy.position.set(x, heightAt(x, z) + s * 0.3, z);
    dummy.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU);
    dummy.scale.set(s * 1.3, s * 0.7, s * 1.1);
    dummy.updateMatrix();
    brIM.setMatrixAt(i, dummy.matrix);
  });
  brIM.count = zoneRocks.length;
  brIM.castShadow = true;
  brIM.receiveShadow = true;
  brIM.frustumCulled = false;
  if (zoneRocks.length) group.add(brIM);

  return group;
}
