import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { heightAt } from '../terrain.js';
import { createRng } from '../../../shared/core/rng.js';
import { LAYOUT } from '../layout.js';
import { coneTexture, woodTexture, weatheredTexture } from '../../../shared/core/materials.js';
import { zoneIdAt } from '../zoneMap.js';

const PALETTE_MAP = {
  coral: '#ff6b5e',
  teal: '#2ec4b6',
  lemon: '#ffd93d',
  blue: '#3d8bff',
  purple: '#9b6bff',
  pink: '#ff7aa2',
  orange: '#ff9f43',
  mint: '#6fe6a3',
  roofRed: '#e6483d',
  roofTeal: '#1aa69e',
  roofYellow: '#ffb52e',
  roofPurple: '#7d5cf5',
  roofBlue: '#3e7bfa',
  roofPink: '#f0648c',
  roofOrange: '#ff9f43',
};

const CREAM = '#fff8ea';
const WOOD = '#a86f45';
const WOOD_DARK = '#7a4d2c';

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });
}

/** 带木纹的木材材质（缓存贴图，重复使用） */
let _woodMatCache = null;
function woodMat(hex, darkHex = '#6f4526') {
  if (!_woodMatCache) _woodMatCache = new Map();
  const key = hex + darkHex;
  if (_woodMatCache.has(key)) return _woodMatCache.get(key);
  const tex = woodTexture(hex, darkHex);
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: '#ffffff', roughness: 0.82, metalness: 0 });
  _woodMatCache.set(key, mat);
  return mat;
}

/* ------------------------------------------------------------------ */
/*  圆锥顶马戏帐篷                                                     */
/* ------------------------------------------------------------------ */

function buildTent(cfg) {
  const g = new THREE.Group();
  const mainColor = PALETTE_MAP[cfg.color] || cfg.color;
  const striped = cfg.pattern === 'stripe';
  const accent = pickAccent(mainColor);

  // 圆柱形帐篷墙（米色布，带彩色竖条纹）
  const wallH = 2.35;
  const wallR = 2.15;
  const wallTex = makeStripeWallTexture(mainColor, CREAM);
  wallTex.repeat.set(1, 1);
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(wallR, wallR, wallH, 28, 1, true),
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, side: THREE.DoubleSide })
  );
  wall.position.y = wallH / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  // 门帘（朝向 +z，面朝小径/广场）
  const doorMat = std('#3a2a22', { roughness: 0.9, side: THREE.DoubleSide });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.75), doorMat);
  door.position.set(0, 0.9, wallR + 0.012);
  g.add(door);
  // 掀起的门帘两片
  const flapMat = std(CREAM, { roughness: 0.8, side: THREE.DoubleSide });
  const flapGeo = new THREE.PlaneGeometry(0.5, 1.8);
  for (const s of [-1, 1]) {
    const flap = new THREE.Mesh(flapGeo, flapMat);
    flap.position.set(s * 0.62, 0.95, wallR + 0.05);
    flap.rotation.y = s * 0.55;
    flap.rotation.z = s * -0.08;
    flap.castShadow = true;
    g.add(flap);
  }
  // 门楣（彩旗小三角）
  const bunting = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.35, 3), std(mainColor, { side: THREE.DoubleSide }));
  bunting.rotation.set(Math.PI, 0, 0);
  bunting.position.set(0, 2.0, wallR + 0.12);
  g.add(bunting);

  // 锥形顶（伞形）
  const roofH = 2.75;
  const roofR = wallR + 0.45;
  const roofTex = coneTexture(mainColor, {
    ribs: 14,
    stripe: striped ? accent : null,
  });
  roofTex.wrapS = THREE.RepeatWrapping;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(roofR, roofH, 28, 1, true),
    new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.72, side: THREE.DoubleSide })
  );
  roof.position.y = wallH + roofH / 2;
  roof.castShadow = true;
  g.add(roof);

  // 屋檐波浪花边（scallop trim）
  const scallopMat = std(striped ? accent : CREAM, { side: THREE.DoubleSide, roughness: 0.8 });
  const scallopGeo = new THREE.CircleGeometry(0.32, 10, 0, Math.PI);
  const scallopN = 20;
  for (let i = 0; i < scallopN; i++) {
    const a = (i / scallopN) * TAU;
    const sc = new THREE.Mesh(scallopGeo, i % 2 === 0 ? scallopMat : std(CREAM, { side: THREE.DoubleSide }));
    sc.position.set(Math.cos(a) * (roofR - 0.05), wallH - 0.16, Math.sin(a) * (roofR - 0.05));
    sc.rotation.y = -a + Math.PI / 2;
    sc.rotation.x = 0;
    g.add(sc);
  }

  // 屋顶顶部小圆环 + 旗杆 + 三角旗
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16), std('#ffd166', { metalness: 0.4, roughness: 0.4 }));
  collar.position.y = wallH + roofH + 0.02;
  g.add(collar);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), std('#e8dcc4'));
  pole.position.y = wallH + roofH + 0.45;
  g.add(pole);
  const pennant = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.62, 3, 1, true),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6, side: THREE.DoubleSide })
  );
  pennant.rotation.z = -Math.PI / 2;
  pennant.scale.set(1, 0.7, 1);
  pennant.position.set(0.3, wallH + roofH + 0.72, 0);
  pennant.castShadow = true;
  g.add(pennant);

  // 底座圆台（石板基座）
  const base = new THREE.Mesh(new THREE.CylinderGeometry(wallR + 0.22, wallR + 0.3, 0.22, 28), std('#e9d2a2', { roughness: 0.9 }));
  base.position.y = 0.11;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // 帐篷里透出的暖光
  const innerGlow = new THREE.PointLight('#ffd9a0', 8, 6, 2);
  innerGlow.position.set(0, 1.4, wallR * 0.35);
  g.add(innerGlow);

  g.userData.pennant = pennant;
  g.userData.phase = Math.random() * TAU;
  return g;
}

