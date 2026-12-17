import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { heightAt } from '../terrain.js';
import { LAYOUT } from '../layout.js';

import { mergeStatic } from '../../../shared/core/mergeStatic.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...opts });

/* ================================================================== */
/*  旋转木马 Carousel                                                   */
/* ================================================================== */
export function createCarousel() {
  const { x, z } = LAYOUT.carousel;
  const groundY = heightAt(x, z) - 0.02;
  const group = new THREE.Group();
  group.name = 'carousel';
  group.position.set(x, groundY, z);

  const R = 3.15; // 转盘半径
  const roofH = 4.4;

  /* ---- 基座 ---- */
  const baseMat = std('#f2e6cf', { roughness: 0.7 });
  const trim = std('#ffd166', { roughness: 0.4, metalness: 0.25 });
  const red = std('#ff6b5e', { roughness: 0.5 });
  const teal = std('#2ec4b6', { roughness: 0.5 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.35, R + 0.45, 0.34, 40), std('#e9d7b6', { roughness: 0.8 }));
  base.position.y = 0.17;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);
  // 台阶
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.45 + i * 0.2, R + 0.5 + i * 0.2, 0.12, 40), std('#efe0c4', { roughness: 0.8 }));
    step.position.y = 0.14 - i * 0.11;
    step.receiveShadow = true;
    group.add(step);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.36, 0.06, 8, 48), trim);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.36;
  group.add(rim);

  /* ---- 旋转体（转盘 + 中柱 + 顶棚 + 木马） ---- */
  const spin = new THREE.Group();
  group.add(spin);

  // 圆形木地板（转盘）
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.06, 0.18, 40), std('#e8cfa2', { roughness: 0.7 }));
  floor.position.y = 0.43;
  floor.castShadow = true;
  floor.receiveShadow = true;
  spin.add(floor);
  // 地板同心圆装饰带
  const floorRingMat = std('#ff9f43', { roughness: 0.55 });
  for (const rr of [R * 0.56, R * 0.86]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(rr - 0.07, rr + 0.07, 48), floorRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.525;
    spin.add(ring);
  }

  // 中央柱：镜面圆筒 + 彩色古典饰面
  const colH = 2.9;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.74, colH, 24), std('#f7edd9', { roughness: 0.5 }));
  column.position.y = 0.52 + colH / 2;
  column.castShadow = true;
  column.receiveShadow = true;
  spin.add(column);
  // 柱身彩带与菱形小镜片
  const bandMat = std('#ffd166', { roughness: 0.35, metalness: 0.55 });
  for (const yy of [0.78, 2.2, 3.32]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 24), bandMat);
    band.position.y = yy;
    spin.add(band);
  }
  const panelColors = ['#ff6b5e', '#2ec4b6', '#ffd166', '#9b6bff', '#3d8bff', '#ff7aa2'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const panel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.42, 3), std(panelColors[i % panelColors.length], { roughness: 0.45, metalness: 0.15 }));
    panel.scale.set(0.34, 1, 1);
    panel.rotation.y = -a;
    panel.position.set(Math.cos(a) * 0.56, 1.5, Math.sin(a) * 0.56);
    spin.add(panel);
  }
  const colRingTop = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.05, 8, 24), trim);
  colRingTop.rotation.x = Math.PI / 2;
  colRingTop.position.y = colH + 0.52;
  spin.add(colRingTop);

  // 顶棚内沿（华盖）——垂下的小三角装饰
  const canopyY = 0.52 + colH;
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.78, R + 0.55, 0.85, 36), std('#fff4e2', { roughness: 0.6 }));
  canopy.position.y = canopyY + 0.42;
  canopy.castShadow = true;
  spin.add(canopy);

  // 圆锥帐篷顶（红白条纹）
  const stripeTex = makeStripeRibTex(['#ff6b5e', '#fff6e6'], 18);
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(R + 0.55, 1.85, 36, 1, true),
    new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.62, side: THREE.DoubleSide })
  );
  cone.position.y = canopyY + 0.85 + 0.925;
  cone.castShadow = true;
  spin.add(cone);
  // 檐口扇贝边
  const scallopMat = new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.5, side: THREE.DoubleSide });
  const scN = 24;
  for (let i = 0; i < scN; i++) {
    const a = (i / scN) * TAU;
    const sc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10, 0, Math.PI), i % 2 ? scallopMat : new THREE.MeshStandardMaterial({ color: '#fff6e6', roughness: 0.55, side: THREE.DoubleSide }));
    sc.position.set(Math.cos(a) * (R + 0.53), canopyY - 0.04, Math.sin(a) * (R + 0.53));
    sc.rotation.y = -a + Math.PI / 2;
    sc.rotation.x = 0.15;
    spin.add(sc);
  }
  // 顶旗
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6), std('#f0e6cc'));
  pole.position.y = canopyY + 0.85 + 1.85 + 0.42;
  spin.add(pole);
  const flag = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 3, 1, true), std('#ff6b5e', { roughness: 0.5, side: THREE.DoubleSide }));
  flag.rotation.z = -Math.PI / 2;
  flag.scale.set(1, 0.78, 1);
  flag.position.set(0.34, canopyY + 0.85 + 1.85 + 0.68, 0);
  flag.castShadow = true;
  spin.add(flag);

  // 彩灯沿檐口一圈（呼吸闪烁）
  const bulbColors = ['#ffd166', '#ff6b5e', '#6fe3e1', '#ff8fd0', '#fff5c0'];
  const bulbMats = bulbColors.map((c) => new THREE.MeshStandardMaterial({ color: '#fff', emissive: c, emissiveIntensity: 1.6, roughness: 0.3 }));
  const bulbGeo = new THREE.SphereGeometry(0.075, 6, 5);
  const bulbN = 40;
  for (let i = 0; i < bulbN; i++) {
    const a = (i / bulbN) * TAU;
    const b = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
    b.position.set(Math.cos(a) * (R + 0.6), canopyY + 0.1, Math.sin(a) * (R + 0.6));
    spin.add(b);
  }

  /* ---- 8 匹彩色木马 ---- */
  const HORSES = 8;
  const seatIndex = 2; // 留出空鞍供游客登乘
  const horseColors = ['#ffffff', '#ffd166', '#ff8fb1', '#7fd4ff', '#a8e6a1', '#c9a7ff', '#ffc08f', '#f7f1ff'];
  const horses = [];
  const poleMat = std('#ffd166', { roughness: 0.3, metalness: 0.6 });
  for (let i = 0; i < HORSES; i++) {
    const a = (i / HORSES) * TAU;
    const r = R * 0.68;
    const hx = Math.cos(a) * r, hz = Math.sin(a) * r;
    // 固定立柱
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, colH + 0.4, 6), poleMat);
    // 立柱从马臀穿过，避开鞍座和骑手的头部。
    p.position.set(hx + Math.sin(a) * 0.39, 0.52 + (colH + 0.4) / 2, hz - Math.cos(a) * 0.39);
    spin.add(p);
    // 木马（含小骑手）
    const horse = buildHorse(horseColors[i % horseColors.length], i === seatIndex);
    horse.position.set(hx, 1.18, hz);
    horse.rotation.y = -a - Math.PI / 2; // 面朝切线方向
    spin.add(horse);
    horses.push({ horse, phase: (i / HORSES) * TAU, baseY: 1.18, a });
  }

  /* ---- 登乘平台 + 指示牌 ---- */
  const deck = new THREE.Group();
  const deckX = -2.55, deckZ = 0.0;
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.3, 0.34, 20), std('#e9d7b6', { roughness: 0.8 }));
  plat.position.set(deckX, 0.17, deckZ);
  plat.receiveShadow = true;
  plat.castShadow = true;
  deck.add(plat);
  const platRim = new THREE.Mesh(new THREE.TorusGeometry(1.27, 0.06, 8, 24), trim);
  platRim.rotation.x = Math.PI / 2;
  platRim.position.set(deckX, 0.36, deckZ);
  deck.add(platRim);
  // 登乘台阶（朝西侧小径）
  for (let i = 0; i < 2; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 1.4), std('#e2cda6', { roughness: 0.85 }));
    st.position.set(deckX - 1.45 - i * 0.42, 0.24 - i * 0.12, deckZ);
    st.receiveShadow = true;
    deck.add(st);
  }
  // 栏杆（留出朝西的入口）
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.55) continue;
    if (Math.hypot(deckX + Math.cos(a) * 1.14, deckZ + Math.sin(a) * 1.14) < R) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.8, 6), std('#fff6e6'));
    post.position.set(deckX + Math.cos(a) * 1.14, 0.72, deckZ + Math.sin(a) * 1.14);
    post.castShadow = true;
    deck.add(post);
  }
  group.add(deck);

  /* ---- 动画 ---- */
  let angle = 0;
  const omega = 0.28; // rad/s（放慢转动，体验更舒缓）
  // 木马起伏参数：幅度小、频率低，乘坐时不会晃眼
  const bob = { amp: 0.06, freq: 1.7, roll: 0.035, camRoll: 0.008 };
  let speedBoost = 1;
  let boostTarget = 1;

  group.userData.update = (t, dt) => {
    speedBoost += (boostTarget - speedBoost) * Math.min(1, dt * 1.6);
    angle += dt * omega * speedBoost;
    // three.js 绕 Y 轴正向旋转在俯视（x 东、z 南）下为逆时针，取负号让转盘顺时针转
    spin.rotation.y = -angle;
    // 木马上下起伏（不随转速加快，保持柔和）
    for (const h of horses) {
      const ph = t * bob.freq + h.phase;
      h.horse.position.y = h.baseY + Math.sin(ph) * bob.amp;
      h.horse.rotation.z = Math.sin(ph) * bob.roll;
    }
    // 顶旗飘动 + 彩灯呼吸
    flag.rotation.y = Math.sin(t * 2.6) * 0.3;
    const pulse = 1.3 + 0.5 * Math.sin(t * 2.2);
    for (let i = 0; i < bulbMats.length; i++) bulbMats[i].emissiveIntensity = pulse + Math.sin(t * 2.2 + i * 1.3) * 0.35;
  };

  group.userData.carousel = {
    center: new THREE.Vector3(x, groundY, z),
    R, colH, canopyY, groundY,
    getAngle: () => angle,
    setSpeedBoost: (v) => { boostTarget = v; },
    deckPoint: { x: x + Math.cos(-0.9) * (R + 1.9), z: z + Math.sin(-0.9) * (R + 1.9) },
    horses, seatIndex,
    bob,
    spin,
  };
  group.userData.setSpeedBoost = (v) => { boostTarget = v; };

  // 合批：deck 静态件 → 1 网格；转盘静态件 → 按材质合批（灯珠保留脉冲）；每匹木马 → 1 网格
  mergeStatic(deck, { singleMaterial: true });
  mergeStatic(spin, { except: horses.map((h) => h.horse), singleMaterial: true });
  for (const h of horses) mergeStatic(h.horse, { singleMaterial: true });

  // 碰撞体：圆形基座台阶外沿
  group.userData.colliders = [{ t: 'c', x, z, r: R + 0.95 }];
  return group;
}

