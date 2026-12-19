/* ================================================================== */
/*  点数经济：门票、各游乐项目消费与奖励                                 */
/* ================================================================== */

/** 入园门票价格（点） */
export const TICKET_PRICE = 100;

/** 首次进入时的初始点数 */
export const STARTING_POINTS = 2000;

/** 每次打开页面时，若点数不足以购票，园方补足到该值，避免无法入园 */
export const GIFT_MIN_POINTS = 100;

/** 各游乐项目一次性解锁价格 */
export const RIDE_COSTS = {
  carousel: 20,
  pendulum: 25,
  ship: 30,
  wheel: 40,
  coaster: 50,
  jetski: 60,
};

/** 四座主题岛极限运动的一次性解锁价格 */
export const EXTREME_COSTS = {
  zipline: 55,
  highline: 45,
  skyglider: 70,
  maglev: 80,
};

/** 统一的收费查询：珊瑚湾设施 + 四岛极限运动 */
export function projectCost(key) {
  return RIDE_COSTS[key] ?? EXTREME_COSTS[key] ?? 0;
}

/** 观光小额回馈，手动项目按难度给固定首通奖。局内得分只影响纪录。 */
export const FIRST_REWARDS = {
  carousel: 5, pendulum: 5, ship: 10, wheel: 10, coaster: 15, jetski: 40,
  zipline: 30, highline: 30, skyglider: 40, maglev: 45,
};

// 解锁发生在入场，领奖发生在完成。退出、失败都不撤销解锁，也不消耗首通机会。
export function unlockProject(game, key) {
  if (game.world.unlocked[key]) return true;
  const cost = projectCost(key);
  if (game.points < cost) return false;
  if (cost > 0) {
    game.points -= cost;
    game.world.unlocked[key] = true;
    game.paidRides += 1;
  }
  return true;
}

export function completePaidProject(game, key) {
  const completed = Object.hasOwn(RIDE_COSTS, key) ? game.rides : game.world.projects;
  if (!game.world.unlocked[key] || completed[key]) return 0;
  completed[key] = true;
  const bonus = FIRST_REWARDS[key];
  game.points += bonus;
  return bonus;
}

export function recordExtremeResult(game, key, result) {
  const rec = game.world.records[key] ??= { runs: 0, best: 0 };
  rec.runs = (rec.runs || 0) + 1;
  rec.best = Math.max(rec.best || 0, result.score || 0);
  if (!result.success) return 0;
  if (key === 'highline') rec.bestTime = Math.min(rec.bestTime ?? Infinity, result.time);
  if (key === 'maglev' && result.bestLap != null) rec.bestLap = Math.min(rec.bestLap ?? Infinity, result.bestLap);
  return completePaidProject(game, key);
}

export function projectOffer(game, key) {
  const completed = Object.hasOwn(RIDE_COSTS, key) ? game.rides : game.world.projects;
  if (completed[key]) return '已完成 · 免费重玩';
  const price = game.world.unlocked[key] ? '免费重试' : `解锁 ${projectCost(key)} 点`;
  return `${price} · 首通 +${FIRST_REWARDS[key]}`;
}

/** 收集金色海星的奖励点数 */
export const STAR_POINTS = 10;
export const STAR_BONUS_ALL = 150;

/** 向游客打招呼的奖励点数 */
export const GREET_POINTS = 5;

export function recordGreeting(game) {
  game.greets += 1;
  if (game.greeted) return 0;
  game.greeted = true;
  game.points += GREET_POINTS;
  return GREET_POINTS;
}
