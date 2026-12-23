import * as T from 'three';
import { karstRange, mistBanks } from '../../../shared/island-kit/horizon.js';
import { bakeStatic, M, cylBetween } from '../../../shared/island-kit/kit.js';

export function buildBay(updates) {
  const bay = new T.Group();
  bay.name = 'coral-bay';
  // Leave the southern passage and the buoy line clear of the limestone stacks.
  bay.add(
    karstRange(
      [
        [-115, -41, 24, 48],
        [-101, -68, 12, 34],
        [-127, -110, 45, 62],
        [-74, -153, 45, 83],
        [-52, -151, 22, 66],
        [-62, -145, 11, 92],
        [-33, -136, 26, 56],
        [24, -181, 43, 63],
        [10, -172, 23, 82],
        [54, -137, 28, 41],
        [79, -113, 22, 64],
        [94, -98, 11, 36],
        [132, -64, 33, 53],
        [141, 14, 37, 65],
        [120, 54, 22, 31],
        [106, 62, 11, 23],
        [-121, 50, 35, 67],
        [-101, 68, 12, 32],
        [-88, 80, 8, 13],
        [-172, 129, 53, 59],
        [126, 169, 25, 51],
        [151, 156, 16, 26],
      ],
      1927,
      { rock: '#44515a', canopy: '#306326' },
    ),
  );
  mistBanks(
    bay,
    updates,
    [
      [20, 30, -129, 165, 32],
      [-83, 23, -103, 132, 34, 0.6],
      [110, 17, -71, 108, 11, -1],
    ],
    '#c1e0ec',
    0.38,
  );
  // Outrigger yachts moored outside the race. Separate hulls share one draw per material.
  const ivory = M('#fff3cc'),
    hull = M('#164265'),
    spar = M('#c28c52');
  for (const [x, z, s, a, c] of [
    [-47, 79, 0.89, 0.9, '#f54c24'],
    [77, 40, 1.25, -0.5, '#20b3ca'],
    [-78, -34, 1.1, 0.2, '#ffad26'],
    [19, 96, 1.42, 1.9, '#ff712d'],
  ]) {
    const boat = new T.Group();
    for (const side of [-1, 1]) {
      const float = new T.Mesh(new T.SphereGeometry(1, 14, 7), hull);
      float.scale.set(3.8, 0.63, 0.53);
      float.position.set(0, 0, side * 1.13);
      boat.add(float);
    }
    boat.add(cylBetween(new T.Vector3(0, 0, 0), new T.Vector3(0, 9, 0), 0.055, 0.09, spar));
    const deck = new T.Mesh(new T.BoxGeometry(4.9, 0.28, 2.5), ivory);
    deck.position.y = 0.49;
    boat.add(deck);
    for (const side of [-1, 1]) {
      const sail = new T.BufferGeometry();
      sail.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            side * 0.12,
            1.35,
            0,
            side * 3.35,
            1.66,
            0,
            side * 0.12,
            side > 0 ? 7.3 : 8.9,
            0,
            side * 1.24,
            3.15,
            0.55,
          ],
          3,
        ),
      );
      sail.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3]);
      sail.computeVertexNormals();
      boat.add(new T.Mesh(sail, M(side > 0 ? c : '#fff8de', { side: T.DoubleSide })));
    }
    bakeStatic(boat);
    boat.position.set(x, 0.1, z);
    boat.scale.setScalar(s);
    boat.rotation.y = a;
    bay.add(boat);
    updates.push(t => {
      boat.position.y = 0.12 + 0.22 * Math.sin(t + x);
      boat.rotation.z = 0.055 * Math.sin(t * 1.15 + z);
    });
  }
  return bay;
}
