import { transmitLeaf } from '../../../shared/island-kit/foliage.js';
import { FACILITY_SPOTS } from '../../../shared/world/facilities.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from '../../../config.js';
import { heightAt, coastEdge, radialT } from '../terrain.js';
import { createRng } from '../../../shared/core/rng.js';
import { applySurface } from '../../../shared/core/realMaterials.js';
import { LAYOUT } from '../layout.js';
import { zoneIdAt } from '../zoneMap.js';

/* ------------------------------------------------------------------ */
/*  棕榈树：弯曲树干（带环纹）+ 棕榈叶，支持共享几何的 InstancedMesh   */
/* ------------------------------------------------------------------ */

// 将风权重存入 uv.x：叶柄锁在冠心，叶尖和羽片末端摆幅最大。
function buildFronds(rng, crown) {
  const positions = [], colors = [], uv = [], indices = [];
  const tiers = [
    // 叶数、水平伸展、起拱斜率、末端高差、色调
    [4, 1.85, 3.45, 1.12, '#839447'],
    [7, 3.05, 2.75, -0.45, '#527738'],
    [5, 2.42, 1.02, -1.82, '#466539'],
  ];
  for (const [count, reach, rise, end, tone] of tiers) {
    const offset = rng() * TAU;
    for (let i = 0; i < count; i++) {
      const a = offset + TAU * i / count + rng.range(-0.2, 0.2);
      const dx = Math.cos(a), dz = Math.sin(a);
      const len = reach * rng.range(0.88, 1.13);
      const lift = rise * rng.range(0.82, 1.16);
      const fall = lift - end + rng.range(-0.35, 0.35);
      const twist = rng.range(-0.38, 0.38);
      const shade = new THREE.Color(tone).multiplyScalar(rng.range(0.77, 1.2));
      const spine = new THREE.Color('#a49d51');
      const steps = Math.round(len * 5.1);
      // 叶轴局部坐标：t 沿弧长方向，across 横向，sweep 为羽片前掠量。
      function vertex(t, across, sweep, drop, color, value) {
        const run = len * t + sweep;
        // 相邻叶轴采样点间线性插值，保证羽片根部与叶轴贴合。
        const segment = t * steps, fraction = segment - Math.floor(segment);
        const curve = t * t + fraction * (1 - fraction) / (steps * steps);
        const side = across + twist * curve;
        const y = lift * t - fall * curve + across * twist - drop;
        positions.push(crown.x + dx * run - dz * side, crown.y + y, crown.z + dz * run + dx * side);
        colors.push(color.r * value, color.g * value, color.b * value);
        uv.push(curve + Math.max(0, Math.abs(across) - 0.055) * 0.45, across);
        return positions.length / 3 - 1;
      }
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, w = 0.054 - 0.045 * t;
        const k = vertex(t, -w, 0, 0, spine, 0.65);
        vertex(t, w, 0, 0, spine, 0.92);
        if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
      for (let j = 1; j < steps; j++) {
        const t = (j + 0.5) / steps;
        for (const s of [-1, 1]) {
          const width = rng.range(0.31, 0.45) / steps;
          const base = t + rng.range(-0.045, 0.045) / steps;
          const span = Math.sin(Math.PI * Math.pow(t, 0.83)) ** 0.65;
          const reach = s * span * rng.range(0.47, 0.65);
          const sweep = 0.18 + span * rng.range(0.19, 0.33);
          const bend = span * rng.range(0.25, 0.56) + 0.09 * t;
          const hue = rng.range(0.77, 1.19);
          // 两段折弯的独立羽片，叶缘留出透光的楔形间隙。
          const v = vertex(base - width, 0, 0, 0, shade, hue * 0.64);
          vertex(base + width, 0, 0, 0, shade, hue * 0.8);
          vertex(base - width, reach * 0.6, sweep * 0.5, bend * 0.22, shade, hue);
          vertex(base + width, reach * 0.6, sweep * 0.5, bend * 0.22, shade, hue * 1.17);
          vertex(base, reach, sweep, bend, shade, hue * 1.24);
          indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3, v + 2, v + 3, v + 4);
        }
      }
    }
  }
  return foliageGeometry(positions, colors, indices).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}

