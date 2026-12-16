import { heightAt } from './terrain.js';
import { LAYOUT } from './layout.js';
import { ADMISSION, entranceToWorld } from './entrance.js';

/* ================================================================== */
/*  珊瑚湾步行配置：静态障碍、栈桥甲板高度（仅供步行控制器使用）          */
/* ================================================================== */

/** 栈桥甲板顶面高度与可行走半宽 */
const PIER_DECK_Y = 0.68;
const PIER_HALF_W = 1.12;

function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const l2 = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / l2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/** 珊瑚湾栈桥甲板：在桥面上时允许行走并抬升地面高度 */
export function onPierDeck(x, z) {
  const d = distToPolyline(x, z, LAYOUT.pier);
  if (d > PIER_HALF_W + 0.45) return null;
  const k = Math.max(0, Math.min(1, (PIER_HALF_W + 0.45 - d) / 0.45));
  return { height: PIER_DECK_Y, k };
}

/** 珊瑚湾静态兜底碰撞体（各区域构建后还会追加更精确的碰撞体） */
export function coralStaticObstacles() {
  const OBSTACLES = [];
  for (const st of LAYOUT.stalls) {
    OBSTACLES.push(st.type === 'tent'
      ? { t: 'c', x: st.x, z: st.z, r: 2.3 }
      : { t: 'r', x: st.x, z: st.z, hx: 1.38, hz: 1.28, rot: st.rot });
  }
  OBSTACLES.push({ t: 'c', x: LAYOUT.plaza.x, z: LAYOUT.plaza.z, r: 2.62 }); // 喷泉水池
  OBSTACLES.push({ t: 'c', x: LAYOUT.wheel.x, z: LAYOUT.wheel.z, r: 4.72 }); // 摩天轮平台
  OBSTACLES.push({ t: 'c', x: LAYOUT.lighthouse.x, z: LAYOUT.lighthouse.z, r: 1.95 });
  // 入口拱门两根立柱（精确放到局部 ±2.6 处，拱门中间留空供通行）
  for (const s of [-1, 1]) {
    const [px, pz] = entranceToWorld(2.6 * s, 0);
    OBSTACLES.push({ t: 'c', x: px, z: pz, r: 0.34 });
  }
  // 北岬新游乐区：旋转木马基座、大摆锤底座、海盗船水池
  OBSTACLES.push({ t: 'c', x: LAYOUT.carousel.x, z: LAYOUT.carousel.z, r: 4.1 });
  OBSTACLES.push({ t: 'c', x: LAYOUT.pendulum.x, z: LAYOUT.pendulum.z, r: 4.55 });
  OBSTACLES.push({ t: 'c', x: LAYOUT.ship.x, z: LAYOUT.ship.z, r: 5.3 });
  // 入口售票亭
  {
    const [bx, bz] = entranceToWorld(ADMISSION.booth.lx, ADMISSION.booth.lz);
    OBSTACLES.push({ t: 'r', x: bx, z: bz, hx: 2.05, hz: 1.4, rot: LAYOUT.entrance.rot });
  }
  return OBSTACLES;
}

/** 供共享步行控制器注入的珊瑚湾地形/栈桥/静态碰撞配置 */
export const coralWalkOptions = {
  groundAt: heightAt,
  deckAt: onPierDeck,
  staticColliders: coralStaticObstacles(),
};