function pickAccent(main) {
  const c = new THREE.Color(main);
  const hsl = {};
  c.getHSL(hsl);
  const accentHue = (hsl.h + 0.12) % 1;
  return `hsl(${Math.round(accentHue * 360)}, 85%, 62%)`;
}

/** 帐篷墙的竖条纹布面贴图 */
function makeStripeWallTexture(mainColor, cream) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  const n = 16;
  const w = c.width / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 === 0 ? mainColor : cream;
    ctx.fillRect(i * w, 0, w + 1, c.height);
  }
  // 顶部褶皱阴影
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, 'rgba(0,0,0,0.14)');
  grad.addColorStop(0.25, 'rgba(0,0,0,0)');
  grad.addColorStop(0.85, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.1)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  // 布面褶皱/织纹/做旧
  ctx.save();
  for (let x = 0; x < c.width; x += 2) {
    ctx.fillStyle = `rgba(0,0,0,${0.02 + 0.012 * Math.sin(x * 0.31)})`;
    ctx.fillRect(x, 0, 1, c.height);
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,232,0.05)' : 'rgba(70,42,20,0.06)';
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 1.2, 1.2);
  }
  // 竖向褶皱阴影
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * c.width, bw = 10 + Math.random() * 30;
    const g = ctx.createLinearGradient(x, 0, x + bw, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(50,28,12,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, bw, c.height);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  色彩缤纷的售货亭（带条纹遮阳篷、招牌、柜台与商品）                  */
/* ------------------------------------------------------------------ */

function buildKiosk(cfg) {
  const g = new THREE.Group();
  const color = PALETTE_MAP[cfg.color] || cfg.color;
  const cream = '#fff6e4';

  // 主体
  const bodyW = 2.35, bodyD = 1.9, bodyH = 2.25;
  const bodyMat = std(cream, { roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), bodyMat);
  body.position.y = bodyH / 2 + 0.12;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // 彩色下半墙（护壁板）
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.04, 0.85, bodyD + 0.04), std(color, { roughness: 0.7 }));
  wainscot.position.y = 0.12 + 0.425;
  wainscot.castShadow = true;
  g.add(wainscot);

  // 基座
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.28, 0.16, bodyD + 0.28), std('#c9a878', { roughness: 0.9 }));
  plinth.position.y = 0.08;
  plinth.receiveShadow = true;
  g.add(plinth);

  // 售卖窗口（正面上方的开口：深色内凹 + 木台面）
  const winW = 1.72, winH = 0.86, winY = 1.62;
  const win = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.08), std('#33241d', { roughness: 0.9 }));
  win.position.set(0, winY, bodyD / 2 + 0.01);
  g.add(win);
  // 窗内暖光（室内灯）
  const winGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 0.12, winH - 0.1),
    new THREE.MeshStandardMaterial({ color: '#ffd9a6', emissive: '#ffbe6b', emissiveIntensity: 0.55, roughness: 0.6 })
  );
  winGlow.position.set(0, winY + 0.02, bodyD / 2 + 0.056);
  g.add(winGlow);
  // 窗台上的小商品
  const items = makeKioskGoodies(cfg.label, color);
  items.position.set(0, winY - winH / 2 + 0.05, bodyD / 2 + 0.24);
  g.add(items);

  // 木台面
  const counter = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.36, 0.1, 0.5), woodMat(WOOD));
  counter.position.set(0, 1.14, bodyD / 2 + 0.24);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);
  // 柜台前支板
  const counterSkirt = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.3, 0.14, 0.08), woodMat(WOOD_DARK, '#57331b'));
  counterSkirt.position.set(0, 1.02, bodyD / 2 + 0.44);
  g.add(counterSkirt);

  // 遮阳篷（条纹 + 波浪下沿 + 支撑杆）
  const awningW = bodyW + 0.7, awningD = 1.25, awningH = 0.52;
  let awnTex = makeStripeTexture(color, cream, 12);
  awnTex = weatheredTexture(awnTex, { warm: 0.07, dark: 0.06 });
  awnTex.repeat.set(1, 1);
  const awningMat = new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.72, side: THREE.DoubleSide });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(awningW, 0.1, awningD), awningMat);
  awning.position.set(0, bodyH + 0.18, bodyD / 2 + awningD / 2 - 0.2);
  awning.rotation.x = 0.32;
  awning.castShadow = true;
  g.add(awning);
  // 遮阳篷下沿的波浪边
  const scallopN = 10;
  const waveGeo = new THREE.CircleGeometry(awningW / scallopN / 2, 8, 0, Math.PI);
  const waveMat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide });
  for (let i = 0; i < scallopN; i++) {
    const sc = new THREE.Mesh(waveGeo, waveMat);
    sc.position.set(-awningW / 2 + (i + 0.5) * (awningW / scallopN), bodyH + 0.18 - Math.sin(0.32) * awningD / 2 - 0.02, bodyD / 2 + awningD * 0.86);
    sc.rotation.x = -0.1;
    g.add(sc);
  }
  // 斜撑杆
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8), woodMat(WOOD_DARK, '#57331b'));
    strut.position.set(s * (awningW / 2 - 0.16), bodyH - 0.22, bodyD / 2 + awningD * 0.42);
    strut.rotation.x = 0.62;
    g.add(strut);
  }

  // 招牌（立在屋顶前沿）
  const signTex = textTextureCached(cfg.label, color);
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55, transparent: true });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.52), signMat);
  sign.position.set(0, bodyH + 0.72, bodyD / 2 + 0.05);
  sign.rotation.x = -0.1;
  g.add(sign);
  // 招牌背板
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.6, 0.08), woodMat(WOOD));
  signBack.position.set(0, bodyH + 0.72, bodyD / 2 - 0.02);
  signBack.rotation.x = -0.1;
  signBack.castShadow = true;
  g.add(signBack);

  // 屋顶（缓坡双坡屋顶 + 彩色顶盖 + 小尖顶饰）
  const roofW = bodyW + 0.4, roofD = bodyD + 0.35;
  const roofGeo = new THREE.ConeGeometry(1, 1, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, std(color, { roughness: 0.65 }));
  roof.scale.set(roofW / Math.SQRT2, 1.0, roofD / Math.SQRT2);
  roof.position.y = bodyH + 0.12 + 0.5;
  roof.castShadow = true;
  g.add(roof);
  // 顶饰球
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.3, metalness: 0.6 })
  );
  knob.position.y = bodyH + 1.2;
  g.add(knob);

  // 侧面小圆窗
  for (const s of [-1, 1]) {
    const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), std('#bfe6ff', { roughness: 0.2, metalness: 0.1 }));
    porthole.position.set(s * (bodyW / 2 + 0.012), 1.65, 0);
    porthole.rotation.y = s * Math.PI / 2;
    g.add(porthole);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 20), std(WOOD));
    frame.position.set(s * (bodyW / 2 + 0.02), 1.65, 0);
    frame.rotation.y = s * Math.PI / 2;
    g.add(frame);
  }

  // 暖色小灯
  const light = new THREE.PointLight('#ffcf8a', 5, 5.5, 2);
  light.position.set(0, 2.2, bodyD / 2 + 0.55);
  g.add(light);

  return g;
}

