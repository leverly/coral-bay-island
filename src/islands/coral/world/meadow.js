import { batchStaticParts } from './props.js';
import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { heightAt } from '../terrain.js';
import { woodTexture } from '../../../shared/core/materials.js';
import { createRng } from '../../../shared/core/rng.js';

/* ================================================================== */
/*  外扩大草坪的漫步设施：观景亭、风车、野餐台、长椅、风车花田            */
/*  - 西南漫游大草坪（westMeadow）：木亭 + 秋千长椅 + 野餐台 + 野花       */
/*  - 东北花海草甸（northMeadow）：小风车 + 花海 + 野餐台 + 小木椅        */
/*  - 全部带碰撞体，供步行碰撞与游客避障共用                             */
/* ================================================================== */

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts });

function buildGazebo(x, z) {
  const g = new THREE.Group();
  const y = heightAt(x, z);
  g.position.set(x, y, z);
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#b07a4e', '#7a4d2c', { grain: 2.2 }), roughness: 0.85 });
  const roof = std('#ff7a59', { roughness: 0.65 });
  const cream = std('#fff3df', { roughness: 0.7 });
  const R = 2.35;
  // 圆形地台
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.12, 0.24, 24), wood);
  deck.position.y = 0.12;
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);
  // 6 根立柱
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.32;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.45, 8), cream);
    post.position.set(Math.cos(a) * (R - 0.26), 1.45, Math.sin(a) * (R - 0.26));
    post.castShadow = true;
    g.add(post);
  }
  // 环形座凳
  const seat = new THREE.Mesh(new THREE.TorusGeometry(R - 0.44, 0.14, 8, 28), wood);
  seat.rotation.x = Math.PI / 2;
  seat.position.y = 0.62;
  g.add(seat);
  // 锥顶 + 顶部小尖饰
  const cap = new THREE.Mesh(new THREE.ConeGeometry(R + 0.28, 1.15, 8), roof);
  cap.position.y = 3.25;
  cap.castShadow = true;
  g.add(cap);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), std('#ffd166', { roughness: 0.35, metalness: 0.4 }));
  finial.position.y = 3.9;
  g.add(finial);
  // 檐下小灯
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffc45e', emissiveIntensity: 1.5, roughness: 0.4 })
  );
  lamp.position.y = 2.72;
  g.add(lamp);
  batchStaticParts(g);
  return { group: g, collider: { t: 'c', x, z, r: R + 0.12 } };
}

function buildWindmill(x, z) {
  const g = new THREE.Group();
  const y = heightAt(x, z);
  g.position.set(x, y, z);
  const tower = std('#fff6e6', { roughness: 0.75 });
  const accent = std('#2ec4b6', { roughness: 0.65 });
  const roofMat = std('#e6483d', { roughness: 0.65 });
  const wood = std('#9a6a44', { roughness: 0.85 });
  // 塔身（上窄下宽）
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 3.4, 14), tower);
  base.position.y = 1.7;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  // 彩色腰线
  for (const [yy, rr] of [[0.55, 1.42], [1.85, 1.22]]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.02, rr + 0.06, 0.16, 14), accent);
    band.position.y = yy;
    g.add(band);
  }
  // 门与小窗（朝南）
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.12), wood);
  door.position.set(0, 0.78, 1.32);
  g.add(door);
  const win = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 16),
    new THREE.MeshStandardMaterial({ color: '#ffe6a8', emissive: '#ffb84d', emissiveIntensity: 0.9, roughness: 0.35 })
  );
  win.position.set(0, 2.35, 1.06);
  win.rotation.x = -0.18;
  g.add(win);
  // 红顶
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.28, 1.15, 14), roofMat);
  roof.position.y = 3.95;
  roof.castShadow = true;
  g.add(roof);
  // 风车叶轮（绕 z 轴张开的 4 片木叶，绕 z 轴旋转）
  const hub = new THREE.Group();
  hub.position.set(0, 3.25, 1.32);
  g.add(hub);
  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), std('#ffd166', { roughness: 0.35, metalness: 0.35 }));
  hub.add(hubCap);
  const bladeMat = std('#fff8ea', { roughness: 0.7 });
  const sparMat = std('#a86f45', { roughness: 0.85 });
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i / 4) * TAU;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.5, 0.07), sparMat);
    spar.position.y = 1.3;
    arm.add(spar);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.55, 0.04), bladeMat);
    sail.position.set(0.24, 1.68, 0.02);
    sail.castShadow = true;
    arm.add(sail);
    hub.add(arm);
  }
  return {
    group: g,
    collider: { t: 'c', x, z, r: 1.75 },
    update(t) { hub.rotation.z = t * 0.75; },
  };
}

