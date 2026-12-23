import { profile } from '../../../shared/core/profiles.js';
import { model, batchModels } from '../../../shared/island-kit/library.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStatic } from '../../../shared/core/mergeStatic.js';
import { applySurface } from '../../../shared/core/realMaterials.js';
import { flowerGeometry, rockGeometry, shrubGeometry } from './palms.js';
import { TAU } from '../../../config.js';
import { heightAt, radialT } from '../terrain.js';
import { createRng } from '../../../shared/core/rng.js';
import { LAYOUT } from '../layout.js';
import { catmullRom2D } from '../../../shared/core/pathBuilder.js';
import { zoneIdAt } from '../zoneMap.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts });

// mergeStatic 会跳过贴图或重建材质；此处按原材质合并，保留扫描纹理、顶点色和编译钩子。
export function batchStaticParts(root, except = []) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const buckets = new Map();
  root.traverse(obj => {
    if (!obj.isMesh || obj.isInstancedMesh || except.includes(obj)) return;
    if (!buckets.has(obj.material)) buckets.set(obj.material, []);
    buckets.get(obj.material).push(obj);
  });
  for (const [material, parts] of buckets) {
    if (parts.length < 2) continue;
    const indexed = parts.every(obj => obj.geometry.index);
    const geometries = parts.map(obj => {
      const src = profile(obj);
      const geo = !indexed && src.index ? src.toNonIndexed() : src.clone();
      return geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, obj.matrixWorld));
    });
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = parts.some(obj => obj.castShadow);
    mesh.receiveShadow = parts.some(obj => obj.receiveShadow);
    for (const obj of parts) obj.removeFromParent();
    root.add(mesh);
  }
}

// 每面按实际米数取样，纵向木纹顺长边走，错开相邻板的纹理起点。
export function board(parent, mat, size, center, rotation = [0, 0, 0]) {
  const geometry = new THREE.BoxGeometry(...size);
  const { uv } = geometry.attributes;
  const [w, h, d] = size;
  const offset = center[0] * 0.74 + center[1] * 0.53 + center[2] * 1.37;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const x = i < 8 ? d : w, y = i >= 8 && i < 16 ? d : h;
    if (x > y) uv.setXY(i, (1 - v) * y + offset, u * x);
    else uv.setXY(i, u * x + offset, v * y);
  }
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...center);
  mesh.rotation.set(...rotation);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  园林灯                                                             */
/* ------------------------------------------------------------------ */

const LAMP_TIPS = [];

function makeLamp() {
  const g = new THREE.Group();
  const metal = std('#2f3a45', { roughness: 0.5, metalness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.3, 10), metal);
  base.position.y = 0.15;
  base.castShadow = true;
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.0, 8), metal);
  post.position.y = 1.75;
  post.castShadow = true;
  g.add(post);
  // 灯头
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.24, 10), metal);
  cap.position.y = 3.62;
  g.add(cap);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 10), metal);
  collar.position.y = 3.47;
  g.add(collar);
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 14, 12),
    new THREE.MeshStandardMaterial({
      color: '#fff6dc',
      emissive: '#ffd27a',
      emissiveIntensity: 1.25,
      roughness: 0.35,
    })
  );
  globe.position.y = 3.27;
  g.add(globe);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), metal);
  finial.position.y = 3.78;
  g.add(finial);
  g.userData.top = new THREE.Vector3(0, 3.5, 0);
  return g;
}

function pathSidePoints(points, spacing = 4.2, offset = 1.7, skip = []) {
  const pts = catmullRom2D(points, 20);
  // 重采样
  const out = [];
  let acc = 0;
  let side = 1;
  for (let i = 1; i < pts.length; i++) {
    const [x1, z1] = pts[i - 1];
    const [x2, z2] = pts[i];
    acc += Math.hypot(x2 - x1, z2 - z1);
    if (acc >= spacing) {
      acc = 0;
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const x = x2 + nx * offset * side;
      const z = z2 + nz * offset * side;
      side *= -1;
      let blocked = false;
      for (const [sx, sz, sr] of skip) {
        if (Math.hypot(x - sx, z - sz) < sr) { blocked = true; break; }
      }
      if (!blocked) out.push([x, z]);
    }
  }
  return out;
}

