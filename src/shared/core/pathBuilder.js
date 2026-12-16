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
export function buildRibbon(points, { halfWidth = 0.95, lift = 0.06, yAt = () => 0, material, edgeMaterial, uScale = 0.25 }) {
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
    // 两侧低矮路缘石
    for (const side of [-1, 1]) {
      const cp = [], ci = [];
      const n = samples.length;
      for (let i = 0; i < n; i++) {
        const p = samples[i];
        const prev = samples[Math.max(0, i - 1)];
        const next = samples[Math.min(n - 1, i + 1)];
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len; tz /= len;
        const nx = -tz, nz = tx;
        const w = widths[i];
        const cx = p.x + nx * (w + 0.02) * side;
        const cz = p.z + nz * (w + 0.02) * side;
        const cy = yAt(cx, cz) + lift;
        cp.push(cx, cy, cz, cx + nx * 0.24 * side, cy + 0.2, cz + nz * 0.24 * side);
        if (i < n - 1) {
          const a = i * 2;
          if (side > 0) ci.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          else ci.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const cgeo = new THREE.BufferGeometry();
      cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
      cgeo.setIndex(ci);
      cgeo.computeVertexNormals();
      const curb = new THREE.Mesh(cgeo, edgeMaterial);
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

