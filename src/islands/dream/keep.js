import { model } from '../../shared/island-kit/library.js';
import * as T from 'three';
import { canvasTex, M, stoneBrickTexture } from '../../shared/island-kit/kit.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { box, part, slate, gold, ivory, ice } from './paths.js';

const tau = Math.PI * 2;
const blue = M('#324579', { roughness: 0.36, metalness: 0.23 });
const brass = M('#f3c470', { metalness: 0.51, roughness: 0.28, emissive: '#673609', emissiveIntensity: 0.42 });
const stone = M('#9081b2', { roughness: 0.84 });

export function lancet(w, h) {
  const a = w / 2;
  const shape = new T.Shape();
  shape.moveTo(-a, 0);
  shape.lineTo(a, 0);
  shape.lineTo(a, h - w);
  shape.quadraticCurveTo(a, h - w * 0.45, 0, h);
  shape.quadraticCurveTo(-a, h - w * 0.45, -a, h - w);
  shape.closePath();
  return shape;
}

function tiledSpire(g, x, y, z, r, roof) {
  const edge = [
    [1.16, -0.21],
    [1.34, -0.074],
    [1.36, 0],
    [1.32, 0.078],
    [1.17, 0.18],
    [0.976, 0.42],
    [0.681, 0.954],
    [0.422, 1.55],
    [0.228, 2.178],
    [0.105, 2.787],
    [0.034, 3.14],
  ];
  const lines = edge.map(([u, v]) => new T.Vector2(r * u, v));
  const geo = new T.LatheGeometry(lines, 32);
  const uv = geo.attributes.uv;
  for (let j = 0; j < uv.count; j++) uv.setY(j, (lines[j % lines.length].y + 0.21) / 3.35);
  part(g, geo, roof, x, y, z);
  for (const [k, t] of [
    [2, 0.042],
    [5, 0.023],
    [7, 0.026],
    [9, 0.042],
  ]) {
    const pt = lines[k];
    part(g, new T.TorusGeometry(pt.x, t, 5, 32), brass, x, y + pt.y, z).rotation.x = Math.PI / 2;
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8;
    const path = lines.slice(2).map((p) => new T.Vector3(p.x * Math.sin(a), p.y, p.x * Math.cos(a)));
    part(g, new T.TubeGeometry(new T.CatmullRomCurve3(path), 14, 0.018, 4), brass, x, y, z);
    part(g, new T.OctahedronGeometry(0.095), gold, x + Math.sin(a) * r * 1.31, y, z + Math.cos(a) * r * 1.31).scale.y =
      1.69;
  }
  part(g, new T.SphereGeometry(0.145, 12, 8), brass, x, y + 3.17, z);
  part(g, new T.CylinderGeometry(0.019, 0.05, 0.856, 8), brass, x, y + 3.58, z);
  part(g, new T.OctahedronGeometry(0.081), ice, x, y + 4, z).scale.y = 2.12;
}

function tracery() {
  const map = canvasTex('dream-lancet', 128, 384, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#70cdff');
    grad.addColorStop(0.32, '#fff3c4');
    grad.addColorStop(0.82, '#f9ad69');
    grad.addColorStop(1, '#a04e63');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#703957';
    for (let i = -1; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 69);
      ctx.lineTo(128, i * 69 + 138);
      ctx.moveTo(128, i * 69);
      ctx.lineTo(0, i * 69 + 138);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4162';
    ctx.fillRect(60, 0, 8, h);
    ctx.fillRect(0, 96, w, 9);
    ctx.fillRect(0, 303, w, 7);
  });
  const pane = new T.ShapeGeometry(lancet(0.278, 0.89), 5);
  const uv = pane.attributes.uv;
  for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) / 0.278 + 0.5, uv.getY(j) / 0.89);
  const glass = new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: '#ffdbc1',
    emissiveIntensity: 1.03,
    roughness: 0.28,
  });
  const reveal = new T.ExtrudeGeometry(lancet(0.484, 1.114), {
    depth: 0.114,
    bevelSize: 0.022,
    bevelThickness: 0.023,
    bevelSegments: 1,
    curveSegments: 4,
  });
  const trim = new T.ShapeGeometry(lancet(0.358, 0.99), 4);
  return (bay, y, r) => {
    part(bay, reveal, slate, 0, y, r - 0.09);
    part(bay, trim, brass, 0, y + 0.061, r + 0.05);
    part(bay, pane, glass, 0, y + 0.105, r + 0.058);
    box(bay, stone, 0, y - 0.039, r, 0.565, 0.091, 0.278);
    box(bay, brass, 0, y - 0.109, r, 0.456, 0.045, 0.196);
  };
}

