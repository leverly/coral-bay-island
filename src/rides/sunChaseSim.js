/* ================================================================== */
/*  逐晖航线：纯逻辑模拟（无 DOM / 无 WebGL，可在 Node 中测试）            */
/*  SUNWAKE 抽象：固定航线 + 横向操控 + 穿环蓄能 + 冲刺撞礁 + 金环日核      */
/* ================================================================== */

export const SUN = {
  laps: 3,
  gatesPerLap: 10,
  /** 每圈第 5 个环是金环（日核） */
  goldIndex: 4,
  /** 玩家横向活动范围（米，相对航线中心） */
  laneMax: 3.25,
  /** 环体半径 / 穿环判定（按住冲刺时略放宽） */
  ringRadius: 1.9,
  capture: 1.8,
  captureBoost: 2.15,
  /** 贴近环心判定 */
  perfect: 0.72,
  /** 红礁半径 / 碰撞 / 擦身 */
  reefRadius: 0.8,
  hazardHit: 0.82,
  hazardGraze: 2.2,
  /** 金环半径 / 判定 */
  goldRadius: 2.35,
  goldCapture: 1.95,
  /** 机体：3 格，每连续 6 环修复 1 格；撞礁无敌保护 */
  hullMax: 3,
  repairEvery: 6,
  invulnTime: 1.75,
  /** 速度（米/秒）：巡航 / 冲刺 / 撞礁失速 */
  cruise: 27,
  boost: 42,
  slow: 14,
  /** 能量：满 100；冲刺消耗、穿环回能，耗尽后锁定直到回升到 12 */
  energyMax: 100,
  boostDrain: 24.5,
  boostRegen: 1.8,
  lockRelease: 12,
  coreFreeBoost: 2.65,
  /** 计分 */
  scoreGate: 200,
  scorePerfect: 360,
  scoreSmash: 650,
  scoreGraze: 175,
  scoreGrazeBoost: 350,
  scoreCore: 1600,
  allCoresBonus: 10000,
  stunTime: 0.35,
  /** 持久化键 */
  seedKey: 'coral-bay-sunchase-seed-v1',
  bestKey: 'coral-bay-sunchase-best-v1',
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------------ */
/*  确定性 PRNG（mulberry32）                                           */
/* ------------------------------------------------------------------ */

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/*  航线随机布局：给定航线总长（单圈），生成 3 圈 × 10 环 + 红礁          */
/*  纯数字：at（沿航线距离，米）+ lane（横向米，相对航线中心）              */
/* ------------------------------------------------------------------ */

export function buildLayout(length, seed) {
  const rng = makeRng(seed);
  const total = SUN.gatesPerLap * SUN.laps;
  const spacing = length / SUN.gatesPerLap;
  const gates = [];
  let lane = 0;
  for (let i = 0; i < total; i++) {
    const posInLap = i % SUN.gatesPerLap;
    const gold = posInLap === SUN.goldIndex;
    const at = (i + 0.5) * spacing;
    if (gold) {
      // 日核总放在偏侧位置，必须主动转向去拿
      lane = (rng() > 0.5 ? 1 : -1) * (1.7 + rng() * 1.05);
    } else if (i === 0) {
      lane = (rng() * 2 - 1) * 1.2;
    } else {
      const r = rng();
      if (r < 0.34) {
        // 小幅漂移
        lane += (rng() * 2 - 1) * 1.0;
      } else if (r < 0.72) {
        // 换到某一侧
        lane = (rng() > 0.5 ? 1 : -1) * (1.15 + rng() * 1.75);
      } else {
        // 全宽随机
        lane = (rng() * 2 - 1) * 2.9;
      }
      if (Math.abs(lane - gates[i - 1].lane) > 2.4) {
        // 控制单步最大横向差，避免瞬移感（仍有充分时间转向）
        const dir = lane >= 0 ? 1 : -1;
        lane = clamp(lane, -2.9, 2.9);
        void dir;
      }
      lane = clamp(lane, -(SUN.laneMax - 0.32), SUN.laneMax - 0.32);
    }
    gates.push({
      i, at, lane, gold,
      radius: gold ? SUN.goldRadius : SUN.ringRadius,
      taken: false,
    });
  }

  // 红礁：放在相邻两环之间的空隙里，留出穿环后的反应距离
  const hazards = [];
  const gapMin = 8.5;
  const gapMax = spacing - 7.5;
  for (let i = 0; i < total; i++) {
    const g0 = gates[i];
    const g1 = gates[(i + 1) % total];
    const progress = i / total;
    const wantTwo = i > 1 && rng() < 0.16 + 0.34 * progress;
    const count = wantTwo ? 2 : 1;
    let side0 = 1;
    for (let k = 0; k < count; k++) {
      const base = gapMin + (gapMax - gapMin) * ((k + 0.5) / count);
      const at = g0.at + clamp(base + (rng() * 2 - 1) * 2.0, gapMin - 1.2, gapMax + 1.2);
      const span = g1.at > g0.at ? g1.at - g0.at : spacing;
      const t = clamp((at - g0.at) / span, 0, 1);
      const center = g0.lane + (g1.lane - g0.lane) * t;
      let side = rng() > 0.5 ? 1 : -1;
      if (count === 2 && k === 1) side = -side0;
      if (count === 2 && k === 0) side0 = side;
      const off = 0.95 + rng() * 1.5;
      let laneH = clamp(center + side * off, -(SUN.laneMax - 0.1), SUN.laneMax - 0.1);
      // 不要正好堵在必经路线上；至少偏出 0.75m
      if (Math.abs(laneH - center) < 0.75) {
        laneH = clamp(center + side * 1.35, -(SUN.laneMax - 0.1), SUN.laneMax - 0.1);
      }
      hazards.push({
        i, at, lane: laneH,
        radius: SUN.reefRadius,
        dead: false, grazed: false,
      });
    }
  }
  return { gates, hazards, spacing, length, seed };
}

/* ------------------------------------------------------------------ */
/*  一局运行状态                                                        */
/* ------------------------------------------------------------------ */

export function createRun(layout) {
  return {
    layout,
    phase: 'flying', // flying | finished
    dist: 0,
    lane: layout.gates[0].lane * 0.5,
    steer: 0,
    speed: SUN.cruise,
    boostMul: 1,
    energy: SUN.energyMax,
    boostLocked: false,
    boosting: false,
    freeBoost: 0,
    hull: SUN.hullMax,
    invuln: 0,
    stun: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    gatesPassed: 0,
    cores: 0,
    lap: 1,
    roll: 0,
    flashHit: 0,
    flashGraze: 0,
    flashGate: 0,
    events: [],
    result: null,
    time: 0,
    gatesTotal: layout.gates.length,
    reefsSmashed: 0,
    total: layout.length * SUN.laps,
  };
}

export function resetLayout(layout) {
  for (const g of layout.gates) g.taken = false;
  for (const h of layout.hazards) { h.dead = false; h.grazed = false; }
}

/* ------------------------------------------------------------------ */
/*  每帧推进。input: { steer: -1..1（正=右）, boost: boolean }           */
/*  返回本帧事件数组，并写入 state.events                                 */
/* ------------------------------------------------------------------ */

export function stepRun(state, a, b, c) {
  let layout, dt, input;
  if (typeof a === 'number') {
    layout = state.layout;
    dt = a;
    input = b;
  } else {
    layout = a;
    dt = b;
    input = c;
  }
  const ev = [];
  if (state.phase !== 'flying') { state.events = ev; return ev; }
  dt = clamp(dt || 0, 0, 0.05);
  const steerIn = clamp(input?.steer || 0, -1, 1);
  const wantBoost = !!input?.boost;

  state.time += dt;
  state.roll = Math.max(0, state.roll - dt * 1.15);
  state.invuln = Math.max(0, state.invuln - dt);
  state.stun = Math.max(0, state.stun - dt);
  state.flashHit = Math.max(0, state.flashHit - dt * 3);
  state.flashGraze = Math.max(0, state.flashGraze - dt * 4);
  state.flashGate = Math.max(0, state.flashGate - dt * 4);

  // --- 能量 / 冲刺 ---
  let boosting = false;
  if (state.freeBoost > 0) {
    state.freeBoost = Math.max(0, state.freeBoost - dt);
    state.energy = SUN.energyMax;
    boosting = true;
    state.boostLocked = false;
  } else if (wantBoost && !state.boostLocked && state.energy > 0 && state.stun <= 0) {
    boosting = true;
    state.energy = Math.max(0, state.energy - SUN.boostDrain * dt);
    if (state.energy <= 0) {
      state.boostLocked = true;
      boosting = false;
      ev.push({ type: 'energyEmpty' });
    }
  } else {
    state.energy = Math.min(SUN.energyMax, state.energy + SUN.boostRegen * dt);
    if (state.boostLocked && state.energy >= SUN.lockRelease) state.boostLocked = false;
  }
  state.boosting = boosting;

  // --- 速度 ---
  const baseSpeed = state.stun > 0 ? SUN.slow : boosting ? SUN.boost : SUN.cruise;
  state.speed += (baseSpeed - state.speed) * Math.min(1, dt * 6);
  state.boostMul = state.speed / SUN.cruise;
  const prevDist = state.dist;
  state.dist += state.speed * dt;

  // --- 横向操控 ---
  const laneSpeed = 6.4 + (boosting ? 1.9 : 0);
  const targetSteer = steerIn * laneSpeed;
  state.steer += (targetSteer - state.steer) * Math.min(1, dt * 9);
  state.lane += state.steer * dt;
  if (state.lane > SUN.laneMax) { state.lane = SUN.laneMax; state.steer *= 0.25; }
  if (state.lane < -SUN.laneMax) { state.lane = -SUN.laneMax; state.steer *= 0.25; }

  // --- 穿环 ---
  for (const g of layout.gates) {
    if (g.taken) continue;
    if (!(prevDist < g.at && state.dist >= g.at)) continue;
    g.taken = true;
    const d = Math.abs(state.lane - g.lane);
    const cap = g.gold ? SUN.goldCapture : (boosting ? SUN.captureBoost : SUN.capture);
    if (d <= cap) {
      state.gatesPassed += 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      const comboMul = 1 + Math.min(1.5, (state.combo - 1) * 0.1);
      let base;
      let label;
      if (g.gold) {
        base = SUN.scoreCore;
        state.cores += 1;
        state.freeBoost = Math.max(state.freeBoost, SUN.coreFreeBoost);
        state.roll = 1;
        state.invuln = 1.1;
        state.flashGate = 1;
        state.energy = SUN.energyMax;
        state.boostLocked = false;
        label = `日核 ${state.cores} / ${SUN.laps}`;
        ev.push({ type: 'core', lane: g.lane });
      } else {
        const perfect = d <= SUN.perfect;
        base = perfect ? SUN.scorePerfect : SUN.scoreGate;
        label = perfect ? '完美穿环' : state.combo > 1 ? `${state.combo} 连击` : '穿环';
        state.energy = Math.min(SUN.energyMax, state.energy + (perfect ? 23.5 : 15.7));
        state.flashGate = perfect ? 1 : 0.6;
        ev.push({ type: 'gate', lane: g.lane, perfect });
      }
      const pts = Math.round(base * comboMul * (boosting || state.freeBoost > 0 ? 2 : 1));
      state.score += pts;
      ev.push({ type: 'score', kind: g.gold ? 'core' : 'gate', points: pts, text: `${label}  +${pts}` });

      // 每连续 6 环修复 1 格机体
      if (state.combo % SUN.repairEvery === 0 && state.hull < SUN.hullMax) {
        state.hull += 1;
        ev.push({ type: 'repair', hull: state.hull });
      }
      state.lap = Math.min(SUN.laps, Math.floor(g.at / layout.length) + 1);
    } else {
      if (state.combo > 1) ev.push({ type: 'comboBreak', combo: state.combo });
      state.combo = 0;
    }
  }

  // --- 红礁 ---
  for (const h of layout.hazards) {
    if (h.dead || h.grazed) continue;
    if (!(prevDist <= h.at && state.dist >= h.at)) continue;
    const d = Math.abs(state.lane - h.lane);
    if (d <= SUN.hazardHit) {
      if (boosting || state.freeBoost > 0) {
        h.dead = true;
        state.reefsSmashed += 1;
        state.score += SUN.scoreSmash;
        state.energy = Math.min(SUN.energyMax, state.energy + 6);
        state.flashGraze = 1;
        ev.push({ type: 'smash', lane: h.lane });
        ev.push({ type: 'score', kind: 'smash', points: SUN.scoreSmash, text: `脉冲击碎  +${SUN.scoreSmash}` });
      } else if (state.invuln <= 0) {
        h.dead = true;
        state.hull -= 1;
        state.combo = 0;
        state.stun = SUN.stunTime;
        state.invuln = SUN.invulnTime;
        state.flashHit = 1;
        state.shake = 1;
        state.energy = Math.max(0, state.energy - 20);
        ev.push({ type: 'hit', lane: h.lane, hull: state.hull });
        if (state.hull <= 0) {
          ev.push({ type: 'crash' });
          finishRun(state, layout, false, ev);
          state.events = ev;
          return ev;
        }
      }
    } else if (d < SUN.hazardGraze) {
      h.grazed = true;
      const pts = boosting ? SUN.scoreGrazeBoost : SUN.scoreGraze;
      state.score += pts;
      state.energy = Math.min(SUN.energyMax, state.energy + 13.9);
      state.flashGraze = 1;
      ev.push({ type: 'graze', lane: h.lane, score: pts });
      ev.push({ type: 'score', kind: 'graze', points: pts, text: `擦身  +${pts}` });
    }
  }

  // --- 到达终点 ---
  if (state.phase === 'flying' && state.dist >= state.total) {
    finishRun(state, layout, true, ev);
  }
  state.events = ev;
  return ev;
}

export function finishRun(state, layout, success, ev = []) {
  if (state.phase === 'finished') return state.result;
  state.phase = 'finished';
  state.boosting = false;
  const bonus = success && state.cores >= SUN.laps ? SUN.allCoresBonus : 0;
  const total = state.score + bonus;
  state.result = {
    success,
    time: state.time,
    score: state.score,
    bonus,
    total,
    gatesPassed: state.gatesPassed,
    gatesTotal: layout.gates.length,
    maxCombo: state.maxCombo,
    cores: state.cores,
    hull: state.hull,
    reefsSmashed: state.reefsSmashed,
  };
  ev.push({ type: 'finish', success, total });
  return state.result;
}
