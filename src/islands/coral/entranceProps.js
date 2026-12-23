import { hasModel, model, batchModels } from '../../shared/island-kit/library.js';
import { stand, visitorModel } from '../../shared/island-kit/visitorModel.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { bakeStatic } from '../../shared/island-kit/kit.js';
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { LAYOUT } from './layout.js';
import { ADMISSION, entranceToWorld, fenceExtent, groundAtLocal, worldToEntrance } from './entrance.js';
import { TICKET_PRICE } from '../../shared/game/economy.js';
import { zoneIdAt } from './zoneMap.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts });

function makeSignCanvas(main, sub) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 320;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 768, 320);
  const r = 48;
  ctx.beginPath();
  ctx.moveTo(18 + r, 18);
  ctx.arcTo(750, 18, 750, 302, r);
  ctx.arcTo(750, 302, 18, 302, r);
  ctx.arcTo(18, 302, 18, 18, r);
  ctx.arcTo(18, 18, 750, 18, r);
  ctx.closePath();
  ctx.fillStyle = '#1c8f86';
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#fff6e6';
  ctx.stroke();

  // 票券图标
  ctx.save();
  ctx.translate(118, 158);
  ctx.rotate(-0.16);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c8f86';
  ctx.font = 'bold 68px "Apple Color Emoji", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🎫', 0, 6);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf5';
  ctx.font = 'bold 92px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.shadowColor = 'rgba(0,40,36,0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.fillText('售票处', 200, 118);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 62px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText(`门票 ${TICKET_PRICE} 点`, 204, 226);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeGateLabel(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  const r = 26;
  ctx.beginPath();
  ctx.moveTo(r, 8);
  ctx.arcTo(504, 8, 504, 120, r);
  ctx.arcTo(504, 120, 8, 120, r);
  ctx.arcTo(8, 120, 8, 8, r);
  ctx.arcTo(8, 8, 504, 8, r);
  ctx.closePath();
  ctx.fillStyle = '#ff6b5e';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#fff6e6';
  ctx.stroke();
  ctx.font = 'bold 68px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf5';
  ctx.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  售票亭                                                             */
/* ------------------------------------------------------------------ */

function buildTicketBooth(wx, wz) {
  const g = new THREE.Group();
  g.name = 'ticketBooth';
  const gy = heightAt(wx, wz);
  g.position.set(wx, gy, wz);
  // 面向主小径（局部指向交互牌方向）
  const [mx, mz] = entranceToWorld(ADMISSION.ticketMarker.lx, ADMISSION.ticketMarker.lz);
  const dx = mx - wx, dz = mz - wz;
  const [blx, blz] = worldToEntrance(wx, wz);
  const [mlx, mlz] = worldToEntrance(mx, mz);
  g.rotation.y = LAYOUT.entrance.rot + Math.atan2(mlx - blx, mlz - blz);

  const cream = std('#fff3dc', { roughness: 0.85 });
  const coral = std('#ff6b5e', { roughness: 0.7 });
  const teal = std('#2ec4b6', { roughness: 0.65 });
  const wood = std('#b07a4e', { roughness: 0.82 });
  const dark = std('#22303c', { roughness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.35, metalness: 0.45, emissive: '#ffb300', emissiveIntensity: 0.22 });

  applySurface(wood, 'wood', { repeat: [2, 1] });
  for (const m of [cream, teal, coral]) applySurface(m, 'wood', {strength:.32});
  // 底座木平台
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.18, 2.0), wood);
  deck.position.y = 0.09;
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);

  // 亭身：三面墙（正面留窗口）
  const wallH = 2.35;
  const W = 2.7, D = 1.6;
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, wallH, 0.12), cream);
  back.position.set(0, 0.18 + wallH / 2, -D / 2);
  back.castShadow = true;
  back.receiveShadow = true;
  g.add(back);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, D), cream);
    side.position.set(s * W / 2, 0.18 + wallH / 2, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    g.add(side);
    // 侧墙珊瑚色条纹
    for (let k = 0; k < 3; k++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.34, D + 0.01), k % 2 ? teal : coral);
      stripe.position.set(s * (W / 2 + 0.062), 0.72 + k * 0.56, 0);
      g.add(stripe);
    }
  }
  // 正面下半墙 + 台面
  const frontLow = new THREE.Mesh(new THREE.BoxGeometry(W, 1.0, 0.12), coral);
  frontLow.position.set(0, 0.18 + 0.5, D / 2);
  frontLow.castShadow = true;
  frontLow.receiveShadow = true;
  g.add(frontLow);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.1, 0.42), wood);
  counter.position.set(0, 1.22, D / 2 + 0.12);
  counter.castShadow = true;
  g.add(counter);

  // 正面左右立柱与上梁
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, 0.16), cream);
    pillar.position.set(s * (W / 2 - 0.08), 0.18 + wallH / 2, D / 2);
    pillar.castShadow = true;
    g.add(pillar);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.26, 0.18), cream);
  topBeam.position.set(0, 0.18 + wallH - 0.13, D / 2);
  topBeam.castShadow = true;
  g.add(topBeam);

  // 窗口内侧暖光背景板 + 售票窗口
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, 1.25), new THREE.MeshStandardMaterial({
    color: '#ffe6b0', emissive: '#ffc35a', emissiveIntensity: 0.55, roughness: 0.9,
  }));
  inner.position.set(0, 1.92, -D / 2 + 0.08);
  g.add(inner);

  // 窗口里的票架（小色块）
  const ticketStubMat = std('#fffdf5', { roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const stub = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.04), i % 2 ? std('#ffd166', { roughness: 0.6 }) : ticketStubMat);
    stub.position.set(-0.75 + i * 0.37, 1.72, -D / 2 + 0.16);
    stub.rotation.z = (i - 2) * 0.09;
    g.add(stub);
  }

  // 遮阳篷（条纹，向外倾斜）
  const awning = new THREE.Group();
  awning.position.set(0, 2.42, D / 2 + 0.05);
  awning.rotation.x = 0.42;
  const awningMatA = std('#ff6b5e', { roughness: 0.7, side: THREE.DoubleSide });
  const awningMatB = std('#fff6e6', { roughness: 0.7, side: THREE.DoubleSide });
  for (const m of [awningMatA, awningMatB]) applySurface(m, 'fabric', {repeat: [1,3], strength:.64});
  const stripeN = 9;
  const stripeW = (W + 0.4) / stripeN;
  for (let i = 0; i < stripeN; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(stripeW, 0.05, 1.15), i % 2 ? awningMatB : awningMatA);
    strip.position.set(-(W + 0.4) / 2 + stripeW * (i + 0.5), 0, 0.5);
    strip.castShadow = true;
    awning.add(strip);
  }
  // 波浪前檐
  for (let i = 0; i < stripeN; i++) {
    const flap = new THREE.Mesh(new THREE.CircleGeometry(stripeW / 2, 12, 0, Math.PI), i % 2 ? awningMatA : awningMatB);
    flap.position.set(-(W + 0.4) / 2 + stripeW * (i + 0.5), 0.0, 1.08);
    flap.rotation.z = Math.PI;
    awning.add(flap);
  }
  g.add(awning);

  // 屋顶（青色四坡顶）
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.15, 4), teal);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 0.18 + wallH + 0.56, 0);
  roof.castShadow = true;
  g.add(roof);
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.1, 1.95), cream);
  roofTrim.position.set(0, 0.18 + wallH + 0.03, 0);
  roofTrim.castShadow = true;
  g.add(roofTrim);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), gold);
  finial.position.set(0, 0.18 + wallH + 1.2, 0);
  g.add(finial);

  // 屋顶招牌（双面）
  const signTex = makeSignCanvas();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex, transparent: true, side: THREE.DoubleSide, roughness: 0.5,
    emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.35,
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.79), signMat);
  sign.position.set(0, 0.18 + wallH + 1.55, 0.06);
  g.add(sign);
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.75, 0.08), std('#155f59', { roughness: 0.6 }));
  signBack.position.set(0, 0.18 + wallH + 1.55, -0.02);
  signBack.castShadow = true;
  g.add(signBack);
  for (const s of [-1, 1]) {
    const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), std('#3b4250', { roughness: 0.5, metalness: 0.3 }));
    prop.position.set(s * 0.78, 0.18 + wallH + 0.7, -0.02);
    g.add(prop);
  }

  const fittings = new THREE.Group();
  function panel(m,x,y,z,w,h,d) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
    o.position.set(x,y,z);
    fittings.add(o);
    return o;
  }
  for (let i=-6; i<=6; i++) panel(cream,i*.193,.675,.874,.014,.92,.02);
  for (const h of [.25,1.116]) panel(teal,0,h,.89,2.54,.073,.054);
  panel(dark,.75,1.315,.886,.38,.089,.277);
  panel(dark,.75,1.431,.864,.301,.209,.087).rotation.x=-.24;
  panel(teal,.75,1.438,.916,.252,.148,.013).rotation.x=-.24;
  for (let i=0;i<4;i++) panel(i%2 ? gold:cream,-.56,1.28+i*.014,.968,.278,.014,.143).rotation.y=i*.089;
  panel(wood,0,1.58,-.58,2.16,.044,.32);
  bakeStatic(fittings);
  g.add(fittings);
  const staff = stand(visitorModel(1,'#218b8e','#e0ac87','#324d62','#ee5748'),std('#ffffff',{vertexColors:true}));
  staff.group.position.set(.18,.18,.32);
  staff.group.scale.setScalar(1.085);
  staff.arms[1].rotation.x=-1.27;
  g.add(staff.group);
  // 暖光
  const light = new THREE.PointLight('#ffd28a', 5, 7, 2);
  light.position.set(0, 2.0, 0.9);
  g.add(light);

  // 碰撞体：亭身+柜台（旋转矩形，随亭子朝向）
  g.userData.collider = { t: 'r', x: wx, z: wz, hx: 2.05, hz: 1.4, rot: g.rotation.y };
  return { group: g, light, signMat };
}