function buildSwingBench(x, z, rot, colliders) {
  const g = new THREE.Group();
  const y = heightAt(x, z);
  g.position.set(x, y, z);
  g.rotation.y = rot;
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#b07a4e', '#7a4d2c', { grain: 2.2 }), roughness: 0.85 });
  const iron = std('#2f3a45', { roughness: 0.5, metalness: 0.4 });
  // 秋千木架（两 A 字脚 + 横梁 + 吊链木板座）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.25, 0.11), iron);
      leg.position.set(sx * 0.92, 1.06, sz * 0.48);
      leg.rotation.x = sz * 0.36;
      leg.rotation.z = sx * 0.1;
      leg.castShadow = true;
      g.add(leg);
    }
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.35, 8), iron);
  beam.rotation.z = Math.PI / 2;
  beam.position.y = 2.16;
  beam.castShadow = true;
  g.add(beam);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.36), wood);
  seat.position.set(0, 0.62, 0.1);
  seat.castShadow = true;
  g.add(seat);
  for (const sx of [-0.38, 0.38]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 5), iron);
    chain.position.set(sx, 1.38, 0.1);
    g.add(chain);
  }
  colliders.push({ t: 'r', x, z, hx: 1.2, hz: 0.6, rot });
  batchStaticParts(g);
  return g;
}

function buildPicnicTable(x, z, rot, colliders) {
  const g = new THREE.Group();
  const y = heightAt(x, z);
  g.position.set(x, y, z);
  g.rotation.y = rot;
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#b88050', '#7d502b', { grain: 2.4 }), roughness: 0.86 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.8), wood);
  top.position.y = 0.78;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  for (const sz of [-1, 1]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.28), wood);
    bench.position.set(0, 0.45, sz * 0.62);
    bench.castShadow = true;
    g.add(bench);
    for (const sx of [-0.62, 0.62]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.8, 0.7), wood);
      leg.position.set(sx, 0.4, sz * 0.28);
      leg.rotation.x = sz * 0.22;
      leg.castShadow = true;
      g.add(leg);
    }
  }
  // 桌面小杯子点缀
  const cupMat = std('#fff8ea', { roughness: 0.5 });
  for (const [cx, cz, col] of [[-0.45, -0.16, '#ff8a5b'], [0.35, 0.18, '#63c7ff']]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.12, 8), std(col, { roughness: 0.5 }));
    cup.position.set(cx, 0.89, cz);
    g.add(cup);
  }
  colliders.push({ t: 'r', x, z, hx: 0.9, hz: 0.78, rot });
  batchStaticParts(g);
  return g;
}

function buildBench(x, z, rot, colliders) {
  const g = new THREE.Group();
  const y = heightAt(x, z);
  g.position.set(x, y, z);
  g.rotation.y = rot;
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture('#b07a4e', '#7a4d2c'), roughness: 0.82 });
  const iron = std('#2f3a45', { roughness: 0.5, metalness: 0.4 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 0.48), wood);
  seat.position.y = 0.5;
  seat.castShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.08), wood);
  back.position.set(0, 0.84, -0.22);
  back.rotation.x = -0.15;
  back.castShadow = true;
  g.add(back);
  for (const sx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.44), iron);
    leg.position.set(sx, 0.25, 0);
    g.add(leg);
  }
  colliders.push({ t: 'r', x, z, hx: 0.85, hz: 0.34, rot });
  batchStaticParts(g);
  return g;
}

/** 野花 / 风车花田：InstancedMesh 花球 + 细茎，按颜色三组批量渲染 */
function addWildflowers(group, rng, { cx, cz, radius, count, palette = ['#ff6b8b', '#ffd166', '#ff8a5b', '#ffffff', '#c58bff', '#ff5e5e', '#ffb3d1'] }) {
  const stemGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.34, 5);
  stemGeo.translate(0, 0.17, 0);
  const headGeo = new THREE.SphereGeometry(0.075, 7, 6);
  const stemMat = std('#3f7a3f', { roughness: 0.9 });
  const stemIM = new THREE.InstancedMesh(stemGeo, stemMat, count);
  const byColor = palette.map((c) => ({ mat: std(c, { roughness: 0.55, emissive: c, emissiveIntensity: 0.16 }), list: [] }));
  const dummy = new THREE.Object3D();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * radius;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const y = heightAt(x, z);
    if (y < 0.7) continue;
    const s = rng.range(0.75, 1.35);
    dummy.position.set(x, y, z);
    dummy.rotation.set(rng.range(-0.12, 0.12), rng() * TAU, rng.range(-0.12, 0.12));
    dummy.scale.set(1, s, 1);
    dummy.updateMatrix();
    stemIM.setMatrixAt(n, dummy.matrix);
    byColor[rng.int(0, byColor.length - 1)].list.push({ x, y: y + 0.34 * s, z, s });
    n++;
  }
  stemIM.count = n;
  stemIM.frustumCulled = false;
  group.add(stemIM);
  for (const grp of byColor) {
    if (!grp.list.length) continue;
    const im = new THREE.InstancedMesh(headGeo, grp.mat, grp.list.length);
    grp.list.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.frustumCulled = false;
    group.add(im);
  }
}

