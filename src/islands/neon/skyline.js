import { model, batchModels } from '../../shared/island-kit/library.js';
import * as THREE from 'three';
import { canvasTex, uniqueMat } from '../../shared/island-kit/kit.js';
import { makeLabelTexture } from '../../shared/island-kit/index.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { createRng } from '../../shared/core/rng.js';

// 一格玻璃的室内遮挡与顶灯遮罩。只有亮着灯的房间使用 emissiveMap。
function glazing(lit) {
  const map = canvasTex(`neon-glazing-${lit}`, 128, 128, ctx => {
    const gradient = ctx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, '#303745'); gradient.addColorStop(0.12, lit ? '#faf0da' : '#acbed2');
    gradient.addColorStop(0.66, lit ? '#baa394' : '#758da9'); gradient.addColorStop(1, '#384452');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(14,23,40,0.45)';
    ctx.fillRect(0, 0, 9, 128); ctx.fillRect(120, 0, 8, 128);
    ctx.fillRect(8, 112, 112, 12);
    if (lit) {
      ctx.fillStyle = '#fff6de'; ctx.fillRect(24, 16, 80, 5);
      ctx.fillStyle = 'rgba(29,38,55,0.32)';
      for (let y = 25; y < 65; y += 6) ctx.fillRect(0, y, 128, 2);
      ctx.fillRect(18, 94, 51, 21); ctx.fillRect(93, 84, 30, 32);
    }
  });
  return uniqueMat('#ffffff', { map, roughness: lit ? 0.24 : 0.13, metalness: lit ? 0.18 : 0.48,
    envMapIntensity: 1.6, ...(lit ? { emissiveMap: map, emissive: '#ffdfb2', emissiveIntensity: 0.44 } : {}) });
}