/** 旋转木马木马：圆润体块 + 弓颈 + 口鼻 + 鬃尾 + 四蹄 + 鞍毯 + 骑手 */
function buildHorse(color, reserved) {
  const g = new THREE.Group();
  const bodyMat = std(color, { roughness: 0.42 });
  const trimMat = std('#ffd166', { roughness: 0.32, metalness: 0.35 });
  const saddleMat = std('#ff6b5e', { roughness: 0.5 });
  const blanketMat = std('#2ec4b6', { roughness: 0.55 });
  const darkMat = std('#3b4250', { roughness: 0.5 });

  // 躯干（胸+腹+臀三段胶囊，沿局部 x）
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 9), bodyMat);
  chest.position.set(0.2, 0.0, 0);
  chest.scale.set(1.08, 1.02, 0.94);
  chest.castShadow = true;
  g.add(chest);
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.225, 0.34, 6, 12), bodyMat);
  belly.rotation.z = Math.PI / 2;
  belly.position.set(-0.02, -0.01, 0);
  belly.castShadow = true;
  g.add(belly);
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.245, 12, 9), bodyMat);
  rump.position.set(-0.3, 0.03, 0);
  rump.scale.set(1.0, 1.04, 0.96);
  rump.castShadow = true;
  g.add(rump);

  // 弓颈（两段，带弧度）
  const neckLo = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.26, 5, 10), bodyMat);
  neckLo.position.set(0.33, 0.19, 0);
  neckLo.rotation.z = -0.42;
  neckLo.castShadow = true;
  g.add(neckLo);
  const neckHi = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.2, 5, 10), bodyMat);
  neckHi.position.set(0.43, 0.42, 0);
  neckHi.rotation.z = -0.22;
  neckHi.castShadow = true;
  g.add(neckHi);

  // 头 + 口鼻（朝 +x，微微下点）
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.108, 0.19, 5, 10), bodyMat);
  head.position.set(0.56, 0.55, 0);
  head.rotation.z = -1.05;
  head.castShadow = true;
  g.add(head);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), bodyMat);
  muzzle.position.set(0.67, 0.475, 0);
  muzzle.scale.set(1.05, 0.86, 0.86);
  muzzle.castShadow = true;
  g.add(muzzle);
  // 鼻孔
  for (const sz of [-0.035, 0.035]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), darkMat);
    nostril.position.set(0.735, 0.49, sz);
    g.add(nostril);
  }
  // 眼睛（小而靠前，带高光）
  for (const sz of [-0.088, 0.088]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), darkMat);
    eye.position.set(0.608, 0.578, sz);
    g.add(eye);
  }
  // 耳朵（两只小锥，带内耳）
  for (const sz of [-0.07, 0.07]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 6), bodyMat);
    ear.position.set(0.49, 0.73, sz);
    ear.rotation.set(sz * 2.4, 0, -0.3);
    g.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.08, 5), std('#ffb3c1', { roughness: 0.6 }));
    inner.position.set(0.5, 0.725, sz * 0.95);
    inner.rotation.set(sz * 2.4, 0, -0.3);
    g.add(inner);
  }
  // 鬃毛：沿弓颈的一排细长片（带鬃脊）
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const mx = 0.51 - t * 0.27;
    const my = 0.67 - t * 0.36 + Math.sin(t * Math.PI) * 0.04;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 5), trimMat);
    m.position.set(mx - 0.06, my - 0.02, 0);
    m.rotation.z = 1.15 + t * 0.2;
    m.scale.set(0.55, 1, 1.15);
    g.add(m);
  }
  // 额发
  const forelock = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 5), trimMat);
  forelock.position.set(0.6, 0.68, 0);
  forelock.rotation.set(0, 0, -0.9);
  g.add(forelock);

  // 尾巴：三段渐细的弯曲鬃束
  const tailBase = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 6), trimMat);
  tailBase.position.set(-0.5, 0.1, 0);
  tailBase.rotation.z = 0.95;
  g.add(tailBase);
  const tailMid = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.2, 4, 8), trimMat);
  tailMid.position.set(-0.58, -0.06, 0);
  tailMid.rotation.z = 0.5;
  tailMid.castShadow = true;
  g.add(tailMid);
  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 6), trimMat);
  tailTip.position.set(-0.65, -0.24, 0);
  tailTip.rotation.z = Math.PI + 0.25;
  g.add(tailTip);

  // 四条腿：上腿+下腿+蹄，前腿前伸、后腿后蹬的腾跃姿态
  const legs = [
    { x: 0.24, z: 0.13, up: -0.75, low: -0.25, y: -0.12 },   // 左前
    { x: 0.24, z: -0.13, up: -0.55, low: -0.05, y: -0.12 },  // 右前
    { x: -0.33, z: 0.13, up: 0.7, low: 0.45, y: -0.1 },      // 左后
    { x: -0.33, z: -0.13, up: 0.55, low: 0.3, y: -0.1 },     // 右后
  ];
  for (const L of legs) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.2, 4, 8), bodyMat);
    upper.position.set(L.x, L.y, L.z);
    upper.rotation.z = L.up;
    upper.castShadow = true;
    g.add(upper);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.19, 4, 8), bodyMat);
    lower.position.set(L.x + Math.cos(L.up + Math.PI / 2) * 0.16, L.y + Math.sin(L.up + Math.PI / 2) * -0.2, L.z);
    lower.rotation.z = L.low;
    lower.castShadow = true;
    g.add(lower);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.075, 8), trimMat);
    hoof.position.set(lower.position.x + Math.cos(L.low + Math.PI / 2) * 0.1, lower.position.y + Math.sin(L.low + Math.PI / 2) * -0.14, L.z);
    hoof.rotation.z = L.low;
    g.add(hoof);
  }

  // 鞍毯（带金边） + 鞍座 + 鞍桥
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.42), blanketMat);
  blanket.position.set(-0.03, 0.235, 0);
  g.add(blanket);
  const blanketTrim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.022, 0.46), trimMat);
  blanketTrim.position.set(-0.03, 0.224, 0);
  g.add(blanketTrim);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.055, 0.33), saddleMat);
  saddle.position.set(-0.02, 0.285, 0);
  saddle.castShadow = true;
  g.add(saddle);
  const cantle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), saddleMat);
  cantle.rotation.x = Math.PI / 2;
  cantle.position.set(-0.16, 0.32, 0);
  g.add(cantle);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), trimMat);
  pommel.position.set(0.12, 0.33, 0);
  g.add(pommel);

  // 马镫
  for (const sz of [-0.24, 0.24]) {
    const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 10), trimMat);
    stirrup.position.set(0.0, 0.12, sz);
    g.add(stirrup);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.015), saddleMat);
    strap.position.set(0.0, 0.20, sz);
    g.add(strap);
  }

  // 双侧皮缰与横向握把，俯视可以看到金色端帽和握把两侧的系环。
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 8), trimMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0.32, 0.55, 0);
  g.add(handle);
  for (const sign of [-1, 1]) {
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.72, 0.47, sign * 0.07),
      new THREE.Vector3(0.52, 0.40, sign * 0.14),
      new THREE.Vector3(0.32, 0.55, sign * 0.16),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(reinCurve, 8, 0.013, 5, false), saddleMat));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.095, 8), saddleMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0.32, 0.55, sign * 0.19);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), trimMat);
    cap.position.set(0.32, 0.55, sign * 0.25);
    g.add(grip, cap);
  }

  if (!reserved) {
    // 小骑手：圆润宝宝身形 + 头盔 + 扶手
    const riderShirt = std('#ff8a5b', { roughness: 0.7 });
    const rider = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.13, 4, 8), riderShirt);
    rider.position.set(-0.02, 0.47, 0);
    rider.rotation.z = 0.06;
    rider.castShadow = true;
    g.add(rider);
    const rlegL = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.13, 3, 6), std('#3d8bff', { roughness: 0.7 }));
    rlegL.position.set(0.01, 0.32, 0.13);
    rlegL.rotation.z = -0.25;
    g.add(rlegL);
    const rlegR = rlegL.clone();
    rlegR.position.z = -0.13;
    g.add(rlegR);
    const rarm = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.14, 3, 6), riderShirt);
    rarm.position.set(0.08, 0.47, 0.1);
    rarm.rotation.z = -0.75;
    g.add(rarm);
    const rarm2 = rarm.clone();
    rarm2.position.z = -0.1;
    g.add(rarm2);
    const rhead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), std('#f7cfae', { roughness: 0.7 }));
    rhead.position.set(-0.01, 0.66, 0);
    g.add(rhead);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.098, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), trimMat);
    helmet.position.set(-0.01, 0.675, 0);
    g.add(helmet);
    for (const sz of [-0.035, 0.035]) {
      const reye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), darkMat);
      reye.position.set(0.075, 0.665, sz);
      g.add(reye);
    }
  }

  // 装饰金环（穿立柱处）+ 肚带
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 5, 12), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, -0.38, 0);
  g.add(collar);
  const girth = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.022, 5, 14), darkMat);
  girth.rotation.x = Math.PI / 2;
  girth.position.set(0.02, -0.02, 0);
  girth.scale.set(1, 0.92, 0.92);
  g.add(girth);

  return g;
}

