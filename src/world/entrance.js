import { heightAt } from './terrain.js';
import { LAYOUT } from './layout.js';

/* ================================================================== */
/*  入口区域坐标系与验票围栏配置                                         */
/*  - 以入口拱门为原点：lx 沿拱门横梁（东为正），lz 指向沙滩外侧（+lz），  */
/*    岛内为负；与 LAYOUT.entrance 的旋转一致                            */
/* ================================================================== */

export const ADMISSION = {
  // 验票围栏所在的入口局部 z 坐标（穿过拱门所在平面）
  line: 0,
  // 主入口闸门（主小径穿过处）开口范围
  mainGate: { lx0: -1.0, lx1: 1.35 },
  // 东侧栈桥小径闸门开口范围
  sideGate: { lx0: 2.92, lx1: 4.76 },
  // 售票亭（拱门外侧左手边沙滩上）
  booth: { lx: -3.3, lz: 2.0, radius: 2.05 },
  // 售票处交互圆牌（靠近主小径，玩家在外侧即可触发）
  ticketMarker: { lx: 2.05, lz: 2.45, radius: 2.4 },
  // 玩家步行初始点（拱门外侧沙滩，面向拱门）
  spawn: { lx: 0.55, lz: 4.8, pitch: 0.04 },
  // 入口主小径在局部坐标中的横坐标
  pathLx: 0.18,
};

/** 入口局部坐标 → 世界坐标 [x, z] */
export function entranceToWorld(lx, lz) {
  const { x, z, rot } = LAYOUT.entrance;
  const c = Math.cos(rot), s = Math.sin(rot);
  return [x + lx * c + lz * s, z - lx * s + lz * c];
}

/** 世界坐标 → 入口局部坐标 [lx, lz] */
export function worldToEntrance(x, z) {
  const { x: ex, z: ez, rot } = LAYOUT.entrance;
  const dx = x - ex, dz = z - ez;
  const c = Math.cos(rot), s = Math.sin(rot);
  return [dx * c - dz * s, dx * s + dz * c];
}

/** 入口局部坐标处的地面高度 */
export function groundAtLocal(lx, lz) {
  const [x, z] = entranceToWorld(lx, lz);
  return heightAt(x, z);
}

/** 步行初始位置（世界坐标）与面向拱门的朝向 */
export function getEntranceSpawn() {
  const { lx, lz, pitch } = ADMISSION.spawn;
  const [x, z] = entranceToWorld(lx, lz);
  const [ax, az] = entranceToWorld(ADMISSION.pathLx, 0);
  const yaw = Math.atan2(-(ax - x), -(az - z));
  return { x, z, yaw, pitch };
}

/** 步行初始位置面向拱门内侧（穿过闸门后）的朝向 */
export function getInnerFacing() {
  const s = getEntranceSpawn();
  return { x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch };
}

/**
 * 生成验票围栏的移动规则：
 *  - 除非持有门票并从闸门开口穿过，否则不能跨越围栏线
 *  - 围栏线以外的岸边可自由走动
 */
export function makeAdmissionRule(hasTicketFn) {
  const gaps = [ADMISSION.mainGate, ADMISSION.sideGate];
  return function admissionAllowed(x0, z0, x1, z1) {
    const [lx0, lz0] = worldToEntrance(x0, z0);
    const [lx1, lz1] = worldToEntrance(x1, z1);
    const a = lz0 - ADMISSION.line;
    const b = lz1 - ADMISSION.line;
    // 没有跨越围栏线
    if ((a > 0 && b > 0) || (a < 0 && b < 0)) return true;
    if (a === 0 && b === 0) return true;
    // 计算与围栏线的交点
    const denom = lz0 - lz1;
    const t = Math.abs(denom) < 1e-6 ? 0 : (lz0 - ADMISSION.line) / denom;
    const k = Math.min(1, Math.max(0, t));
    const crossLx = lx0 + (lx1 - lx0) * k;
    const inGap = gaps.some((g) => crossLx >= g.lx0 && crossLx <= g.lx1);
    return inGap && !!hasTicketFn();
  };
}

/** 沿围栏线扫描岛屿两端（世界坐标 x,z 在岸上且高度 > 阈值） */
export function fenceExtent(lz = ADMISSION.line, minHeight = 0.02) {
  let lo = null, hi = null;
  for (let lx = -70; lx <= 70; lx += 0.25) {
    const [x, z] = entranceToWorld(lx, lz);
    if (heightAt(x, z) > minHeight) {
      if (lo === null) lo = lx;
      hi = lx;
    }
  }
  return { lxMin: lo ?? -14, lxMax: hi ?? 37 };
}

/** 围栏是否挡住该点（在围栏线以内/外侧均可站，线是阻挡穿越） */
export function isInsidePark(x, z) {
  const [, lz] = worldToEntrance(x, z);
  return lz < ADMISSION.line;
}
