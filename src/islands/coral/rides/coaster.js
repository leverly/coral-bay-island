import { visitorModel, stand, HIP, SHOULDER } from '../../../shared/island-kit/visitorModel.js';
import { loft, inlay } from '../../../shared/island-kit/loft.js';
import { applySurface } from '../../../shared/core/realMaterials.js';
import { batchStaticParts } from '../world/props.js';
import * as THREE from 'three';
import { mergeStatic } from '../../../shared/core/mergeStatic.js';
import { LAYOUT } from '../layout.js';
import { heightAt as terrainHeight } from '../terrain.js';

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...opts });

/* ------------------------------------------------------------------ */
/*  小车：圆角车身 + 乘客（会挥手）                                      */
/* ------------------------------------------------------------------ */

function buildCar(color, lead = false) {
  const g = new THREE.Group();
  const bodyMat = std(color, { roughness: 0.36 });
  const trimMat = std('#fff6e6', { roughness: 0.5 });
  const darkMat = std('#2c3340', { roughness: 0.5, metalness: 0.3 });
  const metalMat = std('#9aa7b8', { roughness: 0.35, metalness: 0.55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#bfeaff', roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.27, depthWrite: false });
  // 外壳沿行车方向放样。控制最大长度，联结处给前后车厢留出转弯空间。
  const shell = [
    [-1.126,.604,.262,.164],[-1.052,.648,.397,.263],[-.872,.676,.444,.305],
    [-.46,.63,.47,.308],[.22,.608,.466,.275],[.663,.62,.449,.313],
    [.842,.556,.397,.26],[1.062,.506,.319,.171],[1.176,.479,.164,.087],
  ];
  const cover = (geometry, material) => {
    const mesh = new THREE.Mesh(geometry.rotateY(Math.PI/2), material);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  cover(loft(shell,.54,28),bodyMat);
  cover(loft(shell.map(([x,y,w,h])=>[x,.313,w*.92,h*.36]),.48,18),darkMat);
  for (const side of [-1,1]) {
    cover(inlay(shell,.54,[[-1.078,.09,.19],[-.75,-.22,.23],[-.24,-.561,-.18],
      [.33,-.407,.032],[.79,.091,.32],[1.126,.21,.32]],side),trimMat);
    for (let i=0;i<5;i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(.034,.16,.014),metalMat);
      blade.position.set(-.821+i*.068,.773,side*.448);
      blade.rotation.z = -.334;
      g.add(blade);
    }
    for (const x of [-.62,.083]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(.093,.418,.376), darkMat);
      cushion.position.set(x,1.019,side*.183);
      cushion.rotation.z = .14;
      g.add(cushion);
    }
  }
  if (lead) {
    cover(loft([[.613,.964,.329,.026],[.73,1.12,.337,.035],[.809,1.198,.267,.026]],.79),glassMat);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.54,8),trimMat);
    rim.rotation.x = Math.PI/2;
    rim.position.set(.809,1.211,0);
    g.add(rim);
  }

  // 车轮（转向架 2 组 × 2 轮，藏在车底露出下半）
  for (const wx of [-0.68, 0.68]) for (const wz of [-0.36, 0.36]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12), darkMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.14, wz);
    g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.135, 8), metalMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, 0.14, wz);
    g.add(hub);
  }
  // 车钩（前后连杆）
  for (const dx of [1.192, -1.192]) {
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), metalMat);
    hook.rotation.z = Math.PI / 2;
    hook.position.set(dx, 0.36, 0);
    g.add(hook);
  }

  // 靠背（软包 + 金边）
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.82), trimMat);
  seatBack.position.set(-0.68, 1.04, 0);
  seatBack.castShadow = true;
  g.add(seatBack);
  const seatRail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.84, 8), trimMat);
  seatRail.rotation.x = Math.PI / 2;
  seatRail.position.set(-0.68, 1.31, 0);
  g.add(seatRail);
  // 保险压杆（横在乘客腿前）
  const lapBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.82, 4, 8), darkMat);
  lapBar.rotation.x = Math.PI / 2;
  lapBar.position.set(0.2, 0.94, 0);
  g.add(lapBar);

  if (lead) {
    const guard = new THREE.Group();
    const gold = std('#ffc04d');
    for (const side of [-1, 1]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.64, 10), metalMat);
      hinge.position.set(0.53, 1.07, side * 0.35);
      hinge.rotation.z = 0.29;
      guard.add(hinge);
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.17, 4, 10), darkMat);
      grip.position.set(0.44, 1.37, side * 0.21);
      grip.rotation.x = Math.PI / 2;
      guard.add(grip);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 6), gold);
      cap.position.set(0.44, 1.37, side * 0.35);
      guard.add(cap);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.70, 10), trimMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.44, 1.37, 0);
    guard.add(bar);
    mergeStatic(guard, { singleMaterial: true });
    g.add(guard);
  }

  // 保留车头第一视角。后两节的乘客与站台游客共用肩部和髋部比例。
  const arms = [];
  if (!lead) for (const [x, style, color, skin, scale] of [
    [-.378,3,'#356db7','#f5c799',.83],[.302,2,'#e18249','#d99569',.77],
  ]) {
    const model = visitorModel(style,color,skin,'#39465b','#e9be73');
    const seat = new THREE.Group();
    seat.scale.setScalar(scale);
    seat.position.set(x,.874-HIP*scale,0);
    seat.rotation.y = Math.PI/2;
    seat.add(new THREE.Mesh(model.body, passengerPaint));
    // 座舱围边、肩部软垫和胸前锁扣与乘客共用坐标，随轨道一起倾斜。
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.284,.042,7,24),darkMat);
    rim.rotation.x = Math.PI/2;
    rim.position.set(0,.799,.04);
    rim.scale.set(1.19,.98,1);
    seat.add(rim);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(.139,.111,.053),metalMat);
    buckle.position.set(0,.996,.158);
    seat.add(buckle);
    for (const s of [-1,1]) {
      const path = new THREE.CatmullRomCurve3([
        [s*.141,1.218,-.24],[s*.145,1.31,-.04],[s*.142,1.282,.098],
        [s*.114,1.149,.147],[s*.042,.996,.149],[s*.199,.812,.113],
      ].map(p => new THREE.Vector3(...p)));
      const strap = new THREE.Mesh(new THREE.TubeGeometry(path,12,.027,6),darkMat);
      seat.add(strap);
    }
    for (const side of [-1,1]) {
      const arm = new THREE.Mesh(model.arm, passengerPaint);
      arm.position.set(side*.191, SHOULDER, 0);
      arm.rotation.x = -.41;
      arms.push(arm);
      seat.add(arm);
    }
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(.152,16,8,0,Math.PI*2,0,1.46),
      style===3 ? bodyMat : trimMat);
    helmet.position.y = 1.49;
    seat.add(helmet);
    seat.traverse(o => { if(o.isMesh) o.castShadow=o.receiveShadow=true; });
    g.add(seat);
  }

  // 前灯 / 尾灯
  if (lead) {
    for (const sz of [-0.24, 0.24]) {
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fff6c4', emissive: '#ffd166', emissiveIntensity: 1.6, roughness: 0.25 })
      );
      lamp.position.set(1.06, 0.62, sz);
      g.add(lamp);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12), metalMat);
      ring.position.set(1.07, 0.62, sz);
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
    }
    // 车头小旗
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.78, 6), darkMat);
    pole.position.set(0.84, 1.25, -0.36);
    pole.castShadow = true;
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.46, 3), std('#ffd166', { roughness: 0.5, side: THREE.DoubleSide }));
    flag.rotation.z = -Math.PI / 2;
    flag.scale.set(1, 0.8, 1);
    flag.position.set(1.09, 1.49, -0.36);
    g.add(flag);
  } else {
    for (const sz of [-0.26, 0.26]) {
      const tail = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 6),
        new THREE.MeshStandardMaterial({ color: '#ffd0c8', emissive: '#ff5e4a', emissiveIntensity: 1.1, roughness: 0.3 })
      );
      tail.position.set(-1.3, 0.74, sz);
      g.add(tail);
    }
  }

  // 侧面星星装饰
  for (const sx of [-0.4, 0.42]) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), std('#ffd166', { roughness: 0.35, metalness: 0.3 }));
    star.position.set(sx, 0.62, 0.415);
    star.scale.set(1, 1, 0.3);
    g.add(star);
  }

  batchStaticParts(g, arms);
  g.userData.arms = arms;
  return g;
}

