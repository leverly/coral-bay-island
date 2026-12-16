/* ================================================================== */
/*  冒险进度存档（localStorage）                                       */
/* ================================================================== */

const STORAGE_KEY = 'coral-bay-adventure-v1';

function freshWorld() {
  return {
    current: 'coral',
    visited: { coral: true },
    projects: {}, // 新岛体验项目 / 极限运动完成记录 { key: true }
    records: {},  // 各极限运动最佳成绩 { key: { runs, best, ... } }
    zones: {},    // 已进入过的区域 { [islandId:zoneId]: true }
  };
}

function fresh() {
  return {
    world: freshWorld(),
    points: 300,      // 点数余额（购票、乘坐设施消耗点数）
    ticket: false,    // 是否已购买门票（购票并验票后入园）
    paidRides: 0,     // 已付费体验设施的次数
    coins: 0,         // 旧版金币存档（保留兼容读取）
    stars: 0,
    rides: {},        // { jetski: true, wheel: true, ... }
    collected: [],    // 已收集金色海星索引
    greets: 0,        // 和游客打招呼累计次数
    racePlayed: false,
    bestRace: null,
    bestPlace: null,
    greeted: false,   // 打招呼任务是否已结算
    collectDone: false,
    finale: false,    // 是否已弹过通关庆典
    sunChase: { best: 0, runs: 0, bestCores: 0 },
    // 各设施个人记录
    records: {
      coaster: { rides: 0, bestKmh: 0, bestTime: 0 },
      wheel: { rides: 0 },
      carousel: { rides: 0 },
      pendulum: { rides: 0, bestExcite: 0 },
      ship: { rides: 0, bestExcite: 0 },
      jetski: { rides: 0, bestTime: null, bestPlace: null },
      sunwake: { best: 0, runs: 0, bestCores: 0 },
    },
    visits: {}, // 已互动过的设施 key
    finaleDone: false, // 是否已触发过“日落庆典”（世界级反馈，永久改变灯光氛围）
  };
}

export function createGameState() {
  let data = fresh();
  let hadSave = false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        data = {
          ...fresh(),
          ...parsed,
          rides: { ...(parsed.rides || {}) },
          collected: Array.isArray(parsed.collected) ? [...new Set(parsed.collected)] : [],
          sunChase: { best: 0, runs: 0, bestCores: 0, ...(parsed.sunChase || {}) },
          records: {
            coaster: { rides: 0, bestKmh: 0, bestTime: 0, ...(parsed.records?.coaster || {}) },
            wheel: { rides: 0, ...(parsed.records?.wheel || {}) },
            carousel: { rides: 0, ...(parsed.records?.carousel || {}) },
            pendulum: { rides: 0, bestExcite: 0, ...(parsed.records?.pendulum || {}) },
            ship: { rides: 0, bestExcite: 0, ...(parsed.records?.ship || {}) },
            jetski: { rides: 0, bestTime: null, bestPlace: null, ...(parsed.records?.jetski || {}) },
            sunwake: { best: 0, runs: 0, bestCores: 0, ...(parsed.records?.sunwake || {}) },
          },
          visits: { ...(parsed.visits || {}) },
          finaleDone: !!parsed.finaleDone,
          world: {
            ...freshWorld(),
            ...(parsed.world && typeof parsed.world === 'object' ? parsed.world : {}),
            visited: { coral: true, ...(parsed.world?.visited || {}) },
            projects: { ...(parsed.world?.projects || {}) },
            records: { ...(parsed.world?.records || {}) },
            zones: { ...(parsed.world?.zones || {}) },
          },
        };
        // 旧存档（只有金币、没有点数）：把金币并入点数并保留
        if (parsed.points === undefined) {
          data.points = Math.max(0, Number(data.points) || 0) + (Number(parsed.coins) || 0);
        }
        data.points = Math.max(0, Math.round(Number(data.points) || 0));
        data.ticket = !!data.ticket;
        hadSave = !!(data.coins || data.points !== 300 || data.ticket || data.stars || data.collected.length || Object.keys(data.rides).length || data.greets || data.racePlayed);
      }
    }
  } catch {
    // 隐私模式或禁用存储时忽略
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }

  function reset() {
    data = fresh();
    hadSave = false;
    save();
  }

  return {
    get data() { return data; },
    get hadSave() { return hadSave; },
    save,
    reset,
  };
}
