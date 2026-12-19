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
  // 扩建后的外缘：保留海岸湿地、河口、峡壁台地和连续环岛雨林缓冲带。
  return 68 + 7.2 * Math.sin(3 * th + 0.5) + 4.1 * Math.cos(5 * th - 0.6) + 2.4 * Math.sin(2 * th + 2.0);
}

export function height(x, z) {
  const r = Math.hypot(x, z);
  const edge = radius(Math.atan2(z, x));
  const t = r / edge;
  const base = 1.35 * smooth(1.0, 0.72, t);
  const beach = -0.62 * smooth(0.94, 1.28, t);
  const sea = -4.4 * smooth(1.12, 2.0, t);

  // 峡谷两侧抬升的台地，北侧稍高，形成远景山脊与真实的进峡落差。
  const westPlateau = 14.5 * bump(x, z, -23, -2, 20) + 5.2 * bump(x, z, -39, 19, 13);
  const eastPlateau = 15.5 * bump(x, z, 23, -5, 21) + 5.8 * bump(x, z, 39, 17, 13);
  const northRidge = 11.5 * bump(x, z, 0, -36, 21) + 6.4 * bump(x, z, -12, -49, 13);
  const southTerrace = 4.8 * bump(x, z, 5, 39, 21);

  // 南北贯通的深切河谷：谷底保留缓坡，x 方向两侧形成岩壁和林线。
  const canyonAxis = Math.exp(-((x + 0.8) * (x + 0.8)) / 74);
  const canyonLength = smooth(-56, -43, z) * (1 - smooth(38, 55, z));
  const canyon = -10.8 * canyonAxis * canyonLength;
  const riverBed = -2.25 * Math.exp(-((x + 0.8) * (x + 0.8)) / 5.4) * canyonLength;
  const riverBend = 1.2 * Math.sin(z * 0.14 + 0.8) * Math.exp(-((x + 0.8) * (x + 0.8)) / 26) * canyonLength;
  // 河谷底部的连续阶地，保证水岸是可游览的陆地而不是一条无底裂缝。
  const riverTerrace = 4.1 * Math.exp(-((x + 0.8) * (x + 0.8)) / 48) * Math.exp(-(z * z) / 1100);

  // 旧火山口保留为北侧玄武岩台地与热雾景观，不再占据整座岛的视觉中心。
  const volcanicShoulder = 5.8 * bump(x, z, 4, -20, 10);
  const crater = -2.4 * bump(x, z, 4, -24, 3.8);
  const ripple = 0.18 * Math.sin(x * 0.33 + 1.1) * Math.cos(z * 0.29 - 0.4) * smooth(0.95, 0.6, t);
  return base + westPlateau + eastPlateau + northRidge + southTerrace + canyon + riverBed + riverBend + riverTerrace
    + volcanicShoulder + crater + beach + sea + ripple;
}

export const THEME = {
  coastGLSL: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 68.0 + 7.2*sin(3.0*th+0.5) + 4.1*cos(5.0*th-0.6) + 2.4*sin(2.0*th+2.0); }`,
  palette: { sand: [221, 205, 156], grassA: [46, 126, 67], grassB: [14, 72, 43], rock: [102, 93, 77], deep: [10, 76, 88] },
};
