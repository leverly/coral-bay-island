import { LAP_METRES, maglevCurve, sampleCircuit } from './circuit.js';
import { clamp, makeResult, consumeEvents, commonUpdate } from '../../extreme/simCommon.js';

/* ------------------------------------------------------------------ */
/*  4) 磁浮环道 MAGLEV：420m 闭合环线，走线 + 推进 + 制动散热 + 两圈       */
/* ------------------------------------------------------------------ */
export function createMaglevWorld() {
  const KEY = 'maglev';
  const LENGTH = LAP_METRES;
  const LAPS = 2;
  const LANE_HALF = 3.1;
  const PAD_HALF = 1.15;
  const { curvature: curves, bend, grade } = sampleCircuit(maglevCurve());
  const curveAt = s => clamp(32 * bend(s), -1.1, 1.1);
  const boostPads = [
    { id: 0, s: 55, lane: -1.2, taken: false },
    { id: 1, s: 130, lane: 1.4, taken: false },
    { id: 2, s: 225, lane: -0.6, taken: false },
    { id: 3, s: 305, lane: 1.0, taken: false },
    { id: 4, s: 375, lane: 0.2, taken: false },
  ];
  function createRun() {
    return {
      key: KEY, phase: 'racing', t: 0, time: 0,
      LENGTH, s: 0, lap: 0, lane: 0, laneVel: 0, speed: 20, peakSpeed: 20, boosting: false,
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
    const wantBoost = !!input.boost && brake <= 0.05 && run.heat < 0.96 && !run.overheating;
    run.boosting = wantBoost;
    run.boostActive = Math.max(0, run.boostActive - dt);

    const curve = curveAt(run.s);
    const speedRatio = clamp(run.speed / 62, 0, 1.4);

    // 转向：横向速度 + 弯道离心力
    run.laneVel += steer * 15.5 * dt;
    run.laneVel += curve * speedRatio * speedRatio * 14.2 * dt;
    run.laneVel *= Math.exp(-dt * 2.6);
    run.lane = clamp(run.lane + run.laneVel * dt, -LANE_HALF, LANE_HALF);

    // 速度：推进/制动；贴外侧走线会刮擦减速
    const edgeScrape = Math.abs(run.lane) > LANE_HALF - 0.22 ? 1 : 0;
    const target = wantBoost ? 62 : 46 * throttle;
    // Coasting into a banked descent builds speed. Fast wall impacts deflect
    // lateral velocity and cost more than brushing a rail at low speed.
    run.speed -= 9.81 * grade(run.s) * dt;
    if (Math.abs(run.lane) === LANE_HALF && run.lane * run.laneVel > 0) {
      run.speed -= Math.abs(run.laneVel) * .85;
      run.laneVel *= -.23;
    }
    if (brake > 0.05) run.speed -= 38 * brake * dt;
    else run.speed += (target - run.speed) * Math.min(1, dt * (wantBoost ? 2.8 : 1.6));
    run.speed -= edgeScrape * 23 * dt;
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
        if (Math.abs(run.lane - p.lane) < PAD_HALF) {
          run.padsHit++;
          run.boostActive = 0.65;
          run.speed = Math.min(66, run.speed + 9);
          run.heat = Math.max(0, run.heat - 0.22);
          run.score += 200;
          run.events.push({ type: 'pad', gain: 200 });
        }
      }
    }

    run.peakSpeed = Math.max(run.peakSpeed, run.speed);
    while (run.s >= LENGTH) {
      run.s -= LENGTH;
      run.lap++;
      const lapTime = run.time - run.lapStart;
      run.lapStart = run.time;
      run.bestLap = run.bestLap == null ? lapTime : Math.min(run.bestLap, lapTime);
      // 新一圈重置路面拾取
      for (const p of run.pads) p.taken = false;
      if (run.lap >= LAPS) {
        const kmh = Math.round(run.peakSpeed * 3.6);
        const ok = run.padsHit >= 3;
        run.events.push({ type: 'finish', ok });
        return finish(run, ok, ok ? '' : 'missed-pads', kmh);
      }
      run.events.push({ type: 'lap', lap: run.lap, lapTime });
    }
    return consumeEvents(run);
  }

  function finish(run, success = true, reason = '', topKmh = 0) {
    if (run.result) return run.result;
    run.phase = 'finished';
    if (success) {
      const timeBonus = Math.max(0, Math.round((24 - run.time) * 80));
      run.score += 500 + timeBonus + run.padsHit * 100 + (run.heat < 0.35 ? 150 : 0);
    }
    run.result = makeResult(KEY, {
      success, reason, score: run.score, time: run.time,
      laps: run.lap, bestLap: run.bestLap, padsHit: run.padsHit,
      heat: run.heat, speedKmh: topKmh,
    });
    return run.result;
  }

  return { key: KEY, LENGTH, LAPS, LANE_HALF, PAD_HALF, curves, curveAt, boostPads, createRun, step, finish };
}

