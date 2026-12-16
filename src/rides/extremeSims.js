/* ================================================================== */
/*  四岛极限运动纯逻辑模拟（零依赖，可在 Node 中直接测试）               */
/*  统一接口：                                                         */
/*    const world = createXxx();          // 固定/确定性赛道数据         */
/*    const run = world.createRun();      // 一局状态                    */
/*    world.step(run, dt, input);         // 推进一帧，返回事件数组       */
/*    world.finish(run, success);         // 结算（幂等）                 */
/*  input: { steer: -1..1, lift: -1..1, throttle: 0..1, brake: 0..1, boost: bool } */
/*  坐标约定：s = 沿赛道进度（米），lane = 横向偏移（米）                */
/* ================================================================== */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

function makeResult(key, extra = {}) {
  return { key, success: false, score: 0, time: 0, reason: '', ...extra };
}

function consumeEvents(run) {
  const ev = run.events || [];
  run.events = [];
  return ev;
}

function commonUpdate(run, dt) {
  run.time += dt;
  run.t += dt;
}

/* ------------------------------------------------------------------ */
/*  1) 火山飞索 ZIPLINE：152m 斜拉钢索，俯冲加速 + 靶环 + 终点制动       */
/* ------------------------------------------------------------------ */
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
      s: 0, lane: 0, laneVel: 0, speed: 4.5,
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
    const brake = clamp(Number(input.brake) || 0, -1, 1);

    // 横向摆荡：钢索有惯性，转向是给一个侧向加速度，带回正弹簧
    run.laneVel += steer * 17.0 * dt;
    run.laneVel += -run.lane * 1.2 * dt;
    run.laneVel *= Math.exp(-dt * 1.7);
    run.lane = clamp(run.lane + run.laneVel * dt, -2.75, 2.75);

    // 坡度随进度渐缓，速度先增后稳；制动可减速
    const slope = 1 - 0.55 * (run.s / LENGTH);
    const acc = G_FORWARD * slope - DRAG * run.speed * run.speed - brake * BRAKE_ACC;
    run.speed = Math.max(2.5, run.speed + acc * dt);
    run.s += run.speed * dt;

    for (const r of run.rings) {
      if (r.taken) continue;
      if (run.s >= r.s && run.s < r.s + run.speed * dt + 0.5) {
        const d = Math.abs(run.lane - r.lane);
        if (d <= r.r) {
          r.taken = true;
          run.ringsHit++;
          run.combo++;
          run.maxCombo = Math.max(run.maxCombo, run.combo);
          const gain = d < 0.3 ? 160 : 100;
          run.score += gain;
          run.events.push({ type: 'ring', perfect: d < 0.3, gain });
        } else if (run.s > r.s + 0.1) {
          r.taken = true;
          run.combo = 0;
          run.events.push({ type: 'miss' });
        }
      }
    }

    if (run.s >= LENGTH) {
      const speed = Math.round(run.speed * 3.6 * 1.25);
      const ok = run.speed <= safeLandingSpeed;
      run.events.push({ type: 'finish', ok, speed });
      return (run.result = finish(run, ok, ok ? '' : 'landing-too-fast', speed));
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

/* ------------------------------------------------------------------ */
/*  2) 云峡走钢丝 HIGHLINE：64m 高空扁带，保持倒立摆平衡对抗山谷横风      */
/* ------------------------------------------------------------------ */
export function createHighlineWorld() {
  const KEY = 'highline';
  const LENGTH = 64;
  const ROPE_Y = 132; // 相对地面示意高度（米），仅用于展示
  const MAX_TILT = 0.36; // rad（约 20.6°）倒下判定
  const checkpoints = [16, 32, 48].map((s, i) => ({ id: i, s, reached: false }));
  const windKeys = [0.3, -0.5, 0.65, -0.35, 0.5, -0.6, 0.25];
  const windAt = (t) => {
    const k = t * 0.55;
    const i = Math.floor(k) % windKeys.length;
    const f = k - Math.floor(k);
    const sm = f * f * (3 - 2 * f);
    return lerp(windKeys[i], windKeys[(i + 1) % windKeys.length], sm) * 0.85;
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
    const wind = windAt(run.t);
    run.wind = wind;

    // 倒立摆：重力把重心倒向倾斜一侧，玩家用 A/D 施加恢复力矩
    const gravity = 7.2 * Math.sin(run.tilt);
    run.tiltVel += (gravity + wind * 0.75 - steer * 5.2) * dt;
    run.tiltVel *= Math.exp(-dt * 0.55);
    run.tilt += run.tiltVel * dt;

    // 轻微前倾/后仰影响行进速度：玩家压得越稳走得越快
    const speedTarget = 2.0 - Math.abs(steer) * 0.55 + clamp(-run.tilt * 1.2, -0.8, 0.6);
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

/* ------------------------------------------------------------------ */
/*  3) 星穹翼行 SKYGLIDER：360m 三维翼装航线，双环 + 避障 + 能量冲刺      */
/* ------------------------------------------------------------------ */
export function createSkygliderWorld() {
  const KEY = 'skyglider';
  const LENGTH = 360;
  const LANE_X = 7.5;
  const LANE_Y = 4.2; // 相对主航线的高度偏移
  const RING_GAP = 32;
  const ringSpec = [
    [0.0, 0.3], [-1.2, -0.4], [1.4, 0.5], [-0.6, -0.6], [1.6, 0.1], [-1.4, 0.6],
    [0.8, -0.5], [0.1, 0.6], [-1.5, -0.2], [1.3, 0.4], [-0.7, -0.5], [1.5, -0.3],
  ];
  const rings = ringSpec.map(([x, y], i) => ({ id: i, s: 22 + i * RING_GAP, x: x * 0.72 * LANE_X, y: y * 0.85 * LANE_Y, r: 3.1, taken: false }));
  const rockSpec = [
    [48, 0.9, 0.4, 1.1], [76, -0.8, 0.5, 1.0], [112, 0.2, 0.7, 1.15], [148, 1.1, -0.4, 1.0],
    [186, -1.0, 0.4, 1.05], [220, 0.4, -0.6, 1.0], [252, -1.1, 0.5, 1.1], [288, 0.9, 0.5, 1.05],
    [320, -0.2, 0.8, 1.15],
  ];
  const rocks = rockSpec.map(([s, x, y, r], i) => ({ id: i, s, x: x * LANE_X, y: y * LANE_Y, r: r * 2.2, hit: false }));
  const BASE_SPEED = 22;
  const BOOST_SPEED = 32;

  function createRun() {
    return {
      key: KEY, phase: 'flying', t: 0, time: 0,
      s: 0, x: 0, y: 0, vx: 0, vy: 0, speed: BASE_SPEED,
      energy: 1, boosting: false, combo: 0, maxCombo: 0,
      ringsHit: 0, ringsTotal: rings.length, hull: 3,
      score: 0, events: [], result: null,
      rings: rings.map((r) => ({ ...r })), rocks: rocks.map((r) => ({ ...r })),
    };
  }

  function step(run, dt, input = {}) {
    if (run.phase !== 'flying') return consumeEvents(run);
    dt = Math.min(dt, 0.05);
    commonUpdate(run, dt);
    const sx = clamp(Number(input.steer) || 0, -1, 1);
    const sy = clamp(Number(input.lift) || 0, -1, 1);
    const wantBoost = !!input.boost && run.energy > 0.04;
    run.boosting = wantBoost;
    if (wantBoost) run.energy = Math.max(0, run.energy - dt * 0.42);
    else run.energy = Math.min(1, run.energy + dt * 0.16);

    // 横向与升沉都带一点惯性（翼装不是瞬间变向）
    const accel = wantBoost ? 64 : 54;
    run.vx += (sx * accel - run.vx * 2.0) * dt;
    run.vy += (sy * accel - run.vy * 2.0) * dt;
    run.x = clamp(run.x + run.vx * dt, -1, 1);
    run.y = clamp(run.y + run.vy * dt, -1, 1);

    const target = wantBoost ? BOOST_SPEED : BASE_SPEED;
    run.speed += (target - run.speed) * Math.min(1, dt * 2.6);
    run.s += run.speed * dt;

    const x = run.x * LANE_X, y = run.y * LANE_Y;

    for (const r of run.rings) {
      if (r.taken || run.s + 1.5 < r.s) continue;
      const d = Math.hypot(x - r.x, y - r.y);
      if (run.s >= r.s - 1.5) {
        r.taken = true;
        if (d <= r.r) {
          run.ringsHit++;
          run.combo++;
          run.maxCombo = Math.max(run.maxCombo, run.combo);
          const perfect = d < 1.35;
          const gain = Math.round((perfect ? 180 : 110) * (wantBoost ? 2 : 1));
          run.score += gain;
          run.events.push({ type: 'ring', perfect, gain });
        } else {
          run.combo = 0;
          run.events.push({ type: 'miss' });
        }
      }
    }

    for (const r of run.rocks) {
      if (r.hit) continue;
      if (Math.abs(run.s - r.s) < 2.2) {
        const d = Math.hypot(x - r.x, y - r.y);
        if (d < r.r) {
          r.hit = true;
          run.hull--;
          run.combo = 0;
          run.speed *= 0.55;
          run.events.push({ type: 'hit', hull: run.hull });
          if (run.hull <= 0) {
            run.events.push({ type: 'finish', ok: false });
            return (run.result = finish(run, false, 'crash'));
          }
        }
      }
    }

    if (run.s >= LENGTH) {
      run.events.push({ type: 'finish', ok: true });
      return (run.result = finish(run, true, ''));
    }
    return consumeEvents(run);
  }

  function finish(run, success = true, reason = '') {
    if (run.result) return run.result;
    run.phase = 'finished';
    if (success) run.score += 400 + (run.hull === 3 ? 300 : 0);
    run.result = makeResult(KEY, {
      success, reason, score: run.score, time: run.time,
      ringsHit: run.ringsHit, ringsTotal: run.ringsTotal, maxCombo: run.maxCombo,
      hull: run.hull, distance: run.s,
    });
    return run.result;
  }

  return { key: KEY, LENGTH, LANE_X, LANE_Y, rings, rocks, createRun, step, finish };
}

/* ------------------------------------------------------------------ */
/*  4) 磁浮环道 MAGLEV：420m 闭合环线，走线 + 推进 + 制动散热 + 两圈       */
/* ------------------------------------------------------------------ */
export function createMaglevWorld() {
  const KEY = 'maglev';
  const LENGTH = 420;
  const LAPS = 2;
  const LANE_HALF = 3.1;
  // 弯道曲率：正值右弯、负值左弯，用来给车施加离心力
  const CURVE_STEP = 35;
  const curves = [];
  for (let i = 0; i * CURVE_STEP < LENGTH; i++) {
    curves.push(Number((Math.sin(i * 0.9 + 0.4) * 0.75 + Math.sin(i * 0.37) * 0.35).toFixed(3)));
  }
  const boostPads = [
    { id: 0, s: 55, lane: -1.2, taken: false },
    { id: 1, s: 130, lane: 1.4, taken: false },
    { id: 2, s: 225, lane: -0.6, taken: false },
    { id: 3, s: 305, lane: 1.0, taken: false },
    { id: 4, s: 375, lane: 0.2, taken: false },
  ];
  const curveAt = (s) => {
    const u = ((s % LENGTH) + LENGTH) % LENGTH;
    const i = Math.min(curves.length - 1, Math.floor(u / CURVE_STEP));
    return curves[i];
  };

  function createRun() {
    return {
      key: KEY, phase: 'racing', t: 0, time: 0,
      s: 0, lap: 0, lane: 0, laneVel: 0, speed: 20,
      heat: 0, overheating: false, boostActive: 0, padsHit: 0,
      score: 0, events: [], result: null,
      pads: boostPads.map((p) => ({ ...p })), bestLap: null, lapStart: 0,
    };
  }

  function step(run, dt, input = {}) {
    if (run.phase !== 'racing') return consumeEvents(run);
    dt = Math.min(dt, 0.05);
    commonUpdate(run, dt);
    const steer = clamp(Number(input.steer) || 0, -1, 1);
    const throttle = clamp(input.throttle != null ? Number(input.throttle) : 1, 0, 1);
    const brake = clamp(input.brake != null ? Number(input.brake) : 0, 0, 1);
    const wantBoost = !!input.boost && run.heat < 0.96 && !run.overheating;

    const curve = curveAt(run.s);
    const speedRatio = clamp(run.speed / 62, 0, 1.4);

    // 转向：横向速度 + 弯道离心力
    run.laneVel += steer * 10.5 * dt;
    run.laneVel += curve * speedRatio * speedRatio * 13.0 * dt;
    run.laneVel *= Math.exp(-dt * 2.6);
    run.lane = clamp(run.lane + run.laneVel * dt, -LANE_HALF, LANE_HALF);

    // 速度：推进/制动；贴外侧走线会刮擦减速
    const edgeScrape = Math.abs(run.lane) > LANE_HALF - 0.22 ? 1 : 0;
    const target = wantBoost ? 62 : 46 * throttle;
    if (brake > 0.05) run.speed -= 38 * brake * dt;
    else run.speed += (target - run.speed) * Math.min(1, dt * (wantBoost ? 2.8 : 1.6));
    run.speed -= edgeScrape * 14 * dt;
    if (run.speed < 6) run.speed = 6;
    if (run.speed > 66) run.speed = 66;

    // 热量：冲刺升温，制动/滑行散热；过热锁冲刺
    if (wantBoost) run.heat = Math.min(1, run.heat + dt * 0.30);
    else if (brake > 0.05) run.heat = Math.max(0, run.heat - dt * 0.38);
    else run.heat = Math.max(0, run.heat - dt * 0.16);
    if (run.heat >= 0.96) run.overheating = true;
    else if (run.overheating && run.heat <= 0.55) run.overheating = false;
    if (run.overheating && wantBoost) run.events.push({ type: 'overheat' });

    const prevS = run.s;
    run.s += run.speed * dt;

    for (const p of run.pads) {
      if (p.taken) continue;
      if (run.s >= p.s && prevS < p.s) {
        p.taken = true;
        if (Math.abs(run.lane - p.lane) < 1.15) {
          run.padsHit++;
          run.speed = Math.min(66, run.speed + 9);
          run.heat = Math.max(0, run.heat - 0.22);
          run.score += 200;
          run.events.push({ type: 'pad', gain: 200 });
        }
      }
    }

    while (run.s >= LENGTH) {
      run.s -= LENGTH;
      run.lap++;
      const lapTime = run.time - run.lapStart;
      run.lapStart = run.time;
      run.bestLap = run.bestLap == null ? lapTime : Math.min(run.bestLap, lapTime);
      // 新一圈重置路面拾取
      for (const p of run.pads) p.taken = false;
      if (run.lap >= LAPS) {
        const kmh = Math.round(run.speed * 3.6 * 1.85);
        run.events.push({ type: 'finish', ok: true });
        return (run.result = finish(run, true, '', kmh));
      }
      run.events.push({ type: 'lap', lap: run.lap, lapTime });
    }
    return consumeEvents(run);
  }

  function finish(run, success = true, reason = '', topKmh = 0) {
    if (run.result) return run.result;
    run.phase = 'finished';
    if (success) {
      const timeBonus = Math.max(0, Math.round((95 - run.time) * 12));
      run.score += 500 + timeBonus + run.padsHit * 100 + (run.heat < 0.35 ? 150 : 0);
    }
    run.result = makeResult(KEY, {
      success, reason, score: run.score, time: run.time,
      laps: run.lap, bestLap: run.bestLap, padsHit: run.padsHit,
      heat: run.heat, speedKmh: topKmh,
    });
    return run.result;
  }

  return { key: KEY, LENGTH, LAPS, LANE_HALF, curves, curveAt, boostPads, createRun, step, finish };
}

export const EXTREME_WORLDS = {
  zipline: createZiplineWorld,
  highline: createHighlineWorld,
  skyglider: createSkygliderWorld,
  maglev: createMaglevWorld,
};
