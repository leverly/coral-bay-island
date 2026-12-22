import * as THREE from 'three';
import { createRng } from '../../shared/core/rng.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import {
  createBroadleafForest,
  createRockScatter,
  createGrassTufts,
  createFlowerField,
  makeInstanced,
} from '../../shared/island-kit/nature.js';
import { height, inChannel, radius, riverWidth, riverX } from './terrain.js';

// 叶轴呈弓形，羽状小叶两侧下垂。较矮的林下植株使用完整阔叶和折起的中脉。
function rosette(palm) {
  const verts = [],
    colors = [],
    indices = [];
  const point = (x, y, z, light) => {
    verts.push(x, y, z);
    colors.push(light, light, light * 0.86);
    return verts.length / 3 - 1;
  };
  const count = palm ? 10 : 7;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4,
      c = Math.cos(angle),
      s = Math.sin(angle),
      f = i / count;
    const length = (palm ? 3.6 : 1.36) * (1 - 0.53 * f);
    const blade = (u, w, drop, tone = 1) => {
      const h = (palm ? 5.55 : -0.07) + (palm ? 1.9 : 0.9) * u * (2.1 + f * 1.1 - u * (2.6 - f));
      const light = tone * (0.48 + 0.45 * u + f * 0.33);
      return point((palm ? 0.83 : 0) + c * u * length - s * w, h - drop, s * u * length + c * w, light);
    };
    const n = palm ? 7 : 4;
    for (let j = 0; j <= n; j++) {
      const u = j / n,
        width = palm ? 0.034 * (1 - 0.9 * u) : 0.23 * Math.sin(Math.PI * u);
      const k = blade(u, -width, 0.48 * width, 0.9);
      blade(u, 0, 0, 1.18);
      blade(u, width, 0.43 * width);
      if (j < n) indices.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4);
    }
    if (!palm) continue;
    for (let j = 1; j <= 10; j++) {
      const u = j / 12,
        w = 0.55 * Math.sin(Math.PI * (0.12 + u * 0.85)) * (1 - 0.4 * f);
      for (const side of [-1, 1]) {
        const k = blade(u, 0, 0);
        blade(u + 0.082, 0, 0, 0.85);
        blade(u + 0.105, w * 0.6 * side, w * 0.28, 1.09);
        blade(u + 0.16, w * side, w * (0.75 + 0.16 * Math.sin(j * i)), 0.84);
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildJungle(root, updatables, wind, avoid, nearPath, colliders) {
  const rng = createRng(8123),
    forest = [],
    palms = [],
    shrubs = [],
    grass = [],
    flowers = [],
    rocks = [];
  const clear = (x, z, margin) =>
    !nearPath(x, z, margin) &&
    !inChannel(x, z, 0.62) &&
    !avoid.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < p.r ** 2);
  const plant = (list, x, z, scale) => {
    const p = { x, z, y: height(x, z), scale, s: scale, rot: rng() * 6.28 };
    if (p.y < 0.68) return;
    list.push(p);
    if (list === forest || list === palms)
      colliders.push({ t: 'c', x, z, r: (list === palms ? 0.19 : 0.36) * scale });
  };
  // 变距错行采样，给高大乔木留出生长空间；同一开阔地的植被密度成片变化。
  for (let i = -27; i <= 27; i++)
    for (let j = -27; j <= 27; j++) {
      const x = (i + rng.range(-0.41, 0.41)) * 4.25,
        z = (j + rng.range(-0.41, 0.41)) * 4.25;
      const shore = radius(Math.atan2(z, x)) - Math.hypot(x, z);
      if (
        Math.abs(height(x + 0.48, z) - height(x - 0.48, z)) > 1.25 ||
        Math.abs(height(x, z + 0.48) - height(x, z - 0.48)) > 1.25
      )
        continue;
      if (shore < 7 || !clear(x, z, 2.42) || inChannel(x, z, 3.4)) continue;
      if (Math.abs(-4 - x * 1.22 - z) < 5 && z < 19 && z > -34) continue;
      if (x > 56 && z > 54 && z > 86 - 0.28 * x) continue;
      if (x > 51 && x < 80 && Math.abs(z + 21) < 11) continue;
      if (rng() < 0.16 * (1 + Math.sin(x * 0.16) * Math.cos(z * 0.12))) continue;
      if (shore < 17 || rng() < 0.093) plant(palms, x, z, rng.range(0.72, 1.46));
      else plant(forest, x, z, rng.range(0.76, 1.6));
    }
  for (const [x, z, s] of [
    [8.45, 25, 1.13],
    [8, 31, 1.36],
    [-16, 31, 1.45],
    [-14, 24, 0.94],
    [10, 16, 1.1],
    [22, 7, 0.87],
    [-15, -26, 1.15],
    [-13, -19, 0.92],
    [8, -46, 0.84],
    [-13, -48, 1.2],
  ])
    plant(palms, x, z, s);
  for (let i = 0; i < 6300; i++) {
    const x = rng.range(-108, 108),
      z = rng.range(-108, 108);
    if (!clear(x, z, 1.45) || (x > 54 && x < 71 && z > 69)) continue;
    if (i % 19 === 0) plant(rocks, x, z, rng.range(0.27, 1.23));
    else plant(grass, x, z, rng.range(0.68, 1.38));
    if (i % 5 === 0) plant(shrubs, x, z, rng.range(0.52, 1.46));
    if (i % 11 === 0) plant(flowers, x, z, 1);
  }
  for (let i = 0; i < 280; i++) {
    const z = rng.range(-52, 85),
      x = riverX(z) + (i % 2 ? -1 : 1) * (riverWidth(z) + rng.range(0.5, 3));
    if (clear(x, z, 1.35)) plant(shrubs, x, z, rng.range(0.72, 1.48));
    const a = rng() * 6.28,
      r = radius(a) + rng.range(-2, 2);
    rocks.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0, scale: rng.range(0.23, 1.65) });
  }
  for (const [x, z] of [
    [9, 26],
    [8.9, 30],
    [-17, 26],
    [13, 15],
    [-12, -29],
    [14, -44],
  ]) {
    for (let i = 0; i < 12; i++) {
      const px = x + rng.range(-1, 1),
        pz = z + rng.range(-0.7, 0.7);
      plant(i % 3 ? flowers : shrubs, px, pz, rng.range(0.48, 0.98));
    }
  }
  // 分块剔除背后的树冠。沿岸、林下仍各用一组实例。
  function sector(p) {
    return (p.x < -32 ? 0 : p.x < 32 ? 1 : 2) + (p.z < -32 ? 0 : p.z < 32 ? 3 : 6);
  }
  function batches(geo, mat, items, castShadow) {
    for (let cell = 0; cell < 9; cell++) {
      const batch = makeInstanced(
        geo,
        mat,
        items.filter((p) => sector(p) === cell),
        { castShadow, receiveShadow: true },
      );
      if (!batch) continue;
      batch.frustumCulled = true;
      root.add(batch);
    }
  }
  for (let cell = 0; cell < 9; cell++) {
    const spots = forest.filter((p) => sector(p) === cell);
    const trees = createBroadleafForest('emerald', rng, spots, {
      palette: ['#52773c', '#537b37', '#739846', '#346843', '#719445', '#406e3b'],
      trunkColor: '#604936',
      wind,
      heightScale: 1.14,
      radius: 2.7,
      height: 6.5,
      variants: 2,
    });
    for (const im of trees.children) im.frustumCulled = true;
    root.add(trees);
  }
  const trunk = new THREE.CylinderGeometry(0.115, 0.245, 6, 7, 5, true);
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getY(i) + 3) / 6;
    pos.setXYZ(i, pos.getX(i) + 0.83 * u * u, pos.getY(i) + 2.6, pos.getZ(i));
  }
  trunk.computeVertexNormals();
  batches(
    trunk,
    applySurface(new THREE.MeshStandardMaterial({ color: '#867052' }), 'bark', { repeat: [1, 4] }),
    palms,
    true,
  );
  const leaves = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.68 });
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind;
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.y += .038 * length(position.xz) * sin(wind * 1.9 + position.z + instanceMatrix[3].x);`,
      );
  };
  for (const list of [palms, shrubs]) {
    for (const p of list) p.col = rng.pick(['#549139', '#82af3f', '#418642', '#6d9a32', '#40742f']);
    batches(rosette(list === palms), leaves, list, list === palms);
  }
  const tufts = createGrassTufts('emerald', rng, grass, { height: 0.58 });
  root.add(
    tufts,
    createRockScatter(rng, rocks, { color: '#676c57', color2: '#51554d' }),
    createFlowerField('emerald', rng, flowers, {
      height: 0.78,
      flowerSize: 0.124,
      palette: ['#eb571d', '#fbb02e', '#f65c46'],
    }),
  );
  updatables.push((t) => {
    tufts.userData.windU.value = t;
  });
}