/** 所有小径与广场周边的园林灯，返回 { group, update } */
export function createLamps({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'lamps';
  const spots = [];

  // 广场边缘一圈的灯柱（8 根，兼作灯串的锚点）
  const { plaza } = LAYOUT;
  const rimSpots = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const x = plaza.x + Math.cos(a) * (plaza.r + 0.85);
    const z = plaza.z + Math.sin(a) * (plaza.r + 0.85);
    rimSpots.push([x, z]);
    spots.push([x, z]);
  }

  // 沿各条小径两侧间隔布置
  const skip = [
    [plaza.x, plaza.z, plaza.r + 1.5],
    [LAYOUT.wheel.x, LAYOUT.wheel.z, 5.2],
  ];
  for (const raw of [LAYOUT.mainPath, ...Object.values(LAYOUT.paths)]) {
    for (const p of pathSidePoints(raw, 5.0, 1.75, skip)) spots.push(p);
  }
  // 外扩大草坪的环线灯柱（间距更疏、更自然；落在草地台地内）
  for (const raw of [LAYOUT.paths.toWestMeadow, LAYOUT.paths.westMeadow, LAYOUT.paths.northMeadow]) {
    for (const [lx, lz] of pathSidePoints(raw, 7.5, 1.9, skip)) {
      if (heightAt(lx, lz) > 0.45 && radialT(lx, lz) < 0.84) spots.push([lx, lz]);
    }
  }

  // 摩天轮登乘平台旁
  spots.push([LAYOUT.wheel.x + 4.6, LAYOUT.wheel.z + 4.4]);
  spots.push([LAYOUT.wheel.x - 4.8, LAYOUT.wheel.z + 4.6]);

  const zoneSpots = zone ? spots.filter(([x, z]) => zoneIdAt(x, z) === zone) : spots;
  const light = model('PierLight');
  const proto = light ?? makeLamp();
  const tips = [];
  // 每区只提交灯身与灯罩两批；保留发光材质供时段系统调节。
  if (zoneSpots.length) {
    const lamps = (light ? light.children : mergeStatic(proto)).map(({ geometry, material }) => {
      const instances = new THREE.InstancedMesh(geometry, material, zoneSpots.length);
      if (light) instances.name = 'PierLight-' + material.name;
      instances.castShadow = light ? material.name !== 'lamp' : material.emissiveIntensity <= 1;
      instances.receiveShadow = true;
      if (!light && instances.castShadow) applySurface(material, 'metal', { repeat: [1, 2], strength: 0.8 });
      group.add(instances);
      return instances;
    });
    zoneSpots.forEach(([x, z], i) => {
      const y = heightAt(x, z);
      proto.position.set(x, y, z);
      proto.rotation.y = (x * 0.7 + z) % TAU;
      proto.updateMatrix();
      for (const mesh of lamps) mesh.setMatrixAt(i, proto.matrix);
      tips.push(new THREE.Vector3(x, y + 3.5, z));
    });
  }
  LAMP_TIPS.length = 0;
  LAMP_TIPS.push(...tips);

  // 灯柱碰撞体：细圆（半径覆盖底座）
  group.userData.colliders = zoneSpots.map(([x, z]) => ({ t: 'c', x, z, r: 0.26 }));
  return { group, rimSpots, colliders: group.userData.colliders };
}

/* ------------------------------------------------------------------ */
/*  广场上空悬挂的彩色灯串                                              */
/* ------------------------------------------------------------------ */

export function createStringLights(rimSpots) {
  const group = new THREE.Group();
  group.name = 'stringLights';
  const { plaza } = LAYOUT;
  const topY = 3.42;
  const rimTops = rimSpots.map(([x, z]) => new THREE.Vector3(x, heightAt(x, z) + topY, z));

  const bulbColors = ['#ffd166', '#ff6b5e', '#6fe3e1', '#ff8fd0', '#a3ff8a', '#ffa94d'];
  const bulbGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const bulbs = [];
  const dummy = new THREE.Object3D();

  // 每两个相邻灯柱间拉一条悬链线，再在对面加一条交叉弦
  const pairs = [];
  for (let i = 0; i < rimTops.length; i++) {
    pairs.push([rimTops[i], rimTops[(i + 1) % rimTops.length]]);
  }
  pairs.push([rimTops[0], rimTops[4]]);
  pairs.push([rimTops[2], rimTops[6]]);
  pairs.push([rimTops[1], rimTops[5]]);
  pairs.push([rimTops[3], rimTops[7]]);

  const lineMat = new THREE.LineBasicMaterial({ color: '#343a40', transparent: true, opacity: 0.85 });
  const bulbPositions = [];

  for (const [a, b] of pairs) {
    const dist = a.distanceTo(b);
    const sag = 0.35 + dist * 0.055;
    const segs = 14;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
    group.add(line);

    const nBulbs = Math.max(4, Math.round(dist / 1.15));
    for (let i = 1; i < nBulbs; i++) {
      const t = i / nBulbs;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * sag + 0.12;
      bulbPositions.push(p);
    }
  }

  // 用三种颜色的 InstancedMesh 批量渲染灯泡（分为暖色/冷色/粉色，加发光）
  const mats = bulbColors.map((c) => ({
    im: new THREE.InstancedMesh(
      bulbGeo,
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: 1.55, roughness: 0.35 }),
      Math.ceil(bulbPositions.length / 6) + 8
    ),
    n: 0,
  }));
  bulbPositions.forEach((p, i) => {
    const m = mats[i % mats.length];
    dummy.position.copy(p);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    m.im.setMatrixAt(m.n++, dummy.matrix);
  });
  for (const m of mats) {
    m.im.count = m.n;
    m.im.frustumCulled = false;
    group.add(m.im);
  }

  group.userData.bulbs = mats.map((m) => m.im.material);
  return group;
}

/* ------------------------------------------------------------------ */
/*  入口拱门 + 招牌                                                     */
/* ------------------------------------------------------------------ */