const _signCache = new Map();
function textTextureCached(label, color) {
  const key = label + color;
  if (_signCache.has(key)) return _signCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 144;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 144);
  // 圆角牌
  roundRectPath(ctx, 6, 6, 500, 132, 34);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fff8ea';
  roundRectPath(ctx, 16, 16, 480, 112, 26);
  ctx.stroke();
  ctx.font = 'bold 78px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf5';
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillText(label, 256, 76);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _signCache.set(key, tex);
  return tex;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeStripeTexture(c1, c2, n = 12) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const w = c.width / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.fillRect(i * w, 0, w + 1, c.height);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 售货亭窗台上的商品（按招牌文字区分） */
function makeKioskGoodies(label, color) {
  const g = new THREE.Group();
  const metal = std('#dfe6ee', { roughness: 0.3, metalness: 0.6 });

  if (label === '冰沙') {
    // 三杯彩色冰沙
    const colors = ['#ff6b9d', '#ffe066', '#5be0e6'];
    for (let i = 0; i < 3; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.28, 10), std(colors[i], { roughness: 0.4 }));
      cup.position.set(-0.45 + i * 0.34, 0.14, 0);
      g.add(cup);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8, 0, TAU, 0, Math.PI / 2), std('#ffffff', { roughness: 0.3 }));
      dome.position.set(-0.45 + i * 0.34, 0.28, 0);
      g.add(dome);
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 6), std('#ff5e5e'));
      straw.position.set(-0.42 + i * 0.34, 0.4, 0.02);
      straw.rotation.z = -0.25;
      g.add(straw);
    }
  } else if (label === '爆米花') {
    for (let i = 0; i < 3; i++) {
      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.32, 4), std(i % 2 ? color : '#fff8ea', { roughness: 0.7 }));
      box.position.set(-0.4 + i * 0.4, 0.16, 0);
      box.rotation.y = Math.PI / 4;
      g.add(box);
      const pop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), std('#fff3c4', { roughness: 0.9 }));
      pop.position.set(-0.4 + i * 0.4, 0.36, 0);
      pop.scale.y = 0.7;
      g.add(pop);
    }
  } else if (label === '热狗') {
    for (let i = 0; i < 3; i++) {
      const bun = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.26, 4, 8), std('#e8a95b', { roughness: 0.8 }));
      bun.rotation.z = Math.PI / 2;
      bun.position.set(-0.4 + i * 0.4, 0.09, 0);
      g.add(bun);
      const sausage = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.32, 4, 8), std('#c2543a', { roughness: 0.6 }));
      sausage.rotation.z = Math.PI / 2;
      sausage.position.set(-0.4 + i * 0.4, 0.14, 0);
      g.add(sausage);
    }
  } else if (label === '冰淇淋') {
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), std('#d9a45b', { roughness: 0.85 }));
      cone.rotation.x = Math.PI; // 尖端朝下
      cone.position.set(-0.4 + i * 0.4, 0.2, 0);
      g.add(cone);
      const colors = ['#ff8fb1', '#fff5d6', '#9b6bff'];
      const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), std(colors[i], { roughness: 0.5 }));
      scoop.position.set(-0.4 + i * 0.4, 0.4, 0);
      g.add(scoop);
    }
  } else {
    // 甜甜圈 / 通用点心
    for (let i = 0; i < 3; i++) {
      const donut = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.055, 8, 14), std(i % 2 ? '#ff9fb6' : '#a86b3c', { roughness: 0.6 }));
      donut.rotation.x = Math.PI / 2;
      donut.position.set(-0.4 + i * 0.4, 0.07, 0);
      g.add(donut);
    }
  }
  return g;
}

