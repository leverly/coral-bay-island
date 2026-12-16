import * as THREE from 'three';
import { ISLAND_ORIGIN } from '../shared/world/origins.js';
import { islandHeightAt } from '../shared/world/fields.js';
import { createRng } from '../shared/core/rng.js';

/* ================================================================== */
/*  海底隧道 3D 场景：每个岛站的玻璃隧道入口 + 隧道内视角模型             */
/*  - 实际穿行用「隧道视角」：主场景切到隧道组，里面放岩壁/鱼群/珊瑚     */
/*  - 五岛站点在主场景按各自岛屿原点定位，世界间用 StarMap 切换          */
/* ================================================================== */

export function createTunnelScenery() {
  const group = new THREE.Group();
  group.name = 'tunnel-scenery';
  group.visible = false;
  const updatables = [];

  // 隧道内壁：半透明玻璃圆管（从站台出发的弧形段）
  const tubeMat = new THREE.MeshStandardMaterial({
    color: '#7fe6ff', roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.28,
    emissive: '#1a7fa8', emissiveIntensity: 0.35, side: THREE.DoubleSide,
  });
  const tubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 3.4, 26),
    new THREE.Vector3(0, -8, 4),
    new THREE.Vector3(0, -19.5, -12),
    new THREE.Vector3(0, -18.5, -22),
    new THREE.Vector3(0, -10, -26),
  ]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(tubeCurve, 64, 5.2, 18, false), tubeMat);
  group.add(tube);

  // 隧道内壁环形支撑圈（带灯）
  const ringMat = new THREE.MeshStandardMaterial({ color: '#1c2f44', roughness: 0.4, metalness: 0.6 });
  const lightMat = new THREE.MeshBasicMaterial({ color: '#8ff4ff' });
  for (let i = 0; i < 13; i++) {
    const p = tubeCurve.getPointAt(i / 12);
    const t = tubeCurve.getTangentAt(i / 12);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.16, 6, 26), ringMat);
    ring.position.copy(p);
    ring.lookAt(p.clone().add(t));
    group.add(ring);
    const l = new THREE.Mesh(new THREE.TorusGeometry(4.75, 0.05, 4, 26), lightMat);
    l.position.copy(p);
    l.lookAt(p.clone().add(t));
    group.add(l);
  }

  // 海底地面与岩丘（从海底视角看出去）
  const floorMat = new THREE.MeshStandardMaterial({ color: '#2a4a5c', roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 160, 30, 40), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -24, -10);
  group.add(floor);

  // 鱼群与珊瑚（营造穿行隧道的真实海底体验）
  const rng = createRng(909);
  const fishMat = new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.4, metalness: 0.2, emissive: '#c8962a', emissiveIntensity: 0.25 });
  const fishMat2 = new THREE.MeshStandardMaterial({ color: '#7fe6ff', roughness: 0.4, metalness: 0.2, emissive: '#1a8aa8', emissiveIntensity: 0.35 });
  const fishGeo = new THREE.ConeGeometry(0.24, 0.9, 5);
  fishGeo.rotateX(Math.PI / 2);
  const fishes = [];
  for (let i = 0; i < 42; i++) {
    const f = new THREE.Mesh(fishGeo, i % 2 ? fishMat : fishMat2);
    f.userData = {
      cx: rng.range(-12, 12), cy: rng.range(-21, -2), cz: rng.range(-34, 22),
      r: rng.range(1.5, 4.5), speed: rng.range(0.5, 1.4), phase: rng() * 6.28,
    };
    f.position.set(f.userData.cx, f.userData.cy, f.userData.cz);
    group.add(f); fishes.push(f);
  }
  const coralGroup = new THREE.Group();
  const coralCols = ['#ff8a5b', '#ff6ba8', '#ffd166', '#7fe6a3', '#b58cff'];
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2;
    const rr = 7 + rng() * 16;
    const mat = new THREE.MeshStandardMaterial({ color: coralCols[i % coralCols.length], roughness: 0.8, emissive: coralCols[i % coralCols.length], emissiveIntensity: 0.15 });
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.4 + rng() * 0.5, 1.4 + rng() * 2.2, 6), mat);
    c.position.set(Math.cos(a) * rr, -23 + rng() * 1.2, -10 + Math.sin(a) * rr);
    c.rotation.z = rng.range(-0.25, 0.25);
    coralGroup.add(c);
  }
  group.add(coralGroup);

  // 气泡/光点
  const bubbleGeo = new THREE.SphereGeometry(0.09, 6, 4);
  const bubbleMat = new THREE.MeshBasicMaterial({ color: '#d6f8ff', transparent: true, opacity: 0.7 });
  const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, 70);
  const dummy = new THREE.Object3D();
  bubbles.userData.data = [];
  for (let i = 0; i < 70; i++) {
    bubbles.userData.data.push({ x: rng.range(-6, 6), y: rng.range(-22, 4), z: rng.range(-32, 24), speed: rng.range(0.4, 1.2), phase: rng() * 6.28 });
  }
  group.add(bubbles);

  updatables.push((t, dt) => {
    for (const f of fishes) {
      const d = f.userData;
      const a = t * d.speed + d.phase;
      f.position.set(d.cx + Math.cos(a) * d.r, d.cy + Math.sin(a * 1.3) * 0.6, d.cz + Math.sin(a) * d.r * 0.5);
      f.rotation.y = -a + Math.PI / 2;
      f.rotation.z = Math.sin(a * 2) * 0.2;
    }
    const arr = bubbles.userData.data;
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      const y = -23 + ((b.y + 23 + t * b.speed) % 27);
      dummy.position.set(b.x + Math.sin(t * 1.2 + b.phase) * 0.5, y, b.z);
      dummy.scale.setScalar(0.7 + 0.5 * Math.abs(Math.sin(t * 2 + b.phase)));
      dummy.updateMatrix();
      bubbles.setMatrixAt(i, dummy.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    tubeMat.emissiveIntensity = 0.3 + 0.12 * Math.sin(t * 1.8);
  });

  return { group, updatables, curve: tubeCurve };
}