export function createEntranceArch({ zone = null } = {}) {
  const group = new THREE.Group();
  if (zone && zone !== 'arrival') return group;
  group.name = 'entranceArch';
  const { x, z, rot } = LAYOUT.entrance;
  group.position.set(x, heightAt(x, z), z);
  group.rotation.y = rot;

  const postMat = applySurface(std('#d9ccaf'), 'stone', { repeat: [1.2, 3], strength: 0.8 });
  const trimMat = applySurface(std('#a84d38'), 'metal', { repeat: [2, 1], strength: 0.8 });
  const tealMat = applySurface(std('#396c68'), 'metal', { repeat: [2, 1], strength: 0.8 });
  const brass = std('#ae844c', { roughness: 0.46, metalness: 0.55 });
  const halfSpan = 2.6;
  const postH = 4.1;

  const crest = model('ShellArch');
  if (crest) {
    for (const s of [-1, 1]) {
      const post = model('MarinaPost');
      post.position.x = s * halfSpan;
      group.add(post);
      board(group, brass, [0.055, 1.03, 0.055], [s * 1.46, postH + 1.74, -0.075]);
    }
    crest.position.y = postH;
    group.add(crest);
    batchModels(group);
  } else {
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, postH, 12), postMat);
      post.position.set(s * halfSpan, postH / 2, 0);
      post.castShadow = true;
      group.add(post);
      // 柱身彩带
      for (let k = 0; k < 3; k++) {
        const radius = 0.31 - k * 0.017;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.13, 12), k % 2 === 0 ? trimMat : tealMat);
        band.position.set(s * halfSpan, 0.8 + k * 1.15, 0);
        group.add(band);
      }
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.245, 14, 10), brass
      );
      ball.position.set(s * halfSpan, postH + 0.22, 0);
      ball.castShadow = true;
      group.add(ball);
      const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.34, 0.36, 12), tealMat);
      shoe.position.set(s * halfSpan, 0.18, 0);
      group.add(shoe);
      board(group, brass, [0.055, 0.94, 0.055], [s * 1.46, postH + 1.67, -0.075]);
    }

    // 弧形拱梁（半圆环）
    const archGeo = new THREE.TorusGeometry(halfSpan, 0.16, 10, 36, Math.PI);
    const arch = new THREE.Mesh(archGeo, tealMat);
    arch.position.y = postH;
    arch.castShadow = true;
    group.add(arch);
    const arch2 = new THREE.Mesh(new THREE.TorusGeometry(halfSpan, 0.09, 8, 36, Math.PI), trimMat);
    arch2.position.set(0, postH + 0.32, 0);
    group.add(arch2);
  }
  // 顶部招牌
  const signTex = makeArchSignTexture();
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.9, 0.98),
    new THREE.MeshStandardMaterial({ map: signTex, transparent: true, roughness: 0.5 })
  );
  sign.position.set(0, postH + 1.05, 0.05);
  group.add(sign);
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.8, 0.1), std('#fff6e6'));
  signBack.position.set(0, postH + 1.05, -0.04);
  signBack.castShadow = true;
  group.add(signBack);

  // 拱门两侧向下的三角彩旗
  const flags = ['#bd6248', '#c9984f', '#477f76', '#e5d2ac'].map(c => std(c, { side: THREE.DoubleSide }));
  const flagGeo = new THREE.CircleGeometry(0.23, 3, Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const a = Math.PI * (0.08 + 0.84 * t);
    const fx = Math.cos(a) * (halfSpan - 0.225);
    const fy = postH + Math.sin(a) * (halfSpan - 0.225);
    const flag = new THREE.Mesh(flagGeo, flags[i % flags.length]);
    flag.position.set(fx, fy, 0.1);
    flag.rotation.z = a + Math.PI / 2;
    group.add(flag);
  }

  batchStaticParts(group);
  group.userData.colliders = [-1, 1].map((s) => ({
    t: 'c',
    x: x + Math.cos(rot) * halfSpan * s,
    z: z - Math.sin(rot) * halfSpan * s,
    r: 0.34,
  }));
  return group;
}

function makeArchSignTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);
  // 圆角牌底
  const r = 60;
  ctx.beginPath();
  ctx.moveTo(30 + r, 28);
  ctx.arcTo(994, 28, 994, 228, r);
  ctx.arcTo(994, 228, 30, 228, r);
  ctx.arcTo(30, 228, 30, 28, r);
  ctx.arcTo(30, 28, 994, 28, r);
  ctx.closePath();
  ctx.fillStyle = '#9f4836';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#fff6e6';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf5';
  ctx.font = 'bold 124px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.shadowColor = 'rgba(90,20,10,0.4)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 6;
  ctx.fillText('珊瑚湾乐园', 512, 112);
  ctx.font = 'bold 44px "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  ctx.shadowBlur = 4;
  ctx.fillText('C O R A L   B A Y   P A R K', 512, 200);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  栈桥（木栈道 + 栏杆 + 灯柱 + 尽头小凉亭）                           */
/* ------------------------------------------------------------------ */

