import { LAYOUT } from '../world/layout.js';
import { heightAt, radialT } from '../world/terrain.js';

/* ================================================================== */
/*  步行地表材质检测（用于脚步声/镜头反馈）                              */
/*   - 在木栈桥/广场/小径上返回 'wood' / 'stone'                         */
/*   - 在草地上返回 'grass'，沙滩/其余返回 'sand'                         */
/* ================================================================== */

function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const dx = x2 - x1, dz = z2 - z1;
    const len2 = dx * dx + dz * dz || 1;
    let t = ((x - x1) * dx + (z - z1) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t));
    if (d < best) best = d;
  }
  return best;
}

export function surfaceAt(x, z) {
  // 栈桥木板
  if (distToPolyline(x, z, LAYOUT.pier) < 1.7) return 'wood';
  // 中央广场
  if (Math.hypot(x - LAYOUT.plaza.x, z - LAYOUT.plaza.z) < LAYOUT.plaza.r + 0.4) return 'stone';
  // 小径网络
  if (distToPolyline(x, z, LAYOUT.mainPath) < 1.4) return 'stone';
  for (const k of Object.keys(LAYOUT.paths)) {
    if (distToPolyline(x, z, LAYOUT.paths[k]) < 1.15) return 'stone';
  }
  // 草地：台地内部（高度 > 0.8 且位于岛内）
  const h = heightAt(x, z);
  if (h > 0.8 && radialT(x, z) < 0.8) return 'grass';
  return 'sand';
}
