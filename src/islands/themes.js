/* ================================================================== */
/*  四岛主题配置聚合（配色 + 海岸着色器片段），由各岛 terrain.js 提供      */
/* ================================================================== */

import { THEME as emerald } from './emerald/terrain.js';
import { THEME as cloudveil } from './cloudveil/terrain.js';
import { THEME as dream } from './dream/terrain.js';
import { THEME as neon } from './neon/terrain.js';

export const ISLAND_THEMES = { emerald, cloudveil, dream, neon };
