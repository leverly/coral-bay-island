/* ================================================================== */
/*  四岛极限运动纯逻辑聚合入口（各岛实现位于 islands/<id>/extreme.js）     */
/* ================================================================== */

import { createZiplineWorld } from '../islands/emerald/extreme.js';
import { createHighlineWorld } from '../islands/cloudveil/extreme.js';
import { createSkygliderWorld } from '../islands/dream/extreme.js';
import { createMaglevWorld } from '../islands/neon/extreme.js';

export const EXTREME_WORLDS = {
  zipline: createZiplineWorld,
  highline: createHighlineWorld,
  skyglider: createSkygliderWorld,
  maglev: createMaglevWorld,
};

export { createZiplineWorld, createHighlineWorld, createSkygliderWorld, createMaglevWorld };