/* ------------------------------------------------------------------ */
/*  导出：所有帐篷与售货亭                                             */
/* ------------------------------------------------------------------ */

export function createStalls({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'stalls';
  const spinning = [];

  const colliders = [];
  for (const cfg of LAYOUT.stalls) {
    if (zone && zoneIdAt(cfg.x, cfg.z) !== zone) continue;
    const obj = cfg.type === 'tent' ? buildTent(cfg) : buildKiosk(cfg);
    const y = heightAt(cfg.x, cfg.z);
    obj.position.set(cfg.x, y, cfg.z);
    // rot 以 +z 为正面
    obj.rotation.y = cfg.rot;
    obj.userData.type = cfg.type;
    group.add(obj);
    spinning.push(obj);
    if (cfg.type === 'tent') {
      // 圆柱帐篷（墙半径 2.15 + 屋顶外沿），用圆覆盖
      colliders.push({ t: 'c', x: cfg.x, z: cfg.z, r: 2.3 });
    } else {
      // 售货亭：主体 2.35×1.9 + 前伸柜台/遮阳篷，用旋转矩形覆盖
      colliders.push({ t: 'r', x: cfg.x, z: cfg.z, hx: 1.38, hz: 1.28, rot: cfg.rot });
    }
  }

  group.userData.stalls = spinning;
  group.userData.colliders = colliders;
  return group;
}
