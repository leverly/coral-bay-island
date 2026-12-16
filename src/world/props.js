import * as THREE from 'three';
import { TAU } from '../config.js';
import { heightAt } from './terrain.js';
import { createRng } from '../core/rng.js';
import { LAYOUT } from './layout.js';
import { catmullRom2D } from './pathBuilder.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts });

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
export function createLamps() {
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

  // 摩天轮登乘平台旁
  spots.push([LAYOUT.wheel.x + 4.6, LAYOUT.wheel.z + 4.4]);
  spots.push([LAYOUT.wheel.x - 4.8, LAYOUT.wheel.z + 4.6]);

  const proto = makeLamp();
  const tips = [];
  const dummy = new THREE.Object3D();
  for (const [x, z] of spots) {
    const y = heightAt(x, z);
    const lamp = proto.clone(true);
    lamp.position.set(x, y, z);
    lamp.rotation.y = (x * 0.7 + z) % TAU;
    group.add(lamp);
    tips.push(new THREE.Vector3(x, y + 3.5, z));
  }
  LAMP_TIPS.length = 0;
  LAMP_TIPS.push(...tips);

  return { group, rimSpots };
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

export function createEntranceArch() {
  const group = new THREE.Group();
  group.name = 'entranceArch';
  const { x, z, rot } = LAYOUT.entrance;
  group.position.set(x, heightAt(x, z), z);
  group.rotation.y = rot;

  const postMat = std('#fff6e6', { roughness: 0.65 });
  const trimMat = std('#ff6b5e', { roughness: 0.6 });
  const tealMat = std('#2ec4b6', { roughness: 0.6 });
  const halfSpan = 2.6;
  const postH = 4.1;

  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, postH, 12), postMat);
    post.position.set(s * halfSpan, postH / 2, 0);
    post.castShadow = true;
    group.add(post);
    // 柱身彩带
    for (let k = 0; k < 3; k++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.3, 12), k % 2 === 0 ? trimMat : tealMat);
      band.position.set(s * halfSpan, 0.8 + k * 1.15, 0);
      group.add(band);
    }
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.3, metalness: 0.4, emissive: '#ffb300', emissiveIntensity: 0.25 })
    );
    ball.position.set(s * halfSpan, postH + 0.22, 0);
    ball.castShadow = true;
    group.add(ball);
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
  const flagColors = ['#ff6b5e', '#ffd166', '#2ec4b6', '#ff7aa2', '#63c7ff', '#9b6bff'];
  const flagGeo = new THREE.ConeGeometry(0.18, 0.45, 3);
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const a = Math.PI * (0.08 + 0.84 * t);
    const fx = Math.cos(a) * (halfSpan - 0.15);
    const fy = postH + Math.sin(a) * (halfSpan - 0.15) - 0.25;
    const flag = new THREE.Mesh(flagGeo, std(flagColors[i % flagColors.length], { side: THREE.DoubleSide, roughness: 0.6 }));
    flag.position.set(fx, fy, 0.1);
    flag.rotation.x = Math.PI;
    group.add(flag);
  }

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
  ctx.fillStyle = '#ff6b5e';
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

