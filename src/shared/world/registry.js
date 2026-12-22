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

/** 非珊瑚湾的四座主题岛，首次到访时构建。 */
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

// 玩家面朝 -Z，正 yaw 向左。这里只说明直线方位，不将跨水或穿墙的直线当成路线。
export function projectBearing(player, point) {
  const dx = point.x - player.x, dz = point.z - player.z;
  const distance = Math.hypot(dx, dz);
  if (distance < point.radius) return '就在附近';
  const angle = Math.atan2(dx, -dz) + player.yaw;
  const sector = (Math.round(angle * 4 / Math.PI) % 8 + 8) % 8;
  const direction = ['↑ 前方', '↗ 右前', '→ 右侧', '↘ 右后', '↓ 身后', '↙ 左后', '← 左侧', '↖ 左前'][sector];
  return `${direction} ${Math.round(distance)} m`;
}

// 航路借用已有的首通记录，可任意顺序探索，旧存档也会点亮已完成的站点。
export function projectCompleted(key, game) {
  if (PROJECT_BY_KEY[key]) return !!game?.world?.projects?.[key];
  return !!game?.rides?.[key] || game?.records?.[key]?.rides > 0;
}

export function voyageProgress(game) {
  return ISLANDS.filter(island => projectCompleted(island.voyage, game)).length;
}

export function islandProgress(islandId, G) {
  const isl = ISLAND_BY_ID[islandId];
  if (!isl) return { done: 0, total: 0 };
  if (isl.legacy) {
    const done = ['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship']
      .filter(k => projectCompleted(k, G)).length;
    return { done, total: 6 };
  }
  const projects = (isl.zones || []).flatMap((z) => z.projects || []);
  const done = projects.filter(p => projectCompleted(p.key, G)).length;
  return { done, total: projects.length };
}
