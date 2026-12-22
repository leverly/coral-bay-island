import * as T from 'three';
import { bakeStatic, cylBetween } from '../../../shared/island-kit/kit.js';
import { loft } from '../../../shared/island-kit/loft.js';
import { applySurface } from '../../../shared/core/realMaterials.js';

const V = T.Vector3;
function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

// 船舷防擦条以水线两侧的同一组横断面为准。艏部上翘，尾部让出喷水推进器。
export function fairing(parent, paint, trim, rubber) {
  const boat = new T.Group();
  const alloy = new T.MeshStandardMaterial({ color: '#bdc8ca', metalness: 0.72, roughness: 0.31 });
  const line = [
    [-1.48, 0.22, 0.35],
    [-1.38, 0.22, 0.5],
    [-1.09, 0.21, 0.56],
    [-0.46, 0.21, 0.57],
    [0.32, 0.23, 0.57],
    [0.87, 0.296, 0.52],
    [1.27, 0.37, 0.4],
    [1.61, 0.445, 0.21],
    [1.8, 0.49, 0.065],
  ];
  part(
    boat,
    loft(
      line.map(([z, y, w]) => [z, y - 0.135, w * 0.955, 0.19]),
      0.82,
    ),
    rubber,
  );
  part(
    boat,
    loft(
      line.map(([z, y, w]) => [z, y + 0.044, w, 0.112]),
      0.53,
    ),
    paint,
  );
  part(
    boat,
    loft(
      line.map(([z, y, w]) => [z, y - 0.022, w + 0.013, 0.035]),
      0.44,
    ),
    trim,
  );
  part(
    boat,
    loft([
      [-1.16, 0.405, 0.21, 0.09],
      [-0.88, 0.451, 0.312, 0.17],
      [-0.31, 0.47, 0.286, 0.16],
      [0.18, 0.49, 0.22, 0.15],
      [0.54, 0.48, 0.37, 0.2],
      [0.86, 0.53, 0.426, 0.233],
      [1.27, 0.54, 0.32, 0.17],
      [1.64, 0.522, 0.096, 0.049],
    ]),
    paint,
  );
  part(
    boat,
    loft([
      [-1.17, 0.643, 0.126, 0.045],
      [-1, 0.689, 0.254, 0.108],
      [-0.79, 0.703, 0.274, 0.1],
      [-0.51, 0.663, 0.234, 0.119],
      [-0.22, 0.644, 0.19, 0.102],
      [0.12, 0.67, 0.172, 0.09],
      [0.37, 0.686, 0.115, 0.038],
    ]),
    rubber,
  );
  part(
    boat,
    loft([
      [0.36, 0.634, 0.17, 0.076],
      [0.62, 0.745, 0.29, 0.16],
      [0.8, 0.805, 0.303, 0.16],
      [0.96, 0.77, 0.272, 0.117],
      [1.36, 0.65, 0.063, 0.032],
    ]),
    trim,
  );
  part(
    boat,
    loft([
      [0.61, 0.85, 0.21, 0.118],
      [0.72, 0.889, 0.26, 0.126],
      [0.94, 0.831, 0.244, 0.1],
      [1.1, 0.78, 0.118, 0.05],
    ]),
    rubber,
  );
  for (const s of [-1, 1]) {
    part(
      boat,
      loft([
        [-1.32, 0.34, 0.085, 0.02],
        [-0.83, 0.346, 0.135, 0.026],
        [0.2, 0.36, 0.136, 0.022],
        [0.51, 0.398, 0.086, 0.03],
      ]),
      rubber,
      s * 0.407,
    );
    for (let j = 0; j < 5; j++) {
      part(
        boat,
        new T.BoxGeometry(0.04, 0.106, 0.033),
        rubber,
        s * (0.414 - 0.009 * j),
        0.52 + j * 0.008,
        0.87 + 0.048 * j,
      ).rotation.x = 0.52;
    }
    part(
      boat,
      loft([
        [-1.38, 0.324, 0.06, 0.042],
        [-1.25, 0.398, 0.092, 0.067],
        [-0.86, 0.439, 0.057, 0.046],
        [-0.59, 0.358, 0.039, 0.016],
      ]),
      paint,
      s * 0.437,
    );
    const edge = new T.CatmullRomCurve3([
      new V(s * 0.52, 0.32, 0.35),
      new V(s * 0.507, 0.409, 0.79),
      new V(s * 0.377, 0.486, 1.27),
      new V(s * 0.15, 0.55, 1.66),
    ]);
    part(boat, new T.TubeGeometry(edge, 14, 0.028, 6), rubber);
    boat.add(cylBetween(new V(s * 0.235, 0.58, -1.1), new V(s * 0.245, 0.68, -1.29), 0.025, 0.035, alloy));
  }
  boat.add(cylBetween(new V(-0.245, 0.68, -1.29), new V(0.245, 0.68, -1.29), 0.031, 0.031, alloy));
  for (const [r, d, z, m] of [
    [0.154, 0.25, -1.48, rubber],
    [0.147, 0.054, -1.604, alloy],
    [0.112, 0.07, -1.61, rubber],
  ]) {
    part(boat, new T.CylinderGeometry(r, r, d, 16), m, 0, 0.147, z).rotation.x = Math.PI / 2;
  }
  for (const [r, z] of [
    [0.104, -1.642],
    [0.072, -1.65],
  ]) {
    part(boat, new T.TorusGeometry(r, 0.009, 5, 16), alloy, 0, 0.147, z);
  }
  bakeStatic(boat);
  parent.add(boat);
}

