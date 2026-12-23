import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { heightAt } from '../terrain.js';
import { createRng } from '../../../shared/core/rng.js';
import { LAYOUT } from '../layout.js';
import { coneTexture, weatheredTexture } from '../../../shared/core/materials.js';
import { applySurface } from '../../../shared/core/realMaterials.js';
import { mergeStatic } from '../../../shared/core/mergeStatic.js';
import { board, batchStaticParts } from './props.js';
import { zoneIdAt } from '../zoneMap.js';

const PALETTE_MAP = {
  coral: '#ab503a', teal: '#39736d', lemon: '#b58437', blue: '#3f6783',
  purple: '#715b73', pink: '#ae6a66', orange: '#bb7446', mint: '#6f9583',
  roofRed: '#a14436', roofTeal: '#346b66', roofYellow: '#bd914e',
  roofPurple: '#714f64', roofBlue: '#416481', roofPink: '#ae6666', roofOrange: '#bc6e41',
};
const CREAM = '#e9dabe';

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });
}

function timber(color) {
  return applySurface(std(color, { roughness: 0.82 }), 'wood', { repeat: [1.1, 0.68], strength: 0.8 });
}

/* ------------------------------------------------------------------ */
/*  圆锥顶马戏帐篷                                                     */
/* ------------------------------------------------------------------ */

