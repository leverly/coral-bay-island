import { flowerGeometry, shrubGeometry } from './palms.js';
import { applySurface } from '../../../shared/core/realMaterials.js';
import { batchStaticParts } from './props.js';
import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { heightAt } from '../terrain.js';
import { createRng } from '../../../shared/core/rng.js';
import { LAYOUT } from '../layout.js';
import { buildRibbon, samplePath } from '../../../shared/core/pathBuilder.js';
import { zoneIdAt } from '../zoneMap.js';

/**
 * 全部小径 + 中央广场 + 喷泉
 * zone：仅构建属于该区域的路径（按采样点所属区域过滤）
 */
export function createPaths({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'paths';

  const edgeMat = new THREE.MeshStandardMaterial({ color: '#cb9f66', roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#e2c9a0',
    roughness: 0.82,
  });
  // 细碎的石板缝纹理
  const stoneTex = makePavingTexture();
  stoneTex.colorSpace = THREE.SRGBColorSpace;
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  stoneTex.anisotropy = 8;
  // 程序化暗礁斑驳：在原有铺装贴图上叠加明暗/色相变化与路缘污渍，避免大片死米色
  try {
    const srcCanvas = stoneTex.image;
    const c = document.createElement('canvas');
    c.width = srcCanvas.width; c.height = srcCanvas.height;
    const g = c.getContext('2d');
    g.drawImage(srcCanvas, 0, 0);
    const W = c.width, H = c.height;
    // 大尺度色斑
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * W, y = Math.random() * H, r = 20 + Math.random() * 90;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const warm = Math.random() > 0.5;
      grd.addColorStop(0, warm ? 'rgba(150,112,70,0.16)' : 'rgba(255,236,200,0.20)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 细碎砂粒/磨损点
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * W, y = Math.random() * H;
      const a = 0.05 + Math.random() * 0.10;
      g.fillStyle = Math.random() > 0.45 ? `rgba(96,72,44,${a})` : `rgba(255,245,220,${a})`;
      const s = 1 + Math.random() * 2.4;
      g.fillRect(x, y, s, s);
    }
    // 砖缝淡噪
    g.globalAlpha = 0.07;
    for (let i = 0; i < W; i += 3) {
      g.fillStyle = Math.random() > 0.5 ? '#5b4128' : '#fff4d8';
      g.fillRect(0, i, W, 1);
    }
    g.globalAlpha = 1;
    const better = new THREE.CanvasTexture(c);
    better.colorSpace = THREE.SRGBColorSpace;
    better.wrapS = better.wrapT = THREE.RepeatWrapping;
    better.anisotropy = 8;
    better.needsUpdate = true;
    stoneTex.dispose();
    stoneMat.map = better;
  } catch { /* 回退到原贴图 */ }

  const rawPaths = [LAYOUT.mainPath, ...Object.values(LAYOUT.paths)];
  const allPaths = []; // 每项 { pts, isMain, key, sampled }
  for (let ri = 0; ri < rawPaths.length; ri++) {
    const raw = rawPaths[ri];
    const isMain = raw === LAYOUT.mainPath;
    const key = isMain ? 'mainPath' : Object.keys(LAYOUT.paths)[ri - 1];
    if (!zone) { allPaths.push({ pts: raw, isMain, key, sampled: false }); continue; }
    // 把一条跨区小径按所属区域切段，每段单独成带（相邻区域各自加载自己的路段）
    // 注意：samplePath 结果已是平滑采样点，后续不可再采样一次，否则采样点间距过小会让路缘与宽度出现锯齿
    const sampled = samplePath(raw, 22);
    let run = [];
    const flush = () => {
      if (run.length >= 2) allPaths.push({ pts: run, isMain, key, sampled: true });
      run = [];
    };
    for (const pt of sampled) {
      if (zoneIdAt(pt[0], pt[1]) === zone) {
        run.push(pt);
      } else if (run.length) {
        flush();
      }
    }
    flush();
  }
  for (const item of allPaths) {
    const pts = item.sampled ? item.pts : samplePath(item.pts, 22);
    item.pts = pts;
    item.sampled = true;
    const isMain = item.isMain;
    const ribbon = buildRibbon(pts, {
      halfWidth: isMain ? 1.15 : 0.92,
      lift: 0.06,
      yAt: heightAt,
      material: stoneMat,
      edgeMaterial: edgeMat,
    });
    group.add(ribbon);
  }

  // 沿主路/小径两侧的零散踏石，增加热闹感
  const pebbleGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.08, 7);
  const pebbleMat = new THREE.MeshStandardMaterial({ color: '#f7e7c2', roughness: 0.9 });
  const rng = createRng(31);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, 120);
  const dummy = new THREE.Object3D();
  let pi = 0;
  for (const item of allPaths) {
    const pts = item.pts;
    const stride = Math.max(1, Math.round(pts.length / 90));
    for (let i = 2; i < pts.length - 2 && pi < 120; i += stride) {
      const [x, z] = pts[i];
      const [x2, z2] = pts[i + 1];
      const tx = x2 - x, tz = z2 - z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len, nz = tx / len;
      const side = rng() > 0.5 ? 1 : -1;
      const off = 1.25 + rng() * 0.35;
      const px = x + nx * off * side + rng.range(-0.15, 0.15);
      const pz = z + nz * off * side + rng.range(-0.15, 0.15);
      const s = rng.range(0.55, 1.15);
      dummy.position.set(px, heightAt(px, pz) + 0.02, pz);
      dummy.rotation.set(0, rng() * TAU, 0);
      dummy.scale.set(s, rng.range(0.5, 1.0), s);
      dummy.updateMatrix();
      pebbles.setMatrixAt(pi++, dummy.matrix);
    }
  }
  pebbles.count = pi;
  pebbles.receiveShadow = true;
  pebbles.frustumCulled = false;
  group.add(pebbles);

  return group;
}

function makePavingTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1d9ab';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRng(9);
  // 不规则石板
  for (let i = 0; i < 90; i++) {
    const x = rng() * 256, y = rng() * 256;
    const w = rng.range(18, 42), h = rng.range(14, 30);
    const tint = rng.range(-10, 10);
    ctx.fillStyle = `rgb(${240 + tint}, ${216 + tint}, ${172 + tint})`;
    ctx.beginPath();
    // 圆角矩形
    const r = 5;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,130,80,0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // 草缝点缀
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(150,190,110,0.35)';
    ctx.beginPath();
    ctx.arc(rng() * 256, rng() * 256, rng.range(1, 2.4), 0, TAU);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * 中央广场：同心圆铺装 + 收边 + 中央喷泉 + 花坛
 */
export function createPlaza() {
  const group = new THREE.Group();
  group.name = 'plaza';
  const { x, z, r } = LAYOUT.plaza;
  const y = heightAt(x, z);

  // 圆形铺装（贴地）
  const rings = 12, segs = 72;
  const pos = [], uv = [], col = [], idx = [];
  const c1 = new THREE.Color('#f6e1b3');
  const c2 = new THREE.Color('#f9e9c6');
  const c3 = new THREE.Color('#efd097');
  const c4 = new THREE.Color('#ecc183');

  for (let ri = 0; ri <= rings; ri++) {
    const rr = (ri / rings) * r;
    for (let si = 0; si <= segs; si++) {
      const a = (si / segs) * TAU;
      const px = x + Math.cos(a) * rr;
      const pz = z + Math.sin(a) * rr;
      pos.push(px, heightAt(px, pz) + 0.09, pz);
      uv.push(px * 0.14, pz * 0.14);
      const band = Math.floor((rr / r) * 6) % 2;
      const base = band === 0 ? c1 : c2;
      // 放射状拼花
      const sectors = 24;
      const sector = Math.floor((si / segs) * sectors) % 2;
      const mixCol = sector === 0 ? base : (band === 0 ? c3 : c4);
      const radial = 1 + 0.03 * Math.sin(si * 1.7);
      col.push(mixCol.r * radial, mixCol.g * radial, mixCol.b * radial);
    }
  }
  for (let ri = 0; ri < rings; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = ri * (segs + 1) + si;
      const b = a + segs + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const paving = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, map: makeRadialPaverTexture() }));
  paving.receiveShadow = true;
  paving.renderOrder = 3;
  group.add(paving);

  // 外圈深色收边环
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.1, r + 0.42, 80).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#d3a86c', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  rim.position.set(x, heightAt(x, z) + 0.1, z);
  rim.receiveShadow = true;
  group.add(rim);

  // 花坛：围绕广场边缘的四段弧形花坛
  const beds = createFlowerBeds(x, z, r);
  group.add(beds);

  // 中央喷泉
  group.add(createFountain(x, z, heightAt(x, z)));

  // 碰撞体：花坛各段 + 喷泉水池外沿
  group.userData.colliders = [
    ...(beds.userData.colliders || []),
    { t: 'c', x, z, r: 2.62 },
  ];
  return group;
}

function makeRadialPaverTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8d3a8';
  ctx.fillRect(0, 0, 512, 512);
  // 细板缝网格
  ctx.strokeStyle = 'rgba(150,110,66,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 16; i++) {
    const p = i * 32;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  // 小拼花点
  for (let yy = 16; yy < 512; yy += 64) {
    for (let xx = 16; xx < 512; xx += 64) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(xx, yy, 5, 0, TAU); ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = 8;
  return tex;
}

/** 广场边缘的四段弧形花坛 */
function createFlowerBeds(cx, cz, plazaR) {
  const g = new THREE.Group();
  const rng = createRng(58);
  const colliders = [];
  const bedMat = new THREE.MeshStandardMaterial({ color: '#e9d2a2', roughness: 0.85 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 1 });
  applySurface(bedMat, 'stone');
  const flowerGeo = flowerGeometry();
  const bushGeo = shrubGeometry(715, 7);
  const flowerMats = ['#ff6b8b', '#ffd166', '#ff8a5b', '#ffffff', '#c58bff', '#ff5e5e'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, vertexColors: true, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.05 })
  );
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });

  const arcs = [
    [-2.25, -1.35],
    [-0.85, 0.05],
    [0.55, 1.45],
    [1.95, 2.85],
  ];
  for (const [a0, a1] of arcs) {
    const mid = (a0 + a1) / 2;
    // 避开小径出口：南、西南、北、东方向留口
    const openingAngles = [Math.PI / 2, Math.PI * 0.78, -Math.PI / 2 + 0.25, 0.2];
    let blocked = false;
    for (const o of openingAngles) {
      let d = Math.atan2(Math.sin(mid - o), Math.cos(mid - o));
      if (Math.abs(d) < 0.42) blocked = true;
    }
    if (blocked) continue;

    const rMid = plazaR + 0.72;
    const arcLen = (a1 - a0) * rMid;
    const segs = 10;
    // 花坛基座：一段弯曲的盒子沿弧线排列
    for (let i = 0; i < segs; i++) {
      const a = a0 + ((i + 0.5) / segs) * (a1 - a0);
      const px = cx + Math.cos(a) * rMid;
      const pz = cz + Math.sin(a) * rMid;
      const gy = heightAt(px, pz);
      const curbRot = -a + Math.PI / 2;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(arcLen / segs + 0.08, 0.42, 0.86), bedMat);
      curb.position.set(px, gy + 0.21, pz);
      curb.rotation.y = curbRot;
      curb.castShadow = true;
      curb.receiveShadow = true;
      g.add(curb);
      // 花坛段碰撞体（旋转矩形：hx 沿弧长方向、hz 沿径向）
      colliders.push({ t: 'r', x: px, z: pz, hx: arcLen / segs / 2 + 0.08, hz: 0.44, rot: curbRot });
      const soil = new THREE.Mesh(new THREE.BoxGeometry(arcLen / segs, 0.1, 0.66), soilMat);
      soil.position.set(px, gy + 0.42, pz);
      soil.rotation.y = -a + Math.PI / 2;
      g.add(soil);

      // 花丛
      for (let k = 0; k < 3; k++) {
        const off = rng.range(-0.24, 0.24);
        const fo = rng.range(-arcLen / segs / 2, arcLen / segs / 2);
        const fx = px + Math.cos(a + Math.PI / 2) * fo + Math.cos(a) * off;
        const fz = pz + Math.sin(a + Math.PI / 2) * fo + Math.sin(a) * off;
        const bush = new THREE.Mesh(bushGeo, leafMat);
        bush.position.set(fx, gy + 0.6, fz);
        bush.scale.setScalar(rng.range(0.238, 0.326));
        bush.rotation.y = k * 2.4 + fo;
        bush.castShadow = true;
        g.add(bush);
        for (let f = 0; f < 3; f++) {
          const fl = new THREE.Mesh(flowerGeo, rng.pick(flowerMats));
          fl.position.set(fx + rng.range(-0.17, 0.17), gy + 0.72 + rng.range(0, 0.1), fz + rng.range(-0.17, 0.17));
          fl.rotation.set(0.28 * Math.sin(k + f), f * 2.4 + fo, 0);
          g.add(fl);
        }
      }
    }
  }
  batchStaticParts(g);
  g.userData.colliders = colliders;
  return g;
}

