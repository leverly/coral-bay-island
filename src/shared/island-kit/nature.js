import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { applySurface } from '../core/realMaterials.js';
import { createRng } from '../core/rng.js';
import { broadleafGeometry, coniferGeometry, leafMaterial } from './foliage.js';
import { islandHeightAt, islandRadialT } from '../world/fields.js';

/* ================================================================== */
/*  植被/岩石/云雾批量散布工具（InstancedMesh；四岛共用）                 */
/* ================================================================== */

const dummy = new THREE.Object3D();
const color = new THREE.Color();

function mergeAll(geos) {
  const gs = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(gs, false);
  gs.forEach((g) => g.dispose?.());
  return merged;
}

/** 按点集创建 InstancedMesh（带可选单例颜色变化） */
export function makeInstanced(geo, mat, items, { castShadow = true, receiveShadow = false, colorKey = 'col' } = {}) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y ?? 0, it.z);
    const r = it.rot ?? 0;
    dummy.rotation.set(it.rx ?? 0, r, it.rz ?? 0);
    const sx = it.sx ?? it.s ?? 1, sy = it.sy ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1;
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
    if (it[colorKey]) {
      color.set(it[colorKey]);
      im.setColorAt(i, color);
    }
  });
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  im.frustumCulled = false;
  return im;
}