export function createPier() {
  const group = new THREE.Group();
  group.name = 'pier';
  const pts = catmullRom2D(LAYOUT.pier, 16);
  const deckY = 0.62;
  const halfW = 1.35;

  const plankMats = [std('#b07a4e', { roughness: 0.85 }), std('#9c6a42', { roughness: 0.88 }), std('#bd8757', { roughness: 0.82 })];
  const postMat = std('#7c5334', { roughness: 0.9 });
  const ropeMat = std('#e8d8b8', { roughness: 0.9 });

  const total = pts.length;
  for (let i = 0; i < total - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    // 每 0.55m 一块木板
    const n = Math.max(1, Math.round(len / 0.55));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const px = x1 + dx * t, pz = z1 + dz * t;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + (k % 3 === 0 ? 0.14 : 0), 0.1, len / n - 0.04), plankMats[(i + k) % 3]);
      plank.position.set(px, deckY + Math.sin(i * 0.7) * 0.015, pz);
      plank.rotation.y = yaw;
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
    }
    // 纵梁
    for (const s of [-1, 1]) {
      const nx = Math.cos(yaw) * s * (halfW - 0.25);
      const nz = -Math.sin(yaw) * s * (halfW - 0.25);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, len + 0.1), postMat);
      beam.position.set(cx + nx, deckY - 0.12, cz + nz);
      beam.rotation.y = yaw;
      group.add(beam);
    }
  }

  // 桩柱与绳栏（沿两侧）
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.4, 8);
  const posts = [];
  for (let i = 0; i < total; i += 2) {
    const [x, z] = pts[i];
    const j = Math.min(total - 1, i + 1);
    const dx = pts[j][0] - x, dz = pts[j][1] - z;
    const yaw = Math.atan2(dx, dz);
    for (const s of [-1, 1]) {
      const px = x + Math.cos(yaw) * s * halfW;
      const pz = z - Math.sin(yaw) * s * halfW;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, deckY - 0.6, pz);
      post.castShadow = true;
      group.add(post);
      posts.push({ s, x: px, z: pz });
    }
  }
  // 左右两排的绳索
  for (const s of [-1, 1]) {
    const row = posts.filter((p) => p.s === s);
    for (let i = 0; i < row.length - 1; i++) {
      const a = new THREE.Vector3(row[i].x, deckY + 1.05, row[i].z);
      const b = new THREE.Vector3(row[i + 1].x, deckY + 1.05, row[i + 1].z);
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.22;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.035, 6, false), ropeMat);
      group.add(tube);
    }
  }

  // 栈桥尽头的小凉亭（四柱 + 金字塔顶）
  const end = pts[total - 1];
  const hut = new THREE.Group();
  const hutCol = std('#fff3df');
  const hutRoof = std('#2ec4b6');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8), hutCol);
    col.position.set(sx * 1.05, 1.3, sz * 1.05);
    col.castShadow = true;
    hut.add(col);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.25, 4), hutRoof);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.2;
  roof.castShadow = true;
  hut.add(roof);
  const hutFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 2.6), std('#a8744c', { roughness: 0.85 }));
  hutFloor.position.y = -0.02;
  hutFloor.receiveShadow = true;
  hut.add(hutFloor);
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffc45e', emissiveIntensity: 1.8, roughness: 0.4 })
  );
  lantern.position.y = 2.45;
  hut.add(lantern);
  hut.position.set(end[0], deckY + 0.06, end[1]);
  group.add(hut);

  return group;
}

/* ------------------------------------------------------------------ */
/*  灯塔（北侧小岬角）                                                  */
/* ------------------------------------------------------------------ */

export function createLighthouse() {
  const group = new THREE.Group();
  group.name = 'lighthouse';
  const { x, z } = LAYOUT.lighthouse;
  group.position.set(x, heightAt(x, z), z);

  // 礁石基座
  const rockMat = std('#8f959e', { roughness: 0.95, flatShading: true });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
    rock.position.set(Math.cos(a) * 1.9, 0.25, Math.sin(a) * 1.9);
    rock.scale.set(1.25, 0.7, 1.05);
    rock.rotation.set(i, i * 2.1, i * 0.7);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // 塔身：红白相间的圆台层叠
  const bandH = 1.9;
  let y = 0.2;
  for (let i = 0; i < 5; i++) {
    const r0 = 1.28 - i * 0.1, r1 = 1.18 - i * 0.1;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, bandH, 20), std(i % 2 === 0 ? '#f7f3ea' : '#e6483d', { roughness: 0.7 }));
    band.position.y = y + bandH / 2;
    band.castShadow = true;
    band.receiveShadow = true;
    group.add(band);
    y += bandH;
  }

  // 观景平台
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.95, 0.28, 20), std('#3b4250', { roughness: 0.5, metalness: 0.3 }));
  gallery.position.y = y + 0.14;
  gallery.castShadow = true;
  group.add(gallery);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.05, 6, 24), std('#3b4250', { metalness: 0.3, roughness: 0.5 }));
  rail.rotation.x = Math.PI / 2;
  rail.position.y = y + 0.72;
  group.add(rail);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), std('#3b4250'));
    p.position.set(Math.cos(a) * 1.08, y + 0.48, Math.sin(a) * 1.08);
    group.add(p);
  }

  // 灯室
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.5, 16), std('#f7f3ea'));
  lampBase.position.y = y + 0.5;
  lampBase.castShadow = true;
  group.add(lampBase);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#fff7d6', emissive: '#ffd166', emissiveIntensity: 2.0, roughness: 0.25, transparent: true, opacity: 0.95,
  });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.05, 16), glassMat);
  glass.position.y = y + 1.3;
  group.add(glass);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), std('#3b4250'));
    bar.position.set(Math.cos(a) * 0.67, y + 3.05, Math.sin(a) * 0.67);
    bar.position.y = y + 1.3;
    group.add(bar);
  }

  // 顶
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.95, 16), std('#e6483d', { roughness: 0.6 }));
  roof.position.y = y + 2.3;
  roof.castShadow = true;
  group.add(roof);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), std('#ffd166', { metalness: 0.5, roughness: 0.3 }));
  tip.position.y = y + 2.85;
  group.add(tip);

  // 灯室点光
  const light = new THREE.PointLight('#ffd98a', 26, 30, 1.8);
  light.position.set(0, y + 1.35, 0);
  group.add(light);
  group.userData.beacon = { glassMat, light };
  return group;
}

