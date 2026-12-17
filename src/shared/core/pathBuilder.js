import * as THREE from 'three';
import { addPavingDetail } from './surfaceDetail.js';

/** 计算 Catmull-Rom 平滑折线（XZ 平面） */
export function catmullRom2D(points, segments = 24) {
  const pts = [points[0], ...points, points[points.length - 1]];
  const out = [];
  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2];
    for (let s = 0; s < segments; s++) {
      const t = s / segments, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** 沿平滑折线构建一条扁平带状网格（小径） */
export function buildRibbon(points, { halfWidth = 0.95, lift = 0.06, yAt = () => 0, material, edgeMaterial, uScale = 0.25, edgeHeight = 0.2, edgeWidth = 0.24 }) {
  // 稀疏直线段也要贴坡；不改变外部灯柱、长椅使用的 samplePath 结果。
  const samples = [];
  let length = 0;
  for (const [x, z] of points) {
    const start = samples.at(-1);
    const span = start ? Math.hypot(x - start.x, z - start.z) : 0;
    if (start && span < 1e-6) continue;
    const steps = Math.max(1, Math.ceil(span / 0.65));
    for (let j = 1; j <= steps; j++) {
      const sx = j === steps ? x : start.x + (x - start.x) * j / steps;
      const sz = j === steps ? z : start.z + (z - start.z) * j / steps;
      const y = yAt(sx, sz);
      const prev = samples.at(-1);
      if (prev) length += Math.hypot(sx - prev.x, y - prev.y, sz - prev.z);
      samples.push({ x: sx, z: sz, y, arc: length });
    }
  }
  const group = new THREE.Group();
  const n = samples.length;
  if (n < 2) return group;
  addPavingDetail(material);
  const closed = n > 2 && Math.hypot(samples[0].x - samples[n - 1].x, samples[0].z - samples[n - 1].z) < 1e-5;
  // 环路首尾共享切线；贴图和宽度变化在闭合处恰好走完整周期。
  const rate = scale => closed ? Math.round(length * scale) / length : scale;
  const widthRate = rate(0.45 / (2 * Math.PI)) * 2 * Math.PI;
  const pathRate = rate(uScale), curbRate = rate(0.4);
  const positions = [], uvs = [], indices = [];
  const strips = 4, stride = strips + 1;
  for (let i = 0; i < n; i++) {
    const p = samples[i];
    const prev = samples[i - 1] ?? samples[closed ? n - 2 : 0];
    const next = samples[i + 1] ?? samples[closed ? 1 : n - 1];
    const dx = next.x - prev.x, dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    p.nx = -dz / len;
    p.nz = dx / len;
    p.w = halfWidth * (0.93 + 0.07 * Math.sin(p.arc * widthRate + 0.6));
    // 两侧、四分点与中心分别采样，防止山坡上横跨两边的长三角穿地。
    for (let j = 0; j <= strips; j++) {
      const u = j / strips, offset = p.w * (2 * u - 1);
      const x = p.x + p.nx * offset, z = p.z + p.nz * offset;
      const y = offset === 0 ? p.y : yAt(x, z);
      positions.push(x, y + lift, z);
      uvs.push(u, p.arc * pathRate);
      if (i < n - 1 && j < strips) {
        const a = i * stride + j, b = a + stride;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const ribbon = new THREE.Mesh(geo, material);
  ribbon.receiveShadow = true;
  ribbon.renderOrder = 2;

  group.add(ribbon);

  if (edgeMaterial) {
    // 两侧低矮路缘石（梯形截面：内侧竖直、外侧收坡，带石顶面）
    for (const side of [-1, 1]) {
      const cp = [], uvs = [], ci = [];
      for (let i = 0; i < n; i++) {
        const p = samples[i];
        const { nx, nz, w } = p;
        const ix = p.x + nx * (w + 0.02) * side;
        const iz = p.z + nz * (w + 0.02) * side;
        const ox = p.x + nx * (w + 0.02 + edgeWidth) * side;
        const oz = p.z + nz * (w + 0.02 + edgeWidth) * side;
        const iy = yAt(ix, iz) + lift;
        const oy = yAt(ox, oz) + lift;
        const top = Math.max(iy, oy) + edgeHeight;
        // 0 内底、1 内顶、2 外顶、3 外底
        cp.push(ix, iy - 0.05, iz, ix, top, iz, ox, top - 0.03, oz, ox, oy - 0.06, oz);
        const v = p.arc * curbRate;
        uvs.push(0, v, 0.15, v, 0.35, v, 0.5, v);
        if (i < n - 1) {
          const a = i * 4, b = a + 4;
          if (side < 0) {
            for (let k = 0; k < 3; k++) ci.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
          } else {
            for (let k = 0; k < 3; k++) ci.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k);
          }
        }
      }
      const cgeo = new THREE.BufferGeometry();
      cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
      cgeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      cgeo.setIndex(ci);
      cgeo.computeVertexNormals();
      const curb = new THREE.Mesh(cgeo, edgeMaterial);
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);
    }
  }

  return group;
}

/** 生成一条小径的采样点（供灯柱、长椅等沿路布置使用） */
export function samplePath(points, segments = 24) {
  return catmullRom2D(points, segments);
}