export function createPier({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'pier';
  if (zone && zone !== 'harbor') return group;
  const pts = catmullRom2D(LAYOUT.pier, 4);
  const deckY = 0.64; // 顶面 0.68，与 walkProfile 对齐
  const halfW = 1.35;
  const rng = createRng(815);
  const plankMats = ['#b39879', '#a48b70', '#b89c79'].map(color => applySurface(
    std(color, { roughness: 0.87 }), 'wood', { repeat: [1.15, 0.58], strength: 0.8 }
  ));
  const postMat = applySurface(std('#76604a', { roughness: 0.88 }), 'wood', { repeat: [1, 1], strength: 0.8 });
  const ropeMat = std('#c1af8b', { roughness: 0.94 });
  const bandMat = applySurface(std('#374944', { roughness: 0.54, metalness: 0.43 }), 'metal', { repeat: [1, 1], strength: 0.8 });
  const orange = std('#cc562f');
  const boltGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.008, 6);
  const bandGeo = new THREE.CylinderGeometry(0.119, 0.119, 0.074, 12);
  const windingGeo = new THREE.TorusGeometry(0.119, 0.016, 5, 12);
  windingGeo.rotateX(Math.PI / 2);
  function addLifeRing(x, y, z, yaw) {
    const ring = new THREE.Group();
    ring.position.set(x, y, z);
    ring.rotation.y = yaw;
    ring.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.077, 10, 36), orange));
    for (let i = 0; i < 4; i++) {
      const tape = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 10, 5, 0.34), ropeMat);
      tape.rotation.z = i * Math.PI / 2 - 0.17;
      ring.add(tape);
    }
    group.add(ring);
  }

  const total = pts.length;
  for (let i = 0; i < total - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    // 防腐横板留排水缝，下承三道连续纵梁。
    const n = Math.max(1, Math.round(len / 0.19));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const px = x1 + dx * t, pz = z1 + dz * t;
      board(group, rng.pick(plankMats), [halfW * 2 + rng.range(-0.016, 0.016), 0.08, len / n - 0.009], [px, deckY, pz], [0, yaw, 0]);
      for (const side of [-1, 1]) {
        const bolt = new THREE.Mesh(boltGeo, bandMat);
        bolt.position.set(px + side * 1.1 * Math.cos(yaw), deckY + 0.042, pz - side * 1.1 * Math.sin(yaw));
        group.add(bolt);
      }
    }
    for (const s of [-1, 0, 1]) {
      const nx = Math.cos(yaw) * s * (halfW - 0.25);
      const nz = -Math.sin(yaw) * s * (halfW - 0.25);
      board(group, postMat, [0.145, 0.2, len + 0.012], [cx + nx, deckY - 0.14, cz + nz], [0, yaw, 0]);
    }
  }

  // 桩柱与绳栏（沿两侧）
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.4, 8);
  const posts = [];
  for (let i = 0; i < total; i += 2) {
    const [x, z] = pts[i];
    const j = Math.min(total - 1, i + 1);
    const prev = pts[Math.max(0, i - 1)];
    const yaw = Math.atan2(pts[j][0] - prev[0], pts[j][1] - prev[1]);
    const bent = new THREE.Group();
    bent.position.set(x, deckY, z);
    bent.rotation.y = yaw;
    board(bent, postMat, [2.92, 0.18, 0.19], [0, -0.33, 0]);
    group.add(bent);
    for (const s of [-1, 1]) {
      const px = x + Math.cos(yaw) * s * halfW;
      const pz = z - Math.sin(yaw) * s * halfW;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, deckY - 0.6, pz);
      post.castShadow = true;
      group.add(post);
      posts.push({ s, x: px, z: pz });
      board(bent, postMat, [0.115, 0.86, 0.12], [s * 1.055, -0.69, 0], [0, 0, s * 0.74]);
      const shoe = new THREE.Mesh(bandGeo, bandMat);
      shoe.position.set(px, deckY + 0.16, pz);
      group.add(shoe);
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.set(px, deckY + 0.86, pz);
      group.add(band);
      for (const height of [0.97, 1.01, 1.05]) {
        const winding = new THREE.Mesh(windingGeo, ropeMat);
        winding.position.set(px, deckY + height, pz);
        group.add(winding);
      }
      if ((s === 1 && i === 4) || (s === -1 && i === 12)) {
        addLifeRing(px - s * 0.19 * Math.cos(yaw), deckY + 0.62, pz + s * 0.19 * Math.sin(yaw), yaw + Math.PI / 2);
      }
    }
  }
  // 左右两排的绳索
  for (const s of [-1, 1]) {
    const row = posts.filter((p) => p.s === s);
    for (let i = 0; i < row.length - 1; i++) {
      for (const level of [0.56, 1.02]) {
        const a = new THREE.Vector3(row[i].x, deckY + level, row[i].z);
        const b = new THREE.Vector3(row[i + 1].x, deckY + level, row[i + 1].z);
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= a.distanceTo(b) * 0.115;
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 7, level > 1 ? 0.025 : 0.017, 6), ropeMat));
      }
    }
  }

  // 端亭沿栈桥朝向布置，亭前半截直接使用原桥面，避免重叠。木构穿枋和斜撑托起四坡屋面。
  const end = pts[total - 1], prev = pts[total - 2];
  const hut = new THREE.Group();
  hut.position.set(end[0], deckY, end[1]);
  hut.rotation.y = Math.atan2(end[0] - prev[0], end[1] - prev[1]);
  group.add(hut);
  const roofMat = applySurface(std('#486c65', { metalness: 0.26 }), 'metal', { repeat: [3, 1], strength: 0.8 });
  for (let i = 0; i < 7; i++) {
    board(hut, rng.pick(plankMats), [2.7, 0.08, 0.181], [0, 0, (i + 0.5) * 0.19]);
  }
  for (const sx of [-1, 1]) {
    board(hut, postMat, [0.15, 0.2, 1.32], [sx * 1.1, -0.14, 0.67]);
    board(hut, postMat, [0.16, 0.19, 3.02], [sx * 1.17, 2.48, 0]);
    board(hut, postMat, [3.02, 0.17, 0.14], [0, 2.52, sx * 1.12]);
    for (const sz of [-1, 1]) {
      board(hut, postMat, [0.15, 4.5, 0.15], [sx * 1.17, 0.24, sz * 1.12]);
      board(hut, bandMat, [0.166, 0.22, 0.166], [sx * 1.17, 0.15, sz * 1.12]);
      board(hut, postMat, [0.09, 0.7, 0.09], [sx * 0.93, 2.22, sz * 1.12], [0, 0, sx * 0.79]);
      board(hut, postMat, [0.09, 0.7, 0.09], [sx * 1.17, 2.22, sz * 0.88], [sz * -0.79, 0, 0]);
    }
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.26, 0.93, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.055;
  roof.castShadow = true;
  hut.add(roof);
  for (let i = 0; i < 4; i++) {
    const eave = new THREE.Group();
    eave.rotation.y = i * Math.PI / 2;
    board(eave, roofMat, [3.2, 0.105, 0.075], [0, 2.585, 1.57]);
    const ridge = board(eave, bandMat, [0.065, 0.062, 2.46], [0.8, 3.055, 0.8], [0, Math.PI / 4, 0]);
    ridge.rotateX(Math.atan2(0.93, 2.26));
    hut.add(eave);
  }
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.115, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffc45e', emissiveIntensity: 1.8, roughness: 0.4 })
  );
  lantern.position.y = 2.33;
  hut.add(lantern);
  board(hut, bandMat, [0.3, 0.14, 0.3], [0, 2.52, 0]);
  board(hut, bandMat, [0.26, 0.035, 0.26], [0, 2.2, 0]);

  // 报名圆牌两侧的系缆桩和救生圈，为海滩登艇点留一条直通起跑线的视线。
  for (const side of [-1, 1]) {
    const x = 8.9 + side * 1.8, z = 31.85;
    const y = heightAt(x, z);
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.48, 10), postMat);
    bollard.position.set(x, y + 0.46, z);
    group.add(bollard);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 12), bandMat);
    cap.position.set(x, y + 1.2, z);
    group.add(cap);
    for (let i = 0; i < 4; i++) {
      const turn = new THREE.Mesh(windingGeo, ropeMat);
      turn.scale.setScalar(1.23);
      turn.position.set(x, y + 0.88 + i * 0.045, z);
      group.add(turn);
    }
    addLifeRing(x, y + 0.6, z - 0.21, 0);
  }
  batchStaticParts(group);
  return group;
}

