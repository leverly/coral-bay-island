/* ================================================================== */
/*  五岛世界注册表（纯数据，供世界地图 / 跳岛 UI / 测试共用）            */
/*  - coral 珊瑚湾沿用现有游乐场场景，不在此重复定义区域坐标            */
/*  - 其余四岛：自然 / 人文 / 奇幻 / 科幻未来                           */
/* ================================================================== */

export const ISLANDS = [
  {
    id: 'coral',
    name: '珊瑚湾',
    en: 'CORAL BAY',
    theme: '热带游乐场',
    tagline: '摩天轮、过山车与环岛摩托艇的黄金海岸',
    description: '世界的起点：一座被阳光与海浪包围的热带主题公园。七座游乐设施、十二颗金色海星和一条贴海飞行的逐晖航线。',
    color: '#ff6b5e',
    accent: '#2ec4b6',
    deep: '#7a2c14',
    icon: '🎡',
    map: { x: 0.51, y: 0.56 },
    highlights: ['飞龙过山车', '珊瑚之眼摩天轮', '摩托艇环岛大奖赛', '逐晖航线', '12 颗金色海星'],
    zones: [],
    sport: null,
    legacy: true,
  },
  {
    id: 'emerald',
    name: '翡翠原屿',
    en: 'EMERALD WILDS',
    theme: '自然风光',
    tagline: '活火山、雨林飞瀑与千年巨树的原始秘境',
    description: '一座被雨林覆盖的火山岛：从林间冷泉一路走到火山口边缘，再从火山腰乘飞索滑进树冠深处。',
    color: '#2fae6f',
    accent: '#ffd166',
    deep: '#123c2c',
    icon: '🌿',
    map: { x: 0.19, y: 0.69 },
    highlights: ['火山飞索', '林间冷泉', '古树观景台', '火山口瞭望'],
    sport: { key: 'zipline', name: '火山飞索', icon: '🪂', cost: 55, kind: 'zipline' },
    zones: [
      {
        id: 'camp', name: '雨林驿站', short: '驿站', icon: '🌿', hint: '登岛栈道与飞瀑冷泉',
        projects: [
          { key: 'emerald_spring', name: '林间冷泉', icon: '💧', type: 'experience', reward: 20, desc: '在瀑布下的天然冷泉泡脚听水声' },
        ],
      },
      {
        id: 'canopy', name: '古树观景台', short: '古树', icon: '🌳', hint: '千年巨树与树冠吊桥',
        projects: [
          { key: 'emerald_canopy', name: '树冠观景台', icon: '🌳', type: 'experience', reward: 25, desc: '登上巨树平台俯瞰雨林与海岸' },
        ],
      },
      {
        id: 'volcano', name: '火山口瞭望', short: '火山', icon: '🌋', hint: '活火山口边缘的熔岩景观',
        projects: [
          { key: 'emerald_crater', name: '火山口边缘', icon: '🌋', type: 'experience', reward: 25, desc: '沿栈道走到火山口边，感受地热气流' },
        ],
      },
      {
        id: 'zipline', name: '飞索营地', short: '飞索', icon: '🪂', hint: '从火山腰滑向雨林深处',
        projects: [
          { key: 'zipline', name: '火山飞索', icon: '🪂', type: 'sport', cost: 55, desc: '150 m 高空飞索：A/D 压身过环，S 在终点前制动' },
        ],
      },
    ],
  },
  {
    id: 'cloudveil',
    name: '云阙古洲',
    en: 'CLOUDVEIL HERITAGE',
    theme: '人文古迹',
    tagline: '灯笼古街、茶山梯田与云海高阁的东方古洲',
    description: '青瓦飞檐藏在云雾里：在古街点亮河灯，去茶山品一盏新茶，登云阙阁撞钟，再走上横跨天峡的钢索。',
    color: '#d9824b',
    accent: '#e9c46a',
    deep: '#3a2a2a',
    icon: '🏮',
    map: { x: 0.25, y: 0.23 },
    highlights: ['云峡走钢丝', '灯笼古街', '茶山梯田', '云阙阁钟声'],
    sport: { key: 'highline', name: '云峡走钢丝', icon: '🌉', cost: 45, kind: 'highline' },
    zones: [
      {
        id: 'street', name: '灯笼古街', short: '古街', icon: '🏮', hint: '青瓦飞檐与千盏灯笼',
        projects: [
          { key: 'cloudveil_lantern', name: '点亮河灯', icon: '🏮', type: 'experience', reward: 20, desc: '在古街河畔放一盏许愿灯' },
        ],
      },
      {
        id: 'tea', name: '茶山梯田', short: '茶山', icon: '🍵', hint: '云雾间的层层茶垄',
        projects: [
          { key: 'cloudveil_tea', name: '云雾品茶', icon: '🍵', type: 'experience', reward: 20, desc: '在茶亭品尝新采山茶' },
        ],
      },
      {
        id: 'pagoda', name: '云阙阁', short: '云阙阁', icon: '🏯', hint: '九层古阁与晨钟暮鼓',
        projects: [
          { key: 'cloudveil_bell', name: '撞响云阙钟', icon: '🔔', type: 'experience', reward: 25, desc: '登阁撞钟，钟声传遍全岛' },
        ],
      },
      {
        id: 'gorge', name: '天峡高线', short: '天峡', icon: '🌉', hint: '两山之间的万丈钢索',
        projects: [
          { key: 'highline', name: '云峡走钢丝', icon: '🌉', type: 'sport', cost: 45, desc: '64 m 高空走钢丝：A/D 稳住重心，抵抗山谷横风' },
        ],
      },
    ],
  },
  {
    id: 'dream',
    name: '星梦浮岛',
    en: 'DREAMWEAVER ISLES',
    theme: '奇幻想象',
    tagline: '巨型水晶树、浮空城堡与双月同框的梦之群岛',
    description: '在这里，岛屿悬在云上，水晶树会唱歌。唤醒晶语森林，乘热气球环绕浮空王城，然后在浮岛之间展开三维翼行。',
    color: '#9b6bff',
    accent: '#ff8ad8',
    deep: '#2a1c55',
    icon: '🪁',
    map: { x: 0.74, y: 0.22 },
    highlights: ['星穹翼行', '浮空王城', '晶语森林', '幻月湖'],
    sport: { key: 'skyglider', name: '星穹翼行', icon: '🪁', cost: 70, kind: 'skyglider' },
    zones: [
      {
        id: 'grove', name: '晶语森林', short: '晶林', icon: '🔮', hint: '会发光的巨型水晶树',
        projects: [
          { key: 'dream_crystal', name: '唤醒水晶树', icon: '🔮', type: 'experience', reward: 25, desc: '触碰水晶树，听它回应一段旋律' },
        ],
      },
      {
        id: 'castle', name: '浮空王城', short: '王城', icon: '🏰', hint: '悬在云端的童话城堡',
        projects: [
          { key: 'dream_balloon', name: '云顶热气球', icon: '🎈', type: 'experience', reward: 25, desc: '乘热气球绕浮空城堡一圈' },
        ],
      },
      {
        id: 'lake', name: '幻月湖', short: '月湖', icon: '🌙', hint: '倒映双月与星河的湖泊',
        projects: [
          { key: 'dream_moon', name: '幻月倒影', icon: '🌙', type: 'experience', reward: 20, desc: '在湖边找到双月同框的瞬间' },
        ],
      },
      {
        id: 'glider', name: '御风台', short: '御风台', icon: '🪁', hint: '浮空岛之间的翼装航线',
        projects: [
          { key: 'skyglider', name: '星穹翼行', icon: '🪁', type: 'sport', cost: 70, desc: '360 m 三维翼行：A/D 横滚、W/S 升降、Shift 冲刺穿环' },
        ],
      },
    ],
  },
  {
    id: 'neon',
    name: '霓虹环礁',
    en: 'NEON ATOLL',
    theme: '科幻未来',
    tagline: '悬浮光轨、反重力塔与磁浮环道的未来之城',
    description: '一座建在环礁上的未来城市：全息中继站、零重力实验塔与环绕全岛的磁浮高架。戴上头盔，在光轨上刷新纪录。',
    color: '#18d6e8',
    accent: '#ff4fd8',
    deep: '#0a2338',
    icon: '🏎',
    map: { x: 0.82, y: 0.71 },
    highlights: ['磁浮环道', '反重力塔', '全息中继站', '星港大厅'],
    sport: { key: 'maglev', name: '磁浮环道', icon: '🏎', cost: 80, kind: 'maglev' },
    zones: [
      {
        id: 'starport', name: '星港大厅', short: '星港', icon: '🛸', hint: '全息阵列与自动导览机器人',
        projects: [
          { key: 'neon_starport', name: '全息导览', icon: '🛸', type: 'experience', reward: 20, desc: '唤醒星港 AI，查看环礁实时数据' },
        ],
      },
      {
        id: 'plaza', name: '全息中继站', short: '中继站', icon: '🌐', hint: '悬浮投影与光影广场',
        projects: [
          { key: 'neon_holo', name: '光影共振', icon: '🌐', type: 'experience', reward: 25, desc: '站在中继站中央，让光环随你律动' },
        ],
      },
      {
        id: 'tower', name: '反重力塔', short: '重力塔', icon: '🛰', hint: '零重力实验塔与观景环',
        projects: [
          { key: 'neon_tower', name: '零重力舱', icon: '🛰', type: 'experience', reward: 25, desc: '进入反重力舱，漂浮着俯瞰未来城' },
        ],
      },
      {
        id: 'loop', name: '磁浮环道', short: '磁浮环道', icon: '🏎', hint: '环绕未来城的发光高架环线',
        projects: [
          { key: 'maglev', name: '磁浮环道', icon: '🏎', type: 'sport', cost: 80, desc: '420 m 磁浮竞速：A/D 走线，W/Shift 推进，S 制动散热' },
        ],
      },
    ],
  },
];