/** 在陆地高度场随机撒点（带避让与密度过滤） */
export function scatterSpots(id, rng, {
  count = 100, minH = 0.9, maxH = 99, minR = 0, maxR = 1, spread = 31,
  avoid = [], minGap = 0, reject = null, tries = 12,
} = {}) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let ok = false;
    for (let t = 0; t < tries && !ok; t++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * spread * maxR;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (Math.hypot(x, z) < minR) continue;
      const h = islandHeightAt(id, x, z);
      if (h < minH || h > maxH) continue;
      if (islandRadialT(id, x, z) > 0.93) continue;
      let blocked = false;
      for (const av of avoid) {
        if (Math.hypot(x - av.x, z - av.z) < av.r) { blocked = true; break; }
      }
      if (blocked) continue;
      if (minGap > 0) {
        for (const p of out) {
          if (Math.hypot(x - p.x, z - p.z) < minGap) { blocked = true; break; }
        }
      }
      if (blocked) continue;
      if (reject && reject(x, z, h)) continue;
      out.push({ x, z, y: h });
      ok = true;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  阔叶林与针叶林：木质骨架和透光叶簇分别实例化，树皮不继承叶色。 */
/* ------------------------------------------------------------------ */

function trunkMaterial(color) {
  return applySurface(new THREE.MeshStandardMaterial({ color, roughness: .9 }), 'bark', { repeat: [1, 1], strength: .8 });
}

export function createBroadleafForest(id, rng, spots, {
  palette = ['#2f7d3c', '#3d9448', '#4fae52', '#27703a', '#5cb85e'],
  trunkColor = '#5a4030',
  scale = 1, heightScale = 1, radius = 1.55, height = 3.4, variants = 2, castShadow = true, wind,
} = {}) {
  const group = new THREE.Group();
  const { trunk, crowns } = broadleafGeometry(height, radius, variants);
  const trunkMat = trunkMaterial(trunkColor);
  const leafMat = leafMaterial({ wind });
  const perVariant = Array.from({ length: variants }, () => []);
  spots.forEach((p, i) => {
    const sc = (p.scale ?? rng.range(0.75, 1.3)) * scale;
    perVariant[i % variants].push({
      x: p.x, y: p.y - 0.05, z: p.z,
      rot: p.rot ?? rng() * Math.PI * 2,
      sx: sc * rng.range(0.9, 1.12), sy: sc * rng.range(0.9, 1.18) * heightScale, sz: sc * rng.range(0.9, 1.12),
      col: p.col ?? palette[Math.floor(rng() * palette.length)],
    });
  });
  const trunkIM = makeInstanced(trunk, trunkMat, perVariant.flat(), { castShadow, receiveShadow: true, colorKey: 'woodColor' });
  if (trunkIM) group.add(trunkIM);
  perVariant.forEach((items, vi) => {
    const im = makeInstanced(crowns[vi], leafMat, items, { castShadow, receiveShadow: true });
    if (im) group.add(im);
  });
  group.userData.trunkMat = trunkMat;
  group.userData.leafMat = leafMat;
  return group;
}

/* ------------------------------------------------------------------ */
/*  针叶/松树：螺旋轮生枝条（云阙山岭、浮岛）                                */
/* ------------------------------------------------------------------ */

export function createConifers(id, rng, spots, {
  palette = ['#2f6b4a', '#3a7d52', '#275c44', '#4a8e5e'],
  trunkColor = '#5b4232',
  scale = 1, wind,
} = {}) {
  const group = new THREE.Group();
  const { trunk, crown } = coniferGeometry();
  const trunkMat = trunkMaterial(trunkColor);
  const leafMat = leafMaterial({ pine: true, wind });
  const items = spots.map((p) => {
    const sc = (p.scale ?? rng.range(0.7, 1.35)) * scale;
    return {
      x: p.x, y: p.y - 0.06, z: p.z, rot: p.rot ?? rng() * Math.PI * 2,
      sx: sc * rng.range(0.88, 1.1), sy: sc * rng.range(0.9, 1.25), sz: sc * rng.range(0.88, 1.1),
      col: p.col ?? palette[Math.floor(rng() * palette.length)],
    };
  });
  const t = makeInstanced(trunk, trunkMat, items, { receiveShadow: true, colorKey: 'woodColor' });
  const c = makeInstanced(crown, leafMat, items, { receiveShadow: true });
  if (t) group.add(t);
  if (c) group.add(c);
  return group;
}

/* ------------------------------------------------------------------ */
/*  竹林：细杆 + 叶簇（云阙）                                           */
/* ------------------------------------------------------------------ */

export function createBambooGrove(id, rng, spots, { color = '#7fae5a', leaf = '#5a9a4a', height = 5.2 } = {}) {
  const group = new THREE.Group();
  const culmParts = [];
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const y0 = (i / segs) * height, y1 = ((i + 0.92) / segs) * height;
    const g = new THREE.CylinderGeometry(0.045 - i * 0.003, 0.052 - i * 0.003, y1 - y0, 5);
    g.translate(0, (y0 + y1) / 2, 0);
    culmParts.push(g);
    // 节环
    const ring = new THREE.CylinderGeometry(0.066, 0.066, 0.05, 5);
    ring.translate(0, y1, 0);
    culmParts.push(ring);
  }
  const culmGeo = mergeAll(culmParts);
  const leafParts = [];
  for (let i = 0; i < 5; i++) {
    const y = height * (0.58 + i * 0.1);
    const a = i * 2.1;
    for (let k = 0; k < 3; k++) {
      const p = new THREE.PlaneGeometry(1.0, 0.26);
      p.translate(0.45, 0, 0);
      p.rotateZ(-0.32 - k * 0.18);
      p.rotateY(a + k * 0.5);
      p.translate(0, y - k * 0.1, 0);
      leafParts.push(p);
    }
  }
  const leafGeo = mergeAll(leafParts);
  const culmMat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const leafMat = new THREE.MeshStandardMaterial({ color: leaf, roughness: 0.75, side: THREE.DoubleSide });
  const items = spots.map((p) => {
    const sc = p.scale ?? rng.range(0.75, 1.15);
    return { x: p.x, y: p.y - 0.05, z: p.z, rot: p.rot ?? rng() * Math.PI * 2, sx: sc, sy: sc * rng.range(0.85, 1.2), sz: sc };
  });
  const cem = makeInstanced(culmGeo, culmMat, items);
  const lem = makeInstanced(leafGeo, leafMat, items, { castShadow: false });
  if (cem) group.add(cem);
  if (lem) group.add(lem);
  return group;
}