/* ------------------------------------------------------------------ */
/*  灯塔（北侧小岬角）                                                  */
/* ------------------------------------------------------------------ */

export function createLighthouse({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'lighthouse';
  if (zone && zone !== 'lighthouse') return group;
  const { x, z } = LAYOUT.lighthouse;
  const baseY = heightAt(x, z) - 0.02;
  group.position.set(x, baseY, z);

  const whiteMat = std('#e9e4d8', { roughness: 0.77 });
  const redMat = std('#b64434', { roughness: 0.74 });
  const ironMat = applySurface(std('#374346', { roughness: 0.5, metalness: 0.45 }), 'metal', { repeat: [2, 1], strength: 0.8 });
  const goldMat = std('#b3935c', { roughness: 0.44, metalness: 0.55 });
  const rockMat = applySurface(std('#a49f95', { roughness: 0.95, vertexColors: true }), 'rock', { repeat: [1, 1], strength: 0.8 });
  const stoneMat = applySurface(std('#c5bcaa'), 'stone', { repeat: [5, 1], strength: 0.8 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#ffe6a8', emissive: '#ffb84d', emissiveIntensity: 0.85, roughness: 0.35,
  });

  // 礁石基座（场地扩出后北岬末端已远离水线，礁石收进基座四周做造景）
  const rng = createRng(531);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + rng.range(-0.12, 0.12);
    const rad = i % 2 === 0 ? 2.3 : 1.95;
    const sc = i % 2 === 0 ? 0.8 : 0.52;
    const rock = new THREE.Mesh(rockGeometry(i), rockMat);
    rock.position.set(Math.cos(a) * rad, 0.04 + sc * 0.18, Math.sin(a) * rad);
    rock.scale.set(sc * 1.3, sc * 0.6, sc * 1.0);
    rock.rotation.set(rng() * 0.5, rng() * TAU, rng() * 0.35);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }
  // 石砌塔基
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.78, 0.7, 24), stoneMat);
  plinth.position.y = 0.35;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);
  const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.55, 0.18, 24), stoneMat);
  plinthTop.position.y = 0.79;
  group.add(plinthTop);

  // 塔身：红白相间的圆台（每段略收，带束带金环与凸出的腰线）
  const bandH = 1.82;
  let y = 0.88;
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const r0 = 1.24 - i * 0.115;
    const r1 = 1.16 - i * 0.115;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, bandH, 28), i % 2 === 0 ? whiteMat : redMat);
    band.position.y = y + bandH / 2;
    band.castShadow = true;
    band.receiveShadow = true;
    group.add(band);
    // 腰线凸环（金/铁）
    const belt = new THREE.Mesh(new THREE.TorusGeometry(r1 + 0.015, 0.045, 8, 28), i % 2 === 0 ? whiteMat : goldMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = y + bandH;
    group.add(belt);
    y += bandH;
  }
  const towerTopR = 1.16 - (bands - 1) * 0.115;

  // 塔身小窗（螺旋排布，朝外微发光）
  const winLevels = [2.1, 4.4, 6.6];
  winLevels.forEach((wy, idx) => {
    const a = idx * 2.1 + 0.4;
    const rHere = 1.24 - ((wy - 0.88) / bandH) * 0.115 + 0.02;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.1), windowMat);
    win.position.set(Math.cos(a) * rHere, wy, Math.sin(a) * rHere);
    win.rotation.y = -a + Math.PI / 2;
    group.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.66, 0.06), ironMat);
    frame.position.set(Math.cos(a) * (rHere - 0.03), wy, Math.sin(a) * (rHere - 0.03));
    frame.rotation.y = -a + Math.PI / 2;
    group.add(frame);
  });
  // 塔门（朝南，面朝园区）
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.15, 0.12), std('#6b4630', { roughness: 0.75 }));
  door.position.set(0, 1.55, 1.22);
  group.add(door);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.3, 0.06), ironMat);
  doorFrame.position.set(0, 1.55, 1.18);
  group.add(doorFrame);
  const doorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), goldMat);
  doorKnob.position.set(0.24, 1.55, 1.3);
  group.add(doorKnob);

  // 观景平台（双层铁艺 + 栏杆 + 托架）
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.1, 0.26, 28), ironMat);
  gallery.position.y = y + 0.13;
  gallery.castShadow = true;
  group.add(gallery);
  const galleryRim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.05, 6, 28), goldMat);
  galleryRim.rotation.x = Math.PI / 2;
  galleryRim.position.y = y + 0.26;
  group.add(galleryRim);
  // 平台托架（斜撑，一圈 12 个）
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), ironMat);
    br.position.set(Math.cos(a) * 1.16, y - 0.12, Math.sin(a) * 1.16);
    br.rotation.set(0, -a, 0);
    br.rotation.z = 0.0;
    group.add(br);
  }
  // 栏杆（上下两道横环 + 立柱）
  for (const ry of [y + 0.52, y + 0.9]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.045, 6, 32), ironMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = ry;
    group.add(rail);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.7, 6), ironMat);
    p.position.set(Math.cos(a) * 1.38, y + 0.6, Math.sin(a) * 1.38);
    group.add(p);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), goldMat);
    fin.position.set(Math.cos(a) * 1.38, y + 0.99, Math.sin(a) * 1.38);
    group.add(fin);
  }

  // 灯室：底座 + 玻璃罩 + 灯笼骨架 + 内部发光核心
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.88, 0.42, 20), whiteMat);
  lampBase.position.y = y + 0.47;
  lampBase.castShadow = true;
  group.add(lampBase);
  const lampRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.05, 6, 22), goldMat);
  lampRing.rotation.x = Math.PI / 2;
  lampRing.position.y = y + 0.7;
  group.add(lampRing);

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#fff7d6', emissive: '#ffd166', emissiveIntensity: 2.0, roughness: 0.2, transparent: true, opacity: 0.52,
  });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 1.08, 20, 1, true), glassMat);
  glass.position.y = y + 1.24;
  group.add(glass);
  // 灯笼内芯（旋转的发光体）
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#ffcf5e', emissiveIntensity: 2.4, roughness: 0.2 })
  );
  core.position.y = y + 1.24;
  group.add(core);
  // 竖向窗棂
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.08, 0.055), ironMat);
    bar.position.set(Math.cos(a) * 0.745, y + 1.24, Math.sin(a) * 0.745);
    bar.rotation.y = -a;
    group.add(bar);
  }
  // 顶部檐口（外翻）
  const eave = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.82, 0.16, 20), ironMat);
  eave.position.y = y + 1.85;
  group.add(eave);

  // 穹顶（带球饰与风向标）
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.98, 1.05, 20), redMat);
  roof.position.y = y + 2.45;
  roof.castShadow = true;
  group.add(roof);
  const roofBand = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.04, 6, 22), goldMat);
  roofBand.rotation.x = Math.PI / 2;
  roofBand.position.y = y + 2.05;
  group.add(roofBand);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), goldMat);
  tip.position.y = y + 3.04;
  tip.castShadow = true;
  group.add(tip);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.7, 6), ironMat);
  spire.position.y = y + 3.42;
  group.add(spire);
  // 风向标箭头
  const vaneGeo = new THREE.ConeGeometry(0.11, 0.34, 4);
  const vane = new THREE.Mesh(vaneGeo, goldMat);
  vane.rotation.z = -Math.PI / 2;
  vane.position.set(0.16, y + 3.56, 0);
  vane.scale.set(1, 1, 0.4);
  group.add(vane);
  const vaneTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.02), goldMat);
  vaneTail.position.set(-0.2, y + 3.56, 0);
  group.add(vaneTail);

  // 灯室点光
  const light = new THREE.PointLight('#ffd98a', 26, 30, 1.8);
  light.position.set(0, y + 1.35, 0);
  group.add(light);
  batchStaticParts(group, [core, glass]);
  group.userData.beacon = { glassMat, light, core };
  // 塔基与礁石基座：圆形碰撞（半径覆盖石砌塔基）
  group.userData.colliders = [{ t: 'c', x, z, r: 1.95 }];
  return group;
}

