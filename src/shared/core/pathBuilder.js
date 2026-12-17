import * as THREE from 'three';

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
  const samples = points.map(([x, z]) => ({ x, z, y: yAt(x, z) }));
  const widths = [];
  let arc = 0;
  for (let i = 0; i < samples.length; i++) {
    if (i > 0) arc += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z);
    // 宽度按弧长缓慢起伏（不能按采样点索引，否则采样加密时会变成高频锯齿）
    widths.push(halfWidth * (0.93 + 0.07 * Math.sin(arc * 0.45 + 0.6)));
  }
  const positions = [], normals = [], uvs = [], indices = [];

  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next.x - prev.x, tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len; tz /= len;
    const nx = -tz, nz = tx;
    const w = widths[i];
    for (const side of [-1, 1]) {
      const x = p.x + nx * w * side;
      const z = p.z + nz * w * side;
      positions.push(x, yAt(x, z) + lift, z);
      normals.push(0, 1, 0);
      uvs.push(side < 0 ? 0 : 1, i * uScale);
    }
    if (i < samples.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const ribbon = new THREE.Mesh(geo, material);
  ribbon.receiveShadow = true;
  ribbon.renderOrder = 2;

  const group = new THREE.Group();
  group.add(ribbon);

  if (edgeMaterial) {
    // 两侧低矮路缘石（梯形截面：内侧竖直、外侧收坡，带石顶面）
    for (const side of [-1, 1]) {
      const cp = [], uvs = [], ci = [];
      const n = samples.length;
      const strip = (col, i) => i * 4 + col;
      for (let i = 0; i < n; i++) {
        const p = samples[i];
        const prev = samples[Math.max(0, i - 1)];
        const next = samples[Math.min(n - 1, i + 1)];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len; tz /= len;
        const nx = -tz, nz = tx;
        const w = widths[i];
        const ix = p.x + nx * (w + 0.02) * side;
        const iz = p.z + nz * (w + 0.02) * side;
        const ox = p.x + nx * (w + 0.02 + edgeWidth) * side;
        const oz = p.z + nz * (w + 0.02 + edgeWidth) * side;
        const iy = yAt(ix, iz) + lift;
        const oy = yAt(ox, oz) + lift;
        const top = Math.max(iy, oy) + edgeHeight;
        // 0 内底、1 内顶、2 外顶、3 外底
        cp.push(ix, iy - 0.05, iz, ix, top, iz, ox, top - 0.03, oz, ox, oy - 0.06, oz);
        const v = i * 0.4;
        uvs.push(0, v, 0.15, v, 0.35, v, 0.5, v);
        if (i < n - 1) {
          const a = strip(0, i), b = strip(0, i + 1);
          if (side > 0) {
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

