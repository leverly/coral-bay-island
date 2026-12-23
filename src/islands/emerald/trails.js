import { model } from '../../shared/island-kit/library.js';
import * as THREE from 'three';
import { buildRibbon } from '../../shared/core/pathBuilder.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { M, bakeStatic, canvasTex, cylBetween, groundPathTexture } from '../../shared/island-kit/kit.js';
import { BRIDGES, height } from './terrain.js';

import { sampled } from './trailProfile.js';

const V = THREE.Vector3;
function suspensionBridge(root, bridge, walkDecks, colliders) {
  const { x, y, z, span, sag } = bridge;
  const group = new THREE.Group();
  group.name = 'emerald-river-bridge';
  group.position.set(x, y, z);
  const wood = applySurface(new THREE.MeshStandardMaterial({ color: '#996339' }), 'wood');
  const plait = canvasTex(
    'emerald-hemp',
    512,
    128,
    (ctx, w, h) => {
      for (let i = 0; i < w; i++)
        for (let j = 0; j < h; j++) {
          const twist = ((i / w) * 5 + (j / h) * 3) * Math.PI * 2;
          const light = 0.78 + 0.21 * Math.sin(twist) + 0.07 * Math.cos(2 * twist) + 0.052 * Math.sin(twist * 9);
          ctx.fillStyle = 'rgb(' + [192, 147, 92].map((c) => Math.round(c * light)).join(',') + ')';
          ctx.fillRect(i, j, 1, 1);
        }
    },
    { repeat: [38, 1] },
  );
  const rope = applySurface(new THREE.MeshStandardMaterial({ map: plait, roughness: 0.94 }), 'fabric', {
      repeat: [23, 1],
      strength: 0.61,
    }),
    dark = M('#473426'),
    iron = M('#32383a', { metalness: 0.6 });
  const dip = (dx) => sag * (((dx * 2) / span) ** 2 - 1);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.11, 2.16, 48), dark);
  const pos = deck.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + dip(pos.getX(i)));
  deck.geometry.computeVertexNormals();
  deck.position.y = -0.16;
  group.add(deck);
  walkDecks.push({ group, mesh: deck, material: 'wood', heightAt: (wx) => y + dip(wx - x) });
  const box = (w, h, d, m, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const n = Math.round(span / 0.29);
  for (let i = 0; i < n; i++) {
    const dx = span * ((i + 0.5) / n - 0.5);
    const plank = box(span / n - 0.013, 0.13, 2.25 + 0.051 * Math.sin(i * 4), wood, dx, dip(dx) - 0.065, 0);
    plank.rotation.z = Math.atan((8 * sag * dx) / (span * span));
    // 每块板从不同位置截取原木，沿长轴铺纹，避免相同横纹在主视线内连成条带。
    const uv = plank.geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      const u = uv.getX(k),
        v = uv.getY(k);
      uv.setXY(k, i * 0.237 + u * 0.134, v * 0.95 + Math.sin(i * 5));
    }
    if (i % 3 === 0)
      for (const s of [-1, 1]) {
        box(0.062, 0.016, 0.063, iron, dx, dip(dx) + 0.003, s * 0.892).rotation.z = plank.rotation.z;
      }
  }
  for (const side of [-1, 1]) {
    colliders.push({ t: 'r', x, z: z + side * 1.035, hx: span / 2, hz: 0.055, rot: 0 });
    for (const end of [-1, 1]) {
      const dx = end * (span * 0.5 - 0.28);
      const post = model('TrailLantern');
      if (post) {
        post.position.set(dx, 0, side * 1.04);
        group.add(post);
      } else {
        box(0.29, 6.1, 0.3, wood, dx, 0.95, side * 1.04);
        for (const h of [0.29, 1.1, 3.58, 3.92]) box(0.34, 0.114, 0.34, iron, dx, h, side * 1.04);
        box(0.3, 0.38, 0.3, M('#ffcf73', { emissive: '#ff9b38', emissiveIntensity: 1.2 }), dx, 4.19, side * 1.04);
        box(0.44, 0.075, 0.44, dark, dx, 4.4, side * 1.04);
      }
    }
    const top = (dx) => 3.83 + dip(dx) * (1 + 2.45 / sag);
    for (const [level, radius] of [
      [top, 0.067],
      [(d) => dip(d) + 1.03, 0.048],
      [(d) => dip(d) + 0.5, 0.024],
      [(d) => dip(d) - 0.23, 0.075],
    ]) {
      const pts = Array.from({ length: 25 }, (_, i) => {
        const dx = (i / 24 - 0.5) * span;
        return new V(dx, level(dx), side * 1.035);
      });
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, radius, 7), rope));
    }
    for (let i = 1; i < 32; i++) {
      const dx = span * (i / 32 - 0.5);
      const p = new V(dx, dip(dx) - 0.24, side * 1.035);
      group.add(cylBetween(p, p.clone().setY(top(dx)), 0.02, 0.025, rope, 5));
      const level = dip(dx),
        dz = side * 1.035;
      // 吊索夹、桥下横枕与扶手绑绳跟随同一悬链线。
      const clamp = box(0.135, 0.165, 0.181, iron, dx, top(dx), dz);
      clamp.rotation.z = Math.atan((8 * (sag + 2.45) * dx) / (span * span));
      box(0.064, 0.06, 0.205, wood, dx, top(dx), dz);
      if (i % 4 === 0) {
        box(0.114, 1.33, 0.113, dark, dx, level + 0.42, dz);
        box(0.183, 0.167, 0.199, iron, dx, level + 0.09, dz);
        box(0.162, 0.144, 1.27, wood, dx, level - 0.218, side * 0.635);
        for (const h of [0.5, 1.03]) {
          for (const dy of [-0.042, 0, 0.042]) {
            const knot = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.023, 4, 8), rope);
            knot.position.set(dx, level + h + dy, dz);
            knot.rotation.x = Math.PI / 2 + 0.116;
            group.add(knot);
          }
        }
      }
    }
  }
  bakeStatic(group, { except: [deck] });
  root.add(group);
}

