import { finishPlainMaterial } from './realMaterials.js';
import * as T from 'three';

// Machine a bevel into an existing six-face UV layout. Keep the 24 face vertices
// and their UVs; every edge gets two triangles and every corner gets one.
const cache = new WeakMap();
const v = new T.Vector3();
function chamfer(source, scales) {
  const { width, height, depth, widthSegments, heightSegments, depthSegments } = source.parameters;
  if (widthSegments !== 1 || heightSegments !== 1 || depthSegments !== 1) return source;
  const half = [width / 2, height / 2, depth / 2];
  const size = half.map((x, i) => x * Math.abs(scales[i]));
  const radius = Math.min(.052, Math.min(...size) * .29);
  if (radius < .008 || Math.max(...size) < .129) return source;
  const p = source.attributes.position;
  if (!source.index || source.index.count !== 36 || p.count !== 24) return source;
  const corners = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < 24; i++) {
    v.fromBufferAttribute(p, i);
    if (half.some((h, j) => Math.abs(Math.abs(v.getComponent(j)) - h) > .00001)) return source;
    const k = (v.x > 0 ? 1 : 0) | (v.y > 0 ? 2 : 0) | (v.z > 0 ? 4 : 0);
    const axis = Math.floor(i / 8);
    corners[k][axis] = i;
  }
  if (corners.some(c => c.filter(Number.isFinite).length !== 3)) return source;
  const g = new T.BufferGeometry().copy(source);
  g.clearGroups();
  const pos = g.attributes.position;
  const indices = Array.from(source.index.array);
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 3; j++) {
      if (j === Math.floor(i / 8)) continue;
      const f = p.getComponent(i, j);
      pos.setComponent(i, j, f - Math.sign(f) * radius / Math.abs(scales[j]));
    }
  }
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  function triangle(i, j, k) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, j).sub(a);
    c.fromBufferAttribute(pos, k).sub(a);
    if (b.cross(c).dot(a) > 0) indices.push(i, j, k);
    else indices.push(i, k, j);
  }
  corners.forEach((corner, key) => {
    triangle(...corner);
    for (let axis = 0; axis < 3; axis++) {
      const other = key ^ (1 << axis);
      if (other < key) continue;
      const u = (axis + 1) % 3, w = (axis + 2) % 3;
      triangle(corner[u], corner[w], corners[other][w]);
      triangle(corner[u], corners[other][w], corners[other][u]);
    }
  });
  g.setIndex(indices);
  return g;
}

// Cut two shoulders and keep the shaft tangent to its original profile.
// Skip custom UVs, open tubes, deformed meshes, low-sided polygons and tiny hardware.
function turned(source) {
  const { radiusTop: rt, radiusBottom: rb, height, radialSegments: n,
    heightSegments, thetaStart, thetaLength, openEnded } = source.parameters;
  if (!source.index || !source.attributes.uv || openEnded || thetaLength !== Math.PI * 2 || thetaStart || heightSegments !== 1 ||
      n < 8 || n > 40 || Math.min(rt, rb) < .105 || height < .095) return source;
  const { position: p, uv } = source.attributes;
  const h = height / 2, r = Math.min(.042, h * .24, rt * .104, rb * .104);
  if (Math.abs(p.getY(0) - h) > 1e-5 || Math.abs(p.getZ(0) - rt) > 1e-5 ||
      Math.abs(p.getX(0)) > 1e-5 || Math.abs(p.getY(n+1) + h) > 1e-5 ||
      uv.getX(n) !== 1 || uv.getY(0) !== 1) return source;
  if (p.count !== 6 * n + 4 || source.index.count !== 12 * n) return source;
  for (let i = 0; i <= n; i++) {
    const angle = i * Math.PI * 2 / n;
    for (const offset of [0, n + 1]) {
      const j = i + offset, radius = offset ? rb : rt;
      v.set(radius * Math.sin(angle), offset ? -h : h, radius * Math.cos(angle));
      if (Math.abs(v.x - p.getX(j)) > 1e-5 || Math.abs(v.y - p.getY(j)) > 1e-5 ||
          Math.abs(v.z - p.getZ(j)) > 1e-5 || Math.abs(uv.getX(j) - i / n) > 1e-5 ||
          uv.getY(j) !== (offset ? 0 : 1)) return source;
    }
  }
  const g = new T.CylinderGeometry(rt, rb, height, n, 3);
  const { position, normal, uv: out } = g.attributes;
  const slope = (rb - rt) / height;
  for (let i = 0; i < position.count; i++) {
    const row = Math.floor(i / (n + 1));
    const top = position.getY(i) > 0;
    const radius = top ? rt : rb;
    const s = top ? 1 : -1;
    const bevel = row === 0 || row === 3;
    if (row < 4) {
      const a = out.getX(i) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      const f = radius + (bevel ? -r : r * slope * s);
      position.setXYZ(i, f * x, (h - (bevel ? 0 : r)) * s, f * z);
      out.setY(i, .5 + position.getY(i) / height);
      v.set(x, bevel ? s * 1.26 : slope, z).normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
    } else {
      position.setX(i, position.getX(i) * (1 - r / radius));
      position.setZ(i, position.getZ(i) * (1 - r / radius));
    }
  }
  return new T.BufferGeometry().copy(g);
}

export function profile(mesh) {
  const g = mesh.geometry;
  if (!mesh.material?.isMeshStandardMaterial || mesh.material.transparent || mesh.isSkinnedMesh ||
      g.attributes.color || g.morphAttributes.position ||
      (g.type !== 'BoxGeometry' && g.type !== 'CylinderGeometry')) return g;
  const unit = mesh.scale.x === 1 && mesh.scale.y === 1 && mesh.scale.z === 1;
  if (unit && cache.has(g)) return cache.get(g);
  const replacement = g.type === 'BoxGeometry' ? chamfer(g, mesh.scale.toArray()) : turned(g);
  // Walkable decks still use the original box dimensions after detailing.
  if (replacement !== g) replacement.parameters = { ...g.parameters };
  if (unit) cache.set(g, replacement);
  return replacement;
}

export function finishModels(root) {
  root.traverse(obj => {
    const m = obj.material;
    if (!obj.isMesh || !m?.isMeshStandardMaterial || m.transparent) return;
    // A moving or repurposed instance buffer keeps its original vertex layout.
    if (!obj.isInstancedMesh && obj.geometry.attributes.position.usage === T.StaticDrawUsage) {
      obj.geometry = profile(obj);
    }
    if (obj.geometry.attributes.uv) finishPlainMaterial(m);
    if (!m.emissive.getHex()) obj.receiveShadow = true;
  });
}