function foliageGeometry(positions, colors, indices) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPalmGeometry(seed) {
  const rng = createRng(seed);
  const h = rng.range(5.1, 5.85), lean = rng.range(0.58, 1.24), a = rng() * TAU;
  const crown = new THREE.Vector3(Math.cos(a) * lean, h, Math.sin(a) * lean);
  // 连续环网：基部根张，向上渐细，顶段向光回正。每隔两环压出浅叶痕。
  const rows = 26;
  const trunk = new THREE.CylinderGeometry(1, 1, 1, 11, rows, true);
  const { position, uv } = trunk.attributes;
  const tint = [];
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), t = uv.getY(i), angle = u * TAU;
    const scar = Math.round(t * rows) % 2;
    const r = (0.191 - 0.078 * t + 0.096 * Math.exp(-t * 14) + scar * 0.008) * (1 + 0.023 * Math.cos(angle * 5 + t * 4));
    const bend = t * t * (2.35 - 1.35 * t);
    const y = t * h + Math.sin(angle * 2 + t * 10) * 0.016;
    position.setXYZ(i, crown.x * bend + r * position.getX(i), y, crown.z * bend + r * position.getZ(i));
    const v = (scar ? 1 : 0.76) * (0.68 + Math.min(1, t * 6) * 0.32);
    tint.push(v, v, v);
  }
  trunk.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  trunk.computeVertexNormals();
  const leaves = buildFronds(rng, crown);
  const fruits = [];
  function addPart(geo, color) {
    const rgb = new THREE.Color(color);
    const attr = new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
    fruits.push(geo.setAttribute('color', attr));
  }
  addPart(new THREE.CylinderGeometry(0.15, 0.175, 0.5, 10).translate(crown.x, h - 0.16, crown.z), '#746b39');
  for (let n = 0; n < 5; n++) {
    const angle = n * TAU / 5;
    const nut = new THREE.SphereGeometry(0.14, 7, 4).scale(1, 1.28, 1);
    nut.translate(crown.x + Math.cos(angle) * 0.25, h - rng.range(0.19, 0.37), crown.z + Math.sin(angle) * 0.25);
    addPart(nut, rng.pick(['#7d773a', '#88713c', '#675531']));
  }
  return { trunk, leaves, nuts: mergeGeometries(fruits, false) };
}

// 变体几何跨区域共享；实例矩阵、包围球和风动时间仍由区域持有。
const palmSeeds = [11, 29, 47];
const palmVariants = [];

export function createPalms({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'palms';
  const rng = createRng(2024);
  const trunkMat = applySurface(new THREE.MeshStandardMaterial({ color: '#998268', roughness: 0.91, vertexColors: true }), 'bark', { repeat: [1, 5], strength: 0.8 });
  const nutMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, side: THREE.DoubleSide });
  const windUniform = { value: 0 };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  for (const mat of [leafMat, depth]) {
    mat.onBeforeCompile = (shader) => {
      if (mat === leafMat) shader.fragmentShader = transmitLeaf(shader.fragmentShader);
      shader.uniforms.uLeafWind = windUniform;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uLeafWind;'
      ).replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float w = uv.x;
           float ph = dot(instanceMatrix[3].xz, vec2(0.35, 0.27)) + position.x * 0.72 + position.z * 0.45;
           transformed.x += sin(uLeafWind * 1.4 + ph) * 0.12 * w;
           transformed.y += sin(uLeafWind * 1.9 + ph + w * 3.0) * 0.08 * w;
           transformed.z += cos(uLeafWind * 1.1 + ph * 1.3) * 0.08 * w;
         #endif`
      );
    };
    mat.customProgramCacheKey = () => 'palm-leaf-wind';
  }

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
  for (let v = 0; v < palmSeeds.length; v++) {
    const varSpots = zoneSpots.filter((s) => s.v === v);
    if (!varSpots.length) continue;
    palmVariants[v] ??= buildPalmGeometry(palmSeeds[v]);
    const { trunk, leaves, nuts } = palmVariants[v];

    const trunkIM = new THREE.InstancedMesh(trunk, trunkMat, varSpots.length);
    const leafIM = new THREE.InstancedMesh(leaves, leafMat, varSpots.length);
    const nutIM = new THREE.InstancedMesh(nuts, nutMat, varSpots.length);
    leafIM.customDepthMaterial = depth;
    trunkIM.castShadow = leafIM.castShadow = nutIM.castShadow = true;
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
      leafIM.setColorAt(i, new THREE.Color().setRGB(0.88 + 0.12 * Math.sin(s.x), 0.94 + 0.06 * Math.cos(s.z), 0.9));
    });
    // 静态实例可按区裁剪；留出风动余量。
    leafIM.computeBoundingSphere();
    leafIM.boundingSphere.radius += 0.25;
    group.add(trunkIM, leafIM, nutIM);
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
  const hotel = FACILITY_SPOTS.coral.hotel;
  if (Math.hypot(x - hotel.x, z - hotel.z) < 2.88 + margin) return true;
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

