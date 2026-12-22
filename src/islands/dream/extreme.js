import { clamp, lerp, makeResult, consumeEvents, commonUpdate } from '../../extreme/simCommon.js';

/* ------------------------------------------------------------------ */
/*  3) 星穹翼行 SKYGLIDER：360m 三维翼装航线，双环 + 避障 + 能量冲刺      */
/* ------------------------------------------------------------------ */
export function createSkygliderWorld() {
  const KEY = 'skyglider';
  const LENGTH = 360;
  const LANE_X = 7.5;
  const LANE_Y = 4.2; // 相对主航线的高度偏移
  const RING_GAP = 29; // 22..341 m，最后一环留出冲线距离
  const ringSpec = [
    [0.0, 0.3], [-1.2, -0.4], [1.4, 0.5], [-0.6, -0.6], [1.6, 0.1], [-1.4, 0.6],
    [0.8, -0.5], [0.1, 0.6], [-1.5, -0.2], [1.3, 0.4], [-0.7, -0.5], [1.5, -0.3],
  ];
  const rings = ringSpec.map(([x, y], i) => ({ id: i, s: 22 + i * RING_GAP, x: clamp(x * 0.72, -1, 1) * LANE_X, y: y * 0.85 * LANE_Y, r: 3.1, taken: false }));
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
    const accel = wantBoost ? 22 : 18;
    run.vx += (sx * accel - run.vx * 5.2) * dt;
    run.vy += (sy * accel - run.vy * 5.2) * dt;
    run.x = clamp(run.x + run.vx * dt, -1, 1);
    run.y = clamp(run.y + run.vy * dt, -1, 1);
    if (Math.abs(run.x) === 1) run.vx = 0;
    if (Math.abs(run.y) === 1) run.vy = 0;

    const target = wantBoost ? BOOST_SPEED : BASE_SPEED;
    run.speed += (target - run.speed) * Math.min(1, dt * 2.6);
    run.s = Math.min(LENGTH, run.s + run.speed * dt);

    const x = run.x * LANE_X, y = run.y * LANE_Y;

    for (const r of run.rings) {
      if (r.taken || run.s < r.s) continue;
      const d = Math.hypot(x - r.x, y - r.y);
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

    for (const r of run.rocks) {
      if (r.hit) continue;
      if (Math.abs(run.s - r.s) < r.r) {
        const d = Math.hypot(x - r.x, y - r.y, run.s - r.s);
        if (d < r.r) {
          r.hit = true;
          run.hull--;
          run.combo = 0;
          run.speed *= 0.55;
          run.events.push({ type: 'hit', id: r.id, hull: run.hull });
          if (run.hull <= 0) {
            run.events.push({ type: 'finish', ok: false });
            return (run.result = finish(run, false, 'crash'));
          }
        }
      }
    }

    if (run.s >= LENGTH) {
      const ok = run.ringsHit >= 5;
      run.events.push({ type: 'finish', ok });
      return finish(run, ok, ok ? '' : 'missed-rings');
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