/* ------------------------------------------------------------------ */
/*  站台（局部坐标：+Z 沿轨道切线，+Y 向上，原点在 u=0 的轨道中心）        */
/* ------------------------------------------------------------------ */

function buildStation(p0, yaw) {
  const g = new THREE.Group();
  g.position.copy(p0);
  g.rotation.y = yaw;

  const floorDrop = 0.98; // 站台面低于轨道中心
  const platX = -1.5;     // 站台中心位于轨道左侧
  const platW = 1.5, platL = 7.4;
  const woodMat = std('#c9a06a', { roughness: 0.86 });
  const woodDark = std('#8a5a35', { roughness: 0.85 });
  const creamMat = std('#fff6e6', { roughness: 0.6 });

  // 站台面
  const deck = new THREE.Mesh(new THREE.BoxGeometry(platW, 0.24, platL), woodMat);
  deck.position.set(platX, -floorDrop - 0.12, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);
  // 台面木板纹（窄条）
  for (let i = 0; i < 9; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(platW - 0.08, 0.02, 0.1), std('#b48a54', { roughness: 0.88 }));
    strip.position.set(platX, -floorDrop + 0.012, -platL / 2 + 0.45 + i * 0.82);
    g.add(strip);
  }
  // 站台支撑腿
  for (const dz of [-3.2, 0, 3.2]) for (const dx of [-0.6, 0.6]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.6, 8), woodDark);
    leg.position.set(platX + dx, -floorDrop - 1.3, dz);
    leg.castShadow = true;
    g.add(leg);
  }
  // 站台边缘黄色警示条
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, platL - 0.2), std('#ffd166', { roughness: 0.6 }));
  edge.position.set(platX + platW / 2 - 0.1, -floorDrop + 0.02, 0);
  g.add(edge);

  // 顶棚（条纹）
  const roofY = 3.2;
  const roofW = 4.2, roofL = 5.6; // 只覆盖平直段，给进出站坡道留出净空
  const panels = 14;
  const pw = roofW / panels;
  const roof = new THREE.Group();
  for (let i = 0; i < panels; i++) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.14, roofL), i % 2 === 0 ? std('#ff6b5e', { roughness: 0.55 }) : creamMat);
    panel.position.set(-roofW / 2 + pw * (i + 0.5), roofY, 0);
    panel.castShadow = true;
    roof.add(panel);
  }
  // 顶棚脊
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, roofL + 0.3), std('#ff6b5e', { roughness: 0.55 }));
  ridge.position.set(0, roofY + 0.18, 0);
  ridge.castShadow = true;
  roof.add(ridge);
  roof.position.x = -0.2;
  g.add(roof);

  // 四根柱子
  for (const dz of [-2.6, 2.6]) for (const dx of [-2.15, 1.75]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, roofY + floorDrop, 8), woodDark);
    col.position.set(dx - 0.2, (roofY - floorDrop) / 2, dz);
    col.castShadow = true;
    g.add(col);
  }

  // 招牌（挂在顶棚外侧）
  const signTex = makeStationSign('飞 龙 过 山 车');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 0.8),
    new THREE.MeshStandardMaterial({ map: signTex, transparent: true, roughness: 0.5, side: THREE.DoubleSide })
  );
  sign.position.set(-2.46, roofY + 0.35, 0);
  sign.rotation.y = Math.PI / 2;
  g.add(sign);
  // 招牌支架
  for (const dz of [-1.8, 1.8]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.9, 6), woodDark);
    st.position.set(-2.4, roofY + 0.1, dz);
    g.add(st);
  }

  // 排队的小游客（站在站台上）
  const shirtColors = ['#b45264', '#407ab2', '#438d6b', '#e4a448', '#825d99'];
  for (let i = 0; i < 5; i++) {
    const person = makeTinyPerson(shirtColors[i], { style:i });
    person.position.set(platX + 0.15, -floorDrop, -2.7 + i * 1.3);
    person.rotation.y = Math.PI / 2; // 面向轨道
    g.add(person);
  }

  return g;
}