// 同一株灌木由不同高度的斜生枝组成，叶片沿枝条交错展开。
export function shrubGeometry(seed, branches = 12) {
  const rng = createRng(seed);
  const pos = [], col = [], idx = [];
  const stem = new THREE.Color('#594b30');
  function vertex(x, y, z, color, v) {
    pos.push(x, y, z);
    col.push(color.r * v, color.g * v, color.b * v);
    return pos.length / 3 - 1;
  }
  for (let j = 0; j < branches; j++) {
    const a = j * 2.4, dx = Math.cos(a), dz = Math.sin(a);
    const reach = Math.sqrt((j + 0.5) / branches) * rng.range(0.57, 0.81);
    const h = 1.15 - 0.83 * reach + rng.range(-0.14, 0.15);
    const k = vertex(-dz * 0.023, -0.55, dx * 0.023, stem, 0.55);
    vertex(dz * 0.023, -0.55, -dx * 0.023, stem, 0.6);
    vertex(dx * reach, h - 0.48, dz * reach, stem, 1);
    idx.push(k, k + 1, k + 2);
    for (let n = 0; n < 7; n++) {
      const t = 0.35 + 0.105 * n;
      const x = dx * reach * t, z = dz * reach * t, y = (h + 0.07) * t - 0.55;
      const dir = a + (n % 2 ? 1 : -1) * rng.range(0.3, 1.6);
      const ux = Math.cos(dir), uz = Math.sin(dir);
      const l = rng.range(0.26, 0.48), w = l * rng.range(0.3, 0.41);
      const rise = rng.range(0.08, 0.26) * t;
      const color = new THREE.Color(rng.pick(['#355634', '#476638', '#63803f', '#547546']));
      const v = 0.5 + t * 0.58;
      const m = vertex(x, y, z, color, v * 0.47);
      const cx = x + ux * l * 0.56, cz = z + uz * l * 0.56;
      vertex(cx - uz * w, y + rise, cz + ux * w, color, v);
      vertex(cx, y + rise + w * 0.37, cz, color, v * 1.24);
      vertex(cx + uz * w, y + rise, cz - ux * w, color, v * 0.88);
      vertex(x + ux * l, y + rise * 0.92 - 0.035, z + uz * l, color, v * 1.19);
      idx.push(m, m + 1, m + 2, m, m + 2, m + 3, m + 2, m + 1, m + 4, m + 3, m + 2, m + 4);
    }
  }
  return foliageGeometry(pos, col, idx);
}

