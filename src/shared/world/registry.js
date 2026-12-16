/* ================================================================== */
/*  五岛世界注册表（聚合各岛 islands/<id>/meta.js，供世界地图 / UI / 测试共用）
/*  - 每座岛的主题、区域、项目、极限运动与星图坐标都随岛保存在各自目录     */
/* ================================================================== */

import { META as CORAL } from '../../islands/coral/meta.js';
import { META as EMERALD } from '../../islands/emerald/meta.js';
import { META as CLOUDVEIL } from '../../islands/cloudveil/meta.js';
import { META as DREAM } from '../../islands/dream/meta.js';
import { META as NEON } from '../../islands/neon/meta.js';

export const ISLANDS = [CORAL, EMERALD, CLOUDVEIL, DREAM, NEON];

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
