import { LAYOUT } from './layout.js';
import { ADMISSION, entranceToWorld } from './entrance.js';
import { TICKET_PRICE, RIDE_COSTS } from '../../shared/game/economy.js';

/* ================================================================== */
/*  区域地图：把整座海岛划分成 13 个主题区域                             */
/*  - 每个区域是独立的构建组织单元，启动时一次性全部构建并常驻场景；       */
/*  - zoneIdAt(x, z) 是覆盖全岛的确定性划分（不依赖 THREE，可在 Node 测试） */
/*  - 区域表同时驱动：区域 HUD、导览板地图与分区完成度统计。                */
/* ================================================================== */

const [boothX, boothZ] = entranceToWorld(ADMISSION.booth.lx, ADMISSION.booth.lz);

export const ZONES = [
  {
    id: 'arrival',
    name: '入口集散区',
    short: '入口',
    kicker: 'ARRIVAL BEACH',
    icon: '🎫',
    accent: '#1c8f86',
    accentSoft: '#7fe0d4',
    center: { x: 15.0, z: 28.6 },
    radius: 8.6,
    anchor: { x: 14.8, z: 29.2 },
    hint: '东南海滩 · 拱门、售票处与园区导览板',
    projects: [
      { key: 'ticket', name: '售票处', icon: '🎫', cost: TICKET_PRICE, at: { x: boothX, z: boothZ } },
    ],
  },
  {
    id: 'plaza',
    name: '中央喷泉广场',
    short: '广场',
    kicker: 'FOUNTAIN PLAZA',
    icon: '⛲',
    accent: '#ff6b5e',
    accentSoft: '#ffc0a8',
    center: { x: LAYOUT.plaza.x, z: LAYOUT.plaza.z },
    radius: 8.4,
    anchor: { x: 0, z: 9.5 },
    hint: '园区中心 · 各条小径交汇的许愿喷泉与小吃亭',
    projects: [
      { key: 'fountain', name: '许愿喷泉', icon: '⛲', cost: 0, at: { x: LAYOUT.plaza.x, z: LAYOUT.plaza.z } },
    ],
  },
  {
    id: 'west',
    name: '西侧帐篷市集',
    short: '市集',
    kicker: 'TENT MARKET',
    icon: '🎪',
    accent: '#9b6bff',
    accentSoft: '#d6c2ff',
    center: { x: -11.0, z: -2.2 },
    radius: 9.2,
    anchor: { x: -11.0, z: -2.2 },
    hint: '西侧草坪 · 彩色帐篷、售货亭与环线小径',
    projects: [],
  },
  {
    id: 'wheel',
    name: '珊瑚之眼摩天轮区',
    short: '摩天轮',
    kicker: 'CORAL EYE',
    icon: '🎡',
    accent: '#2ec4b6',
    accentSoft: '#a8f3e9',
    center: { x: LAYOUT.wheel.x, z: LAYOUT.wheel.z },
    radius: 9.4,
    anchor: { x: LAYOUT.wheel.x, z: LAYOUT.wheel.z },
    hint: '西南海岬 · 面朝大海的高空观景',
    projects: [
      { key: 'wheel', name: '珊瑚之眼摩天轮', icon: '🎡', cost: RIDE_COSTS.wheel, at: { x: LAYOUT.wheel.x, z: LAYOUT.wheel.z } },
    ],
  },
  {
    id: 'coaster',
    name: '飞龙过山车区',
    short: '过山车',
    kicker: 'DRAGON COASTER',
    icon: '🎢',
    accent: '#e6483d',
    accentSoft: '#ffb3a6',
    center: { x: 11.0, z: -2.5 },
    radius: 11.4,
    anchor: { x: 7.5, z: -1.5 },
    hint: '中央腹地 · 盘踞小丘的红色钢架轨道',
    projects: [
      { key: 'coaster', name: '飞龙过山车', icon: '🎢', cost: RIDE_COSTS.coaster, at: { x: LAYOUT.coaster.station.x, z: LAYOUT.coaster.station.z } },
    ],
  },
  {
    id: 'carousel',
    name: '梦幻旋转木马区',
    short: '木马',
    kicker: 'DREAM CAROUSEL',
    icon: '🎠',
    accent: '#ff8a5b',
    accentSoft: '#ffd0ae',
    center: { x: LAYOUT.carousel.x, z: LAYOUT.carousel.z },
    radius: 6.4,
    anchor: { x: -10.2, z: -13.6 },
    hint: '西北草坪 · 小径分支尽头的彩灯木马',
    projects: [
      { key: 'carousel', name: '梦幻旋转木马', icon: '🎠', cost: RIDE_COSTS.carousel, at: { x: LAYOUT.carousel.x, z: LAYOUT.carousel.z } },
    ],
  },
  {
    id: 'pendulum',
    name: '疯狂大摆锤区',
    short: '大摆锤',
    kicker: 'PENDULUM PEAK',
    icon: '⚡',
    accent: '#7d5cf5',
    accentSoft: '#c9b8ff',
    center: { x: LAYOUT.pendulum.x, z: LAYOUT.pendulum.z },
    radius: 6.6,
    anchor: { x: 1.3, z: -17.8 },
    hint: '北岬中段草地 · 摆锤呼啸的高空区',
    projects: [
      { key: 'pendulum', name: '疯狂大摆锤', icon: '⚡', cost: RIDE_COSTS.pendulum, at: { x: LAYOUT.pendulum.x, z: LAYOUT.pendulum.z } },
    ],
  },
  {
    id: 'ship',
    name: '黑珍珠海盗船区',
    short: '海盗船',
    kicker: 'BLACK PEARL',
    icon: '🏴‍☠️',
    accent: '#c0392b',
    accentSoft: '#f0a898',
    center: { x: LAYOUT.ship.x, z: LAYOUT.ship.z },
    radius: 6.6,
    anchor: { x: 5.4, z: -20.5 },
    hint: '北岬东北草坪 · 水池上摇摆的海盗船',
    projects: [
      { key: 'ship', name: '黑珍珠海盗船', icon: '🏴‍☠️', cost: RIDE_COSTS.ship, at: { x: LAYOUT.ship.x, z: LAYOUT.ship.z } },
    ],
  },
  {
    id: 'lighthouse',
    name: '北岬灯塔区',
    short: '灯塔',
    kicker: 'NORTH CAPE',
    icon: '🗼',
    accent: '#f0b429',
    accentSoft: '#ffe2a0',
    center: { x: LAYOUT.lighthouse.x, z: LAYOUT.lighthouse.z },
    radius: 7.4,
    anchor: { x: LAYOUT.lighthouse.x, z: LAYOUT.lighthouse.z },
    hint: '岛屿最北端岬角 · 眺望全岛与落日',
    projects: [
      { key: 'lighthouse', name: '灯塔观景台', icon: '🗼', cost: 0, at: { x: LAYOUT.lighthouse.x, z: LAYOUT.lighthouse.z } },
    ],
  },
  {
    id: 'harbor',
    name: '摩托艇码头区',
    short: '码头',
    kicker: 'JETSKI HARBOR',
    icon: '🌊',
    accent: '#0c6ea8',
    accentSoft: '#9fd8ff',
    center: { x: 9.6, z: 32.0 },
    radius: 8.2,
    anchor: { x: 9.6, z: 34.5 },
    hint: '南侧海滩与木栈桥 · 环岛摩托艇起跑线',
    projects: [
      { key: 'jetski', name: '摩托艇环岛大奖赛', icon: '⚡', cost: RIDE_COSTS.jetski, at: { x: 8.9, z: 30.6 } },
    ],
  },
  {
    id: 'east',
    name: '逐晖航线起飞区',
    short: '逐晖',
    kicker: 'SUNWAKE COAST',
    icon: '🌅',
    accent: '#ff9f43',
    accentSoft: '#ffd9a8',
    center: { x: 38.6, z: 13.2 },
    radius: 6.8,
    anchor: { x: 32, z: 14.5 },
    hint: '东侧外圈海滩 · 面向外海的贴海穿环航线',
    projects: [
      { key: 'sunwake', name: '逐晖航线', icon: '🌅', cost: RIDE_COSTS.sunwake, at: { x: 38.6, z: 13.0 } },
    ],
  },
  {
    id: 'westMeadow',
    name: '西南漫游大草坪',
    short: '草坪',
    kicker: 'WEST MEADOW',
    icon: '🌿',
    accent: '#4caf6a',
    accentSoft: '#c6f0c4',
    center: { x: -33.8, z: 18.0 },
    radius: 10.5,
    anchor: { x: -33.8, z: 18.0 },
    hint: '岛屿西南外扩草坪 · 环线小径与开阔草地自由漫步',
    projects: [],
  },
  {
    id: 'northMeadow',
    name: '东北花海草甸',
    short: '草甸',
    kicker: 'NORTHEAST MEADOW',
    icon: '🌼',
    accent: '#f0a43a',
    accentSoft: '#ffe1a8',
    center: { x: 23.0, z: -13.5 },
    radius: 10.0,
    anchor: { x: 23.0, z: -13.5 },
    hint: '岛屿东北外扩草甸 · 连接海盗船与东侧海滩的自由步道',
    projects: [],
  },
];

