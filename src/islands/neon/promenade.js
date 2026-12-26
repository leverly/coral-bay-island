import * as T from 'three';
import { bakeStatic } from '../../shared/island-kit/kit.js';
import { makeRect } from '../../shared/core/collision.js';
import { TAU, group, box, mesh, pipe, drum, rim, oval, panel, light } from './cityKit.js';

// 椭圆的两端落在外环步道，南端加宽成看车平台。甲板顶面和角色脚底共用同一高度函数。
const X = 11.7,
  Z = 18.4,
  START = 35;
const width = (a) => 0.132 + 0.017 * Math.sin(a) ** 8;
const yAt = (_x, z) => 1.38 + 5.6 * T.MathUtils.smoothstep(z, START, 51.7);
export function promenadePoint(a, side = 0) {
  const r = 1 + width(a) * side;
  const x = X * Math.cos(a) * r,
    z = START + Z * Math.sin(a) * r;
  return new T.Vector3(x, yAt(x, z), z);
}

export function buildPromenade(root, m, updates, colliders) {
  const fixed = group(root);
  fixed.name = 'neon-south-walk';
  const count = 72;
  const path = (a, s, dy = 0) => {
    const p = promenadePoint(a, s);
    p.y += dy;
    return p;
  };
  const to = (parent, a, b, w, h, mat) => {
    const mid = a.clone().lerp(b, 0.5);
    const beam = box(parent, mat, ...mid, w, h, a.distanceTo(b) + 0.022);
    beam.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), b.clone().sub(a).normalize());
  };
  const points = [],
    indices = [];
  for (let i = 0; i <= count; i++) {
    const a = (Math.PI * i) / count,
      b = (Math.PI * (i + 1)) / count;
    // 每块板横向也细分，避免斜坡在内外弧之间出现折角。
    for (let j = 0; j <= 6; j++) {
      points.push(path(a, j / 3 - 1));
      const k = i * 7 + j;
      if (j < 6 && i < count) indices.push(k, k + 7, k + 1, k + 7, k + 8, k + 1);
    }
    if (i === count) break;
    if (i % 2 === 0) to(fixed, path(a, -1, 0.012), path(a, 1, 0.012), 0.026, 0.015, m.slate);
    for (const s of [-1, 1]) {
      const p = path(a, s),
        q = path(b, s);
      const dx = q.x - p.x,
        dz = q.z - p.z;
      colliders.push(
        makeRect((p.x + q.x) / 2, (p.z + q.z) / 2, 0.084, Math.hypot(dx, dz) / 2 + 0.02, Math.atan2(dx, dz)),
      );
      to(fixed, path(a, s, -0.15), path(b, s, -0.15), 0.21, 0.4, m.steel);
      for (const h of [0.51, 0.99])
        to(fixed, path(a, s, h), path(b, s, h), 0.065, 0.054, h === 0.99 ? m.cyan : m.shell);
      to(fixed, path(a, s * 0.78, 0.017), path(b, s * 0.78, 0.017), 0.054, 0.02, m.gold);
      if (i % 3 === 0) box(fixed, m.shell, p.x, p.y + 0.5, p.z, 0.103, 1, 0.103);
      if (i % 9 === 0 && i > 0) {
        const pier = group(fixed, p.x, 0, p.z);
        drum(pier, m.steel, p.y / 2 - 0.15, 0.165, p.y + 0.22, 0.33, 12);
        rim(pier, m.cyan, p.y - 0.5, 0.2, 0.048);
      }
    }
  }
  const geo = new T.BufferGeometry().setFromPoints(points);
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = mesh(
    fixed,
    geo,
    new T.MeshStandardMaterial({ color: '#4e758c', side: T.DoubleSide, roughness: 0.49, metalness: 0.2 }),
  );
  surface.receiveShadow = true;
  // 入口标在门楣上，低空试飞从两道门外侧经过。
  for (const s of [-1, 1]) {
    const gate = group(fixed, X * s, 1.38, START);
    for (const side of [-1, 1]) {
      box(gate, m.shell, 1.54 * side, 1.59, 0, 0.15, 3.18, 0.19);
      box(gate, m.cyan, 1.54 * side, 1.48, -0.1, 0.061, 2.89, 0.03);
    }
    box(gate, m.steel, 0, 3.3, 0, 3.55, 0.91, 0.17);
    panel(gate, '南岸观海廊', 'SKY WALK   /   MAGLEV VIEW', '#63f5ff', 3.49, 0, 3.3, -0.09).rotation.y = Math.PI;
  }
  // 柔性光纤水母从海侧浮标投射，成组掠过廊外。
  const jelly = [];
  const lavender = light('#be94ff');
  for (let i = 0; i < 12; i++) {
    const a = 0.48 + ((i + 0.5) * (Math.PI - 0.96)) / 12;
    const p = path(a, 1.98);
    const buoy = group(fixed, p.x, 0, p.z);
    drum(buoy, m.steel, 0.75, 0.47, 1.58, 0.23);
    rim(buoy, m.cyan, 1.55, 0.45, 0.062);
    const lantern = group(root, p.x, p.y, p.z);
    const tint = [m.cyan, lavender, m.pink][i % 3];
    const bell = group(lantern);
    const dome = mesh(
      bell,
      new T.SphereGeometry(0.76, 20, 10, 0, TAU, 0, Math.PI / 2),
      new T.MeshBasicMaterial({
        color: tint.color,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    dome.scale.y = 0.86;
    rim(bell, tint, 0, 0.76, 0.023);
    oval(bell, m.white, 0, 0.09, 0, 0.22, 0.116, 0.22);
    for (let j = 0; j < 8; j++) {
      const thread = group(lantern);
      thread.rotation.y = (j * TAU) / 8;
      pipe(
        thread,
        tint,
        [
          [0.19, 0.54, 0],
          [0.67, 0.24, 0],
          [0.68, -0.07, 0],
          [0.51, -0.58, 0.15],
          [0.48, -1.14 - 0.29 * (j % 2), -0.1],
        ],
        0.019,
      );
    }
    bakeStatic(lantern, { except: [bell] });
    jelly.push({ lantern, bell, y: p.y + 2.1 });
  }
  updates.push((t) =>
    jelly.forEach(({ lantern, bell, y }, i) => {
      lantern.position.y = y + 0.72 * Math.sin(t * 1.3 + i * 2);
      lantern.rotation.y = t * 0.28 + i;
      lantern.rotation.z = 0.15 * Math.sin(t + i);
      bell.scale.y = 1 + 0.16 * Math.cos(t * 2.6 + i * 4);
    }),
  );
  bakeStatic(fixed, { except: [surface] });
  const bounds = group(root, 0, 0, START + 11);
  return {
    group: bounds,
    mesh: new T.Mesh(new T.BoxGeometry(28, 1, 22)),
    material: 'metal',
    heightAt: yAt,
    contains: (x, z) =>
      z >= START && Math.abs(Math.hypot(x / X, (z - START) / Z) - 1) <= width(Math.atan2((z - START) / Z, x / X)),
  };
}
