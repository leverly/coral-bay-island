import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { mergeStatic } from '../../../shared/core/mergeStatic.js';
import { createRng } from '../../../shared/core/rng.js';
import { coastEdge } from '../terrain.js';

/* ================================================================== */
/*  摩托艇环岛大奖赛：赛道绕岛一周，3 圈，6 辆摩托艇（玩家 + 5 名队友）    */
/* ================================================================== */

export const RACE = {
  laps: 3,
  racerCount: 6,
  /** 手动驾驶基准速度（圈/秒 ≈ 36 m/s，仅用于 AI 换算与表速基准） */
  playerSpeedU: 0.09,
};

const RACER_DEFS = [
  { id: 1, name: '你',       short: '你', color: '#ffd23f', accent: '#ff8f1f', isPlayer: true,  base: 1.0,  phase: 0.0 },
  { id: 2, name: '阿浪',     short: '浪', color: '#ff5d5d', accent: '#fff6e6', isPlayer: false, base: 0.90, phase: 1.3 },
  { id: 3, name: '小海豚',   short: '豚', color: '#3da5ff', accent: '#d6f3ff', isPlayer: false, base: 0.93, phase: 2.4 },
  { id: 4, name: '椰子船长', short: '椰', color: '#8c6bff', accent: '#ffe9b0', isPlayer: false, base: 0.86, phase: 3.1 },
  { id: 5, name: '珊瑚',     short: '珊', color: '#ff6fa8', accent: '#fff3c4', isPlayer: false, base: 0.88, phase: 4.4 },
  { id: 6, name: '老船长',   short: '船', color: '#2ec4b6', accent: '#fff6e6', isPlayer: false, base: 0.82, phase: 5.2 },
];

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, ...opts });

/* ------------------------------------------------------------------ */
/*  与海面着色器一致的波高（让艇与浮标真正随浪起伏）                     */
/* ------------------------------------------------------------------ */

export function waveHeightAt(x, z, t) {
  const h =
    Math.sin(x * 0.16 + t * 0.9) * 0.42 +
    Math.sin(z * 0.21 - t * 0.75 + 1.3) * 0.34 +
    Math.sin(x * 0.31 + z * 0.26 + t * 1.25) * 0.22 +
    Math.sin(x * 0.55 - z * 0.48 + t * 1.9) * 0.10;
  const d = Math.hypot(x, z);
  let o = Math.min(1, Math.max(0, (d - 42) / 64));
  o = o * o * (3 - 2 * o);
  return h * (0.5 + 0.62 * o);
}

/* ------------------------------------------------------------------ */
/*  赛道：沿岛屿海岸线外海一周，在栈桥方向向外让出通道                   */
/* ------------------------------------------------------------------ */

