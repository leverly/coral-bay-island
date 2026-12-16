/* ================================================================== */
/*  极限运动纯逻辑公共工具（无 THREE 依赖，可 Node 直接测试）             */
/*  坐标约定：s = 沿赛道进度（米），lane = 横向偏移（米）                */
/*  input: { steer: -1..1, lift: -1..1, throttle: 0..1, brake: 0..1, boost: bool } */
/* ================================================================== */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function makeResult(key, extra = {}) {
  return { key, success: false, score: 0, time: 0, reason: '', ...extra };
}

export function consumeEvents(run) {
  const ev = run.events || [];
  run.events = [];
  return ev;
}

export function commonUpdate(run, dt) {
  run.time += dt;
  run.t += dt;
}