// 坐姿的髋、膝、肩、肘和握把按艇身坐标布置，切到第一人称时整组隐藏。
export function pilot(rider, paint, trim, black) {
  const neoprene = applySurface(new T.MeshStandardMaterial({ color: '#172737', roughness: 0.83 }), 'fabric', {
    strength: 0.42,
  });
  const visor = new T.MeshStandardMaterial({ color: '#113450', metalness: 0.53, roughness: 0.095, envMapIntensity: 2 });
  const pad = (m, x, y, z, w, h, d) => part(rider, new T.SphereGeometry(1, 12, 8), m, x, y, z).scale.set(w, h, d);
  const limb = (m, a, b, r1, r2) => rider.add(cylBetween(new V(...a), new V(...b), r2, r1, m, 9));
  pad(neoprene, 0, 0.841, -0.198, 0.21, 0.143, 0.19);
  // 救生背心含收腰、领口、腰带和反光带。
  const chest = (m, rows) => part(rider, loft(rows, 0.76, 16).rotateX(-Math.PI / 2), m);
  chest(paint, [
    [0.82, 0.17, 0.157, 0.113],
    [0.909, 0.13, 0.187, 0.15],
    [1.14, -0.006, 0.22, 0.147],
    [1.28, -0.076, 0.237, 0.132],
    [1.341, -0.107, 0.163, 0.103],
  ]);
  for (const y of [0.93, 1.05, 1.213]) {
    const w = 0.187 + (y - 0.9) * 0.153;
    chest(
      y > 1.2 ? trim : neoprene,
      [y - 0.021, y + 0.021].map((h) => [h, 0.13 - (h - 0.909) * 0.56, w + 0.008, 0.157]),
    );
  }
  limb(neoprene, [0, 1.28, 0.09], [0, 1.456, 0.174], 0.106, 0.087);
  for (const s of [-1, 1]) {
    const hip = [s * 0.13, 0.84, -0.212],
      knee = [s * 0.296, 0.676, 0.237],
      foot = [s * 0.36, 0.434, -0.065];
    limb(neoprene, hip, knee, 0.123, 0.091);
    pad(neoprene, ...knee, 0.092, 0.097, 0.086);
    limb(neoprene, knee, foot, 0.083, 0.052);
    pad(black, s * 0.36, 0.423, 0.005, 0.078, 0.065, 0.168);
    pad(trim, s * 0.36, 0.393, 0.012, 0.08, 0.021, 0.162);
    const shoulder = [s * 0.211, 1.254, 0.076],
      elbow = [s * 0.332, 1.048, 0.335],
      grip = [s * 0.431, 1.036, 0.72];
    pad(trim, ...shoulder, 0.083, 0.084, 0.086);
    limb(trim, shoulder, elbow, 0.081, 0.056);
    pad(neoprene, ...elbow, 0.057, 0.06, 0.064);
    limb(neoprene, elbow, grip, 0.063, 0.044);
    pad(black, ...grip, 0.079, 0.079, 0.084);
    limb(trim, [s * 0.41, 1.039, 0.624], [s * 0.418, 1.037, 0.657], 0.057, 0.055);
    limb(neoprene, [s * 0.106, 1.04, -0.092], [s * 0.14, 1.302, -0.031], 0.028, 0.028);
  }
  pad(paint, 0, 1.53, 0.212, 0.172, 0.188, 0.181);
  pad(black, 0, 1.478, 0.245, 0.173, 0.122, 0.18);
  pad(visor, 0, 1.54, 0.284, 0.171, 0.091, 0.155);
  pad(paint, 0, 1.438, 0.31, 0.143, 0.046, 0.116);
  for (const s of [-1, 1]) pad(trim, s * 0.17, 1.533, 0.235, 0.013, 0.035, 0.035);
  bakeStatic(rider);
}