/* ------------------------------------------------------------------ */
/*  彩色气球簇（摊位旁漂浮，动画中轻轻上下浮动）                         */
/* ------------------------------------------------------------------ */

export function createBalloons() {
  const group = new THREE.Group();
  group.name = 'balloons';
  const rng = createRng(808);
  const colors = ['#ff6b5e', '#ffd166', '#2ec4b6', '#ff7aa2', '#63c7ff', '#9b6bff', '#ff9f43'];
  const anchors = [
    [8.6, 8.6], [4.2, 13.6], [-5.6, 14.6], [-8.6, 9.2], [10.4, 13.4],
    [-9.6, -1.6], [-13.4, -5.6], [2.8, -8.2],
  ];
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
        new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05, emissive: color, emissiveIntensity: 0.12 })
      );
      body.scale.set(1, 1.22, 1);
      body.castShadow = true;
      b.add(body);
      const knot = new THREE.Mesh(knotGeo, std(color));
      knot.position.y = -0.43;
      b.add(knot);

      const ox = rng.range(-0.7, 0.7), oz = rng.range(-0.7, 0.7);
      const h = rng.range(1.5, 2.7);
      // 细线
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(ax + ox * 0.2, 0.1, az + oz * 0.2),
        new THREE.Vector3(0, -0.45, 0),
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

export function createBenchesAndPlanters() {
  const group = new THREE.Group();
  group.name = 'benches';
  const { plaza } = LAYOUT;
  const wood = std('#b07a4e', { roughness: 0.8 });
  const iron = std('#2f3a45', { roughness: 0.5, metalness: 0.4 });
  const leaf = std('#46a758', { roughness: 0.85 });
  const flowerCols = ['#ff6b8b', '#ffd166', '#ff8a5b', '#ffffff', '#c58bff'];
  const flowerMats = flowerCols.map((c) => std(c, { roughness: 0.6, emissive: c, emissiveIntensity: 0.12 }));

  // 广场外侧朝内摆放的 4 张长椅
  const angles = [0.35, Math.PI * 0.42, Math.PI * 0.68, -0.5];
  angles.forEach((a, idx) => {
    const r = plaza.r + 1.55;
    const x = plaza.x + Math.cos(a) * r;
    const z = plaza.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.55), wood);
    seat.position.y = 0.52;
    seat.castShadow = true;
    bench.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.09), wood);
    back.position.set(0, 0.86, -0.27);
    back.rotation.x = -0.14;
    back.castShadow = true;
    bench.add(back);
    for (const sx of [-0.75, 0.75]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.5), iron);
      leg.position.set(sx, 0.26, 0);
      leg.castShadow = true;
      bench.add(leg);
    }
    // 面朝广场中心
    bench.position.set(x, y, z);
    bench.rotation.y = Math.atan2(plaza.x - x, plaza.z - z);
    group.add(bench);
  });

  // 花箱（广场外缘点缀）
  const rng = createRng(606);
  [0.05, Math.PI * 0.28, Math.PI * 0.56, Math.PI * 0.78, Math.PI * 1.08, Math.PI * 1.32].forEach((a) => {
    const r = plaza.r + 1.3;
    const x = plaza.x + Math.cos(a) * r;
    const z = plaza.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.5, 0.5), wood);
    box.position.set(x, y + 0.25, z);
    box.rotation.y = -a + Math.PI / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);
    for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5 - 0.5;
      const px = x + Math.cos(a + Math.PI / 2) * t * 1.1;
      const pz = z + Math.sin(a + Math.PI / 2) * t * 1.1;
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), leaf);
      bush.position.set(px, y + 0.6, pz);
      bush.scale.y = 0.8;
      bush.castShadow = true;
      group.add(bush);
      for (let f = 0; f < 2; f++) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), flowerMats[(k + idx2(f)) % flowerMats.length]);
        fl.position.set(px + rng.range(-0.16, 0.16), y + 0.76 + rng.range(0, 0.08), pz + rng.range(-0.16, 0.16));
        group.add(fl);
      }
    }
  });

  return group;
}
function idx2(f) { return f * 2 + 1; }

/* ------------------------------------------------------------------ */
/*  摩天轮登乘平台 + 排队护栏（附带）                                    */
/* ------------------------------------------------------------------ */

export function createWheelQueue() {
  const group = new THREE.Group();
  group.name = 'wheelQueue';
  const { x, z } = LAYOUT.wheel;
  const wood = std('#c7a06c', { roughness: 0.85 });
  const post = std('#e9dcc0', { roughness: 0.6 });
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