/* ------------------------------------------------------------------ */
/*  草地/蕨类/花丛：交叉面片实例                                       */
/* ------------------------------------------------------------------ */

export function bladeClumpGeo(blades = 5, height = 0.55, width = 0.06) {
  const rand = createRng(813), pos = [], colors = [], uv = [], index = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.4 + rand.range(-.32, .32), ca = Math.cos(a), sa = Math.sin(a);
    const hh = height * rand.range(.7, 1.15), lean = rand.range(.21, .75);
    for (const t of [0, .56, 1]) {
      const d = hh * (.07 + lean * t * t);
      const y = hh * t * (1 - lean * .54 * t * t);
      for (const sign of [-1, 1]) {
        const w = sign * width * .5 * (1 - .98 * t * t);
        pos.push(ca * d - sa * w, y + w * t * .45, sa * d + ca * w);
        colors.push(.21 + t * 1.1, .33 + t * .74, .25 + t * .5);
        uv.push(.5 + sign * .5, t);
      }
    }
    for (const j of [6 * i, 6 * i + 2]) index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function createGrassTufts(id, rng, spots, {
  palette = ['#54a84e', '#69b85a', '#438f45', '#7cc86a'],
  height = 0.55, width = 0.07, scale = 1, wind = true,
} = {}) {
  const geo = bladeClumpGeo(5, height, width);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, vertexColors: true, side: THREE.DoubleSide });
  const items = spots.map((p) => {
    const sc = (p.scale ?? rng.range(0.7, 1.35)) * scale;
    return {
      x: p.x, y: p.y - 0.02, z: p.z, rot: p.rot ?? rng() * Math.PI * 2,
      sx: sc, sy: sc * rng.range(0.8, 1.35), sz: sc,
      col: p.col ?? palette[Math.floor(rng() * palette.length)],
    };
  });
  const im = makeInstanced(geo, mat, items, { castShadow: false, receiveShadow: true });
  if (im && wind) {
    const windU = { value: 0 };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = windU;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uWind;'
      ).replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float hfac = clamp(position.y * 1.6, 0.0, 1.0);
           float ph = instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.31;
           transformed.x += sin(uWind * 1.9 + ph) * 0.12 * hfac;
           transformed.z += cos(uWind * 1.5 + ph * 1.3) * 0.08 * hfac;
         #endif`
      );
    };
    mat.customProgramCacheKey = () => 'grass-wind';
    im.userData.windU = windU;
  }
  return im;
}

export function createFlowerField(id, rng, spots, {
  stemColor = '#4f8a44', palette = ['#ff6b8b', '#ffd166', '#ffffff', '#c58bff', '#ff8a5b', '#9bd7ff'],
  height = 0.42, flowerSize = 0.09,
} = {}) {
  const group = new THREE.Group();
  const stemGeo = new THREE.CylinderGeometry(0.014, 0.02, height, 4).translate(0, height / 2, 0);
  // 杯形花瓣保留卷边和中央凹陷，每瓣四面。
  const pos = [], colors = [], indices = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
    for (const [r, w, y] of [[0, 0, 0], [.85, -.61, .47], [.85, 0, .23], [.85, .61, .43], [1.63, 0, .56]]) {
      pos.push((ca * r - sa * w) * flowerSize, height + (y + sa * r * .2) * flowerSize, (sa * r + ca * w) * flowerSize);
      colors.push(1, r ? .95 : .32, r ? .91 : .07);
    }
    const j = 5 * i;
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3, j + 1, j + 4, j + 2, j + 2, j + 4, j + 3);
  }
  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  headGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  headGeo.setIndex(indices);
  headGeo.computeVertexNormals();
  const stemMat = new THREE.MeshStandardMaterial({ color: stemColor, roughness: .9 });
  const headMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .74 });
  const items = spots.map((p) => {
    const sc = p.scale ?? rng.range(0.75, 1.3);
    return {
      x: p.x, y: p.y - 0.02, z: p.z, rot: p.rot ?? rng() * Math.PI * 2,
      sx: sc, sy: sc * rng.range(0.8, 1.25), sz: sc,
      col: p.col ?? palette[Math.floor(rng() * palette.length)],
    };
  });
  const s = makeInstanced(stemGeo, stemMat, items, { castShadow: false, colorKey: 'stemColor' });
  const h = makeInstanced(headGeo, headMat, items, { castShadow: false });
  if (s) group.add(s);
  if (h) group.add(h);
  return group;
}