export const ZONE_COUNT = ZONES.length;
export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));
export const ZONE_IDS = ZONES.map((z) => z.id);

// 最近邻锚点（灯塔/码头另有边界规则）
const ANCHORS = ZONES.map((z) => ({ id: z.id, x: z.anchor.x, z: z.anchor.z }));

function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const l2 = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / l2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/**
 * 世界坐标 → 区域 id（覆盖整座岛的确定性划分）。
 * 规则：
 *  - 北岬尽头划给灯塔区
 *  - 南滩摩托艇码头与伸入海面的木栈桥划给码头区
 *  - 其余按最近区域锚点归属
 */
export function zoneIdAt(x, z) {
  // 北岬灯塔区
  if (z < -29 || (z < -24 && x < -5.5)) return 'lighthouse';
  // 南滩摩托艇码头
  if (x < 12.5 && z > 28.8) return 'harbor';
  // 栈桥本体（避开入口售票处一侧）
  if (x > 19.6 && z > 27.5 && distToPolyline(x, z, LAYOUT.pier) < 4.2) return 'harbor';
  // 最近锚点
  let best = 'arrival';
  let bestD = Infinity;
  for (let i = 0; i < ANCHORS.length; i++) {
    const a = ANCHORS[i];
    const dx = x - a.x, dz = z - a.z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = a.id; }
  }
  return best;
}

