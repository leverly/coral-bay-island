import { gradeTrail } from './trailProfile.js';
import { smoothstep as smooth } from '../../shared/core/rng.js';

// 米制局部坐标。河道由北向南，河岸、白水和漂流均使用同一横断面。
const bump = (x, z, cx, cz, rx, rz = rx) =>
  Math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2));
export const SPAWN = { x: 10.6, z: -41, yaw: 1.255, pitch: .055 };
export const FALL = { x: -3, z: -56, lip: 40 };
export const LAUNCH = {
  raft: { x: -10.02, z: -32, width: 3.9, depth: 3, y: 10.7 },
  glide: { x: 56, z: -21, width: 7, depth: 4.2, y: 29.5 },
  rappel: { x: 4.4, z: -57.4, width: 3.6, depth: 6.6, y: 42.3 },
};
const pads = Object.values(LAUNCH);
export const BRIDGES = [
  { x: -4, z: 28, span: 26, y: 10, sag: 1.28 },
  { x: -2, z: -41, span: 30, y: 21, sag: 1.95 },
  { x: 1, z: 65, span: 24, y: 5, sag: .8 },
];
export function radius(th) {
  return 107 + 9 * Math.sin(3 * th + .5) + 6 * Math.cos(5 * th - .6)
    + 4 * Math.sin(2 * th + 2) + 2 * Math.cos(8 * th + .7);
}
export function riverX(z) {
  return -3 + smooth(-50, -34, z) * (3.7 * Math.sin(z * .118 + .75) + 1.18 * Math.sin(z * .23));
}
export function riverWidth(z) {
  return 4.15 + .54 * Math.sin(.16 * z) + 3.4 * smooth(-35, -49, z) + 4.8 * smooth(67, 98, z);
}
export function waterLevel(z) {
  return 4.2 * smooth(91, -52, z) + 2.3 * smooth(-14, -22, z)
    + 1.85 * smooth(13, 7, z) + 1.7 * smooth(39, 32, z);
}
export function inChannel(x, z, margin = 0) {
  return z >= FALL.z && Math.abs(x - riverX(z)) < riverWidth(z) + margin;
}
export function walkable(x, z) {
  return !inChannel(x, z, .22) && !(z > -57 && z < -54 && Math.abs(x - FALL.x) < 12);
}

function terrace(h, x, z, cx, cz, rx, rz, level) {
  return h + (level - h) * smooth(1.55, .85, ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2);
}

export function height(x, z) {
  const edge = radius(Math.atan2(z, x));
  const coast = edge - Math.hypot(x, z);
  const seabed = -4.6 * smooth(1, -19, coast);
  if (coast <= 0) return seabed;
  const land = smooth(0, 14, coast);
  const fold = Math.sin(x * .22 + Math.sin(z * .23)) * Math.cos(.19 * z - .12 * x)
    + .38 * Math.cos(x * .51 - z * .38) + .13 * Math.sin(x * 1.17 + z * .95);
  // 两翼山脊、东部海崖与背风坡，滨海留出低平的潮间带。
  let h = 2.3 + 14 * bump(x, z, -23, -1, 32, 35) + 12 * bump(x, z, 20, -8, 29, 37)
    + 17 * bump(x, z, -56, 24, 17, 23) + 24 * bump(x, z, -48, -39, 22, 18)
    + 26 * bump(x, z, 55, -21, 17, 24) + 12 * bump(x, z, 49, 40, 24, 20)
    + 7 * bump(x, z, -4, 42, 32, 20) + 19 * bump(x, z, 0, -56, 38, 24);
  h += fold * Math.min(1.8, h * .062);
  const crest = smooth(-53.5, -57.3, z + fold * .52) * smooth(-91, -72, z)
    * smooth(34, 12, Math.abs(x + 3));
  h += (39.75 + fold * smooth(-57, -65, z) * 2.2 - h) * crest;
  h += 24 * bump(x, z, -25, -65, 11, 14) + 22 * bump(x, z, 22, -68, 12, 15);
  h = terrace(h, x, z, 55, -21, 6.4, 6, 29.5);
  h = terrace(h, x, z, 17, 12, 10, 10, 12);
  h = terrace(h, x, z, 29, 12, 7, 6, 12);
  h = terrace(h, x, z, -20, 4, 6, 5, 15);
  h = terrace(h, x, z, 33, 24, 6, 7, 9);
  h = terrace(h, x, z, 10.5, -25, 7, 8, 15);
  h = terrace(h, x, z, -18, 18, 5, 5, 13);
  for (const bridge of BRIDGES) {
    if (Math.abs(z - bridge.z) > 9) continue;
    const dx = Math.abs(x - bridge.x);
    h = terrace(h, dx, z, bridge.span / 2 + 1.8, bridge.z, 6, 6, bridge.y - .14);
  }

  // 先切开河谷，再嵌入水下 1.35m 的河床。越靠近河口，水岸越宽缓。
  if (z > -57) {
    const d = Math.abs(x - riverX(z)) - riverWidth(z);
    if (d < 10) {
      const level = waterLevel(z);
      const bank = level - 1.35 + smooth(-1.7, .65, d) * 1.7 + .15 * fold;
      const cliff = smooth(.28, 8.6 + fold * .7, d);
      const channel = bank + (Math.max(level + .62, h) - bank) * cliff;
      h += (channel - h) * smooth(-57, -54.3, z);
    }
  }
  // 桥台与陆地平接，桥腹下必须保留净空。
  for (const bridge of BRIDGES) {
    if (Math.abs(z - bridge.z) > 4) continue;
    const u = 2 * (x - bridge.x) / bridge.span;
    const limit = bridge.y - .15 - bridge.sag * (1 - u * u);
    h -= Math.max(0, h - limit) * smooth(1.1, .8, Math.abs(u)) * smooth(4, 1.3, Math.abs(z - bridge.z));
  }
  const verge = z < FALL.z ? 1 : smooth(.28, 1.2, Math.abs(x-riverX(z)) - riverWidth(z));
  h += (gradeTrail(x, z, h) - h) * verge;
  // 削去侵入甲板的坡面，水面和悬空一侧仍保留自然的河床与崖壁。
  for (const pad of pads) {
    const gap = Math.max(Math.abs(x-pad.x)-pad.width/2, Math.abs(z-pad.z)-pad.depth/2);
    if (gap < 2) h -= Math.max(0,h-pad.y+.24) * smooth(2,.48,gap);
  }
  return seabed + land * h;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 107.0 + 9.0*sin(3.0*th+0.5)
    + 6.0*cos(5.0*th-0.6) + 4.0*sin(2.0*th+2.0) + 2.0*cos(8.0*th+0.7); }`,
  palette: { sand: [224, 205, 158], grassA: [96, 132, 55], grassB: [31, 78, 45], rock: [89, 94, 73], deep: [10, 76, 88] },
};