/* ------------------------------------------------------------------ */
/*  彩色气球簇（摊位旁漂浮，动画中轻轻上下浮动）                         */
/* ------------------------------------------------------------------ */

export function createBalloons({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'balloons';
  const rng = createRng(808);
  const colors = ['#c46251', '#dead56', '#559d90', '#d98991', '#629ab4', '#9283a9', '#d68143'];
  const allAnchors = [
    [8.6, 8.6], [4.2, 13.6], [-5.6, 14.6], [-8.6, 9.2], [10.4, 13.4],
    [-9.6, -1.6], [-13.4, -5.6], [2.8, -8.2],
    // 新增外圈沙滩与海滨长廊的气球点
    [14.2, 29.0], [22.0, 26.6], [29.0, 21.6], [34.6, 16.4],
    // 外扩大草坪上的气球簇
    [-33.4, 18.6], [-36.6, 21.8], [-27.4, 18.2], [21.8, -19.6], [25.6, -14.4], [29.0, 4.8],
  ];
  const anchors = zone ? allAnchors.filter(([x, z]) => zoneIdAt(x, z) === zone) : allAnchors;
  const balloonGeo = new THREE.SphereGeometry(0.32, 14, 12);
  const knotGeo = new THREE.ConeGeometry(0.07, 0.12, 6);
  const stringMat = new THREE.LineBasicMaterial({ color: '#f0ead8', transparent: true, opacity: 0.75 });
  const balloons = [];

  anchors.forEach(([ax, az], ai) => {
    const y0 = heightAt(ax, az);
    const clusterSize = rng.int(3, 5);
    for (let i = 0; i < clusterSize; i++) {
      const color = colors[(ai + i) % colors.length];
      const b = new THREE.Group();
      const body = new THREE.Mesh(
        balloonGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.03 })
      );
      body.scale.set(1, 1.22, 1);
      body.castShadow = true;
      b.add(body);
      const knot = new THREE.Mesh(knotGeo, std(color));
      knot.position.y = -0.43;
      b.add(knot);

      const ox = rng.range(-0.7, 0.7), oz = rng.range(-0.7, 0.7);
      const h = rng.range(1.5, 2.7);
      // 细线（相对气球组的局部坐标：系结处向下垂一小段；
      // 注意不能用世界坐标 ax/az，否则线会横跨整座岛形成长白线）
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -0.45, 0),
        new THREE.Vector3(ox * 0.06, -1.35, oz * 0.06),
      ]);
      const line = new THREE.Line(lineGeo, stringMat);
      b.add(line);

      b.position.set(ax + ox * 0.25, 0.6, az + oz * 0.25);
      b.userData = { baseX: ax + ox * 0.25, baseZ: az + oz * 0.25, baseY: 1.9 + h * 0.3, phase: rng() * TAU, drift: rng.range(0.12, 0.3) };
      group.add(b);
      balloons.push(b);
    }
  });

  group.userData.balloons = balloons;
  return group;
}

