import { model } from '../../shared/island-kit/library.js';
import * as THREE from 'three';
import { createRng } from '../../shared/core/rng.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { canvasTex, uniqueMat } from '../../shared/island-kit/kit.js';

const TAU = Math.PI * 2;

export function createMinerals() {
  const stone = applySurface(uniqueMat('#d2c9ec', { roughness: 0.91, vertexColors: true }), 'rock', { repeat: [1, 1], strength: 0.8 });
  const quartz = new Map();
  return {
    bedrock(radius, depth, seed) {
      const rock = model('AetherRock' + (seed & 1));
      if (rock) {
        rock.rotation.y = seed * 2.4;
        rock.scale.set(radius, depth, radius);
        return rock;
      }
      const mesh = new THREE.Mesh(strata(radius, depth, seed), stone);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.noBake = true; // 岩层色保存在顶点上，通用合批只保留位置、法线、UV。
      return mesh;
    },
    quartz(color) {
      if (!quartz.has(color)) quartz.set(color, crystalMaterial(color));
      return quartz.get(color);
    },
  };
}

// 局部 y=0 是整块承重面。相邻层沿用同一组裂隙，局部退蚀，底部偏心收尖。
function strata(radius, depth, seed) {
  const random = createRng(seed);
  const n = radius > 4 ? 48 : 18;
  const rim = Array.from({ length: n }, (_, i) => {
    const a = TAU * (i + random.range(-0.22, 0.22)) / n;
    return { x: Math.sin(a), z: Math.cos(a),
      fracture: random.range(-0.08, 0.08) + 0.05 * Math.sin(5 * a),
      dip: 0.05 * Math.sin(2 * a) + random.range(-0.025, 0.025) };
  });
  const profile = [ // 深度、半径、岩层明度
    [0, 0.94, 0.86], [0.07, 1, 1.03], [0.21, 0.98, 0.93],
    [0.245, 0.88, 0.58], [0.29, 0.91, 0.84], [0.42, 0.82, 0.94],
    [0.47, 0.66, 0.63], [0.57, 0.65, 0.82], [0.76, 0.4, 0.72], [0.92, 0.15, 0.57],
  ];
  const rings = profile.map(([t, r], j) => rim.map(({ x, z, fracture, dip }) => {
    const size = r * (1 + (j ? fracture + random.range(-0.044, 0.044) : fracture * 0.3));
    const y = -depth * (t + (j ? dip * Math.min(1, t * 6) + random.range(-0.012, 0.012) : 0));
    return [(x * size + 0.17 * t * t) * radius, y, (z * size - 0.09 * t) * radius];
  }));
  const positions = [], colors = [], uv = [];
  function triangle(a, b, c, tint) {
    positions.push(...a, ...b, ...c);
    // 逐面选主投影轴，水平岩棚、立面和锥尖都按同一世界尺度采样。
    const normal = new THREE.Triangle(...[a, b, c].map(p => new THREE.Vector3(...p))).getNormal(new THREE.Vector3());
    const horizontal = Math.abs(normal.y) > 0.68;
    const side = Math.abs(normal.x) > Math.abs(normal.z);
    for (const [x, y, z] of [a, b, c]) {
      uv.push((horizontal || !side ? x : z) / 2.6, (horizontal ? z : y) / 2.6);
      colors.push(tint * 0.88, tint * 0.86, tint);
    }
  }
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    triangle([0, 0, 0], rings[0][i], rings[0][k], 0.85);
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1], b = rings[j];
      const tone = profile[j][2] * random.range(0.83, 1.1);
      triangle(a[i], b[i], a[k], tone);
      triangle(a[k], b[i], b[k], tone);
    }
    const end = rings.at(-1);
    triangle(end[i], [radius * 0.2, -depth * 1.08, -radius * 0.11], end[k], 0.52);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export function crystalMaterial(color) {
  // 每个晶面独立展开：根部包裹体、横向生长纹和棱边反光，不依赖透明排序。
  const map = canvasTex('dream-quartz', 128, 256, ctx => {
    const tint = ctx.createLinearGradient(0, 0, 0, 256);
    tint.addColorStop(0, '#ffffff'); tint.addColorStop(0.29, '#e8eafa');
    tint.addColorStop(0.65, '#b8bdde'); tint.addColorStop(1, '#514668');
    ctx.fillStyle = tint; ctx.fillRect(0, 0, 128, 256);
    const random = createRng(763);
    for (let i = 0; i < 60; i++) {
      const y = random.range(24, 256);
      ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.15)' : 'rgba(33,25,63,0.12)';
      ctx.fillRect(random.range(-48, 90), y, random.range(15, 124), random.range(0.5, 2));
    }
    ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.fillRect(0, 0, 2, 256);
    ctx.fillStyle = 'rgba(30,24,66,0.21)'; ctx.fillRect(124, 0, 4, 256);
  });
  return uniqueMat(color, { map, roughness: 0.17, metalness: 0.08, envMapIntensity: 1.45, emissive: color, emissiveIntensity: 0.035 });
}

// 近六方柱体，斜切肩面、互生大小晶面与偏心终端，保留锐利的逐面法线。
export function crystalGeom(radius, height) {
  const random = createRng(Math.round(radius * 3179 + height * 2141));
  const positions = [], uv = [];
  const sides = Array.from({ length: 6 }, (_, i) => {
    const a = i * TAU / 6 + random.range(-0.09, 0.09);
    const r = radius * random.range(0.86, 1.07);
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const shoulder = random.range(0.69, 0.79) + (i % 2) * 0.045;
    return [[x * 0.86, 0, z * 0.86], [x, height * 0.2, z],
      [x * 0.93, height * shoulder, z * 0.93], [x * 0.21 + radius * 0.15, height * (0.96 + 0.04 * Math.sin(a)), z * 0.21]];
  });
  for (let i = 0; i < 6; i++) {
    const a = sides[i], b = sides[(i + 1) % 6];
    for (let j = 0; j < 3; j++) {
      const u = j === 2 ? 0.35 : 0, v = j === 2 ? 0.65 : 1;
      for (const [p, s] of [[a[j], 0], [b[j], 1], [a[j + 1], u], [a[j + 1], u], [b[j], 1], [b[j + 1], v]]) {
        positions.push(...p); uv.push(s, p[1] / height);
      }
    }
    positions.push(...b[0], ...a[0], 0, 0, 0, ...a[3], ...b[3], radius * 0.15, height * 0.96, 0);
    uv.push(1, 0, 0, 0, 0.5, 0.1, 0, 0.95, 1, 0.95, 0.5, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
