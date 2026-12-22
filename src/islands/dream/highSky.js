import * as T from 'three';
import { bakeStatic, M, canvasTex } from '../../shared/island-kit/kit.js';
import { mistBanks } from '../../shared/island-kit/horizon.js';
import { whaleSkin } from './skyWhale.js';

// The high court lies outside the glider and whale routes. A second layer
// of architecture gives the small floating gardens a sense of scale.
export function highSky({ root, minerals, updatables }) {
  const court = new T.Group();
  court.name = 'dream-high-court';
  const stone = canvasTex('high-court', 384, 512, (ctx) => {
    ctx.fillStyle = '#b8a3ce';
    ctx.fillRect(0, 0, 384, 512);
    for (let j = 0; j < 4; j++) {
      const y = j * 128;
      ctx.fillStyle = '#625487';
      ctx.fillRect(0, y, 384, 12);
      ctx.fillStyle = '#efc687';
      ctx.fillRect(0, y + 12, 384, 5);
      for (let i = 0; i < 12; i++) {
        const x = i * 32;
        ctx.fillStyle = '#3f3463';
        ctx.fillRect(x + 7, y + 34, 18, 74);
        ctx.fillStyle = (i + j) % 3 ? '#ffdfa5' : '#7fcfe1';
        ctx.fillRect(x + 10, y + 39, 12, 64);
        ctx.fillStyle = '#81608c';
        ctx.fillRect(x + 15, y + 38, 2, 66);
      }
    }
  });
  const alabaster = new T.MeshStandardMaterial({
      map: stone,
      emissiveMap: stone,
      emissive: '#ffb377',
      emissiveIntensity: 0.12,
    }),
    slate = M('#453284'),
    brass = M('#f9bf61');
  const window = new T.MeshBasicMaterial({ color: '#fff3b9' });
  const drum = (mat, x, y, z, r1, r2, h) => {
    const o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, 10), mat);
    o.position.set(x, y, z);
    court.add(o);
  };
  const cities = [
    [-103, 43, -110, 17],
    [-59, 36, -121, 10],
    [106, 44, -88, 21],
    [152, 50, -45, 14],
    [-119, 35, 58, 13],
    [40, 38, 143, 16],
    [-36, 29, 144, 12],
    [154, 39, 54, 10],
  ];
  for (const [x, y, z, r] of cities) {
    const bed = minerals.bedrock(r, 1.84 * r, 2554 + x);
    bed.position.set(x, y, z);
    bed.castShadow = false;
    root.add(bed);
    drum(slate, x, y, z, r * 0.96, r, 0.83);
    drum(brass, x, y + 0.46, z, r * 0.96, r * 0.96, 0.24);
    for (let i = 0; i < 7; i++) {
      const dx = x + Math.sin(i * 2.4) * r * (i ? 0.55 : 0),
        dz = z + Math.cos(i * 2.4) * r * (i ? 0.55 : 0);
      const a = r * (i ? 0.109 : 0.204),
        h = r * (i ? 0.44 + 0.32 * Math.cos(i * 5) : 1.05);
      drum(alabaster, dx, y + h * 0.5, dz, a, a * 1.12, h);
      drum(window, dx, y + h, dz, a, a, 1.3);
      drum(brass, dx, y + h + 0.78, dz, a * 1.36, a * 1.13, 0.44);
      drum(slate, dx, y + h + 1 + a * 1.45, dz, 0.13, a * 1.39, a * 2.9);
      drum(brass, dx, y + h + 1 + a * 2.9, dz, 0.02, 0.31, 1.84);
      if (!i || h > r * 0.56) {
        drum(slate, dx, y + h * 0.66, dz, a * 1.21, a * 1.11, 0.61);
        drum(brass, dx, y + h * 0.66 + 0.36, dz, a * 1.22, a * 1.21, 0.15);
        drum(brass, dx, y + h + 1 + a * 1.34, dz, a * 0.79, a * 0.816, 0.175);
      }
    }
  }
  for (const i of [0, 2, 5]) {
    const [x, y, z] = cities[i],
      [u, v, w] = cities[i + 1];
    const a = new T.Vector3(x, y, z),
      b = new T.Vector3(u, v, w);
    const span = a.distanceTo(b),
      mid = a.clone().lerp(b, 0.5);
    const bridge = new T.Group();
    court.add(bridge);
    bridge.position.copy(mid);
    bridge.lookAt(b);
    const deck = new T.Mesh(new T.BoxGeometry(2, 0.86, span), slate);
    bridge.add(deck);
    for (const side of [-1, 1]) {
      const rail = new T.Mesh(new T.BoxGeometry(0.17, 0.18, span), brass);
      rail.position.set(side, 0.49, 0);
      bridge.add(rail);
    }
    for (let j = -1; j <= 1; j++) {
      const arch = new T.Mesh(new T.TorusGeometry(span / 6, 0.52, 5, 16, Math.PI), slate);
      arch.position.set(0, -span / 6, (j * span) / 3);
      arch.rotation.y = Math.PI / 2;
      bridge.add(arch);
    }
  }
  for (const mesh of bakeStatic(court)) mesh.castShadow = false;
  root.add(court);
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      r = i % 2 ? 163 : 116;
    clouds.push([Math.sin(a) * r, i % 2 ? 14 : 6, Math.cos(a) * r, 174, i % 2 ? 43 : 29, a]);
  }
  mistBanks(root, updatables, clouds, '#d6bbff', 0.82);
  const whale = whaleSkin();
  whale.name = 'dream-matriarch';
  whale.scale.setScalar(5.4);
  whale.material.emissive.set('#374da3');
  root.add(whale);
  let first;
  updatables.push((t) => {
    first ??= t;
    const a = (t - first) * 0.055 - 0.32,
      beat = t * 1.63;
    whale.position.set(92 * Math.sin(a), 76 + 3.6 * Math.sin(2 * a), -84 * Math.cos(a));
    whale.rotation.set(-0.19, -a, 0.106 * Math.cos(2 * a) + 0.04 * Math.sin(beat), 'YXZ');
    whale.morphTargetInfluences[0] = Math.sin(beat);
    whale.morphTargetInfluences[1] = Math.cos(beat);
  });
}