function makeStripeRibTex(colors, n) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const ctx = c.getContext('2d');
  const w = c.width / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(i * w, 0, w + 1, c.height);
  }
  // 轻微布褶阴影
  for (let i = 0; i < n; i += 2) {
    const grad = ctx.createLinearGradient(i * w, 0, (i + 2) * w, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.10)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = grad;
    ctx.fillRect(i * w, 0, w * 2, c.height);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ================================================================== */
/*  大摆锤 Pendulum                                                     */
/* ================================================================== */
export function createPendulum() {
  const { x, z, rot } = LAYOUT.pendulum;
  const groundY = heightAt(x, z) - 0.02;
  const group = new THREE.Group();
  group.name = 'pendulum';
  group.position.set(x, groundY, z);
  group.rotation.y = rot; // 摆动平面沿局部 X 轴

  const leftMat = std('#f7f1e4', { roughness: 0.5 });
  const accent = std('#ff6b5e', { roughness: 0.55 });
  const accent2 = std('#2ec4b6', { roughness: 0.5 });
  const metal = std('#4b5563', { roughness: 0.42, metalness: 0.45 });

  /* ---- 底座 ---- */
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.36, 36), std('#e7d4b1', { roughness: 0.85 }));
  plinth.position.y = 0.18;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);
  const plinthRim = new THREE.Mesh(new THREE.TorusGeometry(4.28, 0.08, 8, 44), std('#ffd166', { roughness: 0.4, metalness: 0.3 }));
  plinthRim.rotation.x = Math.PI / 2;
  plinthRim.position.y = 0.36;
  group.add(plinthRim);

  // 地面花纹圈
  const inlay = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.75, 44), std('#ffb84d', { roughness: 0.7 }));
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.y = 0.37;
  group.add(inlay);

  /* ---- A 字支架（两片，沿局部 Z 分开） ---- */
  const axleH = 7.05; // 轴心高度（离地）
  const halfGap = 2.24; // 两片架子的 Z 间距
  const footX = 2.85;

  function makeAFrame(sz) {
    const frame = new THREE.Group();
    frame.position.z = sz;
    // 两条腿
    for (const sx of [-1, 1]) {
      const foot = new THREE.Vector3(sx * footX, 0.36, 0);
      const top = new THREE.Vector3(0, axleH, 0);
      const dir = new THREE.Vector3().subVectors(top, foot);
      const len = dir.length();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.26, len, 10), accent);
      leg.position.copy(foot).addScaledVector(dir, 0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      leg.castShadow = true;
      leg.receiveShadow = true;
      frame.add(leg);
      // 腿脚垫块
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 1.0), std('#efe0c4', { roughness: 0.8 }));
      pad.position.set(sx * footX, 0.42, 0);
      pad.castShadow = true;
      pad.receiveShadow = true;
      frame.add(pad);
    }
    // 横撑
    for (const frac of [0.32, 0.62]) {
      const y = 0.36 + (axleH - 0.36) * frac;
      const w = footX * (1 - frac) * 2;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.12), leftMat);
      brace.position.set(0, y, 0);
      brace.castShadow = true;
      frame.add(brace);
    }
    return frame;
  }
  group.add(makeAFrame(-halfGap), makeAFrame(halfGap));

  // 顶梁；摆动路径下方留空，避免最低点穿过横梁。
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, halfGap * 2 + 0.6, 10), metal);
  beam.rotation.x = Math.PI / 2;
  beam.position.set(0, axleH, 0);
  beam.castShadow = true;
  group.add(beam);
  // 轴心装饰圆盘 + 轴头
  const hubDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 20), accent2);
  hubDisc.rotation.x = Math.PI / 2;
  hubDisc.position.set(0, axleH, halfGap + 0.32);
  group.add(hubDisc);
  const hubDisc2 = hubDisc.clone();
  hubDisc2.position.z = -halfGap - 0.32;
  group.add(hubDisc2);
  const hubBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), std('#ffd166', { roughness: 0.3, metalness: 0.55 }));
  hubBall.position.set(0, axleH, halfGap + 0.44);
  group.add(hubBall);
  const hubBall2 = hubBall.clone();
  hubBall2.position.z = -halfGap - 0.44;
  group.add(hubBall2);

  /* ---- 摆臂 + 座舱（绕局部 Z 轴摆动） ---- */
  const pivot = new THREE.Group();
  pivot.position.set(0, axleH, 0);
  group.add(pivot);

  const armLen = 5.2; // 轴到座舱吊点的长度
  // 摆臂（双杆）+ 中间横档
  for (const sz of [-0.95, 0.95]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, armLen, 8), accent2);
    arm.position.set(0, -armLen / 2, sz);
    arm.castShadow = true;
    pivot.add(arm);
  }
  for (let i = 1; i <= 4; i++) {
    const yy = -armLen * (i / 5);
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.9), metal);
    rung.position.set(0, yy, 0);
    pivot.add(rung);
  }
  // 轴套
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.4, 12), metal);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.y = 0.0;
  pivot.add(sleeve);

  // 座舱（悬挂在摆臂末端，圆环形大座舱 + 彩灯 + 乘客）
  const cabin = new THREE.Group();
  cabin.position.set(0, -armLen, 0);
  pivot.add(cabin);

  // 吊环
  const hanger = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 18), metal);
  hanger.position.y = 0.25;
  cabin.add(hanger);

  // 座舱：中心鼓 + 环形座位
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.9, 16), accent);
  hub.position.y = -0.55;
  hub.castShadow = true;
  cabin.add(hub);
  const ringSeat = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.46, 10, 28), std('#ffd166', { roughness: 0.45 }));
  ringSeat.rotation.x = Math.PI / 2;
  ringSeat.position.y = -0.82;
  ringSeat.castShadow = true;
  cabin.add(ringSeat);
  // 座舱护圈（彩色）
  const guard = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.1, 8, 28), accent2);
  guard.rotation.x = Math.PI / 2;
  guard.position.y = -0.42;
  cabin.add(guard);

  // 外圈防护栏与每席之间的连杆，前排靠近镜头的一段另包深色软垫。
  const safetyRail = new THREE.Mesh(new THREE.TorusGeometry(1.87, 0.042, 8, 60), leftMat);
  safetyRail.rotation.x = Math.PI / 2;
  safetyRail.position.y = 0.085;
  cabin.add(safetyRail);
  const pad = new THREE.Mesh(new THREE.TorusGeometry(1.87, 0.057, 10, 14, 0.26), metal);
  pad.rotation.set(Math.PI / 2, 0, -0.13);
  pad.position.y = 0.085;
  cabin.add(pad);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * TAU;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.56, 8), accent2);
    strut.position.set(Math.cos(a) * 1.765, -0.165, Math.sin(a) * 1.765);
    strut.rotation.set(0, -a, -0.395, 'YXZ');
    cabin.add(strut);
  }

  // +X 座留给游客
  const riderMats = ['#3d8bff', '#ff7aa2', '#6fe6a3', '#ffd166', '#9b6bff', '#ff8a5b'];
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * TAU;
    const px = Math.cos(a) * 1.32, pz = Math.sin(a) * 1.32;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.32, 8), std(riderMats[i % riderMats.length], { roughness: 0.75 }));
    torso.position.set(px, -0.23, pz);
    cabin.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), std('#f7cfae', { roughness: 0.7 }));
    head.position.set(px, 0.055, pz);
    cabin.add(head);
  }

  // 吊点彩灯
  const bulbMats = ['#ffd166', '#ff6b5e', '#6fe3e1'].map((c) => new THREE.MeshStandardMaterial({ color: '#fff', emissive: c, emissiveIntensity: 1.8, roughness: 0.3 }));
  const bulbGeo = new THREE.SphereGeometry(0.085, 6, 5);
  const ledN = 18;
  for (let i = 0; i < ledN; i++) {
    const a = (i / ledN) * TAU;
    const b = new THREE.Mesh(bulbGeo, bulbMats[i % 3]);
    b.position.set(Math.cos(a) * 1.66, -0.5, Math.sin(a) * 1.66);
    cabin.add(b);
  }

  /* ---- 控制亭（售票台） ---- */
  const booth = new THREE.Group();
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.3), std('#fff4e2', { roughness: 0.6 }));
  bBody.position.y = 0.9;
  bBody.castShadow = true;
  booth.add(bBody);
  const bRoof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.8, 4), accent2);
  bRoof.rotation.y = Math.PI / 4;
  bRoof.scale.set(1.1, 1, 1.0);
  bRoof.position.y = 2.05;
  bRoof.castShadow = true;
  booth.add(bRoof);
  const bWin = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshStandardMaterial({ color: '#ffe3a8', emissive: '#ffb85c', emissiveIntensity: 0.6, roughness: 0.4 }));
  bWin.position.set(0, 1.15, 0.66);
  booth.add(bWin);
  booth.position.set(0, 0.36, 3.47);
  booth.rotation.y = 0;
  group.add(booth);

  /* ---- 动画 ---- */
  let theta = 0.35; // 当前摆角
  let omega = 0;    // 角速度
  let running = true;
  const maxAmp = 1.18; // 最大摆角（约 68°）
  const maxOmega = 1.55; // 过最低点最大角速度
  let tSinceStart = 0;
  // 每轮摆动：底部给能量，保持等幅震荡；振幅用缓动包络
  let env = 0.55;

  group.userData.update = (t, dt) => {
    // 简单而稳定的单摆：dω/dt = -(g/L)·sin(θ)·s - 阻尼，并在底部按振幅需求补能（保持等幅高摆）
    const g = 16.5;      // 略强的"重力加速度"让摆动干脆有力
    const L = armLen;
    // 能量控制：目标振幅包络在 0.55 → 1.0 之间缓慢呼吸，形成"越摆越高"的观感
    tSinceStart += dt;
    env = 0.62 + 0.38 * Math.sin(tSinceStart * 0.35 + 0.6) * 0.5 + 0.19; // 0.62..1.0
    // 摆动物理
    omega += (-(g / L) * Math.sin(theta)) * dt;
    // 阻尼
    omega *= 1 - 0.02 * dt;
    theta += omega * dt;
    // 限幅 + 底部补能（达到目标振幅）
    const targetAmp = maxAmp * env;
    if (Math.abs(theta) > targetAmp) {
      theta = Math.sign(theta) * targetAmp;
      if (Math.sign(omega) === Math.sign(theta)) omega = 0; // 在顶点回摆
    }
    // 在最低点判断能量是否足以摆到目标振幅：E = 0.5·ω² + (g/L)(1−cos θ)
    const energy = 0.5 * omega * omega + (g / L) * (1 - Math.cos(theta));
    const targetEnergy = (g / L) * (1 - Math.cos(targetAmp));
    if (Math.abs(theta) < 0.2) {
      const need = targetEnergy - energy;
      if (need > 0) omega += Math.sign(omega || 1) * Math.sqrt(2 * need) * Math.min(1, dt * 3);
      else omega *= 1 - Math.min(0.5, dt * 2);
    }
    pivot.rotation.z = theta;
    // 座舱在摆动中轻微保持水平感（好玩的晃动）
    cabin.rotation.z = -theta * 0.22;

    // 彩灯闪烁
    const pulse = 1.4 + 0.55 * Math.sin(t * 3.0);
    bulbMats[0].emissiveIntensity = pulse;
    bulbMats[1].emissiveIntensity = 1.5 + 0.55 * Math.sin(t * 3.0 + 1.5);
    bulbMats[2].emissiveIntensity = 1.5 + 0.55 * Math.sin(t * 3.0 + 3.0);
  };

  // 先跑几秒把摆幅"预热"到一个好看的状态（视觉上开屏就像在运行）
  for (let i = 0; i < 260; i++) group.userData.update(i * 0.03, 0.03);

  // 合批：基座/支架 → 少量网格；摆臂 → 1 网格；座舱（含乘客与灯珠）→ 按材质合批
  mergeStatic(group, { except: [pivot, booth], singleMaterial: true });
  mergeStatic(booth, { singleMaterial: true });
  mergeStatic(pivot, { except: [cabin], singleMaterial: true });
  mergeStatic(cabin, { singleMaterial: true });

  group.userData.pendulum = {
    center: new THREE.Vector3(x, groundY, z),
    armLen, axleH, maxAmp, groundY, rot,
    cabin, pivot,
    getTheta: () => theta,
    getCabinWorldPos: (out) => cabin.getWorldPosition(out),
  };
  // 碰撞体：圆形底座（支架脚在底座范围内）
  group.userData.colliders = [{ t: 'c', x, z, r: 4.55 }];
  return group;
}