/** 广场中央的三层喷泉（带动态水柱） */
function createFountain(x, z, y) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.name = 'fountain';

  const stone = new THREE.MeshStandardMaterial({ color: '#f7f1e3', roughness: 0.55 });
  const stoneWarm = new THREE.MeshStandardMaterial({ color: '#eddbb8', roughness: 0.65 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#4fd2e6',
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
    emissive: '#1b9fc4',
    emissiveIntensity: 0.18,
  });

  // 外池
  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.52, 44), stoneWarm);
  basinOuter.position.y = 0.26;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  g.add(basinOuter);

  const rimMat = new THREE.MeshStandardMaterial({ color: '#fbf5e8', roughness: 0.5 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.36, 0.12, 10, 48), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.54;
  rim.castShadow = true;
  g.add(rim);

  const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.08, 44), waterMat);
  poolWater.position.y = 0.5;
  g.add(poolWater);

  // 彩色装饰球
  const ballColors = ['#ff6b5e', '#ffd166', '#2ec4b6', '#ff7aa2', '#7d5cf5', '#63c7ff'];
  const ballGeo = new THREE.SphereGeometry(0.15, 16, 12);
  const ballMats = ballColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.15 }));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const ball = new THREE.Mesh(ballGeo, ballMats[i % ballMats.length]);
    ball.position.set(Math.cos(a) * 2.42, 0.68, Math.sin(a) * 2.42);
    ball.castShadow = true;
    g.add(ball);
  }

  // 中柱与两层水盘
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.0, 18), stone);
  column.position.y = 1.45;
  column.castShadow = true;
  g.add(column);

  const dish1 = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 0.58, 0.28, 30), stone);
  dish1.position.y = 2.25;
  dish1.castShadow = true;
  g.add(dish1);
  const water1 = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.92, 0.07, 30), waterMat);
  water1.position.y = 2.37;
  g.add(water1);

  const column2 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.66, 16), stone);
  column2.position.y = 2.72;
  g.add(column2);

  const dish2 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.3, 0.2, 24), stone);
  dish2.position.y = 3.06;
  dish2.castShadow = true;
  g.add(dish2);
  const water2 = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.45, 0.06, 24), waterMat);
  water2.position.y = 3.14;
  g.add(water2);

  // 顶球
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 18, 14),
    new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.2, metalness: 0.6, emissive: '#ffb300', emissiveIntensity: 0.35 })
  );
  finial.position.y = 3.5;
  finial.castShadow = true;
  g.add(finial);

  applySurface(stone, 'stone', { repeat: [3, 1], strength: 0.45 });
  applySurface(stoneWarm, 'stone', { repeat: [2, 1], strength: 0.5 });
  batchStaticParts(g, [poolWater, water1, water2]);

  // 动态水柱（InstancedMesh，抛物线循环）
  const dropGeo = new THREE.SphereGeometry(0.06, 6, 5);
  const dropMat = new THREE.MeshStandardMaterial({
    color: '#e6fbff',
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.9,
    emissive: '#9be9ff',
    emissiveIntensity: 0.45,
  });
  const COUNT = 96;
  const inst = new THREE.InstancedMesh(dropGeo, dropMat, COUNT);
  inst.frustumCulled = false;
  g.add(inst);

  const rng = createRng(77);
  const drops = [];
  for (let i = 0; i < COUNT; i++) {
    const jet = i % 3; // 0 顶层主水柱 1 中层外喷 2 外缘小喷
    drops.push({
      jet,
      a: rng() * TAU,
      phase: rng(),
      speed: rng.range(0.85, 1.15),
      reach: jet === 0 ? rng.range(0.55, 0.95) : jet === 1 ? rng.range(0.55, 1.0) : rng.range(0.15, 0.35),
    });
  }
  const dummy = new THREE.Object3D();

  g.userData.update = (t) => {
    for (let i = 0; i < COUNT; i++) {
      const d = drops[i];
      const cycle = ((t * d.speed + d.phase) % 1);
      let px, py, pz;
      if (d.jet === 0) {
        // 从顶球向四周喷射下落
        py = 3.55 + 2.5 * cycle - 5.6 * cycle * cycle;
        const r = d.reach * cycle * 1.45;
        px = Math.cos(d.a) * r;
        pz = Math.sin(d.a) * r;
      } else if (d.jet === 1) {
        // 中层水盘向外
        py = 2.42 + 1.9 * cycle - 5.2 * cycle * cycle;
        const r = 0.3 + (0.78 + d.reach) * cycle;
        px = Math.cos(d.a) * r;
        pz = Math.sin(d.a) * r;
      } else {
        // 外池边缘小喷泉
        py = 0.55 + 1.5 * cycle - 4.4 * cycle * cycle;
        const r = 2.25;
        px = Math.cos(d.a) * r;
        pz = Math.sin(d.a) * r;
      }
      const alive = py > 0.5 ? 1 : 0;
      dummy.position.set(px, Math.max(0.5, py), pz);
      dummy.scale.setScalar(alive * (0.85 + 0.35 * (1 - cycle)));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  return g;
}

export { heightAt };
