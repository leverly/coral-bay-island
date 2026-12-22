import { smoothstep } from '../../shared/core/rng.js';

export const SPAWN = { x: -8, z: 33, yaw: -0.18, pitch: 0.32 };
export const CASTLE = { x: 0, z: -9, r: 10.8, y: 15 };
export const LAKE = { x: 0, z: 0, r: 25, y: 2.38 };
export const STATION = { x: 0, z: 67, yaw: Math.PI };
export const TREE = { x: 39, z: -17 };

export function radius(a) {
  return 84 + 6 * Math.sin(4 * a + 0.8) + 4 * Math.cos(3 * a - 1) + 2.4 * Math.sin(9 * a + 0.35);
}

function hill(x, z, u, v, w, d) {
  return Math.exp(-(((x - u) / w) ** 2 + ((z - v) / d) ** 2));
}
// 地形和湖面上方的桥、王城广场分层。岛心保持低洼，桥下可见悬岩和水面。
export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x)) - r;
  if (edge <= 0) return -5 * smoothstep(0, -13, edge);
  const base = 3 + 0.39 * Math.sin(0.16 * x + 0.38 * Math.cos(z * 0.32)) * Math.sin(0.18 * z);
  const north =
    11 * hill(x, z, 0, -53, 32, 19) +
    7.3 * hill(x, z, 22, -56, 17, 16) +
    10 * hill(x, z, -25, -52, 17, 18) +
    6 * hill(x, z, 0, -65, 12, 13);
  const east = 8.8 * hill(x, z, 42, -18, 20, 22) + 6 * hill(x, z, 51, 16, 16, 20);
  const west = 7 * hill(x, z, -45, -14, 26, 26) + 4.3 * hill(x, z, -50, 27, 17, 18);
  let h = base + north + east + west + 2.1 * hill(x, z, 31, 47, 15, 12);
  const pad = (u, v, rad, y, margin = rad * 1.46) => {
    if (Math.abs(x - u) > rad + margin || Math.abs(z - v) > rad + margin) return;
    h += (y - h) * smoothstep(rad + margin, rad, Math.hypot(x - u, z - v));
  };
  pad(0, 27, 5, 3);
  pad(-27, -9, 4, 7);
  pad(27, -9, 4, 7);
  pad(39, -17, 7, 11);
  pad(-32, 4, 4, 7);
  pad(0, -58, 5, 17);
  pad(-39, -37, 5, 10.2, 9);
  pad(32, -44, 4, 12.4, 13);
  pad(-50, 10, 5, 7);
  pad(55, 12, 5, 8);
  pad(31, 47, 5, 5);
  pad(-44, 34, 5, 5.7);
  pad(16, 62, 5, 3);
  pad(0, 67, 5, 3);
  pad(0, 43, 11, 3);
  pad(-12, 25, 4, 3);
  // 湖岸的渐变浅滩，水陆交界固定在半径 25 米处。
  h =
    r < LAKE.r
      ? 1.15 + (LAKE.y - 1.15) * smoothstep(LAKE.r - 5, LAKE.r, r)
      : LAKE.y + (h - LAKE.y) * smoothstep(LAKE.r, LAKE.r + 3, r);
  return h * smoothstep(0, 11, edge);
}
export const walkable = (x, z) => Math.hypot(x, z) >= LAKE.r + 0.24;
export const THEME = {
  coastGLSL:
    'float coastEdge(vec2 p){float a=atan(p.y,p.x);return 84.+6.*sin(4.*a+.8)+4.*cos(3.*a-1.)+2.4*sin(9.*a+.35);}',
  palette: {
    sand: [233, 199, 220],
    grassA: [120, 145, 159],
    grassB: [76, 69, 150],
    rock: [117, 108, 158],
    deep: [54, 42, 128],
  },
};
