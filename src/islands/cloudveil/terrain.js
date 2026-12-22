import { grade } from './routes.js';
import { smoothstep as smooth } from '../../shared/core/rng.js';

// 地方坐标以米计，北为 -Z。水街贯穿东西，三条石桥通向西园、山门和茶山。
export const CANAL = { z: 26, half: 5.6, end: 64, water: 0.72, quay: 2.2 };
export const BRIDGES = [-38, 0, 38];
export const SPAWN = { x: -12, z: 34.7, yaw: -0.74, pitch: 0.106 };
export const SITES = {
  spawn: SPAWN,
  station: { x: 1, z: 62, yaw: 0.25 },
  gate: { x: 0, z: 11 },
  pond: { x: -13, z: 10 },
  tea: { x: 50, z: -2 },
  pagoda: { x: 0, z: -49 },
  highlineStart: [-33.5, -17],
  highlineEnd: [33.5, -23],
  garden: { x: -46, z: 1 },
  stoneGarden: { x: -62, z: -7 },
  print: { x: -52, z: 11.4 },
  kunqu: { x: 18, z: 11.4 },
};
export function radius(a) {
  return 93 + 6 * Math.sin(3 * a + 0.7) + 5 * Math.cos(5 * a - 0.4) + 3 * Math.sin(8 * a + 1.1);
}

const hill = (x, z, a, b, w, d) => Math.exp(-(((x - a) / w) ** 2 + ((z - b) / d) ** 2));
const flat = (h, x, z, a, b, w, d, y) => h + (y - h) * smooth(1.66, 0.85, ((x - a) / w) ** 2 + ((z - b) / d) ** 2);
export function bridgeHeight(z) {
  const f = (z - CANAL.z) / 9;
  return CANAL.quay + 0.08 + 2.38 * Math.max(0, 1 - f * f);
}
export function walkable(x, z) {
  if (Math.abs(x) < CANAL.end + 0.32 && Math.abs(z - CANAL.z) < CANAL.half + 0.34) return false;
  if (Math.hypot(x - SITES.garden.x, z - SITES.garden.z) < 5.14) return false;
  return true;
}

export function height(x, z) {
  const edge = radius(Math.atan2(z, x)) - Math.hypot(x, z);
  const sea = -5 * smooth(1, -16, edge);
  if (edge <= 0) return sea;
  const fold =
    Math.sin(0.25 * x + Math.cos(z * 0.19)) * Math.cos(0.28 * z - 0.11 * x) + 0.33 * Math.sin(0.49 * x + 0.31 * z);
  const west = 14.4 * hill(x, z, -34, -19, 19, 20) + 11 * hill(x, z, -41, -48, 19, 17);
  const east = 15.5 * hill(x, z, 34, -24, 21, 19) + 8 * hill(x, z, 44, -46, 21, 17);
  const ridge =
    16 * hill(x, z, 0, -52, 27, 25) +
    21 * hill(x, z, 18, -67, 11, 14) +
    24 * hill(x, z, -18, -62, 10, 15) +
    14 * hill(x, z, -62, -34, 9, 16) +
    15 * hill(x, z, 65, -32, 11, 15);
  const north = smooth(10, -13, z);
  let h =
    CANAL.quay +
    north * (west + east + ridge + 0.85 * fold) +
    6.4 * hill(x, z, 51, -2, 16, 15) * smooth(13, 2, z) +
    smooth(42, 56, z) * (4.3 * hill(x, z, -40, 57, 17, 13) + 2.6 * hill(x, z, 38, 65, 24, 19) + 0.36 * fold);
  h = flat(h, x, z, -33.5, -17, 5, 5, 15.5);
  h = flat(h, x, z, 33.5, -23, 5, 5, 15.5);
  h = flat(h, x, z, 0, -49, 9, 10, 18);
  h = flat(h, x, z, 42, -50, 11, 12, 12);
  h = flat(h, x, z, -39, -49, 8, 8, 14);
  h = flat(h, x, z, 18, 60, 9, 8, 3.5);
  h = flat(h, x, z, -45, 0, 16, 11, 2.2);
  h = flat(h, x, z, -62, -7, 9, 8, 2.6);
  h = flat(h, x, z, 50, -2, 5, 5, 9.5);
  // 茶垄沿南坡下降，土层低于石坎。
  const d = Math.hypot(x - 50, z + 2);
  h += (9.5 - 0.48 * Math.max(0, d - 2.3) - h) * smooth(9, 6.2, d) * smooth(0.8, 1.9, z + 2);
  h = grade(x, z, h);
  const quay = Math.max(Math.abs(x) - CANAL.end, Math.abs(z - CANAL.z) - CANAL.half);
  h += (0.08 - h) * smooth(0.26, -0.1, quay);
  return sea + h * smooth(0, 11, edge);
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){float a=atan(p.y,p.x); return 93.0+6.0*sin(3.0*a+.7)+5.0*cos(5.0*a-.4)+3.0*sin(8.0*a+1.1);}`,
  palette: {
    sand: [227, 211, 176],
    grassA: [127, 151, 70],
    grassB: [52, 98, 63],
    rock: [133, 127, 107],
    deep: [27, 83, 92],
  },
};