/* ------------------------------------------------------------------ */
/*  验票围栏 + 闸机                                                     */
/* ------------------------------------------------------------------ */

function buildFenceAndGates() {
  const group = new THREE.Group();
  group.name = 'admissionFence';
  const { lxMin, lxMax } = fenceExtent(ADMISSION.line, -0.13);
  const gaps = [ADMISSION.mainGate, ADMISSION.sideGate];

  // 分段：去掉闸门开口
  const segs = [];
  let cursor = lxMin;
  const sorted = [...gaps].sort((a, b) => a.lx0 - b.lx0);
  for (const g of sorted) {
    if (g.lx0 > cursor + 0.15) segs.push([cursor, g.lx0]);
    cursor = Math.max(cursor, g.lx1);
  }
  if (cursor < lxMax - 0.15) segs.push([cursor, lxMax]);

  const postGeo = new THREE.CylinderGeometry(0.075, 0.095, 1.15, 8);
  const postMat = std('#fff6e6', { roughness: 0.62 });
  const capGeo = new THREE.SphereGeometry(0.105, 10, 8);
  const capMat = new THREE.MeshStandardMaterial({ color: '#ff6b5e', roughness: 0.45, emissive: '#ff6b5e', emissiveIntensity: 0.15 });
  const railGeo = new THREE.BoxGeometry(1, 0.075, 0.075);
  const railMat = std('#fff6e6', { roughness: 0.62 });
  const railMatCoral = std('#ff6b5e', { roughness: 0.6 });

  const dummy = new THREE.Object3D();
  const postPositions = [];
  const railSegs = [];

  const spacing = 1.55;
  for (const [a, b] of segs) {
    const len = b - a;
    const n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) {
      const lx = a + (len * i) / n;
      const [x, z] = entranceToWorld(lx, ADMISSION.line);
      postPositions.push([x, heightAt(x, z), z]);
      if (i < n) {
        const lx2 = a + (len * (i + 1)) / n;
        const [x2, z2] = entranceToWorld(lx2, ADMISSION.line);
        railSegs.push([x, z, x2, z2]);
      }
    }
  }

  // 立柱（实例化）
  const posts = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
  const caps = new THREE.InstancedMesh(capGeo, capMat, postPositions.length);
  posts.castShadow = true;
  posts.receiveShadow = true;
  postPositions.forEach(([x, y, z], i) => {
    dummy.position.set(x, y + 0.56, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 1.18, z);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
  });
  posts.frustumCulled = false;
  caps.frustumCulled = false;
  group.add(posts, caps);

  // 横栏（上下两根，实例化）
  const rails = new THREE.InstancedMesh(railGeo, railMat, railSegs.length);
  const rails2 = new THREE.InstancedMesh(railGeo, railMatCoral, railSegs.length);
  rails.castShadow = true;
  const up = new THREE.Vector3(0, 1, 0);
  railSegs.forEach(([x1, z1, x2, z2], i) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const y = (heightAt(x1, z1) + heightAt(x2, z2)) / 2;
    const angle = Math.atan2(dx, dz);
    // BoxGeometry 长轴为 x：先将 x 轴转到沿线段
    const dir = new THREE.Vector3(dx / len, 0, dz / len);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    dummy.position.set((x1 + x2) / 2, y + 0.86, (z1 + z2) / 2);
    dummy.quaternion.copy(q);
    dummy.scale.set(len, 1, 1);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
    dummy.position.set((x1 + x2) / 2, y + 0.42, (z1 + z2) / 2);
    dummy.updateMatrix();
    rails2.setMatrixAt(i, dummy.matrix);
  });
  rails.frustumCulled = false;
  rails2.frustumCulled = false;
  group.add(rails, rails2);

  // ---- 闸机（每道开口一套：两根立柱 + 可旋转拦杆 + 顶部标牌）----
  const gates = [];
  const gatePostMat = std('#1c8f86', { roughness: 0.55 });
  const gateTrimMat = std('#ffd166', { roughness: 0.4, metalness: 0.25 });
  const armMat = std('#fff6e6', { roughness: 0.5 });
  const armCoralMat = std('#ff6b5e', { roughness: 0.5 });

  for (const gap of gaps) {
    const center = (gap.lx0 + gap.lx1) / 2;
    const half = (gap.lx1 - gap.lx0) / 2;
    const [cx, cz] = entranceToWorld(center, ADMISSION.line);
    const baseY = heightAt(cx, cz);
    const gateGroup = new THREE.Group();
    gateGroup.name = 'gate';
    gateGroup.position.set(cx, baseY, cz);
    gateGroup.rotation.y = LAYOUT.entrance.rot;

    // 两根门柱（局部 x 沿横梁方向）
    if (hasModel('MarinaPost')) {
      for (const side of [-1, 1]) {
        const post = model('MarinaPost');
        post.position.x = side * half;
        post.scale.set(.53, .42, .53);
        gateGroup.add(post);
      }
      batchModels(gateGroup);
    } else {
      const pillarGeo = new THREE.CylinderGeometry(0.14, 0.17, 1.55, 12);
      const capBallGeo = new THREE.SphereGeometry(0.2, 12, 10);
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(pillarGeo, gatePostMat);
        p.position.set(s * half, 0.775, 0);
        p.castShadow = true;
        gateGroup.add(p);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.16, 12), gateTrimMat);
        band.position.set(s * half, 1.24, 0);
        gateGroup.add(band);
        const ball = new THREE.Mesh(capBallGeo, gateTrimMat);
        ball.position.set(s * half, 1.66, 0);
        ball.castShadow = true;
        gateGroup.add(ball);
      }
    }
    // 小标牌（朝向入口外侧 +z）
    const labelTex = makeGateLabel('检票口');
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(1.7, half * 2 + 0.4), 0.354),
      new THREE.MeshStandardMaterial({ map: labelTex, transparent: true, side: THREE.DoubleSide, roughness: 0.5 })
    );
    label.position.set(0, 2.02, 0.048);
    gateGroup.add(label);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.7, half * 2 + 0.4), 0.36, 0.07), gatePostMat);
    bar.position.set(0, 2.02, 0);
    bar.castShadow = true;
    gateGroup.add(bar);

    // 摆动拦杆：绕左侧门柱（s=-1）的竖直轴旋转
    const pivot = new THREE.Group();
    pivot.position.set(-half, 0.82, 0);
    const armLen = half * 2 - 0.3;
    const arm = new THREE.Group();
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.11, 0.09), armMat);
    bar1.position.set(armLen / 2 + 0.14, 0, 0);
    bar1.castShadow = true;
    arm.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.08, 0.075), armCoralMat);
    bar2.position.set(armLen / 2 + 0.14, -0.15, 0);
    arm.add(bar2);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.24, 10), armCoralMat);
    arm.add(boss);
    pivot.add(arm);
    gateGroup.add(pivot);

    // 右侧门柱上的对接口
    const catchBlock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.2), gatePostMat);
    catchBlock.position.set(half, 0.82, 0);
    gateGroup.add(catchBlock);

    group.add(gateGroup);
    gates.push({ pivot, open: 0, target: 0, colliders: [-1, 1].map((s) => ({
      t: 'c', x: cx + Math.cos(LAYOUT.entrance.rot) * half * s, z: cz - Math.sin(LAYOUT.entrance.rot) * half * s, r: 0.24,
    })) });
  }

  function setOpen(open, instant = false) {
    for (const g of gates) {
      g.target = open ? 1 : 0;
      if (instant) { g.open = g.target; g.pivot.rotation.y = -g.open * (Math.PI / 2 - 0.12); }
    }
  }

  function update(dt) {
    for (const g of gates) {
      if (Math.abs(g.open - g.target) < 0.001) continue;
      const k = Math.min(1, dt * 9.0);
      g.open += (g.target - g.open) * k;
      if (Math.abs(g.open - g.target) < 0.002) g.open = g.target;
      // 从外侧看，拦杆抬起向内摆动
      g.pivot.rotation.y = -g.open * (Math.PI / 2 - 0.12);
    }
  }

  const colliders = gates.flatMap((g) => g.colliders);
  return { group, setOpen, update, gates, colliders };
}

