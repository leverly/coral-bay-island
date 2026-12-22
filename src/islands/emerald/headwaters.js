import * as T from 'three';
import { createRng } from '../../shared/core/rng.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { bakeStatic, M } from '../../shared/island-kit/kit.js';
import { karstRange, mistBanks } from '../../shared/island-kit/horizon.js';
import { hangingSprays, leafMaterial } from '../../shared/island-kit/foliage.js';
import { FALL } from './terrain.js';

export function buildHeadwaters(root, updates) {
  root.add(
    karstRange(
      [
        [-223, -36, 66, 104],
        [-196, -94, 52, 131],
        [-137, -148, 43, 92],
        [-89, -191, 73, 136],
        [-27, -236, 61, 104],
        [18, -183, 34, 78],
        [79, -189, 46, 133],
        [118, -146, 28, 94],
        [167, -108, 50, 127],
        [181, 63, 45, 72],
        [-170, 84, 41, 79],
        [-95, 162, 41, 61],
      ],
      5201,
      { canopy: '#387238', rock: '#516769' },
    ),
  );
  mistBanks(
    root,
    updates,
    [
      [-121, 51, -124, 237, 34, 0.7],
      [38, 56, -166, 204, 29],
      [-170, 36, -45, 137, 25, 1.3],
      [64, 30, -110, 195, 21, -0.53],
      [-11, 17, -49, 38, 6],
    ],
    '#d7f7fa',
  );
  // The old aqueduct straddles the head of the falls. Leave the rappel deck and
  // the two summit paths clear. Individual voussoirs follow a semicircle.
  const ruins = new T.Group(),
    rng = createRng(603);
  ruins.name = 'emerald-aqueduct';
  ruins.position.set(FALL.x - 2, FALL.lip, FALL.z - 3.8);
  const stone = ['#958b6b', '#b0a07b', '#756f55'].map(color =>
    applySurface(new T.MeshStandardMaterial({ color }), 'rock'),
  );
  const moss = M('#5a822d'),
    vines = [];
  function block(x, y, w, h, d, m = rng.pick(stone)) {
    const b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    b.position.set(x, y, 0);
    ruins.add(b);
    return b;
  }
  for (const s of [-1, 1]) {
    for (let i = -4; i < 7; i++) block(s * 5.2, i + 0.47, 2.13, 0.97, 3);
    for (const y of [0.7, 1.4, 6.7, 7.15]) block(s * 5.2, y, 2.86, 0.46, 3.65);
    block(s * 5.2, 4, 0.82, 5.1, 3.42);
    for (let i = 0; i < (s === 1 ? 4 : 6); i++) block(s * 5.2, 7.7 + i, 1.7, 0.98, 2.65);
    block(s * 5.2, s === 1 ? 11.18 : 13.18, 2.6, 0.36, 3.18, moss);
  }
  for (let i = 0; i < 21; i++) {
    const a = (Math.PI * (i + 0.5)) / 21,
      key = i === 10;
    block(
      4.92 * Math.cos(a),
      7 + 4.92 * Math.sin(a),
      key ? 0.97 : 0.78,
      key ? 2.42 : 1.79,
      key ? 3.65 : 3.08,
    ).rotation.z = a - Math.PI / 2;
    if (i > 2 && i < 19) {
      const x = 5.65 * Math.cos(a),
        y = 7 + 5.65 * Math.sin(a);
      const clump = new T.Mesh(new T.IcosahedronGeometry(0.78, 1), moss);
      clump.position.set(x, y + 0.24, rng.range(0.7, 1.3));
      ruins.add(clump);
      vines.push([x, y + 0.41, 1.71, rng.range(0.9, 3.9)]);
    }
  }
  bakeStatic(ruins);
  const wind = { value: 0 };
  ruins.add(new T.Mesh(hangingSprays(vines), leafMaterial({ color: '#89bf4e', wind })));
  root.add(ruins);
  updates.push(t => {
    wind.value = t;
  });
  return [-5.2, 5.2].map(dx => ({
    t: 'r',
    x: ruins.position.x + dx,
    z: ruins.position.z,
    hx: 1.4,
    hz: 1.8,
    rot: 0,
  }));
}
