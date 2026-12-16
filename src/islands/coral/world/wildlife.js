import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { heightAt } from '../terrain.js';
import { LAYOUT } from '../layout.js';
import { zoneIdAt } from '../zoneMap.js';

/* ================================================================== */
/*  轻量环境动态：盘旋海鸥 + 花丛/广场蝴蝶（纯几何，无贴图，低成本）       */
/* ================================================================== */

export function createWildlife({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'wildlife';

  /* ---------------- 海鸥：8 只绕岛中空盘旋（小型 V 形海鸟） ---------------- */
  const gulls = [];
  const wingMat = new THREE.MeshStandardMaterial({ color: '#e9e3d4', roughness: 0.9, side: THREE.DoubleSide });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#8d939c', roughness: 0.9, side: THREE.DoubleSide });
  const wingGeo = new THREE.PlaneGeometry(0.62, 0.2);
  wingGeo.translate(0.31, 0, 0);
  const bodyGeo = new THREE.SphereGeometry(0.09, 8, 6);
  bodyGeo.scale(0.7, 0.6, 1.6);
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#ded8c8', roughness: 0.9 });
  const gullZones = new Set(['arrival', 'lighthouse', 'east', 'harbor', 'wheel']);
  const buildGulls = !zone || gullZones.has(zone);
  for (let i = 0; i < (buildGulls ? 8 : 0); i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    g.add(body);
    const lw = new THREE.Mesh(wingGeo, wingMat);
    lw.rotation.z = 0.26; g.add(lw);
    const rw = new THREE.Mesh(wingGeo, wingMat);
    rw.rotation.y = Math.PI; rw.rotation.z = -0.26; g.add(rw);
    // 翼尖深色
    const tipL = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.16), tipMat);
    tipL.position.set(0.57, 0, 0); g.add(tipL);
    const tipR = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.16), tipMat);
    tipR.position.set(-0.57, 0, 0); g.add(tipR);
    const r = 18 + (i % 4) * 8;
    const a0 = (i / 8) * TAU + (i % 3) * 0.4;
    const h = 13 + (i % 5) * 2.2;
    const speed = 0.055 + (i % 3) * 0.012;
    const dir = i % 2 ? 1 : -1;
    g.position.set(Math.cos(a0) * r, h, Math.sin(a0) * r);
    g.scale.setScalar(0.78 + (i % 3) * 0.12);
    group.add(g);
    gulls.push({ g, r, a0, h, speed, dir, phase: i * 1.7, lw, rw });
  }

  /* ---------------- 蝴蝶：12 只沿花丛/广场低空飞舞 ---------------- */
  const spots = [
    [LAYOUT.plaza.x + 2.4, LAYOUT.plaza.z - 1.2],
    [LAYOUT.plaza.x - 2.2, LAYOUT.plaza.z + 2.6],
    [-6.4, 4.2], [-9.2, 0.6], [4.8, 13.2], [-4.4, 14.0],
    [7.6, 8.2], [-8.0, 8.4], [13.2, 15.2], [-6.0, -9.8], [1.4, -12.4], [11.6, 21.4],
    // 外扩大草坪与花海草甸的蝴蝶
    [-33.8, 17.0], [-36.4, 21.8], [-40.6, 20.4], [-29.6, 18.0],
    [21.4, -25.0], [24.6, -17.0], [28.4, -12.2], [30.0, 4.6],
  ];
  const bfColors = ['#ffd166', '#ff8fb1', '#9bd7ff', '#ffffff', '#ffb37a', '#c9b8ff'];
  const butterflies = [];
  const wingGeoB = new THREE.PlaneGeometry(0.16, 0.13);
  wingGeoB.translate(0.08, 0, 0);
  const wingGeoB2 = wingGeoB.clone();
  wingGeoB2.rotateX(Math.PI * 0.5);
  for (let i = 0; i < spots.length; i++) {
    const [x, z] = spots[i];
    if (zone && zoneIdAt(x, z) !== zone) continue;
    const gy = heightAt(x, z);
    const col = bfColors[i % bfColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 5), new THREE.MeshBasicMaterial({ color: '#3a2a1c' }));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const wl = new THREE.Mesh(wingGeoB, mat);
    wl.position.x = 0.02; g.add(wl);
    const wr = new THREE.Mesh(wingGeoB, mat);
    wr.position.x = -0.02; wr.rotation.y = Math.PI; g.add(wr);
    g.position.set(x, gy + 0.7, z);
    group.add(g);
    butterflies.push({
      g, x, z, gy, wl, wr,
      phase: i * 1.31, r: 0.7 + (i % 4) * 0.35,
      speed: 0.55 + (i % 3) * 0.22,
      lift: 0.5 + (i % 3) * 0.18,
    });
  }

  const dummy = new THREE.Object3D();
  void dummy;

  function update(t, dt) {
    for (const q of gulls) {
      q.a0 += q.speed * q.dir * dt;
      const x = Math.cos(q.a0) * q.r;
      const z = Math.sin(q.a0) * q.r;
      const y = q.h + Math.sin(t * 0.5 + q.phase) * 0.8;
      q.g.position.set(x, y, z);
      // 沿圆切线朝向
      const heading = Math.atan2(-Math.sin(q.a0) * q.dir, Math.cos(q.a0) * q.dir);
      q.g.rotation.set(0, heading, 0);
      q.g.rotateZ(-q.dir * 0.16);
      // 拍翅
      const flap = Math.sin(t * 6.5 + q.phase) * 0.55;
      q.lw.rotation.z = 0.26 + flap;
      q.rw.rotation.z = -(0.26 + flap);
    }
    for (const b of butterflies) {
      const ph = t * b.speed + b.phase;
      const bx = b.x + Math.cos(ph) * b.r + Math.sin(ph * 1.7) * 0.3;
      const bz = b.z + Math.sin(ph * 1.3) * b.r * 0.8;
      const by = b.gy + 0.65 + Math.sin(ph * 2.1) * b.lift * 0.5 + 0.25;
      b.g.position.set(bx, Math.max(b.gy + 0.35, by), bz);
      b.g.rotation.y = -ph * 0.9;
      const wf = Math.sin(t * 18 + b.phase) * 0.9 + 0.35;
      b.wl.rotation.z = wf;
      b.wr.rotation.z = -wf;
    }
  }

  return { group, update, gulls, butterflies };
}