export function turrets(g, roofs) {
  const ashlar = stoneBrickTexture('dream-chalk', { base: [194, 182, 214], mortar: '#9389a8', cols: 10, rows: 22 });
  const chalk = applySurface(new T.MeshStandardMaterial({ map: ashlar, roughness: 0.79 }), 'rock', {
    repeat: [3, 5],
    strength: 0.39,
  });
  const window = tracery();
  for (const [x, z, h, r] of [
    [-2.7, -2.6, 8.6, 1.05],
    [2.7, -2.6, 9.6, 1.12],
    [-2.7, 2.5, 8.2, 1],
    [2.7, 2.5, 9, 1.05],
  ]) {
    const top = 1.6 + h;
    const radius = (y) => r * (1.04 - (0.14 * (y - 1.6)) / h);
    part(g, new T.CylinderGeometry(radius(top), radius(1.6), h, 32), chalk, x, 1.6 + h * 0.5, z);
    const tiers = [2.15, 2.73, 5.03, top - 2.58, top - 0.45];
    for (const [i, y] of tiers.entries()) {
      const w = radius(y);
      const a = i === 4 ? 0.22 : 0.11;
      part(g, new T.CylinderGeometry(w + a, w + 0.016, 0.19, 32, 1, true), stone, x, y, z);
      part(g, new T.CylinderGeometry(w + a, w + a, 0.089, 32), slate, x, y + 0.132, z);
      part(g, new T.CylinderGeometry(w + a + 0.012, w + a + 0.012, 0.05, 32), brass, x, y + 0.193, z);
    }
    for (let i = 0; i < 8; i++) {
      const bay = new T.Group();
      bay.position.set(x, 0, z);
      bay.rotation.y = (i * tau) / 8;
      g.add(bay);
      for (const level of [3.257, 5.536, top - 2.061]) window(bay, level, radius(level));
      const rib = new T.Group();
      bay.add(rib);
      rib.rotation.y = tau / 16;
      const y = (top + 2.46) / 2;
      box(rib, ivory, 0, y, radius(y), 0.107, top - 2.51, 0.116).rotation.x = (-0.14 * r) / h;
      box(rib, slate, 0, top - 0.422, radius(top) + 0.096, 0.211, 0.53, 0.276).rotation.x = 0.36;
      part(rib, new T.OctahedronGeometry(0.083), gold, 0, top - 0.437, radius(top) + 0.26).scale.y = 1.81;
    }
    for (const a of [-1.18, -.393, .393, 1.18, 1.96, -1.96, 2.75, -2.75]) {
      const rib = model('FlyingRib');
      if (!rib) break;
      rib.position.set(x + Math.sin(a) * r * .974, 2.11, z + Math.cos(a) * r * .974);
      rib.scale.set(.76, h / 7.34, .64);
      rib.rotation.y = a;
      g.add(rib);
    }
    tiledSpire(g, x, top, z, r, roofs[Number(x * z > 0)]);
  }
}

// 门洞与活动星盘分开。门楣位于盘后，最高处的玫瑰窗与四角塔共用配色。
export function frontispiece(g) {
  const door = new T.ExtrudeGeometry(lancet(2.82, 3.92), { depth: 0.164, bevelEnabled: false, curveSegments: 10 });
  part(g, door, slate, 0, 2.106, 1.976);
  for (const [w, h, col, z] of [
    [2.66, 3.81, brass, 2.155],
    [2.49, 3.66, blue, 2.175],
  ]) {
    part(g, new T.ShapeGeometry(lancet(w, h), 10), col, 0, 2.106, z);
  }
  for (const s of [-1, 1]) {
    for (const [x, w, y, h] of [
      [1.368, 0.092, 3.092, 1.99],
      [1.573, 0.062, 3.703, 3.22],
    ]) {
      part(g, new T.CylinderGeometry(w, w * 1.2, h, 10), ivory, x * s, y, 2.173);
      for (const end of [-1, 1])
        part(g, new T.CylinderGeometry(w * 1.45, w * 1.45, 0.147, 10), gold, x * s, y + h * 0.483 * end, 2.173);
    }
    part(g, new T.OctahedronGeometry(0.12), gold, s * 1.573, 5.456, 2.173).scale.y = 2.76;
  }
  box(g, slate, 0, 6.129, 2.084, 4.34, 0.16, 0.27);
  box(g, brass, 0, 6.265, 2.13, 4.4, 0.087, 0.238);
  for (let j = -4; j <= 4; j++) box(g, stone, j * 0.439, 5.955, 2.033, 0.195, 0.249, 0.265).rotation.x = 0.276;
  // 镶嵌放射形花瓣，玻璃与窗棂分层避免共面闪烁。
  const y = 7.64;
  part(g, new T.CircleGeometry(0.971, 40), slate, 0, y, 1.539);
  const rose = model('RoseWindow');
  if (rose) {
    rose.position.set(0, y, 1.563);
    g.add(rose);
  } else {
    for (const r of [0.24, 0.867, 0.96]) {
      part(g, new T.TorusGeometry(r, 0.038, 6, 40), brass, 0, y, 1.591);
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12;
      const flower = part(
        g,
        new T.CircleGeometry(0.146, 12),
        j % 2 ? ice : gold,
        0.543 * Math.sin(a),
        y + 0.543 * Math.cos(a),
        1.572,
      );
      flower.scale.y = 1.92;
      flower.rotation.z = -a;
    }
    part(g, new T.OctahedronGeometry(0.207), ice, 0, y, 1.589);
  }
  for (const s of [-1, 1]) {
    box(g, blue, 1.276 * s, 7.544, 1.55, 0.362, 2.309, 0.073);
    for (const k of [-1, 1]) box(g, gold, 1.276 * s + k * 0.18, 7.544, 1.611, 0.027, 2.29, 0.039);
    part(g, new T.OctahedronGeometry(0.138), gold, 1.276 * s, 7.571, 1.625).scale.y = 3;
  }
}
