import * as THREE from 'three';
import { LAYOUT } from '../layout.js';
import { heightAt, coastRadius } from '../terrain.js';
import { ADMISSION, entranceToWorld, getEntranceSpawn } from '../entrance.js';
import { woodTexture, textTexture } from '../../../shared/core/materials.js';
import { zoneIdAt, ZONES } from '../zoneMap.js';

/* ================================================================== */
/*  世界内导览设施（无 DOM 弹窗）：                                      */
/*   - 入口内侧的大型园区地图板（俯视手绘地图 + 设施标注 + 你在这里）      */
/*   - 小径岔路口的木质方向指示牌                                        */
/* ================================================================== */

/** 俯视手绘风格地图贴图（completion：{ rides:Set, stamps } 可在地图上盖已完成的印章） */
function makeMapTexture(completion = null, activeZone = null) {
  const W = 1024, H = 720;           // 逻辑坐标（1024×720）
  const c = document.createElement('canvas');
  c.width = W * 2; c.height = H * 2; // 2× 分辨率输出，近看文字更清晰
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);

  // 票券风底
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fff7e4');
  bg.addColorStop(1, '#f6e4c2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 坐标映射：外扩后陆地约 x[-69,49] / z[-59,37]，整体居中放进画布
  const S = 4.9; // 像素/米
  const cx = W / 2 + 10 * S, cy = H / 2 + 10 * S;
  const toX = (x) => cx + x * S;
  const toY = (z) => cy + z * S;

  // 淡淡海面
  ctx.fillStyle = '#bfe6e4';
  ctx.fillRect(0, 0, W, H);
  // 海面等高波纹
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  for (let r = 110; r < 360; r += 26) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }

  // 岛屿轮廓
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) {
    const th = (i / 160) * Math.PI * 2;
    const r = coastRadius(th) * S;
    const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#f7d9a4';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#f0b877';
  ctx.stroke();

  // 内侧草地（近似 0.82 半径）
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) {
    const th = (i / 140) * Math.PI * 2;
    const r = coastRadius(th) * 0.80 * S;
    const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#b9dc8d';
  ctx.fill();

  // 区域划分圈：让导览板与园区分区地图对应
  {
    const zid = activeZone || (completion && completion.zone) || null;
    for (const zn of ZONES) {
      const X = toX(zn.center.x), Y = toY(zn.center.z);
      const rp = zn.radius * S * 0.92;
      const on = zid ? zn.id === zid : false;
      ctx.beginPath(); ctx.arc(X, Y, rp, 0, Math.PI * 2);
      ctx.fillStyle = on ? 'rgba(255,209,102,0.30)' : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.setLineDash(on ? [] : [7, 5]);
      ctx.lineWidth = on ? 4 : 2;
      ctx.strokeStyle = on ? '#c6431f' : 'rgba(120,84,48,0.5)';
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // 小径
  const drawPath = (pts, w = 7, color = '#f3e6c8') => {
    ctx.beginPath();
    pts.forEach(([x, z], i) => {
      const X = toX(x), Y = toY(z);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    });
    ctx.lineWidth = w;
    ctx.strokeStyle = '#d8b888';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.lineWidth = w - 3;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  drawPath(LAYOUT.mainPath, 9);
  for (const k of Object.keys(LAYOUT.paths)) drawPath(LAYOUT.paths[k], 6);

  // 过山车环线（示意）
  ctx.beginPath();
  LAYOUT.coaster.points.forEach(([x, z], i) => {
    const X = toX(x), Y = toY(z);
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  });
  ctx.closePath();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#e6483d';
  ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 地标点
  const dots = [
    [LAYOUT.plaza.x, LAYOUT.plaza.z, '#ff6b5e', '⛲', '喷泉广场'],
    [LAYOUT.wheel.x, LAYOUT.wheel.z, '#2ec4b6', '🎡', '珊瑚之眼'],
    [LAYOUT.coaster.station.x, LAYOUT.coaster.station.z, '#e6483d', '🎢', '飞龙过山车'],
    [LAYOUT.carousel.x, LAYOUT.carousel.z, '#ff8a5b', '🎠', '旋转木马'],
    [LAYOUT.pendulum.x, LAYOUT.pendulum.z, '#7d5cf5', '⚡', '大摆锤'],
    [LAYOUT.ship.x, LAYOUT.ship.z, '#c0392b', '🏴‍☠️', '海盗船'],
    [8.9, 30.6, '#f0b429', '⚡', '摩托艇'],
    [38.6, 13.0, '#0c6ea8', '🌅', '逐晖航线'],
    [LAYOUT.lighthouse.x, LAYOUT.lighthouse.z, '#e6483d', '🗼', '灯塔'],
    [-33.8, 18.2, '#4caf6a', '🌿', '漫游草坪'],
    [21.0, -13.6, '#f0a43a', '🌼', '花海草甸'],
  ];
  // 入口 / 售票
  const [bx, bz] = entranceToWorld(ADMISSION.booth.lx, ADMISSION.booth.lz);
  dots.push([bx, bz, '#1c8f86', '🎫', '售票处']);

  for (const [x, z, col, icon, label] of dots) {
    const X = toX(x), Y = toY(z);
    ctx.beginPath(); ctx.arc(X, Y, 15, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#fffaf0'; ctx.stroke();
    // 标签
    ctx.font = 'bold 17px "PingFang SC","Hiragino Sans GB",sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,250,240,0.94)';
    ctx.strokeText(label, X, Y + 32);
    ctx.fillStyle = '#3a2618';
    ctx.fillText(label, X, Y + 32);
  }

  // 你在这里（入口沙滩）
  const sp = getEntranceSpawn();
  const [sx, sz] = [sp.x, sp.z];
  const SPX = toX(sx), SPY = toY(sz);
  ctx.beginPath(); ctx.arc(SPX, SPY, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#ff3b2f'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
  ctx.beginPath(); ctx.arc(SPX, SPY - 4, 20, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = '#ff3b2f'; ctx.lineWidth = 6; ctx.stroke();

  // 已完成设施的红色圆章（与设施圆牌记录呼应）
  const rideDotIndex = { plaza: 0, wheel: 1, coaster: 2, carousel: 3, pendulum: 4, ship: 5, jetski: 6, sunwake: 7, lighthouse: 8 };
  if (completion && completion.done) {
    for (const key of completion.done) {
      const idx = rideDotIndex[key];
      if (idx === undefined) continue;
      const [x, z] = dots[idx];
      const X = toX(x), Y = toY(z);
      ctx.save();
      ctx.translate(X + 14, Y - 12);
      ctx.rotate(-0.28);
      ctx.strokeStyle = '#c6431f';
      ctx.fillStyle = 'rgba(198,67,31,0.92)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.font = 'bold 14px "PingFang SC","Hiragino Sans GB",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✓', 0, 1);
      ctx.restore();
    }
  }

  // 指南针（左上）与标题（右上）
  ctx.fillStyle = '#3a2618';
  ctx.font = 'bold 40px "PingFang SC","Hiragino Sans GB",sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('珊瑚湾 · 园区导览', 72, 62);
  ctx.font = 'bold 16px "PingFang SC","Hiragino Sans GB",sans-serif';
  ctx.fillStyle = 'rgba(58,38,24,0.68)';
  ctx.fillText('CORAL BAY PARK MAP', 74, 88);
  // 右下角完成度
  ctx.font = 'bold 15px "PingFang SC","Hiragino Sans GB",sans-serif';
  ctx.fillStyle = 'rgba(58,38,24,0.78)';
  ctx.textAlign = 'right';
  ctx.fillText(completion ? `园区印章 ${completion.done ? completion.done.size : 0} / 7 · 海星 ${completion.stars || 0} / 12` : '园区印章 0 / 7 · 海星 0 / 12', W - 28, 692);

  // 指北针
  ctx.save();
  ctx.translate(W - 70, 70);
  ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,250,238,0.85)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#3a2618'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(9, 8); ctx.lineTo(0, 2); ctx.lineTo(-9, 8); ctx.closePath();
  ctx.fillStyle = '#e6483d'; ctx.fill();
  ctx.fillStyle = '#3a2618'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('N', 0, 26);
  ctx.restore();

  // 边框
  ctx.lineWidth = 10; ctx.strokeStyle = '#b9793f'; ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,244,220,0.7)'; ctx.strokeRect(16, 16, W - 32, H - 32);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// 地图放置位置：入口内侧左手边（在模块内缓存，确保地图绘制与牌体一致）
let layerSpawnX = 0, layerSpawnZ = 0;

/** 大型园区地图板 */
export function createGuideBoard({ zone = null } = {}) {
  if (zone && zone !== 'arrival') { const g = new THREE.Group(); g.name = 'guideBoard'; return g; }
  const group = new THREE.Group();
  group.name = 'guideBoard';

  // 放在入口内侧、主小径左侧草坪，牌面正对主小径（游客从门外走来即可看到地图）
  const [x, z] = entranceToWorld(-5.0, -3.6);
  const y = heightAt(x, z);
  layerSpawnX = x; layerSpawnZ = z;

  const boardW = 2.25, boardH = 1.58; // 1024x720 比例
  const frameMat = new THREE.MeshStandardMaterial({ map: woodTexture('#9a663c', '#5e3a1e', { grain: 2.4 }), roughness: 0.85 });
  const postMat = new THREE.MeshStandardMaterial({ map: woodTexture('#7c5334', '#4a2e19', { grain: 3 }), roughness: 0.88 });

  const baseY = 0.95;
  // 两根立柱
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, baseY + boardH + 0.35, 0.16), postMat);
    post.position.set(sx * (boardW / 2 - 0.12), (baseY + boardH + 0.35) / 2, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }
  // 背板与边框
  const back = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.18, boardH + 0.18, 0.12), frameMat);
  back.position.set(0, baseY + boardH / 2, -0.03);
  void back;
  back.castShadow = true;
  back.receiveShadow = true;
  group.add(back);

  // 地图画面
  let mapState = null;
  const mapTex = makeMapTexture(mapState);
  const mapMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.86, emissive: '#ffffff', emissiveMap: mapTex, emissiveIntensity: 0.04 });
  const map = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), mapMat);
  map.position.set(0, baseY + boardH / 2, 0.035);
  group.add(map);

  // 动态更新地图（盖章/海星进度）
  function setCompletion(completion) {
    mapState = completion;
    const next = makeMapTexture(completion, completion && completion.zone);
    mapMat.map = next;
    mapMat.emissiveMap = next;
    mapMat.needsUpdate = true;
    mapTex.dispose();
  }
  group.userData.setCompletion = setCompletion;
  // 背面：简洁的公园徽记板（避免从内侧看到镜像地图）
  const bc = document.createElement('canvas');
  bc.width = 512; bc.height = 360;
  const bx = bc.getContext('2d');
  bx.fillStyle = '#1c8f86'; bx.fillRect(0, 0, 512, 360);
  bx.lineWidth = 14; bx.strokeStyle = '#ffd166'; bx.strokeRect(16, 16, 480, 328);
  bx.fillStyle = '#fff8ea'; bx.textAlign = 'center'; bx.textBaseline = 'middle';
  bx.font = 'bold 54px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  bx.fillText('珊瑚湾', 256, 140);
  bx.font = 'bold 26px "PingFang SC","Hiragino Sans GB",sans-serif';
  bx.fillStyle = '#ffe6a8';
  bx.fillText('CORAL BAY', 256, 196);
  bx.font = 'bold 22px "PingFang SC","Hiragino Sans GB",sans-serif';
  bx.fillStyle = 'rgba(255,248,234,0.85)';
  bx.fillText('祝您游玩愉快', 256, 268);
  const backTex = new THREE.CanvasTexture(bc);
  backTex.colorSpace = THREE.SRGBColorSpace;
  const mapBack = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.8 }));
  mapBack.position.set(0, baseY + boardH / 2, -0.096);
  mapBack.rotation.y = Math.PI;
  group.add(mapBack);

  // 小顶棚（双坡木檐 + 波浪边）
  const roofMat = new THREE.MeshStandardMaterial({ color: '#e6483d', roughness: 0.68, side: THREE.DoubleSide });
  const roofW = boardW + 0.56;
  const roofD = 0.56;
  for (const s of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.06, roofD), roofMat);
    slope.position.set(0, baseY + boardH + 0.33, s * 0.2);
    slope.rotation.x = s * -0.42;
    slope.castShadow = true;
    group.add(slope);
  }
  // 顶端装饰条
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.07, 0.1), frameMat);
  ridge.position.set(0, baseY + boardH + 0.47, 0);
  group.add(ridge);

  // 地面小基座
  const base = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.3, 0.12, 0.55), frameMat);
  base.position.set(0, 0.06, 0);
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  group.position.set(x, y, z);
  // 地图板正面朝 +z；旋转使正面朝向入口主小径（入口局部 +lx 方向）
  const boardRot = LAYOUT.entrance.rot + Math.PI / 2;
  group.rotation.y = boardRot;
  // 碰撞体：牌体（宽 2.43，厚约 0.2）+ 地面基座
  group.userData.colliders = [{ t: 'r', x, z, hx: (boardW + 0.3) / 2, hz: 0.3, rot: boardRot }];
  return group;
}