/* ------------------------------------------------------------------ */
/*  入口建筑群：售票亭 + 验票围栏 + 闸机                                 */
/* ------------------------------------------------------------------ */

export function createEntranceComplex({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'entranceComplex';
  if (zone && zone !== 'arrival') {
    return { group, booth: null, fence: { gates: [], setOpen() {}, update() {} }, setOpen() {}, open() {}, update() {}, gateCount: 0 };
  }
  const [bx, bz] = entranceToWorld(ADMISSION.booth.lx, ADMISSION.booth.lz);
  const booth = buildTicketBooth(bx, bz);
  group.add(booth.group);

  const fence = buildFenceAndGates();
  group.add(fence.group);
  group.userData.colliders = [...fence.colliders, ...(booth.group.userData.collider ? [booth.group.userData.collider] : [])];

  let t0 = 0;
  function update(t, dt = 0) {
    t0 = t;
    fence.update(dt);
    // 窗口暖光轻微呼吸
    if (booth.light) booth.light.intensity = 4.2 + 0.9 * Math.sin(t * 2.1);
    if (booth.signMat) booth.signMat.emissiveIntensity = 0.28 + 0.12 * Math.sin(t * 2.4);
  }

  return {
    group,
    booth,
    fence,
    colliders: group.userData.colliders,
    setOpen: fence.setOpen,
    open: (instant = false) => fence.setOpen(true, instant),
    update,
    gateCount: fence.gates.length,
  };
}