/* ------------------------------------------------------------------ */
/*  岩石：共顶点变形，按断面投影 UV；保留棱线而不逐三角形断裂。 */
/* ------------------------------------------------------------------ */

export function weatheredRock(seed, detail = 2, cliff = false) {
  const rand = createRng(seed);
  const source = new THREE.IcosahedronGeometry(1, detail);
  source.deleteAttribute('normal');
  source.deleteAttribute('uv');
  const g = mergeVertices(source);
  const p = g.attributes.position;
  const phase = rand() * 6.28, shear = rand.range(-.21, .18);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // 超椭球削平顶面与底部，偏斜断层令岩块具有不同朝向的破面。
    const n = cliff ? 5 : 3.1;
    const k = (Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n) ** (-1 / n);
    const seam = Math.sin(phase + 4 * x - z * 2 + y) * .095 + Math.cos(phase + z * 6 + y * 3) * .054;
    const r = k * (1 + seam - y * .11 + rand.range(-.048, .048));
    const top = .83 - x * .19 + .07 * Math.sin(z * 4 + phase);
    p.setXYZ(i, x * r + shear * y, Math.min(top, y * k) + seam * .47, z * r + .09 * x);
  }
  g.computeVertexNormals();
  const geo = g.toNonIndexed(), { position, normal } = geo.attributes;
  const uv = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2);
    const face = b.sub(a).cross(c.sub(a)).normalize();
    const top = Math.abs(face.y) > Math.max(Math.abs(face.x), Math.abs(face.z));
    const side = !top && Math.abs(face.x) > Math.abs(face.z);
    for (let j = i; j < i + 3; j++) {
      a.fromBufferAttribute(normal, j).lerp(face, cliff ? .53 : .29).normalize();
      normal.setXYZ(j, a.x, a.y, a.z);
      uv.push((side ? position.getZ(j) : position.getX(j)) * .55, top ? position.getZ(j) * .55 : position.getY(j) * (cliff ? 1.35 : .55));
    }
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export function rockMaterial(color, repeat = [1, 1], roughness = .91) {
  return applySurface(new THREE.MeshStandardMaterial({ color, roughness }), 'rock', { repeat, strength: .8 });
}