/* ================================================================== */
/*  海盗船 Pirate Ship                                                  */
/* ================================================================== */
export function createPirateShip() {
  const { x, z, rot } = LAYOUT.ship;
  const groundY = heightAt(x, z) - 0.02;
  const group = new THREE.Group();
  group.name = 'pirateShip';
  group.position.set(x, groundY, z);
  group.rotation.y = rot; // 船头朝局部 +X 还是 +Z？让摇臂沿局部 X 轴方向摆动

  const wood = std('#8a5a35', { roughness: 0.82 });
  const woodDark = std('#5f3d22', { roughness: 0.85 });
  const gold = std('#ffd166', { roughness: 0.32, metalness: 0.55 });
  const red = std('#c0392b', { roughness: 0.6 });
  const cream = std('#fff4e0', { roughness: 0.55 });
  const teal = std('#2ec4b6', { roughness: 0.55 });

  /* ---- 水池基座（船在"水面"上摆动） ---- */
  const poolR = 4.9;
  const poolRim = new THREE.Mesh(new THREE.CylinderGeometry(poolR + 0.25, poolR + 0.4, 0.42, 44), std('#e7d4b1', { roughness: 0.85 }));
  poolRim.position.y = 0.21;
  poolRim.receiveShadow = true;
  poolRim.castShadow = true;
  group.add(poolRim);
  const waterMat = new THREE.MeshStandardMaterial({ color: '#35c8d0', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85, emissive: '#1b9fc4', emissiveIntensity: 0.15 });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(poolR, poolR, 0.1, 44), waterMat);
  water.position.y = 0.44;
  group.add(water);
  // 池沿石圈
  const stRim = new THREE.Mesh(new THREE.TorusGeometry(poolR + 0.2, 0.14, 8, 44), std('#f2e6cf', { roughness: 0.7 }));
  stRim.rotation.x = Math.PI / 2;
  stRim.position.y = 0.44;
  group.add(stRim);

  /* ---- 两侧支架 + 顶梁 + 轴 ---- */
  const axleH = 5.2; // 轴心高（离地）
  const halfGap = 1.55; // 支架的 Z 间距（稍大于船身宽）

  function makeStand(sz) {
    const st = new THREE.Group();
    st.position.z = sz;
    // 两根斜柱
    for (const sx of [-1, 1]) {
      const foot = new THREE.Vector3(sx * 2.6, 0.55, 0);
      const top = new THREE.Vector3(0, axleH, 0);
      const dir = new THREE.Vector3().subVectors(top, foot);
      const len = dir.length();
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, len, 8), wood);
      col.position.copy(foot).addScaledVector(dir, 0.5);
      col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      col.castShadow = true;
      st.add(col);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 0.85), woodDark);
      pad.position.set(sx * 2.6, 0.5, 0);
      pad.castShadow = true;
      st.add(pad);
    }
    // 横撑
    for (const frac of [0.38, 0.68]) {
      const y = 0.55 + (axleH - 0.55) * frac;
      const w = 2.6 * (1 - frac) * 2;
      const br = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), teal);
      br.position.set(0, y, 0);
      st.add(br);
    }
    return st;
  }
  group.add(makeStand(-halfGap), makeStand(halfGap));
  // 顶轴 + 横梁
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, halfGap * 2 + 0.8, 10), woodDark);
  axle.rotation.x = Math.PI / 2;
  axle.position.y = axleH;
  axle.castShadow = true;
  group.add(axle);

  /* ---- 悬挂船体（绕局部 Z 轴摆动） ---- */
  const pivot = new THREE.Group();
  pivot.position.set(0, axleH, 0);
  group.add(pivot);

  // 两根吊臂（从轴到船头/船尾）
  const armLen = 3.3;
  const shipY = -armLen - 0.35; // 船体中心相对轴心的 y
  // 两侧斜吊臂接到船舷，不让悬空短梁挡在乘客正面。
  for (const sx of [-1, 1]) for (const sz of [-0.93, 0.93]) {
    const anchor = new THREE.Vector3(sx * 2.34, shipY + 0.78, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, anchor.length(), 0.13), woodDark);
    arm.position.copy(anchor).multiplyScalar(0.5);
    arm.position.z = sz;
    arm.rotation.z = Math.atan2(anchor.x, -anchor.y);
    arm.castShadow = true;
    pivot.add(arm);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.25), gold);
    bracket.position.set(anchor.x, anchor.y, sz);
    pivot.add(bracket);
  }
  // 横轴
  const cross = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.2, 0.3), woodDark);
  cross.position.y = -0.56;
  cross.castShadow = true;
  pivot.add(cross);

  /* ---- 船体（静态局部坐标，随 pivot 摆动） ---- */
  const ship = new THREE.Group();
  ship.position.y = shipY;
  pivot.add(ship);

  const HALF_LEN = 3.7; // 半船长
  // 船身主体：用自定义挤出轮廓（尖头船首/方尾 + 圆弧龙骨）
  const hullShape = new THREE.Shape();
  // 以 (x=沿船长, y=高度) 平面绘制侧视轮廓
  hullShape.moveTo(-HALF_LEN + 0.4, 0.55);       // 船尾上沿
  hullShape.lineTo(HALF_LEN - 0.5, 0.55);        // 甲板上沿
  hullShape.quadraticCurveTo(HALF_LEN + 0.55, 0.62, HALF_LEN + 0.85, 0.95); // 翘起的船头
  hullShape.quadraticCurveTo(HALF_LEN + 0.45, 0.2, HALF_LEN - 0.6, -0.55);  // 船首弧底
  hullShape.quadraticCurveTo(0, -0.95, -HALF_LEN + 0.7, -0.5); // 龙骨
  hullShape.quadraticCurveTo(-HALF_LEN + 0.1, -0.15, -HALF_LEN + 0.2, 0.3); // 船尾
  hullShape.lineTo(-HALF_LEN + 0.4, 0.55);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 1.5, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2, steps: 1 });
  hullGeo.translate(0, 0, -0.75); // 居中
  const hull = new THREE.Mesh(hullGeo, wood);
  hull.castShadow = true;
  hull.receiveShadow = true;
  ship.add(hull);

  // 船身侧面的彩色装饰带（用略放大的薄盒代替）
  for (const sz of [-0.86, 0.86]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.26, 0.06), red);
    band.position.set(0, 0.22, sz);
    ship.add(band);
    const bandGold = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.07, 0.07), gold);
    bandGold.position.set(0, 0.4, sz);
    ship.add(bandGold);
    // 舷窗
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), std('#ffe3a8', { emissive: '#ffb85c', emissiveIntensity: 0.7, roughness: 0.4 }));
      p.position.set(-1.8 + k * 1.15, 0.02, sz + Math.sign(sz) * 0.02);
      if (sz < 0) p.rotation.y = Math.PI;
      ship.add(p);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.04, 6, 12), gold);
      ring.position.set(-1.8 + k * 1.15, 0.02, sz + Math.sign(sz) * 0.02);
      ship.add(ring);
    }
  }

  // 甲板护栏
  for (const sz of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.08, 0.08), cream);
    rail.position.set(0.22, 1.01, sz);
    ship.add(rail);
    for (let k = 0; k < 8; k++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.45, 8), woodDark);
      post.position.set(-2.55 + k * 0.79, 0.82, sz);
      ship.add(post);
    }
  }
  // 甲板地板
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.1, 1.5), std('#c99a5a', { roughness: 0.8 }));
  deck.position.set(-0.15, 0.6, 0);
  deck.receiveShadow = true;
  ship.add(deck);

  // 前排座椅、黄铜压杆、红色软握把，近处甲板刻出木板分缝。
  for (let i = -2; i <= 2; i++) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.008, 0.012), woodDark);
    seam.position.set(-0.15, 0.653, i * 0.26);
    ship.add(seam);
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 1.25), red);
  bench.position.set(1.48, 0.78, 0);
  ship.add(bench);
  const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.24, 10), gold);
  grab.position.set(2.19, 1.24, 0);
  grab.rotation.x = Math.PI / 2;
  ship.add(grab);
  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.29, 4, 10), red);
    grip.position.set(2.19, 1.24, side * 0.30);
    grip.rotation.x = Math.PI / 2;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.052, 0.62, 8), gold);
    strut.position.set(2.19, 0.94, side * 0.58);
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.057, 10, 6), cream);
    rivet.position.set(2.19, 1.24, side * 0.58);
    ship.add(grip, strut, rivet);
  }

  // 船头龙/兽首装饰（金色小卷曲）
  const prowBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.8, 8), gold);
  prowBase.position.set(HALF_LEN + 0.35, 1.25, 0);
  prowBase.rotation.z = 0.35;
  ship.add(prowBase);
  const prowHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), gold);
  prowHead.position.set(HALF_LEN + 0.6, 1.62, 0);
  prowHead.castShadow = true;
  ship.add(prowHead);
  const prowHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 6), red);
  prowHorn.position.set(HALF_LEN + 0.56, 1.92, 0);
  prowHorn.rotation.z = -0.25;
  ship.add(prowHorn);

  // 船尾小楼（船长室）
  const cabinHouse = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.66, 1.3), woodDark);
  cabinHouse.position.set(-2.85, 0.95, 0);
  cabinHouse.castShadow = true;
  ship.add(cabinHouse);
  const cabRoof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.42, 4), red);
  cabRoof.rotation.y = Math.PI / 4;
  cabRoof.scale.set(0.95, 1, 1.35);
  cabRoof.position.set(-2.85, 1.5, 0);
  ship.add(cabRoof);

  // 主桅杆 + 骷髅旗
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 8), woodDark);
  mast.position.set(0.2, 1.9, 0);
  mast.castShadow = true;
  ship.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), woodDark);
  yard.rotation.x = Math.PI / 2;
  yard.position.set(0.2, 2.75, 0);
  ship.add(yard);
  // 海盗旗贴图
  const flagTex = makePirateFlagTexture();
  const sail = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.15),
    new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.65, side: THREE.DoubleSide, transparent: true })
  );
  sail.position.set(0.42, 2.55, 0);
  sail.rotation.y = Math.PI / 2;
  ship.add(sail);

  // 船舷两侧座位上的"小海盗"乘客
  const pirateColors = ['#3d8bff', '#ff7aa2', '#6fe6a3', '#ffd166', '#9b6bff', '#ff8a5b'];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const px = -1.9 + Math.floor(i / 2) * 0.91;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.32, 8), std(pirateColors[i % pirateColors.length], { roughness: 0.75 }));
    torso.position.set(px, 0.92, side * 0.42);
    ship.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), std('#f7cfae', { roughness: 0.7 }));
    head.position.set(px, 1.22, side * 0.42);
    ship.add(head);
    // 海盗头巾
    const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.07, 8), std('#c0392b'));
    bandana.position.set(px, 1.31, side * 0.42);
    ship.add(bandana);
    // 举起的手
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.2, 3, 5), std('#f7cfae'));
    arm.position.set(px + 0.08, 1.2, side * 0.52);
    arm.rotation.z = -0.5;
    ship.add(arm);
  }

  // 船体彩灯
  const bulbMats = ['#ffd166', '#ff6b5e', '#6fe3e1'].map((c) => new THREE.MeshStandardMaterial({ color: '#fff', emissive: c, emissiveIntensity: 1.7, roughness: 0.3 }));
  const bulbGeo = new THREE.SphereGeometry(0.08, 6, 5);
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const px = -HALF_LEN + 0.5 + t * (HALF_LEN * 2 - 0.4);
    for (const sz of [-0.98, 0.98]) {
      const b = new THREE.Mesh(bulbGeo, bulbMats[i % 3]);
      b.position.set(px, 0.98, sz);
      ship.add(b);
    }
  }

  /* ---- 动画 ---- */
  let theta = 0.35;
  let omega = 0;
  let env = 0.5;
  let tSinceStart = 0;
  const maxAmp = 0.78; // 约 45°

  group.userData.update = (t, dt) => {
    tSinceStart += dt;
    const g = 13.5, L = armLen + 0.9;
    env = 0.66 + 0.34 * (0.5 + 0.5 * Math.sin(tSinceStart * 0.3 + 1.2)); // 0.66..1.0
    omega += (-(g / L) * Math.sin(theta)) * dt;
    omega *= 1 - 0.015 * dt;
    theta += omega * dt;
    const targetAmp = maxAmp * env;
    if (Math.abs(theta) > targetAmp) {
      theta = Math.sign(theta) * targetAmp;
      if (Math.sign(omega) === Math.sign(theta)) omega = 0;
    }
    const energy = 0.5 * omega * omega + (g / L) * (1 - Math.cos(theta));
    const targetEnergy = (g / L) * (1 - Math.cos(targetAmp));
    if (Math.abs(theta) < 0.15) {
      const need = targetEnergy - energy;
      if (need > 0) omega += Math.sign(omega || 1) * Math.sqrt(2 * need) * Math.min(1, dt * 3);
    }
    pivot.rotation.z = theta;
    // 船身随摆动追加轻微的纵摇（更活）
    ship.rotation.z = -theta * 0.06;

    // 水面波纹
    waterMat.emissiveIntensity = 0.12 + 0.08 * Math.sin(t * 2.2);
    const pulse = 1.4 + 0.5 * Math.sin(t * 2.8);
    bulbMats[0].emissiveIntensity = pulse;
    bulbMats[1].emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 2.8 + 1.4);
    bulbMats[2].emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 2.8 + 2.8);
  };
  for (let i = 0; i < 260; i++) group.userData.update(i * 0.03, 0.03);

  // 合批：支架/水池 → 少量网格；吊臂 → 1 网格；船体（除海盗旗面片与水面）→ 按材质合批
  mergeStatic(group, { except: [pivot, water], singleMaterial: true });
  mergeStatic(pivot, { except: [ship], singleMaterial: true });
  mergeStatic(ship, { except: [sail], singleMaterial: true });

  group.userData.ship = {
    center: new THREE.Vector3(x, groundY, z),
    armLen, axleH, maxAmp, groundY, rot,
    pivot, ship,
    getTheta: () => theta,
  };
  // 碰撞体：圆形水池外沿（含池沿）
  group.userData.colliders = [{ t: 'c', x, z, r: poolR + 0.4 }];
  return group;
}

function makePirateFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f2430';
  ctx.fillRect(0, 0, 256, 192);
  // 破布边缘
  ctx.fillStyle = '#1f2430';
  ctx.beginPath();
  ctx.rect(0, 0, 256, 192);
  ctx.fill();
  // 骷髅头
  ctx.fillStyle = '#fff8ea';
  ctx.beginPath();
  ctx.arc(128, 78, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(104, 96, 48, 26);
  // 眼
  ctx.fillStyle = '#1f2430';
  ctx.beginPath(); ctx.arc(114, 76, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(142, 76, 9, 0, Math.PI * 2); ctx.fill();
  // 交叉骨
  ctx.strokeStyle = '#fff8ea';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(78, 130); ctx.lineTo(178, 168); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(178, 130); ctx.lineTo(78, 168); ctx.stroke();
  // 金边
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 184);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