function makeStationSign(label) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 192);
  ctx.beginPath();
  const r = 44;
  ctx.moveTo(20 + r, 14);
  ctx.arcTo(1004, 14, 1004, 178, r);
  ctx.arcTo(1004, 178, 20, 178, r);
  ctx.arcTo(20, 178, 20, 14, r);
  ctx.arcTo(20, 14, 1004, 14, r);
  ctx.closePath();
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#fff8ea';
  ctx.stroke();
  ctx.font = 'bold 104px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8a2d1c';
  ctx.fillText(label, 512, 94);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const passengerPaint = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.74});
export function makeTinyPerson(color, extra = {}) {
  const {group} = stand(visitorModel(extra.style ?? 0, color, extra.skin ?? '#edbc9a',
    extra.pants ?? '#3b4a6b', '#e3bb67'),passengerPaint);
  group.scale.setScalar(.92 + (extra.style ?? 0) * .024);
  return group;
}

/* ------------------------------------------------------------------ */
/*  主函数                                                              */
/* ------------------------------------------------------------------ */

export function createCoaster() {
  const pts = LAYOUT.coaster.points;
  const group = new THREE.Group();
  group.name = 'coaster';

  // 控制点 → 绝对高度（地面 + 离地高度）
  const controls = pts.map(([x, z, h]) => new THREE.Vector3(x, terrainHeight(x, z) + h, z));
  const curve = new THREE.CatmullRomCurve3(controls, true, 'catmullrom', 0.35);
  curve.arcLengthDivisions = 900;
  const LEN = curve.getLength();
  const SEG = Math.round(LEN * 1.6);

  // 采样：位置 + 切线 + 横向单位向量
  const samples = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < SEG; i++) {
    const u = i / SEG;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    const r = new THREE.Vector3().crossVectors(t, up).normalize(); // 指向轨道右侧
    samples.push({ p, t, r });
  }

  /* ---------- 双钢轨 + 中央脊梁 ---------- */
  const railOff = 0.46;
  const railL = [], railR = [];
  for (let i = 0; i < SEG; i++) {
    const { p, r } = samples[i];
    railL.push(p.clone().addScaledVector(r, -railOff));
    railR.push(p.clone().addScaledVector(r, railOff));
  }
  const tube = (arr, radius, radial = 8) => {
    const c = new THREE.CatmullRomCurve3(arr, true, 'centripetal');
    return new THREE.TubeGeometry(c, Math.round(SEG * 0.55), radius, radial, true);
  };
  const railMatL = std('#ffd166', { roughness: 0.32, metalness: 0.45 });
  const railMatR = std('#ff6b5e', { roughness: 0.35, metalness: 0.4 });
  const tubeL = new THREE.Mesh(tube(railL, 0.085), railMatL);
  tubeL.castShadow = true;
  group.add(tubeL);
  const tubeR = new THREE.Mesh(tube(railR, 0.085), railMatR);
  tubeR.castShadow = true;
  group.add(tubeR);
  const spine = new THREE.Mesh(tube(samples.map((s) => s.p), 0.14, 6), std('#3f4a5c', { roughness: 0.5, metalness: 0.35 }));
  spine.castShadow = true;
  group.add(spine);

  /* ---------- 轨枕 InstancedMesh ---------- */
  const tieStep = 0.62;
  const tieCount = Math.floor(LEN / tieStep);
  const tieGeo = new THREE.BoxGeometry(1.28, 0.07, 0.15);
  const ties = new THREE.InstancedMesh(tieGeo, std('#46536a', { roughness: 0.6, metalness: 0.25 }), tieCount);
  ties.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tieCount; i++) {
    const s = samples[Math.floor((i / tieCount) * SEG) % SEG];
    dummy.position.copy(s.p).addScaledVector(s.r.clone().cross(up), 0).addScaledVector(up, -0.1);
    dummy.lookAt(dummy.position.clone().add(s.t));
    dummy.updateMatrix();
    ties.setMatrixAt(i, dummy.matrix);
  }
  ties.frustumCulled = false;
  group.add(ties);

  /* ---------- 支撑柱 ---------- */
  const supportMat = std('#f3ede0', { roughness: 0.55 });
  const capMat = std('#56606e', { roughness: 0.45, metalness: 0.4 });
  const padMat = std('#ddd5c2', { roughness: 0.85 });
  const postGeo = new THREE.CylinderGeometry(0.115, 0.165, 1, 8);
  const padGeo = new THREE.CylinderGeometry(0.4, 0.55, 0.28, 12);
  const capGeo = new THREE.BoxGeometry(1.3, 0.16, 0.3);
  const flangeGeo = new THREE.CylinderGeometry(0.32, 0.33, 0.064, 16);
  const nutGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.055, 6);
  applySurface(supportMat, 'metal', { repeat: [1, 4], strength: 0.6 });
  applySurface(padMat, 'stone');
  const supportStep = 4.4;
  const nSupports = Math.floor(LEN / supportStep);
  const colliders = [];
  for (let i = 0; i < nSupports; i++) {
    const s = samples[Math.floor((i / nSupports) * SEG) % SEG];
    const gy = terrainHeight(s.p.x, s.p.z);
    const bottom = gy + 0.02;
    const top = s.p.y - 0.42;
    const h = top - bottom;
    if (h < 0.55) continue;
    const post = new THREE.Mesh(postGeo, supportMat);
    post.scale.y = h;
    post.position.set(s.p.x, (top + bottom) / 2, s.p.z);
    post.castShadow = true;
    group.add(post);

    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(s.p.x, top + 0.06, s.p.z);
    cap.rotation.y = Math.atan2(-s.r.z, s.r.x);
    cap.castShadow = true;
    group.add(cap);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(s.p.x, gy + 0.1, s.p.z);
    pad.receiveShadow = true;
    pad.castShadow = true;
    group.add(pad);
    const flange = new THREE.Mesh(flangeGeo, capMat);
    flange.position.set(s.p.x, gy + 0.27, s.p.z);
    group.add(flange);
    for (let j = 0; j < 6; j++) {
      const angle = j * Math.PI / 3;
      const nut = new THREE.Mesh(nutGeo, supportMat);
      nut.position.set(s.p.x + 0.25 * Math.cos(angle), gy + 0.325, s.p.z + 0.25 * Math.sin(angle));
      group.add(nut);
    }
    // 支撑柱碰撞体（底座半径）
    colliders.push({ t: 'c', x: s.p.x, z: s.p.z, r: 0.5 });
  }

  batchStaticParts(group);

  /* ---------- 站台 ---------- */
  const p0 = curve.getPointAt(0);
  const t0 = curve.getTangentAt(0).normalize();
  const stationYaw = Math.atan2(t0.x, t0.z);
  const station = buildStation(p0, stationYaw);
  station.name = 'coaster-platform';
  batchStaticParts(station);
  group.add(station);
  // 站台木甲板碰撞体（局部 platX=-1.5, 宽 1.5×长 7.4）
  {
    const lx = -1.5, lz = 0;
    const c = Math.cos(stationYaw), sn = Math.sin(stationYaw);
    colliders.push({
      t: 'r',
      x: p0.x + lx * c + lz * sn,
      z: p0.z - lx * sn + lz * c,
      hx: 0.78, hz: 3.7, rot: stationYaw,
    });
  }

  /* ---------- 运行的小火车：2 列 × 3 节 ---------- */
  const offsets = [2.55, 0, -2.55]; // 车头在前 → 沿前进方向（u 增大），车头 u 最大
  const trains = [];
  const makeTrain = (u0, palette) => {
    const cars = [];
    for (let k = 0; k < 3; k++) {
      const car = buildCar(palette[k], k === 0);
      group.add(car);
      cars.push(car);
    }
    return { u: u0, cars };
  };
  const palA = ['#ff6b5e', '#ffd166', '#2ec4b6'];
  const palB = ['#63c7ff', '#ff7aa2', '#9b6bff'];
  trains.push(makeTrain(0.04, palA), makeTrain(0.54, palB));

  const speedU = 12 / LEN; // 平轨基准 12 m/s
  for (const train of trains) train.speed = speedU * LEN;
  const xAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const mtx = new THREE.Matrix4();

  // 用前后轮接地点的弦作为车身朝向，避免短弯顶点的切线突变甩动视点。
  const rear = new THREE.Vector3();
  const wrap = u => THREE.MathUtils.euclideanModulo(u, 1);
  function trackFrame(u) {
    curve.getPointAt(wrap(u + 0.68 / LEN), xAxis);
    curve.getPointAt(wrap(u - 0.68 / LEN), rear);
    xAxis.sub(rear).normalize();
    zAxis.crossVectors(xAxis, up).normalize();
    yAxis.crossVectors(zAxis, xAxis);
  }

  const placeCar = (car, u) => {
    trackFrame(u);
    car.quaternion.setFromRotationMatrix(mtx.makeBasis(xAxis, yAxis, zAxis));
    curve.getPointAt(wrap(u), car.position).addScaledVector(yAxis, 0.26);
  };

  for (const tr of trains) tr.cars.forEach((c, k) => placeCar(c, tr.u + offsets[k] / LEN));

  let speedNow = 0;
  const meta = { length: LEN, speedU, speedNow: 0, curve, getSpeed: () => speedNow };
  // 游客模式下的"刺激模式"：坡度俯冲时提速，爬坡时略慢
  let thrill = 0; // 0 = 正常运营，1 = 游客乘坐（更快的波动速度）

  // 车身 +X 是前方、+Z 是右侧；相机前方为 -Z，不能直接复制车身四元数。
  const worldQ = new THREE.Quaternion();
  meta.leadU = train => wrap(train.u + offsets[0] / LEN);
  meta.getSeatPose = (u, outPos, outQuat) => {
    trackFrame(u);
    curve.getPointAt(wrap(u), outPos).addScaledVector(yAxis, 1.94).addScaledVector(xAxis, -0.10);
    group.localToWorld(outPos);
    outQuat.setFromRotationMatrix(mtx.makeBasis(zAxis, yAxis, xAxis.negate()));
    outQuat.premultiply(group.getWorldQuaternion(worldQ));
  };
  meta.setThrill = (v) => { thrill = v; };
  meta.trains = trains;
  meta.offsets = offsets;
  group.userData.meta = meta;

  group.userData.update = (t, dt) => {
    for (const tr of trains) {
      // 三节车厢共同受力。峰顶时后车仍在上坡，不让车头越过顶点就瞬间提速。
      let grade = 0;
      for (const offset of offsets) {
        trackFrame(tr.u + offset / LEN);
        grade += xAxis.y / offsets.length;
      }
      const drag = 0.23 + 0.005 * tr.speed ** 2;
      const drive = THREE.MathUtils.clamp((12 + 4 * thrill - tr.speed) * 1.3, 0, 5.5);
      tr.speed = THREE.MathUtils.clamp(tr.speed + (drive - drag - 9.81 * grade) * dt, 5, 26);
      tr.u = wrap(tr.u + dt * tr.speed / LEN);
      tr.curU = tr.u;
      tr.speedMult = tr.speed / (speedU * LEN);
      tr.cars.forEach((c, k) => {
        placeCar(c, tr.u + offsets[k] / LEN);
        // 乘客挥手
        c.userData.arms.forEach((arm, ai) => {
          arm.rotation.z = (ai % 2 ? 1 : -1) *
            (2.77 + Math.sin(t * 6 + ai * 2 + (tr === trains[0] ? 0 : 1.8)) * .184);
        });
      });
    }
    speedNow = trains[0].speed;
    meta.speedNow = speedNow;
  };

  group.userData.meta = meta;
  group.userData.colliders = colliders;
  return group;
}