function buildCourseControlPoints() {
  const N = 36;
  const pts = [];
  // 起点/终点线设在岛屿正南侧海滩外海（正对广场与入口，且让开栈桥）
  const START_SHIFT = 15;
  for (let i = 0; i < N; i++) {
    const th = ((i + START_SHIFT) / N) * TAU - 1.25;
    const dAng = Math.atan2(Math.sin(th - 0.97), Math.cos(th - 0.97));
    const pierBump = 13.0 * Math.exp(-Math.pow(dAng / 0.30, 2));
    let r = 30;
    for (let k = 0; k < 5; k++) {
      const x = Math.cos(th) * r, z = Math.sin(th) * r;
      r = coastEdge(x, z) + 7.0 + 2.2 * Math.sin(3 * th + 1.0) + 1.0 * Math.sin(5 * th - 0.4) + pierBump;
    }
    pts.push(new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r));
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/*  摩托艇模型（局部 +Z 为船头）                                         */
/* ------------------------------------------------------------------ */

function buildJetSki(color, accent, number, isPlayer) {
  const g = new THREE.Group();
  const hullMat = std(color, { roughness: 0.3 });
  const accentMat = std(accent, { roughness: 0.4 });
  const darkMat = std('#222b38', { roughness: 0.55, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#8fe0ff', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.9 });
  const skinMat = std('#f7cfae', { roughness: 0.7 });

  // 浮筒式船体（前尖后宽）
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.85, 6, 12), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.15, 1, 0.72);
  hull.position.y = 0.2;
  hull.castShadow = true;
  g.add(hull);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.9, 10), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.22, 1.42);
  nose.castShadow = true;
  g.add(nose);

  // 侧条
  const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 1.7, 4, 10), accentMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.scale.set(1.19, 1, 0.34);
  stripe.position.y = 0.3;
  g.add(stripe);

  // 甲板 & 座垫
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 1.35), accentMat);
  deck.position.set(0, 0.55, -0.05);
  deck.castShadow = true;
  g.add(deck);
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.75, 4, 8), darkMat);
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1, 1, 0.62);
  seat.position.set(0, 0.68, -0.42);
  g.add(seat);

  // 车把、风挡
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.42, 8), darkMat);
  column.position.set(0, 0.82, 0.62);
  column.rotation.x = 0.35;
  g.add(column);
  const steering = new THREE.Group();
  steering.position.set(0, 1.02, 0.72);
  g.add(steering);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.86, 8), darkMat);
  bar.rotation.z = Math.PI / 2;
  steering.add(bar);
  for (const sx of [-0.44, 0.44]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), accentMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.x = sx;
    steering.add(grip);
    if (isPlayer) {
      for (const dx of [-0.06, -0.03, 0, 0.03, 0.06]) {
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.016, 12), darkMat);
        rib.rotation.z = Math.PI / 2;
        rib.position.x = sx + dx;
        steering.add(rib);
      }
    }
  }
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.29, 0.035), glassMat);
  screen.position.set(0, 1.105, 1.02);
  screen.rotation.x = -0.38;
  glassMat.opacity = 0.38;
  glassMat.depthWrite = false;
  g.add(screen);
  if (isPlayer) {
    mergeStatic(steering, { singleMaterial: true });
    const dash = new THREE.Group();
    dash.position.set(0, 1.075, 0.68);
    dash.rotation.set(-0.50, Math.PI, 0, 'YXZ');
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.215, 0.10), darkMat);
    dash.add(panel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.087, 0.009, 6, 28), hullMat);
    rim.position.z = 0.055;
    dash.add(rim);
    const aqua = std('#a4fff2', { emissive: '#2dbfb8', emissiveIntensity: 0.6 });
    for (let i = 0; i <= 12; i++) {
      const a = 2.25 - i * 4.5 / 12;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.005, i % 3 ? 0.009 : 0.018, 0.004), i > 9 ? accentMat : aqua);
      tick.rotation.z = a;
      tick.position.set(-Math.sin(a) * 0.066, Math.cos(a) * 0.066, 0.053);
      dash.add(tick);
    }
    for (const x of [-0.17, 0.17]) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), x < 0 ? aqua : accentMat);
      lamp.position.set(x, 0, 0.052);
      dash.add(lamp);
    }
    mergeStatic(dash, { singleMaterial: true });
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.058, 0.005).translate(0, 0.023, 0), std('#ff5732'));
    needle.position.z = 0.061;
    dash.add(needle);
    g.add(dash);
    g.userData.steering = steering;
    needle.rotation.z = 2.25;
    g.userData.needle = needle;
  }

  const rider = new THREE.Group();
  g.userData.rider = rider;
  g.add(rider);
  // 骑士：身体前倾、双手握把、戴头盔
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.42, 6, 10), std(accent, { roughness: 0.7 }));
  torso.position.set(0, 1.16, -0.02);
  torso.rotation.x = -0.38;
  torso.castShadow = true;
  rider.add(torso);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.46, 4, 6), accentMat);
    arm.position.set(sx * 0.28, 1.2, 0.4);
    arm.rotation.set(1.05, 0, sx * -0.25);
    rider.add(arm);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), skinMat);
  head.position.set(0, 1.56, 0.14);
  head.castShadow = true;
  rider.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.235, 12, 10, 0, TAU, 0, Math.PI * 0.62), hullMat);
  helmet.position.set(0, 1.6, 0.12);
  helmet.rotation.x = -0.18;
  rider.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), darkMat);
  visor.scale.set(0.95, 0.36, 0.42);
  visor.position.set(0, 1.57, 0.3);
  rider.add(visor);

  // 玩家头盔小旗
  if (isPlayer) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 5), darkMat);
    pole.position.set(0, 1.95, -0.12);
    rider.add(pole);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 3), std('#ff6b5e', { roughness: 0.5, side: THREE.DoubleSide }));
    flag.rotation.z = -Math.PI / 2;
    flag.position.set(0.19, 2.1, -0.12);
    rider.add(flag);
  }

  // 船头号码牌
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(64, 64, 56, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 74px "SF Pro Display", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 64, 68);
  const plate = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 16),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(canvas), roughness: 0.5, side: THREE.DoubleSide })
  );
  plate.position.set(0, 0.5, 1.15);
  plate.rotation.x = -Math.PI / 2 + 0.3;
  g.add(plate);

  // 尾部喷口
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.38, 8), darkMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0.26, -1.38);
  g.add(nozzle);

  return g;
}

/** 尾迹丝带（世界空间条带网格） */
function buildWake() {
  const SEG = 24;
  const positions = new Float32Array(SEG * 2 * 3);
  const colors = new Float32Array(SEG * 2 * 3);
  const indices = [];
  for (let i = 0; i < SEG - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.55,
    vertexColors: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, geo, SEG };
}

