import { clamp, lerp, makeResult, consumeEvents, commonUpdate } from '../../extreme/simCommon.js';

/* ------------------------------------------------------------------ */
/*  1) 峡谷上空飞行 ZIPLINE（兼容 key）：峡谷滑翔 + 靶环 + 末段刹停       */
/* ------------------------------------------------------------------ */
export const ZIP_LANE_SCALE = .82;
export function createZiplineWorld() {
  const KEY = 'zipline';
  const LENGTH = 152;
  const DROP = 34;
  const lanes = [-1.9, 1.9, -0.9, 1.1, -1.7, 0.3, -0.3, 1.6, -1.2, 1.8, 0];
  const RING_EVERY = 13;
  const rings = lanes.map((lane, i) => ({ id: i, s: 12 + i * RING_EVERY, lane, r: 0.78, taken: false }));
  const safeLandingSpeed = 17.5;
  const G_FORWARD = 10.0;      // 沿索重力分量（加速度）
  const DRAG = 0.016;          // 空气阻力系数
  const BRAKE_ACC = 6.5;

  function createRun() {
    return {
      key: KEY, phase: 'flying', t: 0, time: 0,
      s: 0, lane: 0, laneVel: 0, height: 0, heightVel: 0, speed: 4.5,
      combo: 0, maxCombo: 0, ringsHit: 0, ringsTotal: rings.length,
      score: 0, events: [], result: null,
      rings: rings.map((r) => ({ ...r })),
    };
  }

  function step(run, dt, input = {}) {
    if (run.phase !== 'flying') return consumeEvents(run);
    dt = Math.min(dt, 0.05);
    commonUpdate(run, dt);
    const steer = clamp(Number(input.steer) || 0, -1, 1);
    const lift = clamp(Number(input.lift) || 0, -1, 1);
    const brake = clamp(Number(input.brake) || 0, -1, 1);

    // 翼装升沉：W/S 改变高度，带惯性和回中力，避免镜头瞬间跳变。
    run.heightVel += lift * 13.5 * dt - run.heightVel * 2.8 * dt;
    run.height = clamp(run.height + run.heightVel * dt, -4.2, 4.2);

    // 横向修正：飞行路线有惯性，转向是给一个侧向加速度，带回正弹簧
    run.laneVel += steer * 17.0 * dt;
    run.laneVel += -run.lane * 1.2 * dt;
    run.laneVel *= Math.exp(-dt * 1.7);
    run.lane = clamp(run.lane + run.laneVel * dt, -2.75, 2.75);

    // 坡度随进度渐缓，速度先增后稳；制动可减速
    const slope = 1 - 0.55 * (run.s / LENGTH);
    const acc = G_FORWARD * slope - DRAG * run.speed * run.speed - brake * BRAKE_ACC;
    run.speed = Math.max(2.5, run.speed + acc * dt);
    const prevS = run.s;
    run.s = Math.min(LENGTH, run.s + run.speed * dt);

    for (const r of run.rings) {
      if (r.taken || prevS >= r.s || run.s < r.s) continue;
      r.taken = true;
      const d = Math.hypot(run.lane - r.lane, run.height / ZIP_LANE_SCALE);
      if (d <= r.r) {
        run.ringsHit++;
        run.combo++;
        run.maxCombo = Math.max(run.maxCombo, run.combo);
        const gain = d < 0.3 ? 160 : 100;
        run.score += gain;
        run.events.push({ type: 'ring', perfect: d < 0.3, gain });
      } else {
        run.combo = 0;
        run.events.push({ type: 'miss' });
      }
    }

    if (run.s >= LENGTH) {
      const speed = Math.round(run.speed * 3.6);
      const reason = run.speed > safeLandingSpeed ? 'landing-too-fast' : run.ringsHit < 4 ? 'missed-rings' : '';
      const ok = !reason;
      run.events.push({ type: 'finish', ok, speed });
      return (run.result = finish(run, ok, reason, speed));
    }
    return consumeEvents(run);
  }

  function finish(run, success = true, reason = '', landingSpeed = safeLandingSpeed) {
    if (run.result) return run.result;
    run.phase = 'finished';
    const bonus = success ? 300 + Math.round(run.ringsHit / run.ringsTotal * 400) : 0;
    run.score += bonus;
    run.result = makeResult(KEY, {
      success, reason, score: run.score, time: run.time,
      ringsHit: run.ringsHit, ringsTotal: run.ringsTotal, maxCombo: run.maxCombo,
      landingSpeed, distance: run.s,
    });
    return run.result;
  }

  return { key: KEY, LENGTH, DROP, safeLandingSpeed, rings, createRun, step, finish };
}

