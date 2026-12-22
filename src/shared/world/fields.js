/* ================================================================== */
/*  四座主题岛地形聚合入口（保持原 API，地形实现位于各岛 terrain.js）     */
/*  - 坐标原点为各岛中心，单位米，x 向东、z 向南                          */
/*  - 无 DOM，可 Node 测试                                               */
/* ================================================================== */

import * as emeraldT from '../../islands/emerald/terrain.js';
import * as cloudveilT from '../../islands/cloudveil/terrain.js';
import * as dreamT from '../../islands/dream/terrain.js';
import * as neonT from '../../islands/neon/terrain.js';

const DEFS = {
  emerald: { radius: emeraldT.radius, height: emeraldT.height, walkable: emeraldT.walkable, centerY: 0 },
  cloudveil: { radius: cloudveilT.radius, height: cloudveilT.height, walkable: cloudveilT.walkable },
  dream: { radius: dreamT.radius, height: dreamT.height, walkable: dreamT.walkable },
  neon: { radius: neonT.radius, height: neonT.height },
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