/* ------------------------------------------------------------------ */
/*  赛道装饰：浮标、起点拱门、格子起跑线                                 */
/* ------------------------------------------------------------------ */

function buildCourseDecor(curve, LEN) {
  const group = new THREE.Group();
  group.name = 'raceDecor';
  const rng = createRng(909);
  const up = new THREE.Vector3(0, 1, 0);

  const pointAt = (u, offset, out) => {
    const p = curve.getPointAt(((u % 1) + 1) % 1);
    const t = curve.getTangentAt(((u % 1) + 1) % 1).normalize();
    const right = new THREE.Vector3().crossVectors(t, up).normalize();
    return out.copy(p).addScaledVector(right, offset);
  };

  /* ---- 浮标：内外成对，彩色 + 小旗 ---- */
  const buoyBallGeo = new THREE.SphereGeometry(0.36, 12, 10);
  const buoyRingGeo = new THREE.TorusGeometry(0.38, 0.11, 6, 14);
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5);
  const flagGeo = new THREE.ConeGeometry(0.16, 0.42, 3);
  const poleMat = std('#f6f6f6', { roughness: 0.5 });
  const colors = ['#ff6b5e', '#ffd166', '#2ec4b6', '#63c7ff', '#ff7aa2'];
  const buoyMats = colors.map((c) => std(c, { roughness: 0.5, emissive: c, emissiveIntensity: 0.15 }));
  const buoys = [];
  const tmp = new THREE.Vector3();
  const nBuoys = 44;
  for (let i = 0; i < nBuoys; i++) {
    const u = (i + 0.5) / nBuoys;
    const mi = i % colors.length;
    for (const side of [-1, 1]) {
      const pos = pointAt(u, side * 3.3, tmp);
      const g = new THREE.Group();
      const ball = new THREE.Mesh(buoyBallGeo, buoyMats[mi]);
      ball.castShadow = true;
      g.add(ball);
      const ring = new THREE.Mesh(buoyRingGeo, buoyMats[mi]);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.05;
      g.add(ring);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 0.42;
      g.add(pole);
      const flag = new THREE.Mesh(flagGeo, std(colors[mi], { roughness: 0.5, side: THREE.DoubleSide }));
      flag.rotation.z = -Math.PI / 2;
      flag.position.set(0.18, 0.78, 0);
      g.add(flag);
      g.position.copy(pos);
      g.userData = { baseX: pos.x, baseZ: pos.z, phase: rng() * TAU, flag };
      group.add(g);
      buoys.push(g);
    }
  }

  /* ---- 起点/终点：双塔拱门 + 横幅 + 浮台 ---- */
  const start = curve.getPointAt(0);
  const startT = curve.getTangentAt(0).normalize();
  const startRight = new THREE.Vector3().crossVectors(startT, up).normalize();
  const gate = new THREE.Group();
  gate.position.copy(start);
  gate.rotation.y = Math.atan2(startT.x, startT.z); // 局部 +z 沿前进方向

  const towerMat = std('#fff6e6', { roughness: 0.55 });
  const stripeMat = std('#ff6b5e', { roughness: 0.5 });
  const tealMat = std('#2ec4b6', { roughness: 0.5 });
  for (const sx of [-1, 1]) {
    // 浮筒底座
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.8, 1.5, 14), std('#ffd166', { roughness: 0.5 }));
    base.position.set(sx * 4.0, 0.05, 0);
    base.castShadow = true;
    gate.add(base);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 4.2, 12), towerMat);
    tower.position.set(sx * 4.0, 3.0, 0);
    tower.castShadow = true;
    gate.add(tower);
    for (let k = 0; k < 3; k++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.32, 12), k % 2 === 0 ? stripeMat : tealMat);
      band.position.set(sx * 4.0, 2.0 + k * 0.95, 0);
      gate.add(band);
    }
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.25, metalness: 0.4, emissive: '#ffb300', emissiveIntensity: 0.3 })
    );
    ball.position.set(sx * 4.0, 5.55, 0);
    ball.castShadow = true;
    gate.add(ball);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.22, 10, 40, Math.PI), tealMat);
  arch.position.y = 5.25;
  arch.castShadow = true;
  gate.add(arch);
  const arch2 = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.1, 8, 40, Math.PI), stripeMat);
  arch2.position.y = 5.62;
  gate.add(arch2);

  const bannerTex = makeBannerTexture('摩托艇环岛大奖赛', 'CORAL BAY JET SKI GRAND PRIX · 3 LAPS · 6 RIDERS');
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 1.5),
    new THREE.MeshStandardMaterial({ map: bannerTex, transparent: true, roughness: 0.5, side: THREE.DoubleSide })
  );
  banner.position.set(0, 4.9, -0.05);
  banner.rotation.y = Math.PI;
  gate.add(banner);

  // 彩旗串
  const flagCols = ['#ff6b5e', '#ffd166', '#2ec4b6', '#ff7aa2', '#63c7ff', '#9b6bff'];
  const fg = new THREE.ConeGeometry(0.22, 0.5, 3);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const a = Math.PI * (0.06 + 0.88 * t);
    const f = new THREE.Mesh(fg, std(flagCols[i % flagCols.length], { roughness: 0.55, side: THREE.DoubleSide }));
    f.position.set(Math.cos(a) * 3.9, 5.25 + Math.sin(a) * 3.9 - 0.32, 0.12);
    f.rotation.x = Math.PI;
    gate.add(f);
  }

  // 起点旁浮台（木台 + 浮筒 + 观众）
  const pontoon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 4.6), std('#c9a16c', { roughness: 0.85 }));
  pontoon.position.set(-5.8, 0.25, 0.4);
  pontoon.castShadow = true;
  pontoon.receiveShadow = true;
  gate.add(pontoon);
  for (let i = 0; i < 4; i++) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.62, 12), std(i % 2 ? '#ff6b5e' : '#fff6e6', { roughness: 0.6 }));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-5.8, 0.0, -1.5 + i * 1.3);
    gate.add(drum);
  }
  for (let i = 0; i < 3; i++) {
    const person = buildTinySpectator(['#3d8bff', '#ff8a5b', '#6fe6a3'][i]);
    person.position.set(-5.5 + (i - 1) * 0.25, 0.43, -0.9 + i * 1.05);
    person.rotation.y = Math.PI / 2;
    gate.add(person);
  }
  group.add(gate);

  /* ---- 赛道中线水纹点 ---- */
  const markerGeo = new THREE.CircleGeometry(0.5, 16);
  markerGeo.rotateX(-Math.PI / 2);
  const markerMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false });
  const MARKERS = 72;
  const markers = new THREE.InstancedMesh(markerGeo, markerMat, MARKERS);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < MARKERS; i++) {
    const p = curve.getPointAt((i + 0.5) / MARKERS);
    dummy.position.set(p.x, 0.1, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    markers.setMatrixAt(i, dummy.matrix);
  }
  markers.frustumCulled = false;
  markers.renderOrder = 3;
  group.add(markers);

  /* ---- 赛道外侧零星礁石 ---- */
  const rockMat = std('#8f959e', { roughness: 0.95, flatShading: true });
  for (let i = 0; i < 7; i++) {
    const p = pointAt((i + 0.3) / 7, 6.4, new THREE.Vector3());
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
    const s = 0.7 + rng() * 0.6;
    rock.position.set(p.x, 0.0, p.z);
    rock.scale.set(s * 1.3, s * 0.62, s * 1.1);
    rock.rotation.set(rng() * TAU, rng() * TAU, rng() * TAU);
    rock.castShadow = true;
    group.add(rock);
  }

  /* ---- 格子起跑线（贴水面） ---- */
  const lineGeo = new THREE.PlaneGeometry(6.6, 0.95);
  lineGeo.rotateX(-Math.PI / 2);
  const startLine = new THREE.Mesh(
    lineGeo,
    new THREE.MeshBasicMaterial({ map: makeCheckerTexture(), transparent: true, opacity: 0.88, depthWrite: false })
  );
  startLine.position.set(start.x, 0.12, start.z);
  startLine.rotation.y = Math.atan2(-startRight.z, startRight.x);
  startLine.renderOrder = 3;
  group.add(startLine);

  return { group, buoys, start, startRight, startLine };
}

function makeCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  const s = 16;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#1f2937' : '#ffffff';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(title, sub) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 200;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 200);
  const r = 44;
  ctx.beginPath();
  ctx.moveTo(24 + r, 18);
  ctx.arcTo(1000, 18, 1000, 182, r);
  ctx.arcTo(1000, 182, 24, 182, r);
  ctx.arcTo(24, 182, 24, 18, r);
  ctx.arcTo(24, 18, 1000, 18, r);
  ctx.closePath();
  ctx.fillStyle = '#fff6e6';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#2ec4b6';
  ctx.stroke();
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#1f2937' : '#ffffff';
      ctx.fillRect(60 + i * 14, 34 + j * 14, 14, 14);
      ctx.fillRect(960 - (i + 1) * 14, 34 + j * 14, 14, 14);
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = 'bold 82px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 512, 84);
  ctx.fillStyle = '#2b4a5a';
  ctx.font = 'bold 26px "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(sub, 512, 152);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildTinySpectator(color) {
  const g = new THREE.Group();
  for (const sx of [-0.08, 0.08]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.34, 6), std('#3b4a6b', { roughness: 0.8 }));
    leg.position.set(sx, 0.17, 0);
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.46, 9), std(color, { roughness: 0.75 }));
  torso.position.y = 0.56;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), std('#f7cfae', { roughness: 0.7 }));
  head.position.y = 0.96;
  head.castShadow = true;
  g.add(head);
  return g;
}

