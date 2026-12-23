import { profile } from './profiles.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 合并一个子树的静态网格，显著减少 draw call（每匹马 / 每组造型 → 1 个网格）。
 * - except：不参与合并的对象（其子树整体跳过，例如动画中的 pivot/cabin、纹理面片、半透明水面）
 * - singleMaterial：把不同材质全部合成 1 个顶点色网格（用于木马等无发光材质的造型）
 * - 带自发光（emissiveIntensity > 1）的灯珠材质按原材质分桶保留实例，动画里的脉冲仍然有效
 */
export function mergeStatic(root, { except = [], singleMaterial = false } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const skip = new Set(except);
  const buckets = new Map();   // key: material 或 '__single__'
  const removals = [];
  root.traverse((obj) => {
    if (obj === root || !obj.isMesh || obj.isInstancedMesh) return;
    let p = obj;
    while (p && p !== root) { if (skip.has(p)) return; p = p.parent; }
    const mat = obj.material;
    if (Array.isArray(mat)) return;
    if (mat.map) return; // 带贴图的（条纹顶棚/旗帜等）保留原样，避免丢失花纹
    let g = profile(obj).clone();
    const m = new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
    g.applyMatrix4(m);
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const emissive = mat.emissiveIntensity > 1;
    let key, useOriginalMat = false;
    if (emissive) { key = mat; useOriginalMat = true; }
    else if (singleMaterial) key = '__single__';
    else key = mat;
    if (!useOriginalMat) {
      const col = mat.color || new THREE.Color('#ffffff');
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    } else if (g.attributes.color) {
      g.deleteAttribute('color');
    }
    if (!buckets.has(key)) buckets.set(key, { geos: [], mat: useOriginalMat ? mat : null });
    buckets.get(key).geos.push(g);
    removals.push(obj);
  });
  for (const o of removals) o.parent.remove(o);
  const created = [];
  for (const [key, bucket] of buckets) {
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    let outMat;
    if (bucket.mat) {
      outMat = bucket.mat;
      outMat.vertexColors = false;
    } else {
      const base = key === '__single__' ? null : key;
      outMat = new THREE.MeshStandardMaterial({
        color: '#ffffff', vertexColors: true,
        roughness: base ? base.roughness : 0.55,
        metalness: base ? base.metalness : 0.05,
      });
    }
    outMat.needsUpdate = true;
    const mesh = new THREE.Mesh(merged, outMat);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    root.add(mesh);
    created.push(mesh);
  }
  return created;
}