export function flowerGeometry() {
  const pos = [-0.006, -0.4, 0, 0.006, -0.4, 0, 0, 0, 0];
  const col = [0.12, 0.26, 0.06, 0.12, 0.26, 0.06, 0.38, 0.42, 0.08];
  const idx = [0, 1, 2];
  for (let n = 0; n < 5; n++) {
    const a = n * TAU / 5, dx = Math.cos(a), dz = Math.sin(a);
    const k = pos.length / 3;
    pos.push(0, 0, 0, dx * 0.055 - dz * 0.034, 0.02, dz * 0.055 + dx * 0.034,
      dx * 0.098, 0.036, dz * 0.098, dx * 0.055 + dz * 0.034, 0.02, dz * 0.055 - dx * 0.034);
    col.push(0.87, 0.42, 0.03, 0.83, 0.8, 0.72, 1, 1, 0.97, 0.92, 0.9, 0.84);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return foliageGeometry(pos, col, idx);
}

// 连续扰动保持相邻三角形咬合，切去两片顶面并压暗受潮的下缘。
export function rockGeometry(phase, detail = 1) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const { position, uv } = geo.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const r = 1 + 0.11 * Math.sin(5 * x + 3 * z + phase) + 0.08 * Math.cos(y * 7 - 4 * z + phase);
    const top = Math.min(y * r, 0.63 + x * 0.27 - z * 0.12, 0.78 - x * 0.42);
    position.setXYZ(i, x * r + 0.18 * y, top, z * r - 0.15 * x);
    const v = 0.47 + 0.52 * THREE.MathUtils.smoothstep(top, -0.24, 0.52);
    colors.push(v, v, 0.92 * v + 0.03);
    uv.setXY(i, uv.getX(i) * 2, uv.getY(i));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createShrubsAndRocks({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'shrubbery';
  const rng = createRng(404);
  const dummy = new THREE.Object3D();
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.86 });
  const bushIM = new THREE.InstancedMesh(shrubGeometry(21), leafMat, 420);
  const flowerIM = new THREE.InstancedMesh(flowerGeometry(), leafMat, 840);
  const flowerColors = ['#cc795c', '#f2c563', '#d69061', '#fffae4', '#c19ab8', '#bf6649', '#e4a6a2'].map(c => new THREE.Color(c));
  const rockMat = applySurface(new THREE.MeshStandardMaterial({ color: '#a09e93', vertexColors: true, roughness: 0.93 }), 'rock', { repeat: [1.25, 1.25], strength: 0.8 });
  const rockIM = new THREE.InstancedMesh(rockGeometry(2), rockMat, 180);
  let bushN = 0, rockN = 0, flowerN = 0;
  for (let i = 0; i < 2200; i++) {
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
      bushIM.setColorAt(bushN, new THREE.Color().setRGB(0.88 + 0.17 * Math.cos(z), 0.96 + 0.15 * Math.sin(x), 0.92));
      bushIM.setMatrixAt(bushN++, dummy.matrix);
    } else if (which === 1) {
      // 花丛：3-5 朵一簇
      const k = rng.int(3, 5);
      for (let f = 0; f < k; f++) {
        if (flowerN >= flowerIM.instanceMatrix.count) break;
        const color = rng.pick(flowerColors);
        const fx = x + rng.range(-0.3, 0.3), fz = z + rng.range(-0.3, 0.3);
        dummy.position.set(fx, heightAt(fx, fz) + rng.range(0.1, 0.3), fz);
        dummy.rotation.set(0.22 * Math.sin(fz), fx * 3, 0.26 * Math.cos(fx));
        dummy.scale.setScalar(rng.range(0.8, 1.4));
        dummy.updateMatrix();
        flowerIM.setColorAt(flowerN, color);
        flowerIM.setMatrixAt(flowerN++, dummy.matrix);
      }
    }
    if (rockN < 180 && rng() < 0.28) {
      const s = rng.range(0.35, 0.85);
      const rx = x + rng.range(-1, 1), rz = z + rng.range(-1, 1);
      dummy.position.set(rx, heightAt(rx, rz) + s * 0.08, rz);
      dummy.rotation.set(rng.range(-0.28, 0.28), rng() * TAU, rng.range(-0.22, 0.22));
      dummy.scale.set(s * rng.range(0.9, 1.5), s * rng.range(0.6, 0.95), s * rng.range(0.9, 1.4));
      dummy.updateMatrix();
      rockIM.setMatrixAt(rockN++, dummy.matrix);
    }
  }
  bushIM.count = bushN;
  rockIM.count = rockN;
  flowerIM.count = flowerN;
  bushIM.castShadow = rockIM.castShadow = true;
  bushIM.receiveShadow = rockIM.receiveShadow = true;
  for (const im of [bushIM, rockIM, flowerIM]) if (im.count) group.add(im);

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
  if (zoneRocks.length) {
    // 主礁旁沿同一岩层走向布置低矮碎块，共用一批实例。
    const reef = new THREE.InstancedMesh(rockGeometry(4.2, 2), rockMat, zoneRocks.length * 5);
    let n = 0;
    for (const [x, z, s] of zoneRocks) {
      const scatter = createRng(Math.round(x * 100 + z * 1157));
      const yaw = Math.atan2(-z, x) + scatter.range(-0.65, 0.65);
      const pieces = scatter.int(3, 5);
      for (let i = 0; i < pieces; i++) {
        const angle = yaw + i * 2.4, d = i ? s * scatter.range(0.88, 1.58) : 0;
        const rx = x + d * Math.cos(angle), rz = z + d * Math.sin(angle);
        const size = i ? s * scatter.range(0.19, 0.52) : s;
        dummy.position.set(rx, heightAt(rx, rz) + size * 0.14, rz);
        dummy.rotation.set(scatter.range(-0.2, 0.2), yaw + scatter.range(-0.45, 0.45), scatter.range(-0.21, 0.21));
        dummy.scale.set(size * scatter.range(1.05, 1.42), size * scatter.range(0.56, 0.94), size * scatter.range(0.66, 0.96));
        dummy.updateMatrix();
        reef.setColorAt(n, new THREE.Color(scatter.pick(['#b1ada5', '#dbd2bd', '#b7b9b5', '#919696'])));
        reef.setMatrixAt(n++, dummy.matrix);
      }
    }
    reef.count = n;
    reef.castShadow = reef.receiveShadow = true;
    group.add(reef);
  }

  return group;
}
