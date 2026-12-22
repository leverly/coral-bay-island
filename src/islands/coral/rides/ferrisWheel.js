import { batchStaticParts } from '../world/props.js';
import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { mergeStatic } from '../../../shared/core/mergeStatic.js';
import { heightAt } from '../terrain.js';
import { LAYOUT } from '../layout.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.05, ...opts });

const CABIN_COLORS = ['#ff6b5e', '#ffd166', '#2ec4b6', '#63c7ff', '#ff7aa2', '#9b6bff', '#ff9f43', '#6fe6a3'];

/**
 * 旋转摩天轮
 *  - 两组 A 字支架 + 中心轴
 *  - 双圈轮缘、辐条、交叉拉索、彩灯
 *  - 16 个彩色吊舱（始终保持竖直）
 *  - 整个轮盘持续旋转
 */
export function createFerrisWheel() {
  const { x, z, hubHeight, radius } = LAYOUT.wheel;
  // 登乘平台顶面高度（架高的木平台，跨在沙滩与草地交界）
  const deckTop = 1.22;
  const hubY = deckTop + hubHeight;
  const rotY = 0.74; // 轮面朝向东南（面向常用机位与大海）

  const group = new THREE.Group();
  group.name = 'ferrisWheel';
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  /* ---------------- 登乘平台（木甲板 + 桩柱） ---------------- */
  const deck = new THREE.Group();
  const plankMat = std('#c39a66', { roughness: 0.86 });
  const plankMat2 = std('#b58b58', { roughness: 0.88 });
  const radiusDeck = 4.6;
  // 用环形分布的木板拼出平台
  const deckBase = new THREE.Mesh(new THREE.CylinderGeometry(radiusDeck, radiusDeck + 0.12, 0.26, 40), plankMat);
  deckBase.position.y = deckTop - 0.13;
  deckBase.receiveShadow = true;
  deckBase.castShadow = true;
  deck.add(deckBase);
  // 甲板分层木板条（装饰）
  for (let i = 0; i < 7; i++) {
    const w = radiusDeck * 1.86;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, 0.52), i % 2 ? plankMat2 : plankMat);
    strip.position.set(0, deckTop + 0.01, -radiusDeck + 0.55 + i * 1.08);
    strip.rotation.y = 0;
    // 让长条横跨圆面：把条带放进圆形范围里，裁剪视觉上由下方圆台兜底
    const zz = strip.position.z;
    const half = Math.sqrt(Math.max(0.01, radiusDeck * radiusDeck - zz * zz)) * 2 - 0.1;
    strip.scale.x = half / w;
    deck.add(strip);
  }
  // 平台桩柱（围绕边缘）落到地形
  const pileMat = std('#7d5a3c', { roughness: 0.9 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const localX = Math.cos(a) * (radiusDeck - 0.35);
    const localZ = Math.sin(a) * (radiusDeck - 0.35);
    // 世界坐标（用于采样地形高度）
    const wx = x + localX * Math.cos(rotY) + localZ * Math.sin(rotY);
    const wz = z - localX * Math.sin(rotY) + localZ * Math.cos(rotY);
    const gy = heightAt(wx, wz);
    const h = Math.max(0.35, deckTop - 0.25 - gy + 0.35);
    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h + 0.6, 8), pileMat);
    pile.position.set(localX, deckTop - 0.25 - (h + 0.6) / 2 + 0.3, localZ);
    pile.castShadow = true;
    deck.add(pile);
  }
  // 平台护栏（留出朝广场方向的入口缺口）
  const railMat = std('#fff4e2', { roughness: 0.55 });
  const entryAngle = Math.atan2(LAYOUT.plaza.z - z, LAYOUT.plaza.x - x) + rotY; // 世界方向 → 局部方向
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    let d = Math.atan2(Math.sin(a - entryAngle), Math.cos(a - entryAngle));
    if (Math.abs(d) < 0.34) continue;
    const px = Math.cos(a) * (radiusDeck - 0.12), pz = Math.sin(a) * (radiusDeck - 0.12);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.85, 8), railMat);
    post.position.set(px, deckTop + 0.42, pz);
    post.castShadow = true;
    deck.add(post);
    // 顶部横杆
    const a2 = ((i + 1) / 28) * TAU;
    let d2 = Math.atan2(Math.sin(a2 - entryAngle), Math.cos(a2 - entryAngle));
    const mid = (a + a2) / 2;
    let dm = Math.atan2(Math.sin(mid - entryAngle), Math.cos(mid - entryAngle));
    if (Math.abs(d2) > 0.28 && Math.abs(dm) > 0.26) {
      const x2 = Math.cos(a2) * (radiusDeck - 0.12), z2 = Math.sin(a2) * (radiusDeck - 0.12);
      const len = Math.hypot(x2 - px, z2 - pz);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), railMat);
      bar.position.set((px + x2) / 2, deckTop + 0.84, (pz + z2) / 2);
      bar.rotation.y = -Math.atan2(z2 - pz, x2 - px);
      deck.add(bar);
    }
  }
  // 台阶（通向入口方向——朝广场一侧）
  const steps = new THREE.Group();
  const stepMat = std('#d9b37c', { roughness: 0.85 });
  for (let i = 0; i < 4; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), stepMat);
    st.position.set(0, deckTop - 0.2 - i * 0.27, radiusDeck + 0.35 + i * 0.42);
    st.castShadow = true;
    st.receiveShadow = true;
    steps.add(st);
  }
  steps.rotation.y = Math.PI / 2 - entryAngle;
  deck.add(steps);

  group.add(deck);

  /* ---------------- 支架结构（静态） ---------------- */
  const frameMat = std('#f7f1e4', { roughness: 0.5, metalness: 0.08 });
  const frameAccent = std('#ff6b5e', { roughness: 0.55 });
  const axleMat = std('#56606e', { roughness: 0.4, metalness: 0.55 });
  const halfTrack = 1.05; // 支架两片 A 架的间距（沿局部 z）

  for (const sz of [-halfTrack, halfTrack]) {
    // A 架两腿
    for (const sx of [-1, 1]) {
      const footX = sx * 3.9;
      const top = new THREE.Vector3(0, hubY, sz);
      const foot = new THREE.Vector3(footX, deckTop, sz);
      const dir = new THREE.Vector3().subVectors(top, foot);
      const len = dir.length();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, len, 10), frameAccent);
      leg.position.copy(foot).addScaledVector(dir, 0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      leg.castShadow = true;
      leg.receiveShadow = true;
      group.add(leg);
      // 横向拉杆（在 1/3 和 2/3 高度处连接两腿）
    }
    // 横撑
    for (const frac of [0.3, 0.62]) {
      const y = deckTop + (hubY - deckTop) * frac;
      const xw = 3.9 * (1 - frac) + 0.0 * frac + 0.1;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(xw * 2, 0.1, 0.1), frameMat);
      brace.position.set(0, y, sz);
      brace.castShadow = true;
      group.add(brace);
    }
  }
  // 连接两片 A 架的顶梁 & 底座横梁
  for (const y of [hubY, deckTop + 0.25]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, halfTrack * 2 + 0.7, 10), y === hubY ? axleMat : frameMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(0, y, 0);
    beam.castShadow = true;
    group.add(beam);
  }
  // 两侧底脚垫块
  for (const sz of [-halfTrack, halfTrack]) for (const sx of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.8), std('#e7d9bd', { roughness: 0.8 }));
    foot.position.set(sx * 3.9, deckTop + 0.1, sz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);
  }
  // 中心大轴（贯穿轮毂）
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, halfTrack * 2 + 0.28, 16), axleMat);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, hubY, 0);
  axle.castShadow = true;
  group.add(axle);

  // 登乘小亭（支架后方的售票/机房小屋）
  const hut = new THREE.Group();
  const hutBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 1.9), std('#fff3df', { roughness: 0.7 }));
  hutBody.position.y = deckTop + 0.95;
  hutBody.castShadow = true;
  hutBody.receiveShadow = true;
  hut.add(hutBody);
  const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.15, 4), std('#2ec4b6', { roughness: 0.6 }));
  hutRoof.rotation.y = Math.PI / 4;
  hutRoof.scale.set(1.15, 1, 0.92);
  hutRoof.position.y = deckTop + 1.9 + 0.55;
  hutRoof.castShadow = true;
  hut.add(hutRoof);
  const hutWin = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.7),
    new THREE.MeshStandardMaterial({ color: '#ffe3a8', emissive: '#ffb85c', emissiveIntensity: 0.6, roughness: 0.4 })
  );
  hutWin.position.set(0, deckTop + 1.2, 0.96);
  hut.add(hutWin);
  hut.position.set(0, 0, -3.2);
  group.add(hut);

  /* ---------------- 旋转部分：轮盘 ---------------- */
  batchStaticParts(group);
  const wheel = new THREE.Group();
  wheel.position.set(0, hubY, 0);
  group.add(wheel);

  const R = radius;
  const faceZ = 0.58; // 双轮缘的间距的一半
  const rimMat = std('#ff6b5e', { roughness: 0.5 });
  const rimMat2 = std('#fff4e2', { roughness: 0.5 });
  const spokeMat = std('#f2ebe0', { roughness: 0.45, metalness: 0.1 });

  // 双面轮缘（主圈 + 内圈）
  for (const sz of [-faceZ, faceZ]) {
    const outer = new THREE.Mesh(new THREE.TorusGeometry(R, 0.13, 10, 80), rimMat);
    outer.position.z = sz;
    outer.castShadow = true;
    wheel.add(outer);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.075, 8, 64), rimMat2);
    inner.position.z = sz;
    wheel.add(inner);
  }
  // 轮缘之间的横档
  const crossN = 32;
  const crossGeo = new THREE.CylinderGeometry(0.05, 0.05, faceZ * 2, 6);
  crossGeo.rotateX(Math.PI / 2);
  const crossIM = new THREE.InstancedMesh(crossGeo, rimMat2, crossN);
  crossIM.castShadow = true;
  const hub = new THREE.Group();
  wheel.add(hub);

  // 辐条：每个角度有两条（左右面），从轮毂到外圈
  const spokeN = 16;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < crossN; i++) {
    const a = (i / crossN) * TAU;
    dummy.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    crossIM.setMatrixAt(i, dummy.matrix);
  }
  wheel.add(crossIM);

  // 轮毂装饰：中心圆盘 + 星星
  const hubDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, faceZ * 2 + 0.35, 24), std('#ffd166', { roughness: 0.45, metalness: 0.15 }));
  hubDisc.rotation.x = Math.PI / 2;
  hubDisc.castShadow = true;
  wheel.add(hubDisc);
  const hubCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, faceZ * 2 + 0.55, 20), std('#ff6b5e', { roughness: 0.5 }));
  hubCenter.rotation.x = Math.PI / 2;
  wheel.add(hubCenter);

  // 星形辐板（圆盘外圈到内圈之间的 8 根粗辐条）
  const spokeLen = R - 0.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    for (const sz of [-faceZ, faceZ]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.09, spokeLen, 0.09), spokeMat);
      // 从轮毂边缘(半径1.0)到外圈
      const r0 = 0.95, r1 = R;
      const len = r1 - r0;
      sp.scale.y = len / spokeLen;
      sp.position.set(Math.cos(a) * (r0 + len / 2), Math.sin(a) * (r0 + len / 2), sz);
      sp.rotation.z = a - Math.PI / 2;
      sp.castShadow = true;
      wheel.add(sp);
    }
  }

  // 轮缘上的彩灯（正面发光小球，交替颜色）
  const lightColors = ['#ffd166', '#ff6b5e', '#6fe3e1', '#ff8fd0', '#fff5c0'];
  const bulbMat = lightColors.map((c) => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: 1.7, roughness: 0.3 }));
  const bulbGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const bulbCount = 64;
  const perMat = Math.ceil(bulbCount / bulbMat.length);
  const bulbIMs = bulbMat.map((m) => {
    const im = new THREE.InstancedMesh(bulbGeo, m, perMat * 2);
    im.frustumCulled = false;
    return { im, n: 0 };
  });
  for (let i = 0; i < bulbCount; i++) {
    const a = (i / bulbCount) * TAU;
    for (const sz of [-faceZ - 0.16, faceZ + 0.16]) {
      const b = bulbIMs[i % bulbIMs.length];
      dummy.position.set(Math.cos(a) * R, Math.sin(a) * R, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      b.im.setMatrixAt(b.n++, dummy.matrix);
    }
  }
  for (const b of bulbIMs) { b.im.count = b.n; wheel.add(b.im); }

  // 中心星星（前后各一颗，造型用两个交错的四面体）
  const starMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcf5e', emissiveIntensity: 1.2, roughness: 0.35 });
  for (const sz of [-faceZ - 0.69, faceZ + 0.69]) {
    for (let k = 0; k < 2; k++) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), starMat);
      star.scale.set(k === 0 ? 1 : 0.72, k === 0 ? 1 : 0.72, 0.28);
      star.rotation.z = k === 0 ? 0 : Math.PI / 4;
      star.position.z = sz;
      wheel.add(star);
    }
  }

  /* ---------------- 吊舱（16 个，始终竖直） ---------------- */
  batchStaticParts(wheel);
  const cabins = [];
  const cabinN = 16;
  const cabinR = R + 0.12;
  // 吊舱悬在外侧短轴上，经过轮盘两侧时辐条、轮缘不会扫进环窗。
  const cabinZ = 2.25;
  const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.065, cabinZ - faceZ, 10), axleMat, cabinN);
  wheel.add(pins);
  for (let i = 0; i < cabinN; i++) {
    const a = (i / cabinN) * TAU + 0.196;
    const color = CABIN_COLORS[i % CABIN_COLORS.length];
    const cabin = buildCabin(color);
    // pivot 位于轮盘局部坐标系中的吊点；吊舱自身反转保持竖直
    cabin.position.set(Math.cos(a) * cabinR, Math.sin(a) * cabinR, cabinZ);
    dummy.position.copy(cabin.position);
    dummy.position.z = (faceZ + cabinZ) / 2;
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pins.setMatrixAt(i, dummy.matrix);
    cabin.userData.angle = a;
    cabins.push(cabin);
    wheel.add(cabin);
  }

  /* ---------------- 动画 ---------------- */
  let angle = 0.14; // 初始相位，让画面更生动
  const speed = 0.18; // rad/s（比之前更快，登舱时更爽快）
  let speedBoost = 1; // 可平滑拉到 1.6（游客乘坐时更尽兴）

  group.userData.update = (t, dt) => {
    angle += dt * speed * speedBoost;
    // 正面看顺时针旋转（three.js 绕 Z 正向为逆时针，取负）
    wheel.rotation.z = -angle;
    // 吊舱保持竖直（抵消轮盘旋转）
    for (const c of cabins) {
      c.rotation.z = angle;
      // 轻微的钟摆晃动
      c.rotation.z += Math.sin(t * 1.3 + c.userData.angle * 3.0) * 0.018;
    }
    // 彩灯呼吸闪烁
    const pulse = 1.35 + 0.5 * Math.sin(t * 2.4);
    bulbMat[0].emissiveIntensity = pulse;
    bulbMat[1].emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 2.4 + 1.6);
    bulbMat[2].emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 2.4 + 3.2);
    bulbMat[3].emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 2.4 + 4.8);
  };

  group.userData.update(0, 0);
  group.userData.info = { hubY, radius: R, deckTop, rotY, entryAngle, radiusDeck, cabins, stepCount: 4, cabinColors: CABIN_COLORS, cabinR, hubYAbs: hubY, worldX: x, worldZ: z, baseSpeed: speed, hubWorld: new THREE.Vector3(x, hubY, z) };
  group.userData.setSpeedBoost = (v) => { speedBoost = v; };
  group.userData.getAngle = () => angle;
  // 碰撞体：圆形登乘平台（入口处留出开口，方便在圆牌旁触发）
  // A 字支架脚也在平台范围内，一并由平台圆覆盖
  group.userData.colliders = [{ t: 'c', x, z, r: radiusDeck + 0.12 }];
  return group;
}

