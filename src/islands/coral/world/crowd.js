import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from '../../../config.js';
import { heightAt, radialT } from '../terrain.js';
import { LAYOUT } from '../layout.js';
import { samplePath } from '../../../shared/core/pathBuilder.js';
import { createRng } from '../../../shared/core/rng.js';
import { zoneIdAt } from '../zoneMap.js';
import { collides, moveWithCollision, resolveCircle } from '../../../shared/core/collision.js';

/* ================================================================== */
/*  热闹的游客人群                                                     */
/*  - 更多游客：在广场/排队区/栈桥/海滩驻留，小径附近随机漫步             */
/*  - 行走步态：双腿独立实例摆动、手臂反相摆动、身体随步点轻颠            */
/*  - 相互打招呼：走近的两人会停下、转身面向对方、挥手并冒出对话气泡     */
/*  - 游客模式（第一人称）走近时，他们也会朝你挥手问好                  */
/*  - 身体/手臂/手/腿均用 InstancedMesh 批量渲染                        */
/* ================================================================== */

const PHRASES_A = ['你好呀！', '嗨～', 'Aloha!', '今天天气真好', 'Hello!', '好巧呀！', '一起去玩吧！', '嗨嗨！'];
const PHRASES_B = ['你好你好！', '嗨！👋', '是呀，真开心', '太棒啦！', 'Hi~ 😄', '你是来玩的吗？', '走呀走呀～', '哈哈，你好！'];
const PHRASES_PLAYER = ['欢迎来珊瑚湾！', '你好呀，游客！', '玩得开心！', '去坐过山车吧！', '嗨～ 👋', '需要带路吗？'];

const BUBBLE_W = 512;
const BUBBLE_H = 208;