/** 小风车（插在草坪/花田里的彩色纸风车，随风旋转） */
function buildPinwheels(group, rng, spots, colliders) {
  const colors = ['#ff6b8b', '#ffd166', '#2ec4b6', '#63c7ff', '#ff9f43', '#9b6bff'];
  const wheels = [];
  spots.forEach(([x, z], i) => {
    const y = heightAt(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.15, 6), std('#fff8ea', { roughness: 0.7 }));
    pole.position.set(x, y + 0.57, z);
    group.add(pole);
    const hub = new THREE.Group();
    hub.position.set(x, y + 1.12, z);
    const col = colors[i % colors.length];
    for (let k = 0; k < 4; k++) {
      const holder = new THREE.Group();
      holder.rotation.z = (k / 4) * TAU;
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.3, 3), std(k % 2 ? col : '#fff8ea', { roughness: 0.55 }));
      b.rotation.z = -Math.PI / 2;
      b.position.set(0.18, 0, 0.02);
      holder.add(b);
      hub.add(holder);
    }
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), std('#ffd166', { roughness: 0.4, metalness: 0.3 }));
    hub.add(pin);
    group.add(hub);
    wheels.push({ hub, ph: rng() * TAU, speed: rng.range(1.6, 2.6) });
    colliders.push({ t: 'c', x, z, r: 0.18 });
  });
  return wheels;
}

export function createMeadowProps({ zone = null } = {}) {
  const group = new THREE.Group();
  group.name = 'meadowProps';
  const colliders = [];
  const wheels = [];
  const updates = [];
  const rng = createRng(9204);

  if (!zone || zone === 'westMeadow') {
    const gazebo = buildGazebo(-33.6, 18.0);
    group.add(gazebo.group);
    colliders.push(gazebo.collider);

    group.add(buildSwingBench(-42.5, 13.5, 0.15, colliders));
    group.add(buildPicnicTable(-36.8, 21.6, 0.35, colliders));
    group.add(buildPicnicTable(-29.6, 18.6, -0.55, colliders));
    group.add(buildBench(-31.2, 22.4, 2.2, colliders));
    group.add(buildBench(-30.0, 15.5, 1.35, colliders));

    // 野花：在草坪内圈与环路外侧点缀成片
    addWildflowers(group, rng, { cx: -36.6, cz: 24.8, radius: 3.4, count: 110 });
    addWildflowers(group, rng, { cx: -44.6, cz: 12.4, radius: 3.4, count: 110 });
    addWildflowers(group, rng, { cx: -25.4, cz: 12.0, radius: 2.2, count: 70 });
    addWildflowers(group, rng, { cx: -34.8, cz: 14.6, radius: 2.0, count: 60 });

    wheels.push(...buildPinwheels(group, rng, [
      [-34.0, 14.0], [-40.5, 26.0], [-25.0, 21.5], [-42.5, 20.5], [-32.5, 13.0],
    ], colliders));
  }

  if (!zone || zone === 'northMeadow') {
    const mill = buildWindmill(18.4, -13.2);
    group.add(mill.group);
    colliders.push(mill.collider);
    updates.push(mill.update);

    group.add(buildPicnicTable(24.6, -17.2, 0.3, colliders));
    group.add(buildPicnicTable(28.2, -12.0, -0.45, colliders));
    group.add(buildBench(20.5, -16.0, -0.35, colliders));
    group.add(buildBench(30.8, -7.8, 0.15, colliders));
    group.add(buildBench(26.4, 4.6, 1.25, colliders));
    group.add(buildBench(14.5, -11.5, -0.25, colliders));
    group.add(buildSwingBench(16.5, -22.5, -0.55, colliders));

    // 花海：东北草甸中央与环线南侧的成片野花 + 粉色花带
    addWildflowers(group, rng, { cx: 21.4, cz: -25.4, radius: 3.6, count: 170 });
    addWildflowers(group, rng, { cx: 27.6, cz: -16.2, radius: 2.6, count: 110 });
    addWildflowers(group, rng, { cx: 22.4, cz: -9.4, radius: 2.8, count: 110 });
    addWildflowers(group, rng, { cx: 30.2, cz: -1.0, radius: 2.4, count: 90, palette: ['#ff8fb1', '#ffd166', '#ffffff', '#c58bff', '#ff6b8b'] });
    addWildflowers(group, rng, { cx: 14.6, cz: -19.6, radius: 2.0, count: 60 });

    wheels.push(...buildPinwheels(group, rng, [
      [13.0, -17.5], [23.5, -20.0], [29.5, -21.0], [28.5, 3.0], [25.0, 9.5],
    ], colliders));
  }

  // 统一更新风车叶轮（每帧由 updatables 驱动）
  group.userData.update = (t) => {
    for (const u of updates) u(t);
    for (const w of wheels) w.hub.rotation.z = t * w.speed + w.ph;
  };
  group.userData.colliders = colliders;
  group.userData.wheels = wheels;
  return group;
}