export const ISLAND_BY_ID = Object.fromEntries(ISLANDS.map((i) => [i.id, i]));

/** 非珊瑚湾的四座新岛（可按需动态加载） */
export const NEW_ISLAND_IDS = ['emerald', 'cloudveil', 'dream', 'neon'];

/** 所有新岛项目（含极限运动），按 key 索引 */
export const PROJECT_BY_KEY = (() => {
  const map = {};
  for (const isl of ISLANDS) {
    for (const zone of isl.zones || []) {
      for (const p of zone.projects || []) {
        map[p.key] = { ...p, islandId: isl.id, zoneId: zone.id, zoneName: zone.name };
      }
    }
  }
  return map;
})();

/** 活跃的极限运动定义（key 与 PROJECT_BY_KEY 对齐） */
export const SPORT_BY_KEY = Object.fromEntries(
  ISLANDS.filter((i) => i.sport).map((i) => [i.sport.key, { ...i.sport, islandId: i.id }])
);

export function islandProgress(islandId, G) {
  const isl = ISLAND_BY_ID[islandId];
  if (!isl) return { done: 0, total: 0 };
  if (isl.legacy) {
    const done = ['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship', 'sunwake']
      .filter((k) => !!(G?.rides?.[k] || ((G?.records?.[k]?.rides || 0) > 0))).length;
    return { done, total: 7 };
  }
  const projects = (isl.zones || []).flatMap((z) => z.projects || []);
  const done = projects.filter((p) => !!G?.world?.projects?.[p.key]).length;
  return { done, total: projects.length };
}