export function createRockScatter(rng, spots, {
  color = '#8a8f96', color2 = '#6f747c', flat = false, size = 1,
} = {}) {
  const group = new THREE.Group();
  const mat = rockMaterial('#ffffff');
  mat.flatShading = flat;
  const items = spots.map((p) => {
    const sc = (p.scale ?? rng.range(0.45, 1.2)) * size;
    return {
      x: p.x, y: p.y + sc * 0.09, z: p.z, rot: p.rot ?? rng() * Math.PI * 2, rx: rng.range(-0.2, 0.2),
      sx: sc * rng.range(0.85, 1.5), sy: sc * rng.range(0.55, 1.0), sz: sc * rng.range(0.85, 1.4),
      col: p.col ?? (rng() > 0.5 ? color : color2),
    };
  });
  for (let i = 0; i < 2; i++) {
    const batch = items.filter((_, j) => j % 2 === i);
    if (!batch.length) continue;
    const geo = weatheredRock(27 + i * 85, 1);
    const { position } = geo.attributes, tint = [];
    for (let j = 0; j < position.count; j++) {
      const f = THREE.MathUtils.smoothstep(position.getY(j), -.26, .77);
      tint.push(.47 + f * .65, .51 + f * .6, .48 + f * .52);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    mat.vertexColors = true;
    group.add(makeInstanced(geo, mat, batch, { castShadow: true, receiveShadow: true }));
  }
  return group;
}

/** 手工摆放的大石（单块，写入静态合并） */
export function bigRock(geoRng, scale = 1, color = '#7d8389') {
  const m = new THREE.Mesh(weatheredRock(Math.floor(geoRng() * 65536)), rockMaterial(color));
  m.scale.set(scale * geoRng.range(0.9, 1.4), scale * geoRng.range(0.6, 1.0), scale * geoRng.range(0.9, 1.4));
  m.rotation.set(geoRng() * 0.4, geoRng() * 6.28, geoRng() * 0.4);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ------------------------------------------------------------------ */
/*  云雾团：半透明球群（浮岛/山腰云海）                                  */
/* ------------------------------------------------------------------ */

export function createCloudBank({
  count = 8, spread = 20, y = 12, size = 4, color = '#ffffff', opacity = 0.55,
  center = [0, 0], drift = 0.25, seed = 5, flat = 0.55,
} = {}) {
  const rng = (() => {
    let s = seed;
    return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  })();
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 1, transparent: true, opacity, depthWrite: false,
    emissive: color, emissiveIntensity: 0.15,
  });
  const puffs = [];
  for (let i = 0; i < count; i++) {
    const g = new THREE.Group();
    const n = 4 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat);
      const s = size * (0.55 + rng() * 0.7);
      m.scale.set(s * 1.5, s * flat, s * 1.1);
      m.position.set((rng() - 0.5) * size * 2.4, (rng() - 0.5) * size * 0.6, (rng() - 0.5) * size * 1.5);
      g.add(m);
    }
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * spread;
    const bx = center[0] + Math.cos(a) * rr, bz = center[1] + Math.sin(a) * rr;
    const by = y + (rng() - 0.5) * size * 1.4;
    g.position.set(bx, by, bz);
    group.add(g);
    puffs.push({ g, bx, bz, by, ph: rng() * 6.28, sp: 0.4 + rng() * 0.5, amp: size * 0.25 });
  }
  return {
    group,
    update(t, dt) {
      for (const p of puffs) {
        p.g.position.x = p.bx + Math.sin(t * 0.06 * p.sp + p.ph) * drift * 8;
        p.g.position.z = p.bz + Math.cos(t * 0.05 * p.sp + p.ph * 1.3) * drift * 5;
        p.g.position.y = p.by + Math.sin(t * 0.3 * p.sp + p.ph) * p.amp;
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/*  木栅栏/木桩围栏                                                    */
/* ------------------------------------------------------------------ */

export function fenceRun(points, {
  postGap = 2.2, postH = 0.95, postR = 0.06, color = '#8a6644', ropes = 2, sag = 0.06, ropeColor = '#d9c8a4',
} = {}) {
  const group = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(postR * 0.85, postR, postH, 6);
  const postMat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: ropeColor, roughness: 0.85 });
  const anchors = [];
  const pts = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / postGap));
    for (let k = (i === 0 ? 0 : 1); k <= n; k++) {
      const tt = k / n;
      pts.push([a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt]);
    }
  }
  const anchorPts = [];
  for (const [x, z] of pts) {
    const y = 0; // 由调用方通过 group 定位或提供 y 函数，这里用用户数据
    anchors.push({ x, z });
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(x, postH / 2, z);
    p.castShadow = true;
    group.add(p);
    anchorPts.push(new THREE.Vector3(x, postH * 0.8, z));
  }
  for (let r = 0; r < ropes; r++) {
    const yFrac = ropes === 1 ? 0.75 : 0.45 + (r / (ropes - 1)) * 0.42;
    for (let i = 0; i < anchorPts.length - 1; i++) {
      const a = anchorPts[i].clone(); a.y = postH * yFrac;
      const b = anchorPts[i + 1].clone(); b.y = postH * yFrac;
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, postR * 0.3, 4, false), ropeMat);
      group.add(m);
    }
  }
  group.userData.anchors = anchors;
  return group;
}
