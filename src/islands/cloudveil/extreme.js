import { clamp, lerp, makeResult, consumeEvents, commonUpdate } from '../../extreme/simCommon.js';

/* ------------------------------------------------------------------ */
/*  2) 云峡走钢丝 HIGHLINE：64m 高空扁带，保持倒立摆平衡对抗山谷横风      */
/* ------------------------------------------------------------------ */
export function createHighlineWorld() {
  const KEY = 'highline';
  const LENGTH = 64;
  const ROPE_Y = 132; // 相对地面示意高度（米），仅用于展示
  const MAX_TILT = 0.48; // rad（约 27.5°）更宽容的倒下判定
  const checkpoints = [16, 32, 48].map((s, i) => ({ id: i, s, reached: false }));
  const windKeys = [0.3, -0.5, 0.65, -0.35, 0.5, -0.6, 0.25];
  const windAt = (t) => {
    const k = t * 0.55;
    const i = Math.floor(k) % windKeys.length;
    const f = k - Math.floor(k);
    const sm = f * f * (3 - 2 * f);
    return lerp(windKeys[i], windKeys[(i + 1) % windKeys.length], sm) * 0.58;
  };

  function createRun() {
    return {
      key: KEY, phase: 'walking', t: 0, time: 0,
      s: 0, v: 1.4, tilt: 0, tiltVel: 0,
      wind: 0, checkpoints: checkpoints.map((c) => ({ ...c })),
      falls: 0, maxS: 0, score: 0, events: [], result: null,
    };
  }

  function step(run, dt, input = {}) {
    if (run.phase !== 'walking') return consumeEvents(run);
    dt = Math.min(dt, 0.05);
    commonUpdate(run, dt);
    const steer = clamp(Number(input.steer) || 0, -1, 1);
    // 山口两端有岩壁挡风，扁带中央暴露在峡谷横风中。
    const exposure = Math.sin(Math.PI * run.s / LENGTH);
    const wind = windAt(run.t) * (0.82 + 0.85 * exposure);
    run.wind = wind;

    // 倒立摆：重力把重心倒向倾斜一侧，玩家用 A/D 施加恢复力矩
    const gravity = 5.6 * Math.sin(run.tilt);
    run.tiltVel += (gravity + wind * 0.48 - steer * 6.8) * dt;
    run.tiltVel *= Math.exp(-dt * 0.9);
    run.tilt += run.tiltVel * dt;

    // 轻微前倾/后仰影响行进速度：玩家压得越稳走得越快
    const speedTarget = 2.22 - Math.abs(steer) * 0.55 - Math.abs(run.tilt) * 1.5;
    run.v += (Math.max(0.5, speedTarget) - run.v) * Math.min(1, dt * 3);
    run.s += run.v * dt;
    run.maxS = Math.max(run.maxS, run.s);

    for (const c of run.checkpoints) {
      if (!c.reached && run.s >= c.s) {
        c.reached = true;
        run.score += 150;
        run.events.push({ type: 'checkpoint', index: c.id, gain: 150 });
      }
    }
    if (Math.abs(run.tilt) >= MAX_TILT) {
      run.falls++;
      run.events.push({ type: 'fall', tilt: run.tilt });
      return (run.result = finish(run, false, 'fall', run.maxS));
    }
    if (run.s >= LENGTH) {
      run.events.push({ type: 'finish', ok: true });
      return (run.result = finish(run, true, '', LENGTH));
    }
    return consumeEvents(run);
  }

  function finish(run, success = true, reason = '', distance = run.maxS) {
    if (run.result) return run.result;
    run.phase = 'finished';
    const cp = run.checkpoints.filter((c) => c.reached).length;
    if (success) {
      const timeBonus = Math.max(0, Math.round((30 - run.time) * 40));
      run.score += 400 + timeBonus + cp * 50;
    }
    run.result = makeResult(KEY, {
      success, reason, score: run.score, time: run.time,
      distance: Math.round(distance * 10) / 10,
      checkpoints: cp, checkpointsTotal: run.checkpoints.length, falls: run.falls,
    });
    return run.result;
  }

  return { key: KEY, LENGTH, ROPE_Y, MAX_TILT, checkpoints, windAt, createRun, step, finish };
}