export function buildTrails(root, walkDecks, colliders) {
  const paths = new THREE.Group();
  paths.name = 'emerald-paths';
  const earth = new THREE.MeshStandardMaterial({
    map: groundPathTexture('emeraldTrail', {
      base: '#b08a5f',
      dark: '#795638',
      light: '#dcba89',
      stone: 14,
    }),
    roughness: 0.96,
  });
  const edge = M('#745331');
  for (const points of sampled)
    paths.add(
      buildRibbon(points, {
        halfWidth: 0.96,
        lift: 0.075,
        yAt: height,
        material: earth,
        edgeMaterial: edge,
        edgeWidth: 0.1,
        edgeHeight: 0.06,
        uScale: 0.25,
      }),
    );
  bakeStatic(paths);
  root.add(paths);
  for (const b of BRIDGES) suspensionBridge(root, b, walkDecks, colliders);

  // 对道路采样建网格索引，林木散布不必逐一遍历整座岛的道路。
  const cells = new Map();
  const cell = (n) => Math.floor(n / 5);
  const key = (i, j) => i * 128 + j;
  for (const pts of sampled)
    for (const p of pts) {
      const k = key(cell(p[0]), cell(p[1]));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
  return (x, z, gap = 1.5) => {
    if (BRIDGES.some((b) => Math.abs(x - b.x) < b.span * 0.5 + gap && Math.abs(z - b.z) < gap + 0.8)) return true;
    for (let i = cell(x - gap); i <= cell(x + gap); i++) {
      for (let j = cell(z - gap); j <= cell(z + gap); j++) {
        if (cells.get(key(i, j))?.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < gap * gap)) return true;
      }
    }
    return false;
  };
}