/** 方向指示牌：木柱 + 多块箭头木板 */
export function createSignpost({ x, z, rot = 0, planks = [] }) {
  const group = new THREE.Group();
  group.name = 'signpost';
  const y = heightAt(x, z);
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#a86f45', '#6b4424', { grain: 2.6 }), roughness: 0.85 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.65, 8), wood);
  pole.position.y = 1.32;
  pole.castShadow = true;
  group.add(pole);
  // 柱顶小帽
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 8), wood);
  cap.position.y = 2.75;
  group.add(cap);

  const colors = ['#fff4dc', '#ffe6a8', '#f4e0c2', '#ffdca8'];
  const boards = [];
  planks.forEach((p, i) => {
    const w = 1.35, h = 0.28;
    const c = document.createElement('canvas');
    c.width = 512; c.height = 104;
    const ctx = c.getContext('2d');
    // 箭头木板外形（左/右指向）
    const dir = p.dir || (i % 2 ? 'right' : 'left');
    ctx.clearRect(0, 0, 512, 104);
    ctx.beginPath();
    if (dir === 'right') {
      ctx.moveTo(8, 14); ctx.lineTo(452, 14); ctx.lineTo(504, 52); ctx.lineTo(452, 90); ctx.lineTo(8, 90);
    } else {
      ctx.moveTo(504, 14); ctx.lineTo(60, 14); ctx.lineTo(8, 52); ctx.lineTo(60, 90); ctx.lineTo(504, 90);
    }
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#6b4424';
    ctx.stroke();
    ctx.fillStyle = '#3a2618';
    ctx.font = 'bold 46px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.text, 256, 54);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.2, roughness: 0.75, side: THREE.FrontSide });
    boards.push(mat);
    const plank = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const side = i % 2 ? 1 : -1;
    plank.position.set(side * 0.42, 2.15 - i * 0.33, 0.03);
    plank.rotation.y = side * -0.18 + 0.2;
    plank.castShadow = true;
    group.add(plank);
    // 背面：与正面不同方向的同文案板（避免镜像文字，同时保持形状正确）
    const cB = document.createElement('canvas');
    cB.width = 512; cB.height = 104;
    const ctxB = cB.getContext('2d');
    ctxB.clearRect(0, 0, 512, 104);
    ctxB.beginPath();
    const dirB = dir === 'right' ? 'left' : 'right';
    if (dirB === 'right') {
      ctxB.moveTo(8, 14); ctxB.lineTo(452, 14); ctxB.lineTo(504, 52); ctxB.lineTo(452, 90); ctxB.lineTo(8, 90);
    } else {
      ctxB.moveTo(504, 14); ctxB.lineTo(60, 14); ctxB.lineTo(8, 52); ctxB.lineTo(60, 90); ctxB.lineTo(504, 90);
    }
    ctxB.closePath();
    ctxB.fillStyle = colors[i % colors.length];
    ctxB.fill();
    ctxB.lineWidth = 7; ctxB.strokeStyle = '#6b4424'; ctxB.stroke();
    ctxB.fillStyle = '#3a2618';
    ctxB.font = 'bold 46px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    ctxB.textAlign = 'center'; ctxB.textBaseline = 'middle';
    ctxB.fillText(p.text, 256, 54);
    const texB = new THREE.CanvasTexture(cB);
    texB.colorSpace = THREE.SRGBColorSpace; texB.anisotropy = 4;
    const matB = new THREE.MeshStandardMaterial({ map: texB, transparent: true, alphaTest: 0.2, roughness: 0.75, side: THREE.FrontSide });
    const plankBack = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matB);
    plankBack.position.copy(plank.position);
    plankBack.position.z -= 0.02;
    plankBack.rotation.y = plank.rotation.y + Math.PI;
    group.add(plankBack);
  });

  group.position.set(x, y, z);
  group.rotation.y = rot;
  // 碰撞体：立柱 + 指向牌底座范围
  group.userData.colliders = [{ t: 'c', x, z, r: 0.34 }];
  return group;
}