/* ------------------------------------------------------------------ */
/*  主函数                                                              */
/* ------------------------------------------------------------------ */

export function createJetSkiRace() {
  const group = new THREE.Group();
  group.name = 'jetSkiRace';

  const controls = buildCourseControlPoints();
  const curve = new THREE.CatmullRomCurve3(controls, true, 'catmullrom', 0.35);
  const LEN = curve.getLength();

  const decor = buildCourseDecor(curve, LEN);
  group.add(decor.group);

  /* ---- 6 辆摩托艇 ---- */
  const racers = RACER_DEFS.map((cfg) => {
    const model = buildJetSki(cfg.color, cfg.accent, cfg.id, cfg.isPlayer);
    group.add(model);
    const wake = buildWake();
    group.add(wake.mesh);
    return {
      cfg,
      model,
      wake,
      u: 0,
      gridU: 0,
      prog: 0,       // 累计进度（圈）
      lane: 0,
      gridLane: 0,
      trail: [],
      speedNow: 0,
      boost: 1,
      steer: 0,
      done: false,
      finishTime: null,
      finishPlace: 0,
      rank: 1,
      lapShown: 1,
    };
  });

  /* ---- 水花粒子（全艇共用一个 InstancedMesh） ---- */
  const SPRAY_PER = 18;
  const SPRAY_TOTAL = SPRAY_PER * racers.length;
  const sprayIM = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: 0.85, depthWrite: false }),
    SPRAY_TOTAL
  );
  sprayIM.frustumCulled = false;
  sprayIM.renderOrder = 5;
  group.add(sprayIM);
  const spray = Array.from({ length: SPRAY_TOTAL }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2 }));
  const rng = createRng(311);
  let sprayCursor = 0;

  /* ---- 发车格：起跑线（u=0）后方错开排列 ---- */
  const GRID_U = [0.004, 0.972, 0.972, 0.940, 0.940, 0.908];
  const GRID_LANE = [0.9, -1.3, 1.3, -0.4, 0.5, 2.0];
  racers.forEach((r, i) => {
    r.gridU = GRID_U[i];
    r.gridLane = GRID_LANE[i];
  });

  /* ---- 比赛状态 ---- */
  const state = {
    phase: 'idle', // idle（未登艇，停在发车格）| racing | finished
    raceTime: 0,
    laps: RACE.laps,
    lapLength: LEN,
    winner: null,
    finishOrder: [],
    playerDone: false,
    playerPlace: 1,
    playerLap: 1,
    playerKmh: 0,
    playerSpeed: 0,
    playerTime: null,
    playerDoneAt: null,
    lastLapTime: 0,
    bestLap: null,
    standings: [],
  };

  /* ---- 采样工具 ---- */
  const _p = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _dummy = new THREE.Object3D();
  const _stern = new THREE.Vector3();

  function sampleAt(u, lane, outPos, outTan) {
    u = ((u % 1) + 1) % 1;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    _right.crossVectors(t, _up).normalize();
    outPos.copy(p).addScaledVector(_right, lane);
    if (outTan) outTan.copy(t);
  }

  /** 平滑插值函数 */
  function smooth01(x) {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
  }

  function reset() {
    state.phase = 'idle';
    state.raceTime = 0;
    state.winner = null;
    state.winnerTime = 0;
    state.finishOrder = [];
    state.playerDone = false;
    state.playerPlace = 1;
    state.playerLap = 1;
    state.playerKmh = 0;
    state.playerSpeed = 0;
    state.playerTime = null;
    state.playerDoneAt = null;
    state.lastLapTime = 0;
    state.bestLap = null;
    racers.forEach((r) => {
      r.u = r.gridU;
      r.prog = 0;
      r.lane = r.gridLane;
      r.trail.length = 0;
      r.speedNow = 0;
      r.boost = 1;
      r.steer = 0;
      r.done = false;
      r.finishTime = null;
      r.finishPlace = 0;
      r.rank = 1;
      r.lapShown = 1;
    });
    for (const s of spray) s.life = 0;
  }

  /* ---- 每帧更新 ---- */
  function update(t, dt) {
    // --- 阶段流转：只有玩家登艇后才进入 racing；步行/其它骑乘时停在发车格 ---
    if (state.phase === 'racing') state.raceTime += dt;
    const racing = state.phase === 'racing';
    const player = racers[0];

    // --- 推进 ---
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const cfg = r.cfg;
      let adv = 0; // 本帧前进的圈数

      // 玩家位置/进度/速度由第一人称手动驾驶控制器 syncPlayerRide 写入，这里只跳过物理
      if (r.riding) continue;

      if (racing && !r.done) {
        if (cfg.isPlayer) {
          // 未在驾驶的玩家艇不自动巡航；登艇后才有位置同步
          r.speedNow = 0;
          continue;
        }
        // AI：基准速度围绕玩家巡航，并通过「追赶系数」保持集团缠斗
        const gap = player.prog - r.prog; // 正：玩家领先
        let f = cfg.base + 0.035 * Math.sin(t * 0.7 + cfg.phase) + 0.02 * Math.sin(t * 1.9 + cfg.phase * 2.1);
        f += THREE.MathUtils.clamp(gap * 0.55, -0.075, 0.13);
        f = THREE.MathUtils.clamp(f, 0.74, 1.12);
        adv = RACE.playerSpeedU * f * dt;

        // 横向：在自身车道附近漂移，并避让前方的艇
        let laneTarget = r.gridLane + Math.sin(t * 0.55 + cfg.phase) * 0.35;
        for (let j = 0; j < racers.length; j++) {
          if (j === i) continue;
          const o = racers[j];
          let du = o.u - r.u;
          if (du < -0.5) du += 1;
          if (du > 0 && du < 0.04 && Math.abs(o.lane - laneTarget) < 1.15) {
            laneTarget = o.lane + (o.lane >= laneTarget ? -1.3 : 1.3);
          }
        }
        laneTarget = THREE.MathUtils.clamp(laneTarget, -2.5, 2.25);
        r.lane += (laneTarget - r.lane) * Math.min(1, dt * 2.4);

        r.prog += adv;
        r.u = (r.u + adv) % 1;
        if (r.u < 0) r.u += 1;
        r.speedNow = adv / Math.max(dt, 1e-4) * LEN;

        // 完赛判定
        if (r.prog >= RACE.laps) {
          r.done = true;
          r.finishTime = state.raceTime;
          r.finishPlace = state.finishOrder.length + 1;
          state.finishOrder.push(r);
          if (!state.winner) {
            state.winner = r;
            state.winnerTime = state.raceTime;
          }
        }
      } else {
        // 等待登艇 / 倒计时 / 已完赛：停在原地（或已完赛缓慢滑行后停住）
        r.speedNow = 0;
      }
    }

    // 玩家圈数显示
    if (!player.done) {
      state.playerLap = Math.min(RACE.laps, Math.floor(Math.max(0, player.prog)) + 1);
    }

    // 全部完赛（或玩家冲线后 1.4 秒）→ finished
    if (state.phase === 'racing') {
      const allDone = racers.every((r) => r.done);
      const playerJustDone = state.playerDone && state.raceTime > (state.playerDoneAt ?? 0) + 1.4;
      if (allDone || playerJustDone) state.phase = 'finished';
    }

    // --- 名次 ---
    const ranking = [...racers].sort((a, b) => {
      if (a.done && b.done) return a.finishPlace - b.finishPlace;
      if (a.done) return -1;
      if (b.done) return 1;
      return b.prog - a.prog;
    });
    ranking.forEach((r, idx) => {
      r.rank = r.done ? r.finishPlace : idx + 1;
    });
    if (!state.playerDone) state.playerPlace = player.rank;
    state.playerSpeed = player.speedNow;
    state.playerKmh = player.speedNow * 3.0;
    state.standings = ranking.map((r) => ({
      id: r.cfg.id,
      name: r.cfg.name,
      color: r.cfg.color,
      isPlayer: r.cfg.isPlayer,
      rank: r.rank,
      lap: r.done ? RACE.laps : Math.min(RACE.laps, Math.floor(Math.max(0, r.prog)) + 1),
      done: r.done,
      gap: r.done ? null : r.prog - player.prog,
    }));

    // --- 摆放模型、尾迹、水花 ---
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      sampleAt(r.u, r.lane, _p, _t);
      const wave = waveHeightAt(_p.x, _p.z, t);
      const speedNorm = Math.min(1, r.speedNow / (RACE.playerSpeedU * LEN));
      const bob = Math.sin(t * 2.6 + i * 1.7) * 0.05;

      if (r.riding) {
        // 手动驾驶时艇身已由座位控制器定位，倒艇和转向时尾迹也按艇首朝向生成。
        _p.copy(r.model.position);
        _t.set(0, 0, 1).applyQuaternion(r.model.quaternion);
        _stern.copy(_p).addScaledVector(_t, -1.55);
        r.trail.unshift({ x: _stern.x, z: _stern.z, life: 1 });
        if (r.trail.length > r.wake.SEG) r.trail.length = r.wake.SEG;
        for (let k = 0; k < r.trail.length; k++) r.trail[k].life -= dt * 0.5;
        while (r.trail.length && r.trail[r.trail.length - 1].life <= 0) r.trail.pop();
        const pa = r.wake.geo.attributes.position, ca = r.wake.geo.attributes.color;
        for (let k = 0; k < r.wake.SEG; k++) {
          const idx = Math.min(k, Math.max(0, r.trail.length - 1));
          const pt = r.trail[idx] || _stern;
          const live = k < r.trail.length ? Math.max(0, pt.life) : 0;
          const wdt = (0.26 + (1 - live) * 1.15) * 1.0 * (live > 0 ? 1 : 0);
          const nx = _t.z, nz = -_t.x;
          const wy = 0.16 + waveHeightAt(pt.x, pt.z, t) * 0.6;
          pa.setXYZ(k * 2, pt.x + nx * wdt, wy, pt.z + nz * wdt);
          pa.setXYZ(k * 2 + 1, pt.x - nx * wdt, wy, pt.z - nz * wdt);
          const c = live * 0.9;
          ca.setXYZ(k * 2, c, c, c + 0.03);
          ca.setXYZ(k * 2 + 1, c, c, c + 0.03);
        }
        pa.needsUpdate = true; ca.needsUpdate = true;
        continue;
      }

      r.model.position.set(_p.x, wave + 0.08 + bob + speedNorm * 0.04, _p.z);
      r.model.rotation.set(
        // 俯仰：随浪起伏 + 加速抬艏
        Math.cos(t * 2.1 + i) * 0.03 - speedNorm * 0.05,
        Math.atan2(_t.x, _t.z),
        // 横摇 + 转向侧倾
        Math.sin(t * 2.3 + i * 2.2) * 0.06 + (r.steer || 0) * -0.2
      );
      const sc = 1 + Math.sin(t * 24 + i * 3) * 0.004 * speedNorm;
      r.model.scale.setScalar(sc);

      // --- 尾迹 ---
      _stern.copy(_p).addScaledVector(_t, -1.55);
      r.trail.unshift({ x: _stern.x, z: _stern.z, life: 1 });
      if (r.trail.length > r.wake.SEG) r.trail.length = r.wake.SEG;
      for (let k = 0; k < r.trail.length; k++) r.trail[k].life -= dt * 0.5;
      while (r.trail.length && r.trail[r.trail.length - 1].life <= 0) r.trail.pop();

      const posAttr = r.wake.geo.attributes.position;
      const colAttr = r.wake.geo.attributes.color;
      const SEGN = r.wake.SEG;
      const count = r.trail.length;
      for (let k = 0; k < SEGN; k++) {
        const idx = Math.min(k, Math.max(0, count - 1));
        const pt = r.trail[idx] || _stern;
        const prev = r.trail[Math.max(0, idx - 1)] || pt;
        const next = r.trail[Math.min(count - 1, idx + 1)] || pt;
        let tx = next.x - prev.x, tz = next.z - prev.z;
        const l = Math.hypot(tx, tz) || 1;
        const nx = -tz / l, nz = tx / l;
        const live = k < count ? Math.max(0, pt.life) : 0;
        const age = 1 - live; // 0 新 → 1 旧
        const width = (0.26 + age * 1.15) * (0.35 + 0.65 * speedNorm) * (live > 0 ? 1 : 0);
        const wy = 0.16 + waveHeightAt(pt.x, pt.z, t) * 0.6;
        posAttr.setXYZ(k * 2, pt.x + nx * width, wy, pt.z + nz * width);
        posAttr.setXYZ(k * 2 + 1, pt.x - nx * width, wy, pt.z - nz * width);
        const c = live * (0.72 + 0.28 * smooth01(age));
        colAttr.setXYZ(k * 2, c, c, Math.min(1, c + 0.03));
        colAttr.setXYZ(k * 2 + 1, c, c, Math.min(1, c + 0.03));
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      // --- 水花 ---
      const emit = speedNorm > 0.2 ? Math.round(2 + speedNorm * 4 + (r.cfg.isPlayer ? 2 : 0)) : 0;
      for (let e = 0; e < emit; e++) {
        const s = spray[sprayCursor];
        sprayCursor = (sprayCursor + 1) % SPRAY_TOTAL;
        s.life = 1;
        s.x = _stern.x + (rng() - 0.5) * 0.5;
        s.y = waveHeightAt(_stern.x, _stern.z, t) + 0.22 + rng() * 0.15;
        s.z = _stern.z + (rng() - 0.5) * 0.5;
        const back = 1.4 + rng() * 2.2;
        s.vx = -_t.x * back + (rng() - 0.5) * 2.4;
        s.vz = -_t.z * back + (rng() - 0.5) * 2.4;
        s.vy = 1.6 + rng() * 2.5;
        s.size = 0.5 + rng() * 0.9;
      }
    }

    // 更新水花粒子
    for (let k = 0; k < SPRAY_TOTAL; k++) {
      const s = spray[k];
      if (s.life > 0) {
        s.life -= dt * 1.8;
        s.vy -= 8 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        if (s.life < 0) s.life = 0;
      }
      const sc = Math.max(0.0001, s.life * s.size);
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(k * 1.3, k * 2.1, k * 0.7);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      sprayIM.setMatrixAt(k, _dummy.matrix);
    }
    sprayIM.instanceMatrix.needsUpdate = true;

    // --- 浮标随浪起伏 + 小旗摆动 ---
    for (const b of decor.buoys) {
      const d = b.userData;
      b.position.y = waveHeightAt(d.baseX, d.baseZ, t) * 0.85 + Math.sin(t * 1.5 + d.phase) * 0.05;
      b.rotation.z = Math.sin(t * 1.3 + d.phase) * 0.12;
      b.rotation.x = Math.cos(t * 1.1 + d.phase) * 0.1;
      d.flag.rotation.y = Math.sin(t * 2.4 + d.phase) * 0.4;
    }
    // 起跑线随浪起伏
    decor.startLine.position.y = waveHeightAt(decor.start.x, decor.start.z, t) + 0.1;
  }

  // 初始摆放
  racers.forEach((r) => { r.u = r.gridU; r.lane = r.gridLane; });
  update(0, 0.016, null);

  const api = {
    group,
    curve,
    length: LEN,
    state,
    racers,
    update,
    reset,
    RACE,
    waveHeightAt,
    startPoint: decor.start,
    startRight: decor.startRight,
    // 艇身与第一人称座位共用一个变换，不让仪表随环视漂移。
    posePlayer(x, y, z, yaw, roll, speed, steer) {
      const model = racers[0].model;
      model.position.set(x, y, z);
      model.rotation.set(0, yaw, -roll, 'YXZ');
      model.userData.steering.rotation.y = steer * 0.19;
      model.userData.needle.rotation.z = 2.25 - Math.min(1, speed * 0.75) * 4.5;
      return model;
    },
    /** 登艇时只隐藏骑士，保留真实船体和驾驶台。 */
    beginPlayerRide() {
      const r = racers[0];
      reset();
      r.riding = true;
      r.u = 0.012;
      r.lane = 0;
      r.prog = 0.012;
      r.done = false;
      r.trail.length = 0;
      r.model.userData.rider.visible = false;
      state.phase = 'idle';
      state.standings = racers.map((x) => ({ id: x.cfg.id, name: x.cfg.name, color: x.cfg.color, isPlayer: x.cfg.isPlayer, rank: 1, lap: 1, done: false, gap: 0 }));
      return r;
    },
    /** 登艇过渡结束、玩家已就位：进入 racing，此后玩家给油才前进，AI 同时起跑 */
    startRace() {
      if (state.phase !== 'idle' || !racers[0].riding) return;
      state.phase = 'racing';
      state.raceTime = 0;
    },
    /** 与第一人称手动驾驶控制器同步玩家艇位置/进度；lapsDone 由骑乘控制器维护 */
    syncPlayerRide(u, lane, speedNorm, kmh, lapsDone = 0) {
      const r = racers[0];
      r.u = ((u % 1) + 1) % 1;
      r.lane = lane;
      r.manualSpeed = speedNorm * RACE.playerSpeedU; // 圈/秒
      r.speedNow = speedNorm * RACE.playerSpeedU * LEN; // 米/秒
      // 真正的累计进度：已完成圈数 + 当前圈比例；允许倒艇回退
      r.prog = Math.max(0, lapsDone + r.u);
      state.playerLap = Math.min(RACE.laps, Math.floor(Math.min(r.prog, RACE.laps - 1e-6)) + 1);
      state.playerKmh = kmh;
      state.playerSpeed = r.speedNow;
      if (r.prog >= RACE.laps && !r.done) {
        r.done = true;
        r.finishTime = state.raceTime;
        r.finishPlace = state.finishOrder.length + 1;
        state.finishOrder.push(r);
        if (!state.winner) { state.winner = r; state.winnerTime = state.raceTime; }
        state.playerDone = true;
        state.playerTime = r.finishTime;
        state.playerPlace = r.finishPlace;
        state.playerLap = RACE.laps;
        state.playerDoneAt = state.raceTime;
      }
      return { finished: r.done, lap: state.playerLap, prog: r.prog, place: r.rank || state.playerPlace };
    },
    endPlayerRide() {
      const r = racers[0];
      r.riding = false;
      r.manualSpeed = 0;
      r.model.userData.rider.visible = true;
      r.model.userData.steering.rotation.y = 0;
      r.model.userData.needle.rotation.z = 2.25;
      reset();
      // 立即刷新一次模型摆位，避免上一帧的骑乘隐藏状态残留
      update(0, 0.016);
    },
  };
  return api;
}
