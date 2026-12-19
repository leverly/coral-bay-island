/* ================================================================== */
/*  行走体力：只由自由行走消耗，体验项目与骑乘不计时                     */
/* ================================================================== */

export const ENERGY_MAX = 5;
export const ENERGY_BAR_SECONDS = 120;
export const FOOD_COST = 20;

const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

/** 将体力相关字段归一化，兼容没有新字段的旧存档。 */
export function normalizeEnergy(data) {
  if (!data || typeof data !== 'object') return data;
  data.energy = Math.max(0, Math.min(ENERGY_MAX, Math.floor(finite(data.energy, ENERGY_MAX))));
  data.energyWalkSeconds = Math.max(0, Math.min(ENERGY_BAR_SECONDS - Number.EPSILON,
    finite(data.energyWalkSeconds, 0)));
  return data;
}

/**
 * 累计一次自由行走帧，返回本帧消耗的体力格数。
 * moving=false 时不推进计时；体力耗尽后也不会继续累积。
 */
export function tickEnergy(data, dt, moving) {
  normalizeEnergy(data);
  const seconds = finite(dt, 0);
  if (!moving || seconds <= 0 || data.energy <= 0) return 0;

  data.energyWalkSeconds += seconds;
  let lost = 0;
  while (data.energy > 0 && data.energyWalkSeconds >= ENERGY_BAR_SECONDS) {
    data.energy -= 1;
    data.energyWalkSeconds -= ENERGY_BAR_SECONDS;
    lost += 1;
  }
  normalizeEnergy(data);
  return lost;
}

/** 购买一份食物恢复一格体力；返回是否成功及失败原因。 */
export function buyEnergyFood(data, points, cost = FOOD_COST) {
  normalizeEnergy(data);
  const balance = Math.max(0, finite(points, 0));
  const price = Math.max(0, finite(cost, FOOD_COST));
  if (data.energy >= ENERGY_MAX) return { ok: false, reason: 'full', points: balance };
  if (balance < price) return { ok: false, reason: 'points', points: balance };
  data.energy += 1;
  normalizeEnergy(data);
  return { ok: true, reason: 'bought', points: balance - price };
}
