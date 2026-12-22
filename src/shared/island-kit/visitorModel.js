import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from './loft.js';

// 正面 +Z，原点在鞋底。衣褶、腰带、鞋底和面部保留在顶点色，身体和四肢可分批实例化。
export const HIP = 0.735,
  SHOULDER = 1.224;
const ink = '#252333',
  ivory = '#f8edda';
export function visitorModel(style, shirt, skin, pants, accessory, heritage = false) {
  const hair = ['#3a241b', '#271e20', '#502d21', '#25212b', '#2c2221'][style % 5];
  const parts = [];
  function add(geo, color, x = 0, y = 0, z = 0) {
    const rgb = new T.Color(color);
    const normal = geo.attributes.normal;
    const data = new Float32Array(normal.count * 3);
    for (let i = 0; i < normal.count; i++) {
      const v = 0.88 + 0.14 * normal.getY(i);
      data.set([rgb.r * v, rgb.g * v, rgb.b * v], i * 3);
    }
    geo.setAttribute('color', new T.BufferAttribute(data, 3));
    parts.push(geo.translate(x, y, z));
  }
  function join() {
    const geo = mergeGeometries(parts);
    parts.length = 0;
    return geo;
  }
  const oval = (m, x, y, z, w, h, d, n = 8) =>
    add(new T.SphereGeometry(1, n, n <= 6 ? 4 : 6).scale(w, h, d), m, x, y, z);
  const shape = (m, rows, n = 10) => add(loft(rows, 0.83, n).rotateX(-Math.PI / 2), m);
  const strip = (m, x, y, z, w, h, d, rot = 0) => add(new T.BoxGeometry(w, h, d).rotateZ(rot), m, x, y, z);
  const slim = style % 2 === 0;
  shape(pants, [
    [0.66, 0, 0.14, 0.099],
    [0.742, 0, 0.168, 0.122],
    [0.845, 0, 0.14, 0.106],
  ]);
  shape(shirt, [
    [heritage ? 0.53 : 0.775, 0, heritage ? 0.21 : 0.166, heritage ? 0.144 : 0.126],
    [0.815, 0, 0.16, 0.12],
    [0.92, 0, slim ? 0.127 : 0.152, 0.102],
    [1.09, -0.009, 0.171, 0.122],
    [1.216, 0, 0.199, 0.108],
    [1.254, 0, 0.185, 0.09],
    [1.29, 0, 0.082, 0.075],
  ]);
  shape(heritage ? accessory : ivory, [
    [0.812, 0, 0.166, 0.124],
    [heritage ? 0.897 : 0.836, 0, 0.154, 0.119],
  ]);
  shape(
    skin,
    [
      [1.25, 0, 0.064, 0.065],
      [1.38, -0.01, 0.05, 0.049],
    ],
    8,
  );
  shape(ivory, [
    [1.268, 0, 0.114, 0.087],
    [1.303, 0, 0.081, 0.077],
  ]);
  if (heritage) {
    strip(ivory, 0.004, 1.144, 0.13, 0.032, 0.329, 0.012, -0.51);
    strip(ivory, 0.045, 1.206, 0.125, 0.025, 0.158, 0.012, 0.49);
  } else {
    strip(ivory, 0.087, 1.139, 0.115, 0.066, 0.012, 0.014);
    if (style % 3 === 0) strip(accessory, 0, 1.016, 0.123, 0.21, 0.026, 0.012);
  }
  // 下巴、颧骨、发际线分别塑形。发片压住后脑，发梢没有与头皮共面的区域。
  shape(
    skin,
    [
      [1.316, -0.052, 0.052, 0.05],
      [1.358, -0.023, 0.086, 0.096],
      [1.414, -0.011, 0.112, 0.117],
      [1.493, 0, 0.115, 0.119],
      [1.557, 0, 0.083, 0.087],
    ],
    12,
  );
  for (const s of [-1, 1]) {
    oval(skin, s * 0.108, 1.407, 0, 0.021, 0.032, 0.021, 6);
    oval(ink, s * 0.046, 1.436, 0.12, 0.011, 0.015, 0.009, 6);
    strip(hair, s * 0.046, 1.463, 0.115, 0.036, 0.007, 0.011, -s * 0.09);
  }
  oval(skin, 0, 1.406, 0.129, 0.016, 0.019, 0.016, 6);
  strip('#9a5447', 0, 1.367, 0.121, 0.044, 0.007, 0.009);
  oval(hair, 0, 1.461, -0.054, 0.124, 0.139, 0.099, 12);
  add(
    new T.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, 1.64).scale(0.127, 0.124, 0.144).rotateX(-0.23),
    hair,
    0,
    1.475,
    0,
  );
  if (heritage || style === 2) {
    oval(hair, 0, heritage ? 1.576 : 1.375, -0.111, 0.085, heritage ? 0.086 : 0.154, 0.083);
    if (heritage) strip(accessory, 0, 1.57, -0.112, 0.25, 0.017, 0.02, 0.16);
  } else if (style !== 3) {
    if (style === 1) {
      shape(accessory, [[1.493, 0, 0.14, 0.152], [1.536, 0, 0.142, 0.154],
        [1.604, 0, 0.105, 0.118], [1.634, 0, 0.04, 0.051]], 12);
      oval(accessory, 0, 1.505, 0.143, 0.132, 0.014, 0.098, 12);
    } else {
      shape(
        '#e6c18d',
        [
          [1.488, 0, 0.247, 0.262],
          [1.51, 0, 0.244, 0.259],
          [1.53, 0, 0.15, 0.158],
          [1.615, 0, 0.133, 0.149],
          [1.644, 0, 0.096, 0.12],
        ],
        16,
      );
      shape(
        accessory,
        [
          [1.53, 0, 0.154, 0.162],
          [1.566, 0, 0.147, 0.159],
        ],
        16,
      );
    }
  }
  if (!heritage && (style === 1 || style === 4)) {
    oval(accessory, 0, 1.035, -0.138, 0.16, 0.207, 0.102);
    strip(pants, 0, 1.017, -0.221, 0.202, 0.134, 0.04);
    strip(ivory, 0, 1.059, -0.245, 0.192, 0.014, 0.014);
    for (const s of [-1, 1]) strip(pants, s * 0.123, 1.126, 0.092, 0.034, 0.294, 0.036, s * -0.12);
  }
  const body = join();
  shape(
    pants,
    [
      [-0.65, 0.02, 0.051, 0.051],
      [-0.618, 0.02, 0.062, 0.059],
      [-0.454, 0.021, 0.068, 0.071],
      [-0.33, -0.018, 0.061, 0.072],
      [-0.12, 0, 0.083, 0.096],
      [0.019, 0, 0.079, 0.092],
    ],
    8,
  );
  oval(ivory, 0, -0.676, 0.028, 0.066, 0.054, 0.121);
  strip(ink, 0, -0.721, 0.028, 0.121, 0.028, 0.209);
  strip(accessory, 0, -0.667, 0.096, 0.107, 0.018, 0.034);
  const leg = join();
  shape(
    skin,
    [
      [-0.527, -0.063, 0.028, 0.034],
      [-0.416, -0.029, 0.043, 0.046],
      [-0.267, 0, 0.045, 0.047],
      [-0.102, 0, 0.052, 0.059],
    ],
    8,
  );
  shape(
    shirt,
    [
      [heritage ? -0.443 : -0.191, 0, heritage ? 0.083 : 0.066, heritage ? 0.097 : 0.069],
      [-0.059, 0, 0.072, 0.074],
      [0.019, 0, 0.058, 0.063],
      [0.043, 0, 0.035, 0.043],
    ],
    8,
  );
  oval(skin, 0, -0.546, 0.073, 0.037, 0.068, 0.041, 6);
  return { body, leg, arm: join() };
}

// 站立姿势也供静态游客与售票员使用，肩髋原点与动态人群一致。
export function stand(model, material) {
  const group = new T.Group();
  group.add(new T.Mesh(model.body, material));
  const arms = [],
    legs = [];
  for (const s of [-1, 1]) {
    const arm = new T.Mesh(model.arm, material);
    arm.position.set(0.191 * s, SHOULDER, 0);
    arm.rotation.z = s * 0.145;
    const leg = new T.Mesh(model.leg, material);
    leg.position.set(0.083 * s, HIP, 0);
    arms.push(arm);
    legs.push(leg);
    group.add(arm, leg);
  }
  group.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return { group, arms, legs };
}
