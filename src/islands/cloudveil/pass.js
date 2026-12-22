import * as T from 'three';
import { bakeStatic, M, octagonalRoofGeometry } from '../../shared/island-kit/kit.js';
import { karstRange, mistBanks } from '../../shared/island-kit/horizon.js';
import { MIRROR_LAYER } from './canal.js';

// Look east along the water street. The notch between the two watchtowers
// stays open to the setting sun, including in the canal reflection.
export function buildPass(root, updates) {
  const hills = karstRange(
    [
      [140, -36, 26, 55],
      [119, -5, 15, 33],
      [147, 63, 23, 47],
      [126, 83, 21, 39],
      [186, -9, 43, 62],
      [224, 72, 39, 68],
      [193, 106, 35, 37],
      [167, -117, 58, 78],
      [52, -177, 53, 86],
      [-28, -182, 41, 105],
      [-77, -142, 32, 68],
      [-172, -90, 44, 83],
      [-140, 12, 25, 46],
      [-168, 78, 37, 71],
      [56, 172, 48, 49],
    ],
    3702,
    { rock: '#564057', canopy: '#4b3949', haze: '#ed988c' },
  );
  hills.traverse(o => o.layers.enable(MIRROR_LAYER));
  root.add(hills);
  mistBanks(
    root,
    updates,
    [
      [132, 14, 33, 151, 27, -1.57],
      [148, 34, -33, 157, 18, -1.25],
      [-24, 47, -113, 196, 21],
      [90, 27, -97, 136, 22, -0.8],
      [-131, 22, 12, 144, 21, 1.45],
    ],
    '#ffe0d9',
    0.72,
  );
  const timber = M('#88372a'),
    tile = M('#302a3a'),
    gold = M('#ffae53', { emissive: '#ff6415', emissiveIntensity: 1.6 });
  const towers = new T.Group();
  towers.name = 'cloudveil-beacons';
  for (const [x, z, h, s, n] of [
    [119, -5, 33, 1, 3],
    [147, 63, 47, 1.35, 4],
    [-140, 12, 46, 1.1, 3],
  ]) {
    const g = new T.Group();
    towers.add(g);
    g.position.set(x, h - 3, z);
    g.scale.setScalar(s);
    const part = (geo, mat, y) => {
      const m = new T.Mesh(geo, mat);
      m.position.y = y;
      g.add(m);
    };
    part(new T.CylinderGeometry(4, 6, 6, 8), tile, 0);
    for (let i = 0; i < n; i++) {
      const r = 4 - i * 0.49,
        y = 3 + i * 3.8;
      part(new T.CylinderGeometry(r, r, 3.4, 8), timber, y + 1.7);
      part(new T.CylinderGeometry(r + 0.04, r + 0.04, 1.3, 8), gold, y + 1.85);
      part(
        octagonalRoofGeometry(r + 1.85, i === n - 1 ? 0.16 : r - 0.6, 1.8, {
          upturn: 0.84,
          segV: 3,
          tilePitch: 0.8,
        }),
        tile,
        y + 3.2,
      );
      for (let a = 0; a < 16; a++) {
        const p = new T.Mesh(new T.BoxGeometry(0.29, 3.5, 0.29), timber);
        p.position.set(r * Math.sin((a * Math.PI) / 8), y + 1.75, r * Math.cos((a * Math.PI) / 8));
        g.add(p);
      }
    }
    part(new T.ConeGeometry(0.48, 4, 8), gold, 6 + n * 3.8);
  }
  for (const mesh of bakeStatic(towers)) {
    mesh.castShadow = false;
    mesh.layers.enable(MIRROR_LAYER);
  }
  root.add(towers);
}