/* ------------------------------------------------------------------ */
/*  各岛「海底隧道站」入口建筑：玻璃穹顶 + 站牌（珊瑚湾在入口海滩）       */
/* ------------------------------------------------------------------ */
export function createStationGate(islandId, x, y, z, color = '#36d8f0') {
  const g = new THREE.Group();
  g.name = `station-${islandId}`;
  g.position.set(x, y, z);

  const metal = new THREE.MeshStandardMaterial({ color: '#243a52', roughness: 0.4, metalness: 0.65 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#9fe8ff', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.36,
    emissive: color, emissiveIntensity: 0.35, side: THREE.DoubleSide,
  });
  const glow = new THREE.MeshBasicMaterial({ color });

  // 底座平台
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.4, 0.5, 20), metal);
  base.position.y = 0.25; base.castShadow = true; base.receiveShadow = true;
  g.add(base);

  // 半球玻璃穹顶
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.9, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  dome.position.y = 0.5;
  g.add(dome);

  // 环形发光带
  for (const yy of [0.8, 2.15]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.95 - (yy - 0.7) * 0.5, 0.045, 6, 28), glow);
    ring.rotation.x = Math.PI / 2; ring.position.y = yy;
    g.add(ring);
  }

  // 下潜入口框（朝向玩家来路）
  const portal = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 0.24), metal);
  portal.position.set(0, 1.5, 2.7);
  g.add(portal);
  const portalGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), glass);
  portalGlow.position.set(0, 1.5, 2.83);
  g.add(portalGlow);

  // 站牌
  const c = document.createElement('canvas');
  c.width = 640; c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c1c2e';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(6, 6, 628, 148, 30); else ctx.rect(6, 6, 628, 148);
  ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = color; ctx.stroke();
  ctx.fillStyle = '#e8fbff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 52px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  ctx.fillText('海底隧道 · 星图跳岛', 320, 62);
  ctx.font = 'bold 28px "PingFang SC","Hiragino Sans GB",sans-serif';
  ctx.fillStyle = color;
  ctx.fillText('按 E 进入隧道 · 前往任意岛屿', 320, 116);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.0), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
  sign.position.set(0, 4.4, 2.7);
  g.add(sign);
  // 两根支柱
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.0, 8), metal);
    p.position.set(s * 2.0, 2.0, 2.65);
    g.add(p);
  }

  const ringMatList = [glow];
  // 观测穹顶与底座/下潜入口的碰撞体（局部偏移由所在岛屿原点换算）
  g.userData.colliders = [
    { t: 'c', x, z, r: 3.35 },
    { t: 'r', x: x, z: z + 2.7, hx: 1.2, hz: 0.25, rot: g.rotation.y },
  ];
  return {
    group: g,
    colliders: g.userData.colliders,
    update(t) {
      ringMatList[0].color.setHSL((t * 0.018 + 0.5) % 1, 0.6, 0.58);
      dome.material.emissiveIntensity = 0.28 + 0.14 * Math.sin(t * 1.7);
    },
  };
}

/* ------------------------------------------------------------------ */
/*  五岛海底站世界坐标表（珊瑚湾在入口外侧沙滩；新岛在其主场景原点附近）    */
/* ------------------------------------------------------------------ */
export function coralStationSpot(y = 0.05) {
  // 珊瑚湾：入口拱门外西侧沙滩（与步行出生点相邻）；地面高度由调用方注入
  const x = 13.2, z = 33.6;
  return { x, y: Math.max(y, 0.05), z };
}

export function islandStationSpot(islandId, moduleData) {
  const o = ISLAND_ORIGIN[islandId];
  const st = moduleData?.station || { x: 0, z: 0, yaw: 0 };
  let y = 0;
  try { y = islandHeightAt(islandId, st.x, st.z); } catch { y = 0; }
  return { x: o.x + st.x, y: Math.max(y, 0.1), z: o.z + st.z, localX: st.x, localZ: st.z, yaw: st.yaw };
}