/* ------------------------------------------------------------------ */
/*  长椅与花箱                                                         */
/* ------------------------------------------------------------------ */

export function createBenchesAndPlanters({ zone = null } = {}) {
  const group = new THREE.Group();
  if (zone && zone !== 'plaza') return group;
  group.name = 'benches';
  const { plaza } = LAYOUT;
  const wood = applySurface(std('#977557', { roughness: 0.82 }), 'wood', { repeat: [1.1, 0.64], strength: 0.8 });
  const iron = applySurface(std('#374646', { roughness: 0.57, metalness: 0.45 }), 'metal', { repeat: [1, 1], strength: 0.8 });
  const leaf = std('#ffffff', { vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const foliage = shrubGeometry(702, 7);
  const flower = flowerGeometry();
  const flowerMats = ['#ce695a', '#edbb65', '#fbdfb7'].map(c => std(c, { vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }));
  const colliders = [];

  // 广场外侧朝内摆放的 4 张长椅
  const angles = [0.35, Math.PI * 0.42, Math.PI * 0.68, -0.5];
  angles.forEach((a, idx) => {
    const r = plaza.r + 1.55;
    const x = plaza.x + Math.cos(a) * r;
    const z = plaza.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    const bench = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      board(bench, wood, [1.9, 0.048, 0.098], [0, 0.447, 0.22 - i * 0.11]);
    }
    for (let i = 0; i < 3; i++) {
      board(bench, wood, [1.9, 0.105, 0.042], [0, 0.606 + i * 0.12, -0.23 - i * 0.017], [-0.14, 0, 0]);
    }
    for (const sx of [-0.73, 0.73]) {
      for (const sz of [-0.2, 0.2]) board(bench, iron, [0.064, 0.4, 0.064], [sx, 0.2, sz]);
      board(bench, iron, [0.068, 0.06, 0.55], [sx, 0.395, 0]);
      board(bench, iron, [0.05, 0.54, 0.052], [sx, 0.624, -0.28], [-0.14, 0, 0]);
    }
    // 面朝广场中心
    const benchRot = Math.atan2(plaza.x - x, plaza.z - z);
    bench.position.set(x, y, z);
    bench.rotation.y = benchRot;
    group.add(bench);
    colliders.push({ t: 'r', x, z, hx: 0.95, hz: 0.34, rot: benchRot });
  });

  // 花箱（广场外缘点缀）
  const rng = createRng(606);
  [0.05, Math.PI * 0.28, Math.PI * 0.56, Math.PI * 0.78, Math.PI * 1.08, Math.PI * 1.32].forEach((a) => {
    const r = plaza.r + 1.3;
    const x = plaza.x + Math.cos(a) * r;
    const z = plaza.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    const box = new THREE.Group();
    const boxRot = -a + Math.PI / 2;
    box.position.set(x, y, z);
    box.rotation.y = boxRot;
    group.add(box);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        board(box, wood, [1.25, 0.118, 0.04], [0, 0.063 + i * 0.125, side * 0.23]);
      }
      board(box, wood, [0.05, 0.5, 0.42], [side * 0.6, 0.25, 0]);
      board(box, iron, [0.038, 0.5, 0.51], [side * 0.5, 0.25, 0]);
    }
    board(box, iron, [1.16, 0.02, 0.42], [0, 0.425, 0]);
    colliders.push({ t: 'r', x, z, hx: 0.66, hz: 0.3, rot: boxRot });
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5 - 0.5;
      const px = x + Math.cos(a + Math.PI / 2) * t * 1.1;
      const pz = z + Math.sin(a + Math.PI / 2) * t * 1.1;
      const bush = new THREE.Mesh(foliage, leaf);
      bush.position.set(px, y + 0.6, pz);
      bush.scale.set(0.24, 0.34, 0.24);
      bush.rotation.y = k * 2.4;
      bush.castShadow = true;
      group.add(bush);
      for (let f = 0; f < 2; f++) {
        const fl = new THREE.Mesh(flower, flowerMats[(k + f) % flowerMats.length]);
        fl.position.set(px + rng.range(-0.16, 0.16), y + 0.76 + rng.range(0, 0.08), pz + rng.range(-0.16, 0.16));
        fl.rotation.set(0.35, t * 4.7, f * 0.45);
        group.add(fl);
      }
    }
  });

  batchStaticParts(group);
  group.userData.colliders = colliders;
  return group;
}

/* ------------------------------------------------------------------ */
/*  摩天轮登乘平台 + 排队护栏（附带）                                    */
/* ------------------------------------------------------------------ */