function buildTent(cfg) {
  const g = new THREE.Group();
  const mainColor = PALETTE_MAP[cfg.color] || cfg.color;
  const striped = cfg.pattern === 'stripe';
  const frameMat = timber('#83644b');

  // 圆柱形帐篷墙（米色布，带彩色竖条纹）
  const wallH = 2.35;
  const wallR = 2.15;
  const wallTex = makeStripeWallTexture(mainColor, CREAM);
  wallTex.repeat.set(1, 1);
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(wallR, wallR, wallH, 96, 6, true, .288, TAU - .576),
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, side: THREE.DoubleSide })
  );
  const cloth = wall.geometry.attributes.position;
  for (let i=0; i<cloth.count; i++) {
    const a = Math.atan2(cloth.getX(i),cloth.getZ(i)), y = cloth.getY(i) / wallH + .5;
    const radius = wallR - .047 * Math.sin(y*Math.PI)
      + .046*Math.sin(14*a + .43*Math.sin(y*6)) + .017*Math.sin(39*a - y);
    cloth.setXYZ(i,radius*Math.sin(a),cloth.getY(i),radius*Math.cos(a));
  }
  wall.geometry.computeVertexNormals();
  applySurface(wall.material,'fabric',{repeat:[7,1.4],strength:.54});
  wall.position.y = wallH / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  // 布帘收束在两根门柱上，入口上方为承重横楣。
  // 帘后留出真实的凹室。内衬沿门框向后折回，避免平面黑门。
  const lining = applySurface(std('#57392f',{side:THREE.DoubleSide}), 'fabric');
  const inset = new THREE.Mesh(new THREE.CylinderGeometry(1.06,1.06,wallH,16,1,true,
    Math.PI/2, Math.PI),lining);
  inset.position.set(0,wallH/2,wallR-.44);
  g.add(inset);
  for (const sign of [-1,1]) {
    board(g,frameMat,[.61,2.27,.069],[sign*.839,1.16,wallR-.222],[0,sign*.823,0]);
    board(g,frameMat,[.71,.108,.09],[sign*.26,.48,wallR-.784]);
    board(g,frameMat,[.074,.304,.083],[sign*.515,.35,wallR-.784]);
  }
  board(g,frameMat,[1.37,.223,.26],[0,2.24,wallR-.077]);
  const flapMat = applySurface(std(CREAM, { roughness: 0.9, side: THREE.DoubleSide }), 'fabric');
  const knot = std('#a98747',{roughness:.42,metalness:.51});
  for (const side of [-1, 1]) {
    const flapGeo = new THREE.PlaneGeometry(0.54, 1.92, 10, 5);
    const pos = flapGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const draw = Math.sin((y + 0.96) * Math.PI / 1.92);
      pos.setXYZ(i, x * (1 - draw * 0.7) + side * draw * 0.19, y, 0.039 * Math.sin(40 * x));
    }
    flapGeo.computeVertexNormals();
    const flap = new THREE.Mesh(flapGeo, flapMat);
    flap.position.set(side * 0.46, 1.14, wallR + 0.073);
    flap.castShadow = true;
    g.add(flap);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(.087,.019,5,12),knot);
    tie.rotation.x = Math.PI/2;
    tie.scale.x = 1.25;
    tie.position.set(side*.648,1.146,wallR+.071);
    g.add(tie);
    board(g, frameMat, [0.09, 2.27, 0.1], [side * 0.67, 1.18, wallR + 0.02]);
  }
  board(g, frameMat, [1.56, 0.12, 0.11], [0, 2.13, wallR + 0.05]);

  // 锥形顶（伞形）
  const roofH = 2.75;
  const roofR = wallR + 0.45;
  const roofTex = coneTexture(mainColor, {
    ribs: 14,
    stripe: striped ? CREAM : null,
  });
  roofTex.wrapS = THREE.RepeatWrapping;
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(.067,roofR,roofH,84,10,true),
    new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.72, side: THREE.DoubleSide })
  );
  const canopy = roof.geometry.attributes.position;
  for (let i=0;i<canopy.count;i++) {
    const u = roof.geometry.attributes.uv.getX(i), v = roof.geometry.attributes.uv.getY(i);
    const sag = Math.sin(v*Math.PI) * (.31 + .117*Math.sin(u*14*Math.PI)**2);
    canopy.setY(i,canopy.getY(i) - sag);
  }
  roof.geometry.computeVertexNormals();
  applySurface(roof.material,'fabric',{repeat:[6,2],strength:.62});
  roof.position.y = wallH + roofH / 2;
  roof.castShadow = true;
  g.add(roof);

  // 连续帆布檐边与撑杆，分瓣位置和屋面接缝对应。
  const valanceGeo = new THREE.CylinderGeometry(roofR, roofR, 0.15, 84, 1, true);
  const rim = valanceGeo.attributes.position;
  for (let i = 0; i < rim.count; i++) {
    if (rim.getY(i) < 0) rim.setY(i, -0.075 - 0.085 * Math.sin((i % 85) * Math.PI / 6) ** 2);
  }
  valanceGeo.computeVertexNormals();
  const valance = new THREE.Mesh(valanceGeo, roof.material);
  valance.position.y = wallH - 0.074;
  g.add(valance);
  for (let i = 0; i < 14; i++) {
    const a = (i + 0.5) * TAU / 14;
    const support = new THREE.Group();
    support.rotation.y = a;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.039, wallH, 6), frameMat);
    post.position.set(0, wallH / 2, wallR + 0.039);
    support.add(post);
    board(support, frameMat, [0.068, 0.075, 0.52], [0, wallH - 0.035, wallR + 0.17]);
    g.add(support);
  }

  // 屋顶顶部小圆环 + 旗杆 + 三角旗
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16), std('#a3844d', { metalness: 0.4, roughness: 0.4 }));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = wallH + roofH + 0.02;
  g.add(collar);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), std('#e8dcc4'));
  pole.position.y = wallH + roofH + 0.45;
  g.add(pole);
  const flag = new THREE.PlaneGeometry(0.67, 0.36, 7, 1);
  const flagPos = flag.attributes.position;
  for (let i = 0; i < flagPos.count; i++) {
    const t = flag.attributes.uv.getX(i);
    flagPos.setXYZ(i, t * 0.67, flagPos.getY(i) * (1 - 0.96 * t) - 0.08 * t, 0.058 * Math.sin(8 * t));
  }
  flag.computeVertexNormals();
  const pennant = new THREE.Mesh(flag, std(mainColor, { side: THREE.DoubleSide, roughness: 0.9 }));
  pennant.position.set(0, wallH + roofH + 0.72, 0);
  pennant.castShadow = true;
  g.add(pennant);

  // 底座圆台（石板基座）
  const base = new THREE.Mesh(new THREE.CylinderGeometry(wallR + 0.22, wallR + 0.3, 0.22, 28), applySurface(std('#aaa18f'), 'stone', { repeat: [5, 1], strength: 0.8 }));
  base.position.y = 0.11;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // 帐篷里透出的暖光
  const innerGlow = new THREE.PointLight('#ffd9a0', 8, 6, 2);
  innerGlow.position.set(0, 1.4, wallR * 0.35);
  g.add(innerGlow);

  batchStaticParts(g, [pennant]);
  g.userData.pennant = pennant;
  g.userData.phase = Math.random() * TAU;
  return g;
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
/*  木构售货亭：开敞窗口、货架、双坡金属顶、帆布遮阳篷                  */
/* ------------------------------------------------------------------ */

