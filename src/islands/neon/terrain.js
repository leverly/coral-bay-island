/* ================================================================== */
/*  霓虹环礁 NEON ATOLL —— 纯函数地形（海岸半径 + 高度场）                */
/*  外环陆地 + 中央泄湖 + 工业平台                                       */
/* ================================================================== */

export const SPAWN = { x: 20.5, z: 0, yaw: Math.PI/2, pitch: .29 };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x, z, cx, cz, r) => {
  const d2 = (x - cx) ** 2 + (z - cz) ** 2;
  return Math.exp(-d2 / (r * r));
};

export function radius(th) {
  return 58 + 2.6 * Math.sin(4 * th - 0.3) + 1.5 * Math.cos(3 * th + 0.9) + 0.8 * Math.sin(6 * th);
}

export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x));
  const t = r / edge;
  // 环礁：r < 15 是泄湖，15..edge*0.88 是台地，外缘缓坡入海
  const ringLand = smooth(10, 16, r) * smooth(1.0, 0.86, t);
  const base = 1.25 * ringLand;
  const beach = -0.55 * smooth(0.93, 1.26, t);
  const sea = -4.6 * smooth(1.12, 2.0, t);
  const lagoon = -3.2 * smooth(18, 6, r);
  // 北侧星港平台略高，西侧反重力塔基座
  const platform = 0.9 * bump(x, z, 0, -17, 6);

  // 环礁中央拉平到 0 附近再叠加泄湖
  const ripple = 0.06 * Math.sin(x * 0.5) * Math.cos(z * 0.45) * ringLand;
  const land = base + platform + ripple;
  const lagoonMask = smooth(20, 10, r);
  return land * (1 - lagoonMask) + lagoon * lagoonMask + beach * smooth(20, 26, r) + sea;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 58.0 + 2.6*sin(4.0*th-0.3) + 1.5*cos(3.0*th+0.9) + 0.8*sin(6.0*th); }`,
  palette: { sand: [196, 212, 224], grassA: [80, 104, 122], grassB: [42, 58, 78], rock: [96, 122, 148], deep: [8, 48, 78] },
};