export function createWheelQueue({ zone = null } = {}) {
  const group = new THREE.Group();
  if (zone && zone !== 'wheel') return group;
  group.name = 'wheelQueue';
  const { x, z } = LAYOUT.wheel;
  const wood = applySurface(std('#a08261', { roughness: 0.85 }), 'wood', { repeat: [4, 4], strength: 0.8 });
  const post = applySurface(std('#b1ad9b', { metalness: 0.3 }), 'metal', { repeat: [1, 1], strength: 0.8 });
  const y = heightAt(x, z);
  // 一个圆形木平台（摩天轮基座周围）
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.3, 0.24, 36), wood);
  deck.position.set(x, y + 0.12, z);
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);
  // 护栏柱
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    // 留出正东面（朝广场方向）的入口
    const facing = Math.atan2(plazaDir().z, plazaDir().x);
    let d = Math.atan2(Math.sin(a - facing), Math.cos(a - facing));
    if (Math.abs(d) < 0.5) continue;
    const px = x + Math.cos(a) * 3.95, pz = z + Math.sin(a) * 3.95;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 8), post);
    p.position.set(px, y + 0.72, pz);
    p.castShadow = true;
    group.add(p);
  }
  // 围栏横杆（分段）
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * TAU, a1 = ((i + 1) / 14) * TAU;
    const facing = Math.atan2(plazaDir().z, plazaDir().x);
    const mid = (a0 + a1) / 2;
    let d = Math.atan2(Math.sin(mid - facing), Math.cos(mid - facing));
    if (Math.abs(d) < 0.58) continue;
    const x0 = x + Math.cos(a0) * 3.95, z0 = z + Math.sin(a0) * 3.95;
    const x1 = x + Math.cos(a1) * 3.95, z1 = z + Math.sin(a1) * 3.95;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), post);
    rail.position.set((x0 + x1) / 2, y + 1.12, (z0 + z1) / 2);
    rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    group.add(rail);
  }
  batchStaticParts(group);
  return group;
}

function plazaDir() {
  return { x: LAYOUT.plaza.x - LAYOUT.wheel.x, z: LAYOUT.plaza.z - LAYOUT.wheel.z };
}

/* ------------------------------------------------------------------ */
/*  游客人群：沿小径与广场散步的迷你小人（会轻轻晃动）                   */
/* ------------------------------------------------------------------ */

export function createCrowd() {
  const group = new THREE.Group();
  group.name = 'crowd';
  const rng = createRng(1212);
  const shirtColors = ['#ff6b8b', '#3d8bff', '#6fe6a3', '#ffd166', '#9b6bff', '#ff8a5b', '#2ec4b6', '#f0648c'];
  const skinColors = ['#f7cfae', '#f2b98d', '#ffd9b8', '#e0a57c', '#c98e63'];
  const pantsColors = ['#3b4a6b', '#5a4a3a', '#2f3a45', '#7a5c9e', '#3f7a6e'];

  const people = [];
  const { plaza } = LAYOUT;

  // 沿小径采样
  const allPaths = [LAYOUT.mainPath, ...Object.values(LAYOUT.paths)];
  for (const raw of allPaths) {
    const pts = catmullRom2D(raw, 16);
    const n = Math.max(2, Math.round(pts.length / 22));
    for (let k = 0; k < n; k++) {
      const idx = rng.int(2, pts.length - 3);
      const [x, z] = pts[idx];
      const [x2, z2] = pts[idx + 1];
      const [x0, z0] = pts[idx - 1];
      const side = rng() > 0.5 ? 1 : -1;
      const tx = x2 - x0, tz = z2 - z0;
      const len = Math.hypot(tx, tz) || 1;
      const off = rng.range(0.25, 0.7) * side;
      const px = x + (-tz / len) * off + rng.range(-0.15, 0.15);
      const pz = z + (tx / len) * off + rng.range(-0.15, 0.15);
      addPerson(group, people, px, pz, rng, shirtColors, skinColors, pantsColors, Math.atan2(tx, tz) + (rng() > 0.5 ? 0 : Math.PI));
    }
  }
  // 广场周边
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU;
    const r = rng.range(plaza.r - 1.6, plaza.r + 0.9);
    const x = plaza.x + Math.cos(a) * r;
    const z = plaza.z + Math.sin(a) * r;
    addPerson(group, people, x, z, rng, shirtColors, skinColors, pantsColors, -a + Math.PI / 2 + rng.range(-0.6, 0.6));
  }
  // 摩天轮排队区与栈桥上
  for (let i = 0; i < 4; i++) {
    const x = LAYOUT.wheel.x + rng.range(1.2, 3.2);
    const z = LAYOUT.wheel.z + rng.range(1.0, 3.4);
    addPerson(group, people, x, z, rng, shirtColors, skinColors, pantsColors, rng() * TAU);
  }

  group.userData.people = people;
  return group;
}

function addPerson(group, people, x, z, rng, shirtColors, skinColors, pantsColors, rot) {
  const color = rng.pick(shirtColors);
  const skin = rng.pick(skinColors);
  const pants = rng.pick(pantsColors);
  const g = new THREE.Group();
  const s = rng.range(0.8, 1.08);

  for (const sx of [-0.08, 0.08]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.34, 6), std(pants, { roughness: 0.8 }));
    leg.position.set(sx, 0.17, 0);
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.46, 9), std(color, { roughness: 0.75 }));
  torso.position.y = 0.56;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), std(skin, { roughness: 0.7 }));
  head.position.y = 0.96;
  head.castShadow = true;
  g.add(head);
  // 帽子（部分人）
  if (rng() > 0.45) {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.06, 10), std(rng.pick(['#fff6e6', '#ffd166', '#ff6b5e', '#2ec4b6']), { roughness: 0.7 }));
    hat.position.y = 1.07;
    g.add(hat);
  }
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 3, 5), std(color, { roughness: 0.75 }));
    arm.position.set(sx * 0.22, 0.58, 0);
    arm.rotation.z = sx * 0.28;
    g.add(arm);
  }

  g.scale.setScalar(s);
  g.position.set(x, heightAt(x, z) + 0.06, z);
  g.rotation.y = rot;
  g.userData.phase = rng() * TAU;
  g.userData.baseRot = rot;
  group.add(g);
  people.push(g);
}