function buildKiosk(cfg) {
  const g = new THREE.Group();
  const color = PALETTE_MAP[cfg.color] || cfg.color;
  const frame = timber('#7b5b41');
  const oak = timber('#ad8c67');
  const siding = timber('#d4c4a9');
  const paint = timber(color);
  const tin = applySurface(std('#455853', { roughness: 0.62, metalness: 0.36 }), 'metal', { repeat: [1, 1], strength: 0.8 });
  const base = applySurface(std('#b0a590'), 'stone', { repeat: [1, 1], strength: 0.8 });
  const glass = std('#375150', { roughness: 0.25, metalness: 0.24 });
  // 保持 2.35 × 1.9 的主体，台面前沿落在原旋转碰撞盒内。
  board(g, base, [2.56, 0.18, 2.08], [0, 0.065, 0]);
  board(g, frame, [2.4, 0.115, 1.95], [0, 0.21, 0]);
  board(g, frame, [2.28, 2.2, 0.075], [0, 1.33, -0.905]);
  board(g, frame, [2.28, 0.73, 0.07], [0, 0.6, 0.868]);
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) * 0.155;
    board(g, paint, [0.149, 0.704, 0.046], [x, 0.61, 0.922]);
    board(g, siding, [0.149, 2.14, 0.039], [x, 1.33, -0.956]);
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.89, 0.89]) {
      board(g, frame, [0.118, 2.3, 0.13], [s * 1.114, 1.351, z]);
      board(g, tin, [0.134, 0.18, 0.145], [s * 1.114, 0.285, z]);
    }
    board(g, siding, [0.08, 2.17, 1.72], [s * 1.102, 1.332, 0]);
    for (let i = 0; i < 10; i++) {
      board(g, paint, [0.045, 0.702, 0.162], [s * 1.15, 0.612, (i - 4.5) * 0.167]);
    }
    board(g, frame, [0.1, 0.09, 1.79], [s * 1.143, 0.984, 0]);
    // 窗格、窗台与防雨斜百叶。
    board(g, glass, [0.032, 0.81, 1.05], [s * 1.149, 1.64, 0]);
    for (const z of [-0.55, 0, 0.55]) board(g, frame, [0.075, 0.94, 0.055], [s * 1.176, 1.64, z]);
    for (const y of [1.205, 2.075]) board(g, frame, [0.12, 0.071, 1.21], [s * 1.188, y, 0]);
    for (let i = 0; i < 4; i++) board(g, oak, [0.09, 0.03, 1.05], [s * 1.208, 1.77 + i * 0.075, 0], [0, 0, -s * 0.39]);
    board(g, frame, [2.43, 0.155, 0.15], [0, 2.366, s * 0.895]);
  }

  // 柜台、承托托架及室内两层陈列架。后墙有真实进深，不再用整面发光板模拟。
  board(g, oak, [2.26, 0.075, 0.64], [0, 0.998, 0.96]);
  board(g, frame, [2.205, 0.085, 0.058], [0, 0.92, 1.228]);
  for (const x of [-0.88, 0.88]) {
    board(g, frame, [0.075, 0.41, 0.07], [x, 0.764, 1.067], [0.78, 0, 0]);
    board(g, oak, [0.065, 1.36, 0.28], [x, 1.48, -0.73]);
  }
  for (const y of [1.085, 1.595]) {
    board(g, oak, [1.74, 0.044, 0.32], [0, y, -0.71]);
    for (let i = 0; i < 7; i++) {
      const h = 0.16 + ((i * 3 + Math.round(y * 10)) % 5) * 0.031;
      const x = i * 0.222 - 0.66;
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.073, h, 10), i % 3 === 0 ? glass : siding);
      jar.position.set(x, y + 0.022 + h / 2, -0.676);
      g.add(jar);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 10), tin);
      lid.position.set(x, y + 0.032 + h, -0.676);
      g.add(lid);
    }
  }
  const items = makeKioskGoodies(cfg.label, color);
  mergeStatic(items, { singleMaterial: true });
  items.scale.setScalar(0.65);
  items.position.set(-0.34, 1.036, 1.09);
  g.add(items);
  board(g, tin, [0.275, 0.063, 0.21], [0.69, 1.067, 1.03]);
  board(g, frame, [0.225, 0.19, 0.048], [0.69, 1.183, 1.03], [-0.18, 0, 0]);
  board(g, glass, [0.196, 0.151, 0.01], [0.69, 1.185, 1.058], [-0.18, 0, 0]);

  // 山墙、封檐板与两坡咬边金属屋面。
  const gable = new THREE.Shape();
  gable.moveTo(-0.95, 0); gable.lineTo(0, 0.413); gable.lineTo(0.95, 0); gable.closePath();
  const endWall = new THREE.ExtrudeGeometry(gable, { depth: 0.07, bevelEnabled: false });
  const pitch = Math.atan(0.435);
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(endWall, siding);
    wall.position.set(s * 1.09, 2.417, 0);
    wall.rotation.y = s * Math.PI / 2;
    g.add(wall);
    const slope = new THREE.Group();
    slope.position.set(0, 2.612, s * 0.575);
    slope.rotation.x = s * pitch;
    board(slope, tin, [2.78, 0.058, 1.26], [0, 0, 0]);
    for (let j = -4; j <= 4; j++) board(slope, tin, [0.026, 0.032, 1.26], [j * 0.32, 0.042, 0]);
    for (const edge of [-1, 1]) board(slope, frame, [0.075, 0.117, 1.26], [edge * 1.337, -0.062, 0]);
    g.add(slope);
    board(g, frame, [2.75, 0.113, 0.066], [0, 2.298, s * 1.118]);
  }
  board(g, tin, [2.83, 0.09, 0.12], [0, 2.882, 0]);

  // 条纹帆布沿支架自然下垂，前缘翻折为同一块布的波浪檐。
  const awnTex = weatheredTexture(makeStripeTexture(color, CREAM, 12), { warm: 0.07, dark: 0.06 });
  const awnMat = new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.88, side: THREE.DoubleSide });
  const cloth = new THREE.PlaneGeometry(2.7, 1, 72, 5);
  const { position, uv } = cloth.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = (1 - uv.getY(i)) * 1.25;
    const fold = Math.min(1, t);
    const sag = 0.055 * Math.sin(fold * Math.PI);
    const hem = t > 1 ? 0.09 + 0.065 * Math.sin(uv.getX(i) * 12 * Math.PI) ** 2 : 0;
    position.setXYZ(i, position.getX(i), 2.465 - 0.275 * fold - sag - hem, 1.02 + 0.97 * fold);
  }
  cloth.computeVertexNormals();
  const awning = new THREE.Mesh(cloth, awnMat);
  awning.castShadow = awning.receiveShadow = true;
  g.add(awning);
  board(g, tin, [2.68, 0.04, 0.045], [0, 2.161, 1.967]);
  board(g, tin, [2.7, 0.086, 0.08], [0, 2.437, 1.017]);
  for (const s of [-1, 1]) {
    board(g, tin, [0.038, 1.092, 0.038], [s * 1.108, 1.975, 1.46], [1.215, 0, 0]);
    board(g, frame, [0.075, 0.65, 0.09], [s * 0.786, 2.64, 1.037]);
  }
  board(g, frame, [1.98, 0.59, 0.087], [0, 2.807, 1.1]);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.916, 0.54), new THREE.MeshStandardMaterial({
    map: textTextureCached(cfg.label, color), roughness: 0.74, alphaTest: 0.45,
  }));
  sign.position.set(0, 2.807, 1.148);
  g.add(sign);
  const light = new THREE.PointLight('#ffcf92', 4.2, 4.6, 2);
  light.position.set(0, 2.13, 0.26);
  g.add(light);
  batchStaticParts(g);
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

  if (label === '冰沙') {
    // 三杯彩色冰沙
    const colors = ['#d37b71', '#edbc60', '#7baa96'];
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
      const band = new THREE.Mesh(new THREE.CylinderGeometry(.104,.097,.071,12),std('#f4dfb7'));
      band.position.set(cup.position.x,.153,0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.11,.009,5,14),std('#fff6e8'));
      rim.position.set(cup.position.x,.282,0);
      rim.rotation.x = Math.PI/2;
      const wedge = new THREE.Mesh(new THREE.CylinderGeometry(.066,.066,.024,12),std('#eda332'));
      wedge.position.set(cup.position.x-.085,.311,.047);
      wedge.rotation.x = 1.38;
      g.add(band,rim,wedge);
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
      for (let j=0;j<16;j++) {
        const a=j*2.4, r=Math.sqrt(j/16)*.128;
        const grain = new THREE.Mesh(new THREE.IcosahedronGeometry(.043,0),std(j%3 ? '#ffdc8c' : '#fdf1ca'));
        grain.position.set(box.position.x+Math.sin(a)*r,.45-.046*j/16,Math.cos(a)*r);
        grain.rotation.z=a;
        g.add(grain);
      }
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
      const mustard = new THREE.CatmullRomCurve3(Array.from({length:10},(_,j) =>
        new THREE.Vector3(bun.position.x-.144+j*.032,.18,.029*(j%2?1:-1))));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(mustard,24,.008,5),std('#ffc240')));
    }
  } else if (label === '冰淇淋') {
    board(g, std('#786348'), [1.08, 0.15, 0.22], [0, 0.075, 0]);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), std('#d9a45b', { roughness: 0.85 }));
      cone.rotation.x = Math.PI; // 尖端朝下
      cone.position.set(-0.4 + i * 0.4, 0.2, 0);
      g.add(cone);
      const colors = ['#d98e94', '#fff5d6', '#8c728f'];
      const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), std(colors[i], { roughness: 0.5 }));
      scoop.position.set(-0.4 + i * 0.4, 0.4, 0);
      g.add(scoop);
    }
  } else {
    // 甜甜圈 / 通用点心
    for (let i = 0; i < 3; i++) {
      const donut = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.055, 8, 14), std(i % 2 ? '#d59091' : '#a86b3c', { roughness: 0.6 }));
      donut.rotation.x = Math.PI / 2;
      donut.position.set(-0.4 + i * 0.4, 0.07, 0);
      g.add(donut);
      const icing = new THREE.Mesh(new THREE.TorusGeometry(.11,.051,6,16,TAU),std(i%2 ? '#ffe1b6' : '#da777a'));
      icing.rotation.x = Math.PI/2;
      icing.position.copy(donut.position).y+=.016;
      g.add(icing);
      for(let j=0;j<11;j++) {
        const a = j*TAU/11;
        board(g,std(j%2 ? '#fff5eb' : '#422f33'),[.028,.009,.012],
          [donut.position.x+.11*Math.cos(a),.137,.11*Math.sin(a)],[0,a*3,0]);
      }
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
    if (cfg.label === '冰沙') obj.name = 'coral-smoothies';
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