/** 在园区关键岔路放置全部导览设施（zone 指定时只构建属于该区域的部分） */
export function createGuideSetup({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'guides';
  const board = createGuideBoard({ zone });
  group.add(board);
  if (board.userData?.setCompletion) group.userData.board = board;

  const signs = [
    // 广场东南角：指向摩天轮 / 过山车 / 北岬
    { x: -2.2, z: 14.2, rot: 0.15, planks: [
      { text: '← 珊瑚之眼摩天轮', dir: 'left' },
      { text: '↑ 飞龙过山车', dir: 'right' },
      { text: '↑ 北岬游乐区', dir: 'left' },
    ] },
    // 广场通往北侧路口：指向旋转木马 / 大摆锤 / 海盗船
    { x: 2.6, z: -9.6, rot: 0.0, planks: [
      { text: '← 旋转木马', dir: 'left' },
      { text: '↑ 大摆锤 · 海盗船', dir: 'right' },
      { text: '↑ 灯塔', dir: 'left' },
    ] },
    // 东侧海滨路：指向逐晖航线 / 摩托艇
    { x: 13.2, z: 19.6, rot: -0.75, planks: [
      { text: '→ 逐晖航线', dir: 'right' },
      { text: '← 摩托艇码头', dir: 'left' },
    ] },
    // 入口内侧：指向广场
    { x: 13.4, z: 26.2, rot: 0.55, planks: [
      { text: '↑ 喷泉广场', dir: 'right' },
      { text: '← 售票处', dir: 'left' },
    ] },
  ];
  const colliders = [];
  if (board.userData?.colliders) colliders.push(...board.userData.colliders);
  for (const sg of signs) {
    if (zone && zoneIdAt(sg.x, sg.z) !== zone) continue;
    const sp = createSignpost(sg);
    group.add(sp);
    if (sp.userData?.colliders) colliders.push(...sp.userData.colliders);
  }
  group.userData.colliders = colliders;
  return group;
}

/** 导览小板：用于测试/调试的定位辅助 */
export function guideBoardPosition() {
  const [x, z] = entranceToWorld(-5.0, -3.6);
  return { x, z, y: heightAt(x, z) };
}
