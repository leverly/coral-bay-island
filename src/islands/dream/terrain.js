/* ================================================================== */
/*  星梦浮岛 DREAMWEAVER ISLES —— 纯函数地形（海岸半径 + 高度场）         */
/*  中央高台 + 幻月湖 + 水晶丘陵                                         */
/* ================================================================== */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x, z, cx, cz, r) => {
  const d2 = (x - cx) ** 2 + (z - cz) ** 2;
  return Math.exp(-d2 / (r * r));
};

export function radius(th) {
  return 28 + 3.2 * Math.sin(4 * th + 0.8) + 1.8 * Math.cos(3 * th - 1.0);
}

export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x));
  const t = r / edge;
  const base = 1.4 * smooth(1.0, 0.76, t);
  const beach = -0.5 * smooth(0.94, 1.28, t);
  const sea = -4.0 * smooth(1.12, 2.0, t);
  // 浮空王城基台（西南高处）
  const castle = 9.8 * bump(x, z, -10, -4, 8.0);
  // 水晶树丘陵（东北）
  const crystal = 6.4 * bump(x, z, 12, -7, 6.5);
  // 幻月湖：东南低洼湖盆
  const lake = -2.3 * bump(x, z, 9, 11, 6.2);
  const ripple = 0.12 * Math.sin(x * 0.39 + 0.4) * Math.cos(z * 0.33) * smooth(0.95, 0.6, t);
  return base + castle + crystal + lake + beach + sea + ripple;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 28.0 + 3.2*sin(4.0*th+0.8) + 1.8*cos(3.0*th-1.0); }`,
  palette: { sand: [226, 204, 224], grassA: [108, 88, 168], grassB: [62, 46, 122], rock: [140, 122, 176], deep: [54, 42, 128] },
};
