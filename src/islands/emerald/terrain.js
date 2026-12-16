/* ================================================================== */
/*  翡翠原屿 EMERALD WILDS —— 纯函数地形（海岸半径 + 高度场）             */
/*  雨林盆地 + 北侧火山 + 南侧沙滩                                       */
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
  return 34 + 4.2 * Math.sin(3 * th + 0.5) + 2.1 * Math.cos(5 * th - 0.6) + 1.2 * Math.sin(2 * th + 2.0);
}

export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x));
  const t = r / edge;
  const base = 1.2 * smooth(1.0, 0.72, t);
  const beach = -0.55 * smooth(0.94, 1.28, t);
  const sea = -4.2 * smooth(1.12, 2.0, t);
  // 火山：北侧（-z）主峰 + 火山口凹陷
  const volcano = 17.5 * bump(x, z, 0, -9, 13.5) + 5.0 * bump(x, z, 5, -17, 6);
  const crater = -4.6 * bump(x, z, 0, -9, 3.4);
  // 雨林起伏 + 东南峡谷溪流
  const ridge = 2.2 * bump(x, z, -14, 6, 8) + 1.6 * bump(x, z, 15, 2, 7);
  const ripple = 0.16 * Math.sin(x * 0.33 + 1.1) * Math.cos(z * 0.29 - 0.4) * smooth(0.95, 0.6, t);
  return base + volcano + crater + ridge + beach + sea + ripple;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 34.0 + 4.2*sin(3.0*th+0.5) + 2.1*cos(5.0*th-0.6) + 1.2*sin(2.0*th+2.0); }`,
  palette: { sand: [236, 214, 166], grassA: [52, 118, 62], grassB: [28, 82, 48], rock: [104, 96, 88], deep: [16, 92, 110] },
};
