/* ================================================================== */
/*  云阙古洲 CLOUDVEIL HERITAGE —— 纯函数地形（海岸半径 + 高度场）        */
/*  东西两山夹天峡 + 茶山梯田 + 中央云阙台                               */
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
  // 扩建后的云阙古洲：外缘留出环岛园路、码头与水院游览缓冲带。
  return 47 + 4.8 * Math.sin(3 * th + 1.4) + 2.8 * Math.cos(4 * th - 0.2) + 1.5 * Math.sin(5 * th + 0.3);
}

export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x));
  const t = r / edge;
  const base = 1.5 * smooth(1.0, 0.74, t);
  const beach = -0.55 * smooth(0.94, 1.28, t);
  const sea = -4.0 * smooth(1.12, 2.0, t);
  // 东西两山 + 中间天峡（沿 x≈0 的南北向凹槽）
  const westMount = 12.5 * bump(x, z, -11.5, -2.0, 7.2);
  const eastMount = 13.5 * bump(x, z, 10.5, -3.0, 7.8);
  // 天峡：在两座山之间压出一条深谷
  const canyonLine = Math.exp(-((x + 0.6) * (x + 0.6)) / 9.5);
  const canyonBand = canyonLine * smooth(8, 0, Math.abs(z + 2.5));
  const valley = -4.2 * canyonBand;
  // 北侧云阙台（古阁所在）
  const terrace = 6.8 * bump(x, z, 0, -19, 7.5);
  // 扩建后的留园水院：中央低缓园台与一湾浅水，周边仍保持可漫步高地。
  const gardenTerrace = 2.2 * bump(x, z, -13, -8, 14.5);
  const gardenLake = -1.35 * bump(x, z, -11, -8, 5.8);
  const westernGarden = 1.4 * bump(x, z, -26, 2, 9.0);
  // 茶山梯田：东南阶地，用台阶函数做出层层梯田
  const teaZone = bump(x, z, 14, 12, 8.5);
  const terraces = teaZone * (2.2 + Math.sin((x + z) * 0.55) * 0.7);
  const ripple = 0.12 * Math.sin(x * 0.35) * Math.cos(z * 0.31) * smooth(0.95, 0.6, t);
  return base + westMount + eastMount + valley + terrace + gardenTerrace + gardenLake + westernGarden + terraces + beach + sea + ripple;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 47.0 + 4.8*sin(3.0*th+1.4) + 2.8*cos(4.0*th-0.2) + 1.5*sin(5.0*th+0.3); }`,
  palette: { sand: [226, 206, 168], grassA: [58, 120, 76], grassB: [32, 84, 58], rock: [128, 112, 96], deep: [28, 84, 96] },
};
