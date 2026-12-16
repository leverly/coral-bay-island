import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';
import { zoneIdAt } from '../world/zoneMap.js';

/* ================================================================== */
/*  金色海星收集物：散落在小径、广场与海滩上的 12 只发光海星            */
/* ================================================================== */

export const STARFISH_SPOTS = [
  [11.8, 22.2],   // 入口沙滩
  [2.9, 12.0],    // 广场南侧
  [3.4, 7.6],     // 广场东侧
  [-3.3, 10.2],   // 广场西侧
  [-1.5, 13.6],   // 广场西南
  [-6.4, 4.6],    // 西侧环路
  [-11.8, -1.8],  // 西侧帐篷区
  [-8.2, 13.0],   // 摩天轮小径
  [-9.4, -9.6],   // 北岬西侧
  [-6.2, -11.5],  // 旋转木马旁
  [0.9, -12.6],   // 大摆锤小径
  [13.2, 15.8],   // 东侧海滩
];

function makeStarGeo() {
  const shape = new THREE.Shape();
  const points = 5, outer = 0.36, inner = 0.16;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  return geo;
}

export function createCollectibles(scene, takenIndices = [], onPickup, { zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'starfish';
  scene.add(group);

  const starGeo = makeStarGeo();
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffd23f',
    emissive: '#ff9f1c',
    emissiveIntensity: 0.8,
    roughness: 0.3,
    metalness: 0.4,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#ffe27a',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const haloGeo = new THREE.RingGeometry(0.46, 0.62, 32);
  haloGeo.rotateX(-Math.PI / 2);

  const takenSet = new Set(takenIndices);
  const allItems = STARFISH_SPOTS.map(([x, z], i) => {
    if (zone && zoneIdAt(x, z) !== zone) return null;
    const g = new THREE.Group();
    const gy = heightAt(x, z);
    g.position.set(x, gy + 1.05, z);
    const star = new THREE.Mesh(starGeo, starMat);
    star.castShadow = true;
    star.rotation.x = -0.12;
    g.add(star);
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.y = -0.78;
    g.add(halo);
    const taken = takenSet.has(i);
    g.visible = !taken;
    group.add(g);
    return { index: i, x, z, y: gy, group: g, star, halo, phase: i * 1.37, taken, popT: taken ? 1 : 0 };
  });
  const items = allItems.filter(Boolean);
  const globalTotal = STARFISH_SPOTS.length;

  // 拾取时的地面扩散光环（对象池）
  const bursts = [];
  const burstGeo = new THREE.RingGeometry(0.5, 0.72, 32);
  burstGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(
      burstGeo,
      new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    m.visible = false;
    m.renderOrder = 6;
    group.add(m);
    bursts.push({ mesh: m, life: 0 });
  }
  let burstCursor = 0;

  function startBurst(x, z, gy) {
    const b = bursts[burstCursor];
    burstCursor = (burstCursor + 1) % bursts.length;
    b.life = 1;
    b.mesh.visible = true;
    b.mesh.position.set(x, gy + 0.22, z);
    b.mesh.scale.setScalar(0.4);
    b.mesh.material.opacity = 0.9;
  }

  function update(dt, t, playerPos) {
    for (const it of items) {
      if (it.taken) {
        if (it.popT < 1) {
          it.popT = Math.min(1, it.popT + dt * 2.2);
          const k = it.popT;
          it.group.visible = true;
          it.group.scale.setScalar(Math.max(0.0001, (1 - k) * (1 + 0.55 * Math.sin(k * Math.PI))));
          it.group.position.y = it.y + 1.05 + k * 1.5;
          it.star.rotation.y += dt * 9;
          if (k >= 1) it.group.visible = false;
        } else if (it.group.visible) {
          it.group.visible = false;
        }
        continue;
      }
      it.group.visible = true;
      it.group.position.y = it.y + 1.05 + Math.sin(t * 2.1 + it.phase) * 0.16;
      it.star.rotation.y = t * 1.7 + it.phase;
      it.halo.scale.setScalar(1 + Math.sin(t * 3.0 + it.phase) * 0.09);
      if (playerPos) {
        const d = Math.hypot(playerPos.x - it.x, playerPos.z - it.z);
        if (d < 1.35) {
          it.taken = true;
          it.popT = 0.0001;
          startBurst(it.x, it.z, it.y);
          if (onPickup) onPickup(it.index, it);
        }
      }
    }
    for (const b of bursts) {
      if (b.life > 0) {
        b.life = Math.max(0, b.life - dt * 1.8);
        const k = 1 - b.life;
        b.mesh.scale.setScalar(0.4 + k * 2.4);
        b.mesh.material.opacity = 0.9 * b.life;
        if (b.life <= 0) b.mesh.visible = false;
      }
    }
  }

  function nearestUntaken(pos) {
    let best = null, bd = Infinity;
    for (const it of items) {
      if (it.taken) continue;
      const d = Math.hypot(pos.x - it.x, pos.z - it.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  function resetAll() {
    for (const it of items) {
      it.taken = false;
      it.popT = 0;
      it.group.visible = true;
      it.group.scale.setScalar(1);
    }
  }

  function markTaken(list) {
    const set = new Set(list);
    for (const it of items) {
      it.taken = set.has(it.index);
      it.popT = it.taken ? 1 : 0;
      it.group.visible = !it.taken;
      it.group.scale.setScalar(1);
    }
  }

  return {
    group,
    items,
    total: globalTotal,
    update,
    nearestUntaken,
    resetAll,
    markTaken,
    get remaining() { return items.filter((it) => !it.taken).length; },
  };
}
