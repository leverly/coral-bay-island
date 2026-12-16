/* ================================================================== */
/*  四座主题岛的纯函数地形：海岸半径 + 高度场（无 DOM，可 Node 测试）     */
/*  - 坐标原点为各岛中心，单位米，x 向东、z 向南                        */
/* ================================================================== */

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x, z, cx, cz, r) => {
  const d2 = (x - cx) ** 2 + (z - cz) ** 2;
  return Math.exp(-d2 / (r * r));
};

/* ---------------- 翡翠原屿：雨林盆地 + 北侧火山 + 南侧沙滩 ---------------- */
function emeraldRadius(th) {
  return 34 + 4.2 * Math.sin(3 * th + 0.5) + 2.1 * Math.cos(5 * th - 0.6) + 1.2 * Math.sin(2 * th + 2.0);
}
function emeraldHeight(x, z) {
  const r = Math.hypot(x, z);
  const edge = emeraldRadius(Math.atan2(z, x));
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

/* ---------------- 云阙古洲：东西两山夹天峡 + 茶山梯田 + 中央云阙台 ---------------- */
function cloudveilRadius(th) {
  return 31 + 3.4 * Math.sin(3 * th + 1.4) + 2.0 * Math.cos(4 * th - 0.2) + 1.1 * Math.sin(5 * th + 0.3);
}
function cloudveilHeight(x, z) {
  const r = Math.hypot(x, z);
  const edge = cloudveilRadius(Math.atan2(z, x));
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
  // 茶山梯田：东南阶地，用台阶函数做出层层梯田
  const teaZone = bump(x, z, 14, 12, 8.5);
  const terraces = teaZone * (2.2 + Math.sin((x + z) * 0.55) * 0.7);
  const ripple = 0.12 * Math.sin(x * 0.35) * Math.cos(z * 0.31) * smooth(0.95, 0.6, t);
  return base + westMount + eastMount + valley + terrace + terraces + beach + sea + ripple;
}

/* ---------------- 星梦浮岛：中央高台 + 幻月湖 + 水晶丘陵 ---------------- */
function dreamRadius(th) {
  return 28 + 3.2 * Math.sin(4 * th + 0.8) + 1.8 * Math.cos(3 * th - 1.0);
}
function dreamHeight(x, z) {
  const r = Math.hypot(x, z);
  const edge = dreamRadius(Math.atan2(z, x));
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

/* ---------------- 霓虹环礁：外环陆地 + 中央泄湖 + 工业平台 ---------------- */
function neonRadius(th) {
  return 33 + 2.6 * Math.sin(4 * th - 0.3) + 1.5 * Math.cos(3 * th + 0.9) + 0.8 * Math.sin(6 * th);
}
function neonHeight(x, z) {
  const r = Math.hypot(x, z);
  const edge = neonRadius(Math.atan2(z, x));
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

const DEFS = {
  emerald: { radius: emeraldRadius, height: emeraldHeight, centerY: 0 },
  cloudveil: { radius: cloudveilRadius, height: cloudveilHeight },
  dream: { radius: dreamRadius, height: dreamHeight },
  neon: { radius: neonRadius, height: neonHeight },
};

export function islandRadiusAt(id, theta) {
  return (DEFS[id]?.radius || (() => 30))(theta);
}

export function islandHeightAt(id, x, z) {
  return (DEFS[id]?.height || (() => 1))(x, z);
}

export function islandRadialT(id, x, z) {
  return Math.hypot(x, z) / islandRadiusAt(id, Math.atan2(z, x));
}

export function islandDef(id) {
  return DEFS[id] || null;
}