export function zoneAt(x, z) {
  return ZONE_BY_ID[zoneIdAt(x, z)];
}

/** 某游乐/互动项目所属区域 */
export function zoneOfProject(key) {
  return ZONES.find((z) => z.projects.some((p) => p.key === key)) || null;
}

/** 区域内的项目列表 */
export function zoneProjects(zoneId) {
  return ZONE_BY_ID[zoneId]?.projects || [];
}

/** 项目是否已完成（纯逻辑，便于 Node 测试与完成度展示） */
export function isProjectDone(key, data) {
  if (!data) return false;
  if (key === 'ticket') return !!data.ticket;
  if (key === 'fountain') return !!(data.visits && data.visits.fountain);
  if (key === 'lighthouse') return !!(data.visits && data.visits.lighthouse);
  if (data.rides && data.rides[key]) return true;
  const r = data.records && data.records[key];
  if (!r) return false;
  if (key === 'sunwake') return (r.runs || 0) > 0 || (Number(r.best) || 0) > 0;
  return (r.rides || 0) > 0;
}

/** 区域是否全部项目完成（无项目的自由探索区不计为“已完成”） */
export function isZoneDone(zone, data) {
  const projects = zone.projects || [];
  return projects.length > 0 && projects.every((p) => isProjectDone(p.key, data));
}

/** 按区域汇总完成度（只统计包含项目的区域） */
export function zoneSummary(data) {
  const scored = ZONES.filter((z) => (z.projects || []).length > 0);
  const done = scored.filter((z) => isZoneDone(z, data)).length;
  const rides = ZONES.flatMap((z) => z.projects || [])
    .filter((p) => RIDE_COSTS[p.key] !== undefined && isProjectDone(p.key, data)).length;
  const totalRides = Object.keys(RIDE_COSTS).length;
  return { zonesDone: done, totalZones: scored.length, ridesDone: rides, totalRides };
}
