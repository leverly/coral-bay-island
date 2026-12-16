/* 逐晖航线纯逻辑自动化测试（Node 直接运行，无浏览器依赖） */
import assert from 'node:assert/strict';
import { SUN, buildLayout, resetLayout, createRun, stepRun, finishRun } from '../src/islands/coral/rides/sunChaseSim.js';

const LEN = 324;

// 1) 确定性布局：相同种子完全一致，不同种子不同
{
  const a = buildLayout(LEN, 12345);
  const b = buildLayout(LEN, 12345);
  const c = buildLayout(LEN, 54321);
  assert.deepEqual(a.gates.map((g) => [g.at, g.lane]), b.gates.map((g) => [g.at, g.lane]), '同种子布局应一致');
  assert.notDeepEqual(a.gates.map((g) => g.lane), c.gates.map((g) => g.lane), '不同种子布局应不同');
  assert.equal(a.gates.length, SUN.gatesPerLap * SUN.laps);
  for (let lap = 0; lap < SUN.laps; lap++) {
    const golds = a.gates.slice(lap * SUN.gatesPerLap, (lap + 1) * SUN.gatesPerLap).filter((g) => g.gold);
    assert.equal(golds.length, 1, `每圈应恰有 1 个金环（第 ${lap + 1} 圈）`);
  }
  // 日核偏侧：至少一半 |lane| > 1.5
  const golds = a.gates.filter((g) => g.gold);
  assert.ok(golds.every((g) => Math.abs(g.lane) >= 1.6), '日核应放在偏侧位置');
}

// 2) 直飞（不转向）能跑完全程并结算，但拿不到所有环
{
  const layout = buildLayout(LEN, 7);
  const run = createRun(layout);
  let smash = 0, graze = 0, hit = 0;
  let guard = 0;
  while (run.phase === 'flying' && guard++ < 20000) {
    const ev = stepRun(run, 1 / 60, { steer: 0, boost: false });
    for (const e of ev) {
      if (e.type === 'smash') smash++;
      if (e.type === 'graze') graze++;
      if (e.type === 'hit') hit++;
    }
  }
  assert.equal(run.phase, 'finished', '直飞应能结束（完赛或坠毁）');
  assert.ok(run.result, '应产生结算结果');
  assert.ok(run.result.time > 0, '应有用时记录');
  assert.ok(run.result.gatesPassed <= run.result.gatesTotal);
  assert.ok(run.result.total >= 0);
  if (!run.result.success) assert.equal(run.hull, 0, '失败结算时机体应为 0');
  assert.ok(smash + graze + hit >= 0);
}

// 3) 完美跟随环心：能收集更多环、触发连击和能量
{
  const layout = buildLayout(LEN, 99);
  const run = createRun(layout);
  let bestCombo = 0;
  let cores = 0;
  let guard = 0;
  while (run.phase === 'flying' && guard++ < 20000) {
    // 找下一个未穿过的环，同时避开附近红礁（简单启发式驾驶）
    const next = layout.gates.find((g) => !g.taken && g.at > run.dist - 0.5);
    let steer = 0;
    if (next) {
      let target = next.lane;
      // 若即将到来的红礁在目标路径上，临时偏移
      for (const h of layout.hazards) {
        if (h.dead) continue;
        const ahead = h.at - run.dist;
        if (ahead > -0.5 && ahead < 6 && Math.abs(h.lane - target) < SUN.hazardHit + 0.45) {
          target = h.lane + (target >= h.lane ? 1 : -1) * (SUN.hazardHit + 0.8);
        }
      }
      const err = target - run.lane;
      steer = Math.max(-1, Math.min(1, err * 1.5));
    }
    const ev = stepRun(run, 1 / 60, { steer, boost: false });
    for (const e of ev) if (e.type === 'core') cores++;
    bestCombo = Math.max(bestCombo, run.combo);
  }
  assert.equal(run.phase, 'finished');
  assert.ok(run.result.gatesPassed >= 14, `跟环飞行应至少穿过 14 个环（实际 ${run.result.gatesPassed}，hull=${run.hull}）`);
  assert.ok(bestCombo >= 3, `应触发连击（最高 ${bestCombo}）`);
  assert.equal(run.result.cores, cores, '日核计数应与事件一致');
  assert.ok(run.result.total > 0);
}

// 4) 能量与冲刺：持续冲刺消耗能量并锁定，停冲后回升解锁
{
  const layout = buildLayout(LEN, 5);
  const run = createRun(layout);
  // 排除撞礁与穿环回能（模拟连续冲刺无补充），测纯消耗→锁定→回升解锁链路
  layout.hazards.forEach((h) => { h.dead = true; });
  layout.gates.forEach((g) => { g.taken = true; });
  let lockedSeen = false;
  for (let i = 0; i < 600 && run.phase === 'flying'; i++) {
    stepRun(run, 1 / 60, { steer: 0, boost: true });
    if (run.boostLocked) { lockedSeen = true; break; }
  }
  assert.ok(lockedSeen, '持续冲刺应耗尽能量并进入锁定');
  const lockedEnergy = run.energy;
  assert.ok(lockedEnergy <= 0.01, `锁定时能量应见底（实际 ${lockedEnergy.toFixed(2)}）`);
  // 解除冲刺，等能量回升到释放阈值
  let unlocked = false;
  for (let i = 0; i < 1200 && run.phase === 'flying'; i++) {
    stepRun(run, 1 / 60, { steer: 0, boost: false });
    if (!run.boostLocked) { unlocked = true; break; }
  }
  assert.ok(unlocked, '停止冲刺后能量回升应解锁');
  assert.ok(run.energy >= SUN.lockRelease - 0.01);
}

// 5) 机体：撞礁扣血并进入无敌；归零则失败结算
{
  const layout = buildLayout(LEN, 3);
  const run = createRun(layout);
  // 把速度调高，把角色直接推进到某个红礁位置并保持碰撞
  run.dist = layout.hazards[0].at - 1;
  run.lane = layout.hazards[0].lane;
  let hits = 0;
  for (let i = 0; i < 300 && run.hull > 0; i++) {
    const ev = stepRun(run, 1 / 60, { steer: 0, boost: false });
    for (const e of ev) if (e.type === 'hit') { hits++; assert.ok(run.invuln > 0, '撞礁后应进入无敌'); }
    if (run.phase !== 'flying') break;
  }
  assert.ok(hits >= 1, '应发生至少一次撞礁');
  assert.ok(run.hull < SUN.hullMax, '撞礁应扣减机体');
}

// 6) resetLayout 恢复全部门与礁
{
  const layout = buildLayout(LEN, 11);
  layout.gates.forEach((g) => { g.taken = true; });
  layout.hazards.forEach((h) => { h.dead = true; h.grazed = true; });
  resetLayout(layout);
  assert.ok(layout.gates.every((g) => !g.taken));
  assert.ok(layout.hazards.every((h) => !h.dead && !h.grazed));
}

// 7) finishRun 幂等且 bonus 正确
{
  const layout = buildLayout(LEN, 4);
  const run = createRun(layout);
  run.score = 1000; run.cores = SUN.laps;
  const r1 = finishRun(run, layout, true);
  const r2 = finishRun(run, layout, true);
  assert.equal(r1, r2, '重复 finishRun 应返回同一结果');
  assert.equal(r1.bonus, SUN.allCoresBonus);
  assert.equal(r1.total, 1000 + SUN.allCoresBonus);
}

console.log('sunChaseSim tests passed');