/** 吊舱：挂架 + 彩条顶棚 + 圆润舱体 + 环窗 + 舱底灯 + 座位上的小人 */
function buildCabin(color) {
  const g = new THREE.Group();
  const bodyMat = std(color, { roughness: 0.48 });
  const creamMat = std('#fff6e6', { roughness: 0.55 });
  const metalMat = std('#4b5563', { roughness: 0.38, metalness: 0.55 });
  const goldMat = std('#ffd166', { roughness: 0.32, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bfeaff', roughness: 0.12, metalness: 0.2, emissive: '#7fd4ff',
    emissiveIntensity: 0.12, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false,
  });

  // 挂架：吊轴 + 弯臂 + 顶部吊环
  const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 8), metalMat);
  hanger.position.y = -0.3;
  g.add(hanger);
  const hangRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 14), goldMat);
  hangRing.position.y = 0.02;
  g.add(hangRing);
  const yoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.72, 4, 8), metalMat);
  yoke.rotation.z = Math.PI / 2;
  yoke.position.y = -0.64;
  g.add(yoke);
  for (const sx of [-0.4, 0.4]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), metalMat);
    rod.position.set(sx, -0.86, 0);
    g.add(rod);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), goldMat);
    joint.position.set(sx, -0.64, 0);
    g.add(joint);
  }

  // 舱顶（小伞盖 + 条纹顶环 + 金圈）
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.78, 0.34, 18), bodyMat);
  roof.position.y = -1.08;
  roof.castShadow = true;
  g.add(roof);
  const roofCap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), creamMat);
  roofCap.position.y = -0.92;
  g.add(roofCap);
  const roofTrim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.055, 8, 24), creamMat);
  roofTrim.rotation.x = Math.PI / 2;
  roofTrim.position.y = -1.25;
  g.add(roofTrim);
  const roofGold = new THREE.Mesh(new THREE.TorusGeometry(0.79, 0.028, 6, 24), goldMat);
  roofGold.rotation.x = Math.PI / 2;
  roofGold.position.y = -1.29;
  g.add(roofGold);

  // 下部船壳只到窗台，给舱内视点留出真正的全景环窗。
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 0.27, 24), bodyMat);
  body.position.y = -2.045;
  body.castShadow = true;
  g.add(body);
  const bottomCap = new THREE.Mesh(new THREE.SphereGeometry(0.54, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bodyMat);
  bottomCap.scale.set(1, 0.62, 1);
  bottomCap.position.y = -2.18;
  bottomCap.castShadow = true;
  g.add(bottomCap);

  // 环窗（凸出的圆角玻璃带 + 上下窗台 + 竖档）
  const win = new THREE.Mesh(new THREE.CylinderGeometry(0.622, 0.622, 0.62, 24, 1, true), glassMat);
  win.position.y = -1.60;
  g.add(win);
  for (const yy of [-1.29, -1.91]) {
    const sill = new THREE.Mesh(new THREE.TorusGeometry(0.625, 0.03, 6, 24), creamMat);
    sill.rotation.x = Math.PI / 2;
    sill.position.y = yy;
    g.add(sill);
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.62, 0.042), creamMat);
    bar.position.set(Math.cos(a) * 0.62, -1.60, Math.sin(a) * 0.62);
    bar.rotation.y = -a;
    g.add(bar);
  }
  // 内侧黄铜扶手和两端固定扣，窗前中央不设竖档。
  const handrail = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.019, 8, 40), goldMat);
  handrail.rotation.x = Math.PI / 2;
  handrail.position.y = -1.845;
  g.add(handrail);
  for (const sx of [-0.21, 0.21]) {
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.027, 0.09, 8), metalMat);
    mount.position.set(sx, -1.875, 0.5);
    g.add(mount);
  }
  // 舱门缝与门把
  const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.21, 0.03), std('#3a4350', { roughness: 0.6 }));
  doorSeam.position.set(0, -2.04, 0.58);
  g.add(doorSeam);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), goldMat);
  knob.position.set(0.14, -1.99, 0.58);
  g.add(knob);

  // 舱底：环形底盘 + 底部小灯 + 金边
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 0.16, 20), creamMat);
  floor.position.y = -2.34;
  floor.castShadow = true;
  g.add(floor);
  const floorRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 6, 20), goldMat);
  floorRing.rotation.x = Math.PI / 2;
  floorRing.position.y = -2.3;
  g.add(floorRing);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd166', emissiveIntensity: 1.6, roughness: 0.4 })
  );
  lamp.position.y = -2.45;
  g.add(lamp);

  // 舱外两侧彩旗挂饰
  for (const sx of [-0.64, 0.64]) {
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 3), creamMat);
    flag.position.set(sx, -1.32, 0);
    flag.rotation.z = sx > 0 ? -0.5 : 0.5;
    flag.scale.set(0.55, 1, 1);
    g.add(flag);
  }

  // 登乘时仅隐藏当前舱内的游客，其他吊舱保留乘客。
  const passengers = new THREE.Group();
  // 舱内两位小乘客（圆脑袋 + 上衣 + 举起的小手）
  for (const sx of [-0.22, 0.22]) {
    const skin = sx < 0 ? '#ffd9b8' : '#f2b98d';
    const shirtCol = sx < 0 ? '#3d8bff' : '#ffd166';
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), std(skin, { roughness: 0.7 }));
    head.position.set(sx, -1.36, 0.14);
    passengers.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), std(sx < 0 ? '#3a2a20' : '#7a4b2a', { roughness: 0.8 }));
    hair.position.set(sx, -1.37, 0.14);
    passengers.add(hair);
    for (const ex of [-0.045, 0.045]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), std('#2b2f3a'));
      eye.position.set(sx + ex, -1.35, 0.255);
      passengers.add(eye);
    }
    const shirt = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.16, 4, 10), std(shirtCol, { roughness: 0.72 }));
    shirt.position.set(sx, -1.58, 0.14);
    passengers.add(shirt);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.14, 3, 6), std(shirtCol, { roughness: 0.72 }));
    arm.position.set(sx + (sx < 0 ? 0.15 : -0.15), -1.5, 0.2);
    arm.rotation.z = sx < 0 ? -0.7 : 0.7;
    passengers.add(arm);
  }

  passengers.position.y = -0.13;
  mergeStatic(passengers, { singleMaterial: true });
  mergeStatic(g, { singleMaterial: true, except: [win] });
  g.userData.passengers = passengers;
  g.add(passengers);
  return g;
}
