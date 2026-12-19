/* ================================================================== */
/*  翡翠原屿 EMERALD WILDS —— 纯函数地形（海岸半径 + 高度场）             */
/*  扩建后的峡谷热带雨林：两侧台地 + 南北主峡谷 + 河流阶地                */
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
  // 外缘留出海岸湿地、河口和环岛雨林缓冲带。
  return 52 + 5.6 * Math.sin(3 * th + 0.5) + 3.0 * Math.cos(5 * th - 0.6) + 1.8 * Math.sin(2 * th + 2.0);
}

export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x));
  const t = r / edge;
  const base = 1.35 * smooth(1.0, 0.72, t);
  const beach = -0.62 * smooth(0.94, 1.28, t);
  const sea = -4.4 * smooth(1.12, 2.0, t);

  // 峡谷两侧抬升的台地，北侧稍高，形成远景山脊与真实的进峡落差。
  const westPlateau = 12.5 * bump(x, z, -18, -1, 16) + 3.8 * bump(x, z, -28, 18, 11);
  const eastPlateau = 13.5 * bump(x, z, 18, -4, 17) + 4.2 * bump(x, z, 29, 16, 10);
  const northRidge = 8.5 * bump(x, z, 0, -28, 16) + 4.8 * bump(x, z, -8, -38, 10);
  const southTerrace = 3.2 * bump(x, z, 4, 29, 17);

  // 南北贯通的深切河谷：谷底保留缓坡，x 方向两侧形成岩壁和林线。
  const canyonAxis = Math.exp(-((x + 0.8) * (x + 0.8)) / 62);
  const canyonLength = smooth(-43, -33, z) * (1 - smooth(29, 42, z));
  const canyon = -7.8 * canyonAxis * canyonLength;
  const riverBed = -1.65 * Math.exp(-((x + 0.8) * (x + 0.8)) / 5.4) * canyonLength;
  const riverBend = 0.95 * Math.sin(z * 0.14 + 0.8) * Math.exp(-((x + 0.8) * (x + 0.8)) / 26) * canyonLength;
  // 河谷底部的连续阶地，保证水岸是可游览的陆地而不是一条无底裂缝。
  const riverTerrace = 3.25 * Math.exp(-((x + 0.8) * (x + 0.8)) / 42) * Math.exp(-(z * z) / 780);

  // 旧火山口保留为北侧玄武岩台地与热雾景观，不再占据整座岛的视觉中心。
  const volcanicShoulder = 5.8 * bump(x, z, 4, -20, 10);
  const crater = -2.4 * bump(x, z, 4, -24, 3.8);
  const ripple = 0.18 * Math.sin(x * 0.33 + 1.1) * Math.cos(z * 0.29 - 0.4) * smooth(0.95, 0.6, t);
  return base + westPlateau + eastPlateau + northRidge + southTerrace + canyon + riverBed + riverBend + riverTerrace
    + volcanicShoulder + crater + beach + sea + ripple;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 52.0 + 5.6*sin(3.0*th+0.5) + 3.0*cos(5.0*th-0.6) + 1.8*sin(2.0*th+2.0); }`,
  palette: { sand: [221, 205, 156], grassA: [46, 126, 67], grassB: [14, 72, 43], rock: [102, 93, 77], deep: [10, 76, 88] },
};
