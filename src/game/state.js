/* ================================================================== */
/*  冒险进度存档（localStorage）                                       */
/* ================================================================== */

const STORAGE_KEY = 'coral-bay-adventure-v1';

function fresh() {
  return {
    coins: 0,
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
        };
        hadSave = !!(data.coins || data.stars || data.collected.length || Object.keys(data.rides).length || data.greets || data.racePlayed);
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
