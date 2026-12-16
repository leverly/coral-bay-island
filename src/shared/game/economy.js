/* ================================================================== */
/*  点数经济：门票、各游乐项目消费与奖励                                 */
/* ================================================================== */

/** 入园门票价格（点） */
export const TICKET_PRICE = 100;

/** 首次进入时的初始点数 */
export const STARTING_POINTS = 300;

/** 每次打开页面时，若点数不足以购票，园方补足到该值，避免无法入园 */
export const GIFT_MIN_POINTS = 100;

/** 各游乐项目单次体验消耗的点数 */
export const RIDE_COSTS = {
  carousel: 20,
  pendulum: 25,
  ship: 30,
  wheel: 40,
  coaster: 50,
  jetski: 60,
  sunwake: 80,
};

/** 四座主题岛上的主题极限运动单次体验价格（与珊瑚湾 RIDE_COSTS 分开维护） */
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

/** 收集金色海星的奖励点数 */
export const STAR_POINTS = 10;
export const STAR_BONUS_ALL = 150;

/** 向游客打招呼的奖励点数 */
export const GREET_POINTS = 5;