// 玻璃、龙骨、楼板和支撑跨楼实例化，不为每扇窗创建场景节点。
export function createSkyline(city, heightAt, rng, accents, beacons) {
  const metal = applySurface(uniqueMat('#ffffff', { roughness: 0.43, metalness: 0.55 }), 'metal', { strength: 0.48 });
  const concrete = applySurface(uniqueMat('#b0bdc9', { roughness: 0.85 }), 'stone', { repeat: [2, 1], strength: 0.67 });
  const glass = glazing(false), office = glazing(true);
  const box = new THREE.BoxGeometry(), pane = new THREE.PlaneGeometry();
  const beacon = new THREE.SphereGeometry(0.072, 8, 5);
  const paint = ['#82bbce', '#9f9cc7', '#75b9b9'];
  const trim = ['#abbac6', '#b8b2c0', '#9fbebd'];
  const graphite = '#354457', gasket = '#182637';
  const batches = new Map();
  const part = new THREE.Object3D();
  function place(frame, material, color, x, y, z, w, h, d, geometry = box) {
    if (!batches.has(material)) batches.set(material, { geometry, items: [] });
    part.position.set(x, y, z); part.scale.set(w, h, d); part.updateMatrix();
    batches.get(material).items.push([new THREE.Matrix4().multiplyMatrices(frame, part.matrix), color]);
  }
  function tier(frame, width, depth, bottom, height, style, rand) {
    const count = Math.max(1, Math.round(height / 1.32)), floor = height / count;
    const mid = bottom + height * 0.5;
    // 深色内衬后退，窗间墙、层间防火板和压盖各自出挑。
    place(frame, metal, gasket, 0, mid, 0, width - 0.052, height, depth - 0.052);
    for (let i = 0; i < count; i++) {
      const y = bottom + i * floor;
      place(frame, metal, graphite, 0, y + 0.11, 0, width + 0.042, 0.2, depth + 0.042);
      place(frame, metal, trim[style], 0, y + 0.024, 0, width + 0.09, 0.047, depth + 0.09);
    }
    for (let side = 0; side < 4; side++) {
      const face = frame.clone().multiply(new THREE.Matrix4().makeRotationY(side * Math.PI / 2));
      const span = side % 2 ? depth : width, front = (side % 2 ? width : depth) / 2;
      const bays = Math.max(2, Math.round(span / 0.74)), pitch = span / bays;
      for (let j = 0; j < bays; j++) {
        const x = -span * 0.5 + j * pitch;
        place(face, metal, j ? '#68798a' : trim[style], x, mid, front, j ? 0.043 : 0.092, height, j ? 0.069 : 0.098);
        for (let i = 0; i < count; i++) {
          const lit = rand() < 0.19;
          const color = new THREE.Color(lit ? '#f7e6cc' : paint[style]).multiplyScalar(rand.range(0.64, 1.12));
          place(face, lit ? office : glass, color, x + pitch / 2, bottom + i * floor + (floor + 0.2) / 2,
            front - 0.009, pitch - 0.036, floor - 0.24, 1, pane);
        }
      }
    }
    const roofY = bottom + height;
    place(frame, metal, graphite, 0, roofY + 0.052, 0, width + 0.12, 0.104, depth + 0.12);
    place(frame, metal, trim[style], 0, roofY + 0.122, 0, width + 0.076, 0.036, depth + 0.076);
    return roofY + 0.14;
  }
  function tower(x, z, w, d, h, opts) {
    const base = heightAt(x, z) - 0.4;
    const frame = new THREE.Matrix4().makeRotationY(opts.yaw).setPosition(x, base, z);
    // 立面灯光用独立种子，窗格数量不影响后续楼栋位置和碰撞体。
    const rand = createRng((x * 17771 + z * 6731) | 0);
    const accent = accents[opts.trim ?? rng.int(0, 2)], style = rng.int(0, 2);
    let footing = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const point = new THREE.Vector3(sx * w * 0.57, 0, sz * d * 0.57).applyMatrix4(frame);
      footing = Math.min(footing, heightAt(point.x, point.z) - base - 0.16);
    }
    place(frame, concrete, '#8694a6', 0, (footing + 0.62) / 2, 0, w * 1.14, 0.62 - footing, d * 1.14);
    place(frame, metal, graphite, 0, 0.95, 0, w * 0.96, 0.68, d * 0.96);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      place(frame, metal, trim[style], sx * w * 0.49, 0.95, sz * d * 0.49, 0.16, 0.7, 0.16);
    }
    place(frame, metal, graphite, 0, 1.335, 0, w * 1.16, 0.13, d * 1.16);
    place(frame, accent, '#ffffff', 0, 1.35, 0, w * 1.16 + 0.013, 0.027, d * 1.16 + 0.013);
    let roof = tier(frame, w, d, 1.4, h, style, rand);
    if (h > 7 && rng() > 0.3) {
      w *= 0.66; d *= 0.66;
      roof = tier(frame, w, d, roof, 1.6 + rng() * 2.6, style, rand);
    }
    // 设备机房、百叶、天线和标牌都以最后一层的实际轮廓定位。
    place(frame, metal, graphite, 0, roof + 0.18, -d * 0.12, w * 0.54, 0.36, d * 0.46);
    for (let j = 0; j < 3; j++) place(frame, metal, trim[style], 0, roof + 0.07 + j * 0.104, -d * 0.12, w * 0.56, 0.03, d * 0.49);
    if (rng() > 0.25) {
      const antenna = 1.25 + rng() * 1.25;
      place(frame, metal, trim[style], 0, roof + 0.36 + antenna / 2, -d * 0.12, 0.085, antenna, 0.085);
      place(frame, beacons[rng.int(0, 2)], '#ffffff', 0, roof + 0.36 + antenna, -d * 0.12, 1, 1, 1, beacon);
    }
    if (rng() > 0.45) place(frame, accent, '#ffffff', -w * 0.5, roof + 0.056, 0, 0.128, 0.035, d * 0.9);
    const crown = h > 8 && !opts.billboard ? model('Crown') : null;
    if (crown) {
      crown.position.set(0, roof, 0).applyMatrix4(frame);
      crown.scale.set(w * .93, Math.min(8, h * (.24 + .11 * style)), d * .93);
      crown.rotation.y = opts.yaw;
      city.add(crown);
    }
    if (opts.billboard) {
      const { billboard, bbBg: bg, bbFg: fg, bbIcon: icon, bbBorder: border } = opts;
      const map = makeLabelTexture(billboard, { bg, fg, icon, border, w: 512, h: 128 });
      const y = roof + 0.41 + w * 0.125;
      for (const sign of [-1, 1]) place(frame, metal, trim[style], w * 0.36 * sign, roof + 0.24, -d * 0.36, 0.06, 0.48, 0.06);
      place(frame, metal, gasket, 0, y, -d * 0.36, w, w * 0.25 + 0.08, 0.074);
      const board = new THREE.Mesh(pane, uniqueMat('#ffffff', { map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.52 }));
      board.position.set(0, y, -d * 0.36 - 0.042).applyMatrix4(frame);
      board.rotation.y = opts.yaw + Math.PI;
      board.scale.set(w - 0.08, w * 0.25, 1);
      city.add(board);
    }
  }
  function finish() {
    const tint = new THREE.Color();
    for (const [material, { geometry, items }] of batches) {
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      items.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, tint.set(color));
      });
      mesh.castShadow = material === metal || material === concrete;
      mesh.receiveShadow = true;
      city.add(mesh);
    }
    batchModels(city);
    batches.clear();
  }
  return { tower, finish };
}