export function createCrowd({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'crowd';
  const rng = createRng(20250);

  /* ---------------- 碰撞表：人群不站进建筑/设施里 ---------------- */
  // 统一格式：圆 {t:'c',x,z,r} 或旋转矩形 {t:'r',x,z,hx,hz,rot}
  const obstacles = [];
  for (const s of LAYOUT.stalls) {
    obstacles.push(s.type === 'tent'
      ? { t: 'c', x: s.x, z: s.z, r: 2.45 }
      : { t: 'r', x: s.x, z: s.z, hx: 1.45, hz: 1.35, rot: s.rot });
  }
  obstacles.push({ t: 'c', x: LAYOUT.plaza.x, z: LAYOUT.plaza.z, r: 2.8 });       // 喷泉水池
  obstacles.push({ t: 'c', x: LAYOUT.wheel.x, z: LAYOUT.wheel.z, r: 4.95 });      // 摩天轮平台
  obstacles.push({ t: 'c', x: LAYOUT.lighthouse.x, z: LAYOUT.lighthouse.z, r: 3.0 });
  // 北岬新游乐区
  obstacles.push({ t: 'c', x: LAYOUT.carousel.x, z: LAYOUT.carousel.z, r: 4.25 });
  obstacles.push({ t: 'c', x: LAYOUT.pendulum.x, z: LAYOUT.pendulum.z, r: 4.7 });
  obstacles.push({ t: 'c', x: LAYOUT.ship.x, z: LAYOUT.ship.z, r: 5.45 });
  const ent = LAYOUT.entrance;
  for (const s of [-1, 1]) {
    obstacles.push({ t: 'c', x: ent.x + Math.cos(ent.rot) * 2.6 * s, z: ent.z - Math.sin(ent.rot) * 2.6 * s, r: 0.55 });
  }
  // 入口售票亭
  {
    const bc = Math.cos(ent.rot), bs = Math.sin(ent.rot);
    const bx = ent.x + (-3.3) * bc + 2.0 * bs;
    const bz = ent.z - (-3.3) * bs + 2.0 * bc;
    obstacles.push({ t: 'r', x: bx, z: bz, hx: 2.05, hz: 1.4, rot: ent.rot });
  }
  // 交互圆牌立柱（细杆，避免穿过牌子）
  for (const [mx, mz] of [[8.9, 30.6], [-17.75, 8.96], [6.96, -0.77], [6.4, 19.0], [3.0, 8.5]]) {
    obstacles.push({ t: 'c', x: mx, z: mz, r: 0.2 });
  }

  // 区域构建后的完整碰撞体（由 zoneLoader 注入）
  let zoneColliders = [];
  let allColliders = obstacles;
  function setColliders(list) {
    zoneColliders = Array.isArray(list) ? list : [];
    allColliders = zoneColliders.length ? obstacles.concat(zoneColliders) : obstacles;
  }

  const placed = [];
  function isFree(x, z, gap = 0.8) {
    if (Math.hypot(x, z) > 86) return false;
    const h = heightAt(x, z);
    if (h < 0.02 || radialT(x, z) > 1.02) return false;
    if (collides(x, z, 0.3, allColliders)) return false;
    for (const p of placed) {
      if (Math.hypot(x - p.x, z - p.z) < gap) return false;
    }
    return true;
  }

  const NPC_RADIUS = 0.28;
  // 行走时的可通行判定：不出本区域、不下水、不穿进建筑/设施
  function canWalk(x, z) {
    if (zone && zoneIdAt(x, z) !== zone) return false;
    if (Math.hypot(x, z) > 86) return false;
    const h = heightAt(x, z);
    if (h < 0.02 || radialT(x, z) > 1.02) return false;
    return !collides(x, z, NPC_RADIUS, allColliders);
  }

  const shirtColors = ['#ff6b8b', '#3d8bff', '#6fe6a3', '#ffd166', '#9b6bff', '#ff8a5b', '#2ec4b6', '#f0648c', '#63c7ff', '#ffe066'];
  const skinColors = ['#f7cfae', '#f2b98d', '#ffd9b8', '#e0a57c', '#c98e63'];
  const pantsColors = ['#3b4a6b', '#5a4a3a', '#2f3a45', '#7a5c9e', '#3f7a6e', '#8a5a44'];
  const hatColors = ['#fff6e6', '#ffd166', '#ff6b5e', '#2ec4b6', '#9b6bff', '#ff9f43'];

  const people = [];

  // 顶点色工具
  const _col = new THREE.Color();
  function tint(geo, color) {
    _col.set(color);
    const n = geo.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = _col.r; arr[i * 3 + 1] = _col.g; arr[i * 3 + 2] = _col.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  }

  /* ---------------- 共享几何：身体（顶点色）+ 手臂 ---------------- */
  // 圆润的分段身体：圆肩躯干、圆润脑袋、头发/帽檐、背包或草帽，比单圆柱更接近卡通人物
  const torsoGeo = new THREE.CapsuleGeometry(0.17, 0.28, 4, 10);      // 圆肩躯干（中心 y≈0）
  const hipGeo = new THREE.SphereGeometry(0.17, 10, 8);               // 腰胯
  const legGeo = new THREE.CapsuleGeometry(0.068, 0.2, 3, 7);         // 大腿+小腿
  const footGeo = new THREE.SphereGeometry(0.075, 8, 6);              // 鞋
  const headGeo = new THREE.SphereGeometry(0.16, 14, 11);             // 脑袋
  const hairGeo = new THREE.SphereGeometry(0.168, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.58); // 头发盖
  const eyeGeo = new THREE.SphereGeometry(0.024, 6, 5);
  const noseGeo = new THREE.SphereGeometry(0.026, 6, 5);
  const hatBrimGeo = new THREE.CylinderGeometry(0.27, 0.3, 0.035, 14); // 草帽宽檐
  const hatCrownGeo = new THREE.CylinderGeometry(0.13, 0.165, 0.13, 12); // 帽冠
  const capGeo = new THREE.SphereGeometry(0.172, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5); // 棒球帽
  const visorGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.03, 10, 1, false, 0, Math.PI); // 帽檐
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.2, 3, 8);
  const handGeo = new THREE.SphereGeometry(0.052, 8, 6);
  const bagGeo = new THREE.BoxGeometry(0.19, 0.22, 0.09);             // 小背包

  // 10 个外观变体（衣服颜色 × 肤色 × 下装 × 帽子/发型），每个变体一套烘焙好顶点色的身体几何
  const VARIANT_COUNT = 10;
  const hairColors = ['#3a2a20', '#5b3b24', '#1f1a17', '#7a4b2a', '#d9a441', '#2e2a2a'];
  function buildBodyGeo(v) {
    const shirt = shirtColors[v % shirtColors.length];
    const skin = skinColors[v % skinColors.length];
    const pants = pantsColors[v % pantsColors.length];
    const hatCol = hatColors[v % hatColors.length];
    const hairCol = hairColors[v % hairColors.length];
    const style = v % 5; // 0 草帽 1 棒球帽 2 长发 3 短发 4 草帽+背包
    const parts = [];
    // 腰胯 + 圆肩躯干（双腿拆成独立实例，行走时随步态摆动）
    parts.push(tint(hipGeo.clone().scale(1, 0.68, 0.9).translate(0, 0.46, 0), shirt));
    parts.push(tint(torsoGeo.clone().translate(0, 0.62, 0), shirt));
    // 脖子 + 头
    const neck = new THREE.CylinderGeometry(0.06, 0.07, 0.07, 8);
    parts.push(tint(neck.translate(0, 0.85, 0), skin));
    parts.push(tint(headGeo.clone().translate(0, 0.99, 0), skin));
    for (const sx of [-0.055, 0.055]) parts.push(tint(eyeGeo.clone().translate(sx, 1.0, 0.142), '#2b2f3a'));
    parts.push(tint(noseGeo.clone().translate(0, 0.972, 0.162), skin));
    // 发型 / 帽子
    if (style === 0 || style === 4) {
      // 草帽
      parts.push(tint(hatBrimGeo.clone().translate(0, 1.11, 0), hatCol));
      parts.push(tint(hatCrownGeo.clone().translate(0, 1.17, 0), hatCol));
    } else if (style === 1) {
      // 棒球帽
      parts.push(tint(capGeo.clone().translate(0, 1.02, 0), hatCol));
      parts.push(tint(visorGeo.clone().rotateX(-0.12).translate(0, 1.08, 0.13), hatCol));
      parts.push(tint(hairGeo.clone().scale(0.96, 0.5, 0.97).rotateX(Math.PI * 0.82).translate(0, 1.0, -0.01), hairCol));
    } else if (style === 2) {
      // 长发（盖住后脑）
      parts.push(tint(hairGeo.clone().translate(0, 1.0, 0), hairCol));
      const back = new THREE.CapsuleGeometry(0.13, 0.14, 3, 8);
      parts.push(tint(back.translate(0, 0.92, -0.07), hairCol));
    } else {
      // 短发
      parts.push(tint(hairGeo.clone().scale(1, 0.86, 1).translate(0, 1.0, -0.005), hairCol));
    }
    // 背包
    if (style === 4) {
      parts.push(tint(bagGeo.clone().translate(0, 0.64, -0.2), hatCol));
      parts.push(tint(bagGeo.clone().scale(0.86, 0.4, 0.8).translate(0, 0.7, -0.245), '#f7f1e4'));
    }
    const geo = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return geo;
  }

  // 单腿几何：枢轴在髋关节 (0,0,0)，腿向下垂；相对原合并身体的偏移逐项保持一致
  function buildLegGeo(v) {
    const pants = pantsColors[v % pantsColors.length];
    const parts = [
      tint(legGeo.clone().translate(0, -0.18, 0), pants),
      tint(footGeo.clone().translate(0, -0.358, 0.035), '#ffffff'),
      tint(footGeo.clone().scale(1, 0.45, 1).translate(0, -0.39, 0.035), '#555b66'),
    ];
    const geo = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return geo;
  }

  /* ---------------- 创建游客记录 ---------------- */
  // 随机漫步状态：不绑定固定路线，每到一处随机挑下一个目标点，偶尔停下张望
  function makeWanderer() {
    return {
      walking: true,
      hasTarget: false,
      tx: 0, tz: 0,
      speed: rng.range(0.72, 1.16),
      idleUntil: 0,
      homeX: 0, homeZ: 0,
      gait: rng() * TAU,
      walkFreq: rng.range(6.2, 7.8),
    };
  }

  function spawnPerson({ x, z, y = null, rot = 0, moving = null }) {
    if (zone && zoneIdAt(x, z) !== zone) return null;
    const groundY = y ?? heightAt(x, z);
    placed.push({ x, z });
    if (moving) { moving.homeX = x; moving.homeZ = z; }
    const p = {
      x, z, groundY,
      baseRot: rot,
      yaw: rot,
      yawTarget: rot,
      tilt: 0,
      scale: rng.range(0.84, 1.1),
      variant: rng.int(0, VARIANT_COUNT - 1),
      greetUntil: 0,
      cooldown: 0,
      waving: false,
      greetTarget: null,
      phase: rng() * TAU,
      bounce: 0,
      armRz: 0.3,
      armLz: -0.3,
      stroller: moving || null,
      moveK: 0,
      gait: rng() * TAU,
      legSwing: 0,
      armSwing: 0,
    };
    people.push(p);
    return p;
  }

  /* ---------------- 1) 在小径周边随机漫步的游客 ---------------- */
  const pathRaws = [LAYOUT.mainPath, ...Object.values(LAYOUT.paths)];
  for (const raw of pathRaws) {
    const center = samplePath(raw, 16);
    const n = Math.max(3, Math.round(center.length / 8));
    for (let k = 0; k < n; k++) {
      const idx = rng.int(1, center.length - 2);
      const lateral = rng.range(-1.2, 1.2);
      const route = offsetPolyline(center, lateral);
      const start = route[idx];
      if (!isFree(start[0], start[1], 0.85)) continue;
      const yaw = rng() * TAU;
      spawnPerson({ x: start[0], z: start[1], rot: yaw, moving: makeWanderer() });
    }
  }

  /* ---------------- 2) 广场上的成对游客（面对面聊天） ---------------- */
  const { plaza } = LAYOUT;
  const pairAngles = [0.32, 0.9, 1.5, 2.2, 2.85, 3.55, 4.25, 4.95, 5.62, 6.08];
  for (const a0 of pairAngles) {
    const rBase = rng.range(3.9, 4.55);
    const da = rng.range(0.17, 0.25);
    const pts = [];
    for (const sgn of [-1, 1]) {
      const a = a0 + sgn * da;
      pts.push([plaza.x + Math.cos(a) * rBase, plaza.z + Math.sin(a) * rBase]);
    }
    if (!pts.every(([x, z]) => isFree(x, z, 0.75))) continue;
    const yawA = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    const yawB = Math.atan2(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
    const pa = spawnPerson({ x: pts[0][0], z: pts[0][1], rot: yawA });
    const pb = spawnPerson({ x: pts[1][0], z: pts[1][1], rot: yawB });
    if (pa) pa.cooldown = 0.2 + rng() * 0.8;
    if (pb) pb.cooldown = 0.2 + rng() * 0.8;
  }
  // 广场上零散看喷泉的游客
  for (let i = 0; i < 7; i++) {
    const a = rng() * TAU;
    const r = rng.range(3.4, 4.9);
    const x = plaza.x + Math.cos(a) * r, z = plaza.z + Math.sin(a) * r;
    if (!isFree(x, z, 0.8)) continue;
    spawnPerson({ x, z, rot: Math.atan2(plaza.x - x, plaza.z - z) + rng.range(-0.5, 0.5) });
  }

  /* ---------------- 3) 摩天轮排队区 ---------------- */
  const wheelDir = { x: plaza.x - LAYOUT.wheel.x, z: plaza.z - LAYOUT.wheel.z };
  const wLen = Math.hypot(wheelDir.x, wheelDir.z);
  wheelDir.x /= wLen; wheelDir.z /= wLen;
  for (let i = 0; i < 6; i++) {
    const d = 1.5 + i * 0.72;
    const lat = Math.sin(i * 1.3) * 0.25;
    const x = -17.75 + wheelDir.x * d - wheelDir.z * lat;
    const z = 8.96 + wheelDir.z * d + wheelDir.x * lat;
    if (!isFree(x, z, 0.62)) continue;
    spawnPerson({ x, z, rot: Math.atan2(-wheelDir.x, -wheelDir.z) });
  }

  /* ---------------- 4) 过山车站台入口 ---------------- */
  const coasterDir = { x: plaza.x - 6.96, z: plaza.z - (-0.77) };
  const cLen = Math.hypot(coasterDir.x, coasterDir.z);
  coasterDir.x /= cLen; coasterDir.z /= cLen;
  for (let i = 0; i < 6; i++) {
    const d = 1.4 + i * 0.7;
    const lat = Math.cos(i * 1.1) * 0.3;
    const x = 6.96 + coasterDir.x * d - coasterDir.z * lat;
    const z = -0.77 + coasterDir.z * d + coasterDir.x * lat;
    if (!isFree(x, z, 0.62)) continue;
    spawnPerson({ x, z, rot: Math.atan2(-coasterDir.x, -coasterDir.z) });
  }

  /* ---------------- 5) 栈桥上的游客（站在木甲板上） ---------------- */
  const pierPts = samplePath(LAYOUT.pier, 14);
  const pierPairs = [[0.3, 0.4], [0.52, 0.63], [0.74, 0.84]];
  for (const [fa, fb] of pierPairs) {
    const pa0 = samplePoint(pierPts, fa), pb0 = samplePoint(pierPts, fb);
    const [tx, tz] = polyTangentAt(pierPts, fa);
    const nx = -tz, nz = tx;
    const ax = pa0[0] + nx * 0.33, az = pa0[1] + nz * 0.33;
    const bx = pb0[0] - nx * 0.33, bz = pb0[1] - nz * 0.33;
    const ya = Math.atan2(bx - ax, bz - az), yb = Math.atan2(ax - bx, az - bz);
    spawnPerson({ x: ax, z: az, y: 0.7, rot: ya });
    spawnPerson({ x: bx, y: 0.7, z: bz, rot: yb });
  }

  /* ---------------- 6) 海滩上的游客群 ---------------- */
  const beachSpots = [[-2.0, 20.0], [15.0, 19.0], [8.2, 21.2], [-9.5, 17.5], [12.0, 22.0],
    [14.2, 32.2], [20.4, 30.2], [11.6, 33.0], [24.6, 31.6], [-3.0, 34.2], [-16.0, 31.0],
    [31.5, 18.8], [34.6, 16.0], [37.6, 13.8], [-28.0, 22.0], [-36.0, 12.0],
    // 外扩大草坪上的野餐游客
    [-33.8, 16.6], [-37.2, 20.0], [-30.4, 14.8], [-41.0, 15.2], [-34.6, 22.6],
    [17.0, -12.6], [23.2, -15.2], [28.4, -10.4], [21.0, -11.6], [26.2, -19.6],
    [30.2, 3.0], [25.8, 8.4]];
  for (const [bx, bz] of beachSpots) {
    if (!isFree(bx, bz, 0.7)) continue;
    const a = rng() * TAU;
    const ox = Math.cos(a) * rng.range(0.85, 1.2), oz = Math.sin(a) * rng.range(0.85, 1.2);
    const px = bx + ox, pz = bz + oz;
    spawnPerson({ x: bx, z: bz, rot: Math.atan2(ox, oz) });
    if (isFree(px, pz, 0.7)) spawnPerson({ x: px, z: pz, rot: Math.atan2(-ox, -oz) });
  }

  /* ---------------- 7) 售货亭前的顾客 & 帐篷口的游客 ---------------- */
  for (const st of LAYOUT.stalls) {
    const fx = Math.sin(st.rot), fz = Math.cos(st.rot);
    if (st.type === 'kiosk') {
      const n = rng() > 0.45 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const sideLat = (i - (n - 1) / 2) * 0.72 + rng.range(-0.12, 0.12);
        const x = st.x + fx * 2.45 - fz * sideLat;
        const z = st.z + fz * 2.45 + fx * sideLat;
        if (!isFree(x, z, 0.6)) continue;
        spawnPerson({ x, z, rot: Math.atan2(-fx, -fz) });
      }
    } else {
      const x = st.x + fx * 3.15 + rng.range(-0.4, 0.4);
      const z = st.z + fz * 3.15 + rng.range(-0.4, 0.4);
      if (isFree(x, z, 0.6)) spawnPerson({ x, z, rot: Math.atan2(-fx, -fz) });
    }
  }

  /* ---------------- 8) 小径交汇处、山脚、灯塔旁的零散游客 ---------------- */
  const extra = [
    [10.4, 20.4], [2.2, 16.6], [-7.2, 3.2], [-10.2, -1.4], [-6.4, -9.2], [-13.0, 3.6],
    [1.6, -3.2], [5.6, -3.6], [-2.2, -12.0], [9.6, 4.2], [13.4, 10.6], [-11.6, 11.2],
    [-19.6, 10.2], [-3.8, 18.6], [16.4, 15.4], [0.8, 22.8],
    // 西南漫游大草坪与东北花海草甸的零散游客
    [-35.2, 15.2], [-39.8, 22.6], [-31.6, 20.2], [-28.6, 12.4], [-42.2, 19.4],
    [19.2, -15.8], [22.4, -20.4], [28.2, -17.2], [31.2, -8.6], [23.8, -7.0], [27.4, 2.6],
  ];
  for (const [x, z] of extra) {
    if (!isFree(x, z, 0.8)) continue;
    spawnPerson({ x, z, rot: rng() * TAU });
  }

  /* ---------------- 实例化网格：按外观变体分桶 ---------------- */
  const COUNT = people.length;
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
  const armMatBase = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0 });
  const variants = [];
  const center = new THREE.Vector3();
  const variantByIndex = new Array(VARIANT_COUNT).fill(null);
  for (let v = 0; v < VARIANT_COUNT; v++) {
    const members = people.filter((p) => p.variant === v);
    if (!members.length) continue;
    members.forEach((p, k) => { p.bi = k; });
    const geo = buildBodyGeo(v);
    const bodyIM = new THREE.InstancedMesh(geo, bodyMat, members.length);
    bodyIM.castShadow = true;
    group.add(bodyIM);

    const armMat = armMatBase.clone();
    armMat.color.set(shirtColors[v % shirtColors.length]);
    const armIM = new THREE.InstancedMesh(armGeo, armMat, members.length * 2);
    group.add(armIM);
    // 手部顶点色材质（与手臂同实例矩阵，仅把手染成肤色）
    const handMat = new THREE.MeshStandardMaterial({ color: skinColors[v % skinColors.length], roughness: 0.7 });
    const handIM = new THREE.InstancedMesh(handGeo, handMat, members.length * 2);
    group.add(handIM);
    // 双腿独立实例（顶点色裤/鞋），行走时可绕髋关节前后摆动
    const legMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
    const legIM = new THREE.InstancedMesh(buildLegGeo(v), legMat, members.length * 2);
    legIM.castShadow = true;
    group.add(legIM);

    bodyIM.boundingSphere = armIM.boundingSphere = handIM.boundingSphere = legIM.boundingSphere = new THREE.Sphere();
    const vrec = { v, bodyIM, armIM, handIM, legIM, members };
    variants.push(vrec);
    variantByIndex[v] = vrec;
  }

  /* ---------------- 对话气泡池 ---------------- */
  const bubbleTexCache = new Map();
  function makeBubbleTexture(text) {
    if (bubbleTexCache.has(text)) return bubbleTexCache.get(text);
    const c = document.createElement('canvas');
    c.width = BUBBLE_W; c.height = BUBBLE_H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, BUBBLE_W, BUBBLE_H);

    let fontSize = 84;
    ctx.font = `bold ${fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Apple Color Emoji", sans-serif`;
    while (ctx.measureText(text).width > BUBBLE_W - 96 && fontSize > 34) {
      fontSize -= 4;
      ctx.font = `bold ${fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Apple Color Emoji", sans-serif`;
    }

    const pad = 18;
    const bw = BUBBLE_W - pad * 2, bh = 148, bx = pad, by = 12;
    const r = 42;
    const tailX = BUBBLE_W / 2, tailY = by + bh;

    ctx.save();
    ctx.shadowColor = 'rgba(6,26,48,0.35)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
    ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
    ctx.lineTo(tailX + 22, tailY);
    ctx.lineTo(tailX, tailY + 30);
    ctx.lineTo(tailX - 22, tailY);
    ctx.arcTo(bx, by + bh, bx, by, r);
    ctx.arcTo(bx, by, bx + bw, by, r);
    ctx.closePath();
    ctx.fillStyle = '#fffdf4';
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 9;
    ctx.strokeStyle = '#ff8a5b';
    ctx.stroke();

    ctx.font = `bold ${fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#213a55';
    ctx.fillText(text, BUBBLE_W / 2, by + bh / 2 + 4);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    bubbleTexCache.set(text, tex);
    return tex;
  }

  const BUBBLE_POOL = 20;
  const bubbles = [];
  for (let i = 0; i < BUBBLE_POOL; i++) {
    const material = new THREE.SpriteMaterial({ map: null, transparent: true, opacity: 0, depthWrite: false, toneMapped: true, color: 0xd8d2c4 });
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    sprite.scale.set(1.55, 0.63, 1);
    sprite.renderOrder = 20;
    group.add(sprite);
    bubbles.push({ sprite, material, start: 0, until: 0, baseY: 0, active: false, owner: null });
  }
  let bubbleCursor = 0;

  function showBubble(person, text, now) {
    // 同一人身上已有气泡时直接替换文字
    let b = bubbles.find((x) => x.active && x.owner === person && now < x.until - 0.35);
    if (!b) {
      b = bubbles.find((x) => !x.active);
      if (!b) {
        b = bubbles.reduce((min, x) => (x.until < min.until ? x : min), bubbles[0]);
        bubbleCursor = (bubbleCursor + 1) % bubbles.length;
      }
    }
    b.active = true;
    b.start = now;
    b.until = now + 2.15;
    b.baseY = person.groundY + 1.42 * person.scale;
    b.material.map = makeBubbleTexture(text);
    b.material.opacity = 0;
    b.material.needsUpdate = true;
    b.sprite.position.set(person.x, b.baseY + 0.15, person.z);
    b.sprite.visible = true;
    b.owner = person;
  }

  /* ---------------- 打招呼状态 ---------------- */
  const GREET_DIST = 2.7;
  const GREET_DUR = 1.9;
  const MAX_ACTIVE_BUBBLES = 6;
  const stats = { greets: 0, playerGreets: 0 };
  function activeBubbleCount() {
    let n = 0;
    for (const b of bubbles) if (b.active) n++;
    return n;
  }

  function startGreet(a, b, now) {
    if (now < a.cooldown || now < b.cooldown) return false;
    if (now < a.greetUntil || now < b.greetUntil) return false;
    const yawAB = Math.atan2(b.x - a.x, b.z - a.z);
    const yawBA = Math.atan2(a.x - b.x, a.z - b.z);
    const until = now + GREET_DUR + rng() * 0.5;
    a.greetUntil = until; b.greetUntil = until;
    a.yawTarget = yawAB; b.yawTarget = yawBA;
    a.cooldown = until + rng.range(4.5, 9.0);
    b.cooldown = until + rng.range(4.5, 9.0);
    a.greetTarget = b; b.greetTarget = a;
    a.waving = true; b.waving = true;
    showBubble(a, rng.pick(PHRASES_A), now);
    showBubble(b, rng.pick(PHRASES_B), now);
    stats.greets++;
    return true;
  }

  function startPlayerGreet(p, playerPos, now) {
    if (now < p.cooldown || now < p.greetUntil) return false;
    const yaw = Math.atan2(playerPos.x - p.x, playerPos.z - p.z);
    const until = now + 1.8 + rng() * 0.4;
    p.greetUntil = until;
    p.yawTarget = yaw;
    p.cooldown = until + rng.range(3.5, 6.0);
    p.greetTarget = null;
    p.waving = true;
    showBubble(p, rng.pick(PHRASES_PLAYER), now);
    stats.playerGreets++;
    group.userData.onPlayerGreet?.(p);
    return true;
  }

  /* ---------------- 每帧更新 ---------------- */
  let greetTimer = 0;
  const shortestDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  function pickWanderTarget(p) {
    const st = p.stroller;
    const HOME_R = 16;
    for (let tries = 0; tries < 12; tries++) {
      const a = rng() * TAU;
      const r = rng.range(2.2, 6.5);
      let tx = p.x + Math.cos(a) * r;
      let tz = p.z + Math.sin(a) * r;
      // 不跑太远：超出活动范围就拉回出发点附近
      const hx = tx - st.homeX, hz = tz - st.homeZ;
      const hd = Math.hypot(hx, hz);
      if (hd > HOME_R) {
        const back = rng.range(5, HOME_R);
        tx = st.homeX + (hx / hd) * back;
        tz = st.homeZ + (hz / hd) * back;
      }
      if (!canWalk(tx, tz)) continue;
      // 路径沿途也检查，避免直线穿过设施/水域
      let ok = true;
      for (let s = 1; s <= 4; s++) {
        const f = s / 5;
        if (!canWalk(p.x + (tx - p.x) * f, p.z + (tz - p.z) * f)) { ok = false; break; }
      }
      if (!ok) continue;
      // 目标点不要贴着别人，减少人群重叠
      let crowded = false;
      for (let j = 0; j < people.length; j++) {
        const q = people[j];
        if (q === p) continue;
        if (Math.hypot(q.x - tx, q.z - tz) < 0.6) { crowded = true; break; }
      }
      if (crowded) continue;
      st.tx = tx; st.tz = tz; st.hasTarget = true;
      return true;
    }
    return false;
  }

  function updatePersonMotion(p, dt, now) {
    const st = p.stroller;
    if (!st) return;
    // 打招呼时原地停下，脚步收回并摆出挥手姿态
    if (p.waving) {
      p.moveK += (0 - p.moveK) * Math.min(1, dt * 8);
      p.armSwing += (0 - p.armSwing) * Math.min(1, dt * 8);
      return;
    }
    if (!st.hasTarget) {
      if (now < st.idleUntil) {
        p.moveK += (0 - p.moveK) * Math.min(1, dt * 8);
        // 歇脚时慢慢左右张望
        p.yawTarget = p.baseRot + Math.sin(now * 0.85 + p.phase) * 0.55;
        return;
      }
      if (!pickWanderTarget(p)) { st.idleUntil = now + 1.2; return; }
    }
    const dx = st.tx - p.x, dz = st.tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.32) {
      st.hasTarget = false;
      st.idleUntil = now + rng.range(0.9, 3.8);
      p.baseRot = Math.atan2(dx, dz);
      return;
    }
    const step = Math.min(dist, st.speed * dt);
    const nx = p.x + (dx / dist) * step;
    const nz = p.z + (dz / dist) * step;
    // 先对建筑/设施做带滑动的碰撞移动，再和其他游客分离，最后再清算一次障碍
    const res = moveWithCollision(p.x, p.z, nx, nz, NPC_RADIUS, allColliders, {
      allowed: (x, z) => {
        if (zone && zoneIdAt(x, z) !== zone) return false;
        if (Math.hypot(x, z) > 86) return false;
        const h = heightAt(x, z);
        return h >= 0.02 && radialT(x, z) <= 1.02;
      },
    });
    let mx = res.x, mz = res.z;
    // 与其他游客保持间距（不站进别人身体里）
    const MIN_SEP = 0.58;
    for (let j = 0; j < people.length; j++) {
      const q = people[j];
      if (q === p) continue;
      const ox = mx - q.x, oz = mz - q.z;
      const d2 = ox * ox + oz * oz;
      if (d2 < MIN_SEP * MIN_SEP) {
        const d = Math.sqrt(d2) || 1e-4;
        const push = MIN_SEP - d;
        mx += (ox / d) * push;
        mz += (oz / d) * push;
      }
    }
    // 不穿过玩家（第一人称）
    const pp = group.userData.playerPos;
    if (pp && group.userData.playerActive) {
      const ox = mx - pp.x, oz = mz - pp.z;
      const d2 = ox * ox + oz * oz;
      const minD = MIN_SEP + 0.12;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2) || 1e-4;
        const push = minD - d;
        mx += (ox / d) * push;
        mz += (oz / d) * push;
      }
    }
    // 分离推挤后再解一次建筑障碍，仍不合法则放弃本次移动
    const fin = resolveCircle(mx, mz, NPC_RADIUS, allColliders);
    if (canWalk(fin.x, fin.z) && Math.hypot(fin.x - p.x, fin.z - p.z) < step * 2.2) {
      p.x = fin.x; p.z = fin.z;
      p.groundY = heightAt(p.x, p.z);
      p.baseRot = Math.atan2(dx, dz);
      p.yawTarget = p.baseRot;
      p.moveK = Math.min(1, p.moveK + dt * 4.5);
    } else if (Math.hypot(mx - p.x, mz - p.z) < 0.01) {
      // 被完全挡住：放弃目标，稍后重新挑选
      st.hasTarget = false;
      st.idleUntil = now + rng.range(0.4, 1.0);
    }
  }

  // 实例矩阵拼装用的临时对象
  const _root = new THREE.Object3D();
  const _shoulder = new THREE.Object3D();
  const _arm = new THREE.Object3D();

  function composeArm(person, side, outMatrix) {
    // side: -1 左臂, +1 右臂
    _root.position.set(person.x, person.groundY + 0.06 + person.bounce, person.z);
    _root.rotation.set(person.tilt, person.yaw, 0, 'YXZ');
    _root.scale.setScalar(person.scale);
    _root.updateMatrix();

    _shoulder.position.set(side * 0.205, 0.745, 0);
    // 行走时手臂绕肩前后摆动（与同侧腿反相）+ 原挥手/自然垂臂角度
    const swing = person.armSwing * (side < 0 ? -1 : 1);
    _shoulder.rotation.set(swing, 0, side < 0 ? person.armLz : person.armRz);
    _shoulder.scale.set(1, 1, 1);
    _shoulder.updateMatrix();

    _arm.position.set(0, -0.13, 0);
    _arm.rotation.set(0, 0, 0);
    _arm.scale.set(1, 1, 1);
    _arm.updateMatrix();

    outMatrix.multiplyMatrices(_root.matrix, _shoulder.matrix);
    outMatrix.multiply(_arm.matrix);
  }

  function composeLeg(person, side, outMatrix) {
    // side: -1 左腿, +1 右腿；绕髋关节前后摆，抬脚时微屈
    _root.position.set(person.x, person.groundY + 0.06 + person.bounce, person.z);
    _root.rotation.set(person.tilt, person.yaw, 0, 'YXZ');
    _root.scale.setScalar(person.scale);
    _root.updateMatrix();

    _hip.position.set(side * 0.088, 0.42, 0);
    const swing = person.legSwing * (side < 0 ? 1 : -1);
    _hip.rotation.set(swing, 0, 0);
    _hip.scale.set(1, 1, 1);
    _hip.updateMatrix();

    outMatrix.multiplyMatrices(_root.matrix, _hip.matrix);
  }

  const _hip = new THREE.Object3D();
  const _m4 = new THREE.Matrix4();
  const _legM4 = new THREE.Matrix4();

  function update(t, dt) {
    const now = t;
    greetTimer -= dt;
    if (greetTimer <= 0) {
      greetTimer = 0.22;
      // 两两配对检测：范围内且双方空闲 → 打招呼
      for (let i = 0; i < people.length && activeBubbleCount() < MAX_ACTIVE_BUBBLES; i++) {
        const a = people[i];
        if (a.waving || now < a.cooldown) continue;
        for (let j = i + 1; j < people.length; j++) {
          if (activeBubbleCount() >= MAX_ACTIVE_BUBBLES) break;
          const b = people[j];
          if (b.waving || now < b.cooldown) continue;
          const dx = b.x - a.x, dz = b.z - a.z;
          if (dx * dx + dz * dz > GREET_DIST * GREET_DIST) continue;
          if (rng() < 0.34) startGreet(a, b, now);
        }
      }
      // 玩家（第一人称）走近 → 游客挥手问好
      const pp = group.userData.playerPos;
      if (pp && group.userData.playerActive) {
        let count = 0;
        for (const p of people) {
          if (count >= 2) break;
          if (p.waving || now < p.cooldown) continue;
          const dx = pp.x - p.x, dz = pp.z - p.z;
          if (dx * dx + dz * dz < 3.2 * 3.2) {
            if (startPlayerGreet(p, pp, now)) count++;
          }
        }
      }
    }

    // 更新每个游客（数据 + 实例矩阵）
    for (let i = 0; i < COUNT; i++) {
      const p = people[i];
      updatePersonMotion(p, dt, now);
      if (p.waving && now >= p.greetUntil) {
        p.waving = false;
        p.greetTarget = null;
        p.yawTarget = p.baseRot;
      }
      const d = shortestDelta(p.yaw, p.yawTarget);
      p.yaw += d * Math.min(1, dt * 6.5);
      p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));

      // 步态：摆动幅度随移动强度渐入渐出，脚步频率与速度挂钩
      const st = p.stroller;
      if (st) {
        // p.gait 在 spawnPerson 里初始化为随机相位，这里只推进相位
        p.gait += dt * p.moveK * st.walkFreq * (0.82 + 0.28 * (st.speed - 0.72) / 0.44);
      }
      if (!Number.isFinite(p.gait)) p.gait = 0;
      p.legSwing = Math.sin(p.gait + p.phase) * p.moveK * 0.56;
      // 手臂同频反向摆（略小幅度），挥手时由 armRz 抬起
      p.armSwing = Math.sin(p.gait + p.phase) * p.moveK * 0.34;

      let bounce = 0;
      if (p.waving) {
        bounce = Math.abs(Math.sin(now * 9 + p.phase)) * 0.045;
        p.armRz = 2.5 + Math.sin(now * 12 + p.phase) * 0.36;
        p.armLz = -0.55 + Math.sin(now * 6 + p.phase) * 0.12;
        p.tilt = 0.06;
      } else {
        p.armRz += (0.3 - p.armRz) * Math.min(1, dt * 7);
        p.armLz += (-0.3 - p.armLz) * Math.min(1, dt * 7);
        if (!p.stroller) {
          p.yawTarget = p.baseRot + Math.sin(now * 0.9 + p.phase) * 0.22;
        }
        // 行走时身体随步点轻颠 + 上身微前倾
        bounce = st ? Math.abs(Math.sin(p.gait + p.phase)) * 0.036 * p.moveK : 0;
        const tiltTarget = st ? 0.055 * p.moveK : 0;
        p.tilt += (tiltTarget - p.tilt) * Math.min(1, dt * 7);
      }
      p.bounce = bounce;

      // 身体实例矩阵
      _root.position.set(p.x, p.groundY + 0.06 + bounce, p.z);
      _root.rotation.set(p.tilt, p.yaw, 0, 'YXZ');
      _root.scale.setScalar(p.scale);
      _root.updateMatrix();
      const v = variantByIndex[p.variant] || variants[0];
      v.bodyIM.setMatrixAt(p.bi, _root.matrix);

      // 两条手臂
      composeArm(p, -1, _m4);
      v.armIM.setMatrixAt(p.bi * 2, _m4);
      v.handIM.setMatrixAt(p.bi * 2, _m4);
      composeArm(p, 1, _m4);
      v.armIM.setMatrixAt(p.bi * 2 + 1, _m4);
      v.handIM.setMatrixAt(p.bi * 2 + 1, _m4);

      // 两条腿（脚步摆动）
      composeLeg(p, -1, _legM4);
      v.legIM.setMatrixAt(p.bi * 2, _legM4);
      composeLeg(p, 1, _legM4);
      v.legIM.setMatrixAt(p.bi * 2 + 1, _legM4);
    }
    for (const v of variants) {
      // 四套网格共享这一组游客的保守包围球；走动时重算，避免离屏游客全量绘制。
      const bounds = v.bodyIM.boundingSphere;
      bounds.makeEmpty();
      for (const p of v.members) bounds.expandByPoint(center.set(p.x, p.groundY + 0.9, p.z));
      bounds.radius += 1.6;
      v.bodyIM.instanceMatrix.needsUpdate = true;
      v.armIM.instanceMatrix.needsUpdate = true;
      v.handIM.instanceMatrix.needsUpdate = true;
      v.legIM.instanceMatrix.needsUpdate = true;
    }

    // 气泡（跟随说话者，弹出 + 上浮 + 淡出；靠近镜头时自动缩小避免挡屏）
    const cam = group.userData.camera;
    for (const b of bubbles) {
      if (!b.active) continue;
      const life = (now - b.start) / Math.max(0.01, b.until - b.start);
      if (now >= b.until) {
        b.active = false;
        b.sprite.visible = false;
        b.owner = null;
        continue;
      }
      const appear = Math.min(1, (now - b.start) / 0.16);
      const pop = 1 + Math.sin(appear * Math.PI) * 0.12;
      const fade = life > 0.78 ? Math.max(0, 1 - (life - 0.78) / 0.22) : 1;
      const baseX = b.owner ? b.owner.x : b.sprite.position.x;
      const baseZ = b.owner ? b.owner.z : b.sprite.position.z;
      const by = b.baseY + 0.1 + life * 0.3;
      let nearScale = 1;
      if (cam) {
        const dx = cam.position.x - baseX, dy = cam.position.y - by, dz = cam.position.z - baseZ;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        nearScale = Math.max(0.34, Math.min(1.12, dist / 10));
      }
      b.material.opacity = Math.min(1, appear) * fade;
      const sc = pop * (0.94 + 0.08 * appear);
      b.sprite.scale.set(1.55 * sc * nearScale, 0.63 * sc * nearScale, 1);
      b.sprite.position.set(baseX, by, baseZ);
    }
  }

  // 初始化矩阵（先放到地下，首帧 update 会归位）
  _root.position.set(0, -999, 0); _root.rotation.set(0, 0, 0); _root.scale.setScalar(1); _root.updateMatrix();
  for (const v of variants) {
    for (let k = 0; k < v.members.length; k++) {
      v.bodyIM.setMatrixAt(k, _root.matrix);
      v.armIM.setMatrixAt(k * 2, _root.matrix);
      v.armIM.setMatrixAt(k * 2 + 1, _root.matrix);
      v.handIM.setMatrixAt(k * 2, _root.matrix);
      v.handIM.setMatrixAt(k * 2 + 1, _root.matrix);
      v.legIM.setMatrixAt(k * 2, _root.matrix);
      v.legIM.setMatrixAt(k * 2 + 1, _root.matrix);
    }
    v.bodyIM.instanceMatrix.needsUpdate = true;
    v.armIM.instanceMatrix.needsUpdate = true;
    v.handIM.instanceMatrix.needsUpdate = true;
    v.legIM.instanceMatrix.needsUpdate = true;
  }

  group.userData.people = people;
  group.userData.update = update;
  group.userData.stats = stats;
  group.userData.playerPos = new THREE.Vector3();
  group.userData.playerActive = false;
  group.userData.setPlayer = (x, y, z, active) => {
    group.userData.playerPos.set(x, y, z);
    group.userData.playerActive = !!active;
  };
  group.userData.count = people.length;
  group.userData.setColliders = setColliders;
  group.userData.obstacles = obstacles;
  group.userData.getColliders = () => allColliders;

  return group;
}

/* ================================================================== */
/*  路线工具                                                            */
/* ================================================================== */

function offsetPolyline(pts, lateral) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    out.push([p[0] - tz * lateral, p[1] + tx * lateral]);
  }
  return out;
}

function samplePoint(pts, frac) {
  const f = Math.max(0, Math.min(1, frac)) * (pts.length - 1);
  const i = Math.floor(f), t = f - i;
  const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function polyTangentAt(pts, frac) {
  const f = Math.max(0, Math.min(1, frac)) * (pts.length - 1);
  const i = Math.max(0, Math.min(pts.length - 2, Math.floor(f)));
  const a = pts[i], b = pts[i + 1];
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}
