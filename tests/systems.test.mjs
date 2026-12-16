/* 经济/存档/纯工具模块测试（Node 直接运行，无浏览器依赖） */
import assert from 'node:assert/strict';
import {
  TICKET_PRICE, STARTING_POINTS, GIFT_MIN_POINTS, RIDE_COSTS,
  STAR_POINTS, STAR_BONUS_ALL, GREET_POINTS,
} from '../src/shared/game/economy.js';

// 1) 经济常量自洽
{
  assert.ok(TICKET_PRICE > 0);
  assert.ok(STARTING_POINTS >= TICKET_PRICE, '初始点数应至少能买一张门票');
  assert.ok(GIFT_MIN_POINTS <= TICKET_PRICE, '保底点数不应超过票价');
  assert.equal(STARTING_POINTS - TICKET_PRICE, 200, '购票后应剩 200 点');
  const rides = Object.entries(RIDE_COSTS);
  assert.ok(rides.length === 7, '应有 7 座收费设施');
  for (const [k, v] of rides) {
    assert.ok(typeof k === 'string' && v > 0 && Number.isFinite(v), `${k} 票价应为正数`);
    assert.ok(Math.abs(v / 5 - Math.round(v / 5)) < 1e-9, `${k} 票价应为 5 的倍数`);
  }
  // 全部设施总票价 + 门票应可被初始点数 + 海星/打招呼/破纪录奖励覆盖，避免卡死
  const allRides = rides.reduce((s, [, v]) => s + v, 0);
  const starIncome = 12 * STAR_POINTS + STAR_BONUS_ALL;
  // 初始 300 买票后 200，可用资金 = 200 + 海星收益（实际还有打招呼/破纪录）
  assert.ok(200 + starIncome >= allRides, `初始余额+海星收益(${200 + starIncome})应覆盖一轮全部设施(${allRides})`);
  // 但若玩家没收集海星，仍会有意设计成需要靠打招呼/复玩奖励来补足：单次最多剩余资金不足以全体验
  assert.ok(GREET_POINTS > 0 && STAR_BONUS_ALL > 0);
}

// 2) 存档模块：用内存 mock localStorage 验证读写/兼容/重置
{
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const { createGameState } = await import('../src/shared/game/state.js');

  const s1 = createGameState();
  assert.equal(s1.data.points, 300);
  assert.equal(s1.data.ticket, false);
  assert.equal(s1.data.finaleDone, false);
  assert.ok(s1.data.records.coaster && typeof s1.data.records.coaster.rides === 'number');
  s1.data.points = 150;
  s1.data.ticket = true;
  s1.data.records.sunwake = { best: 5000, runs: 2, bestCores: 1 };
  s1.data.collected = [1, 2, 2, 3];
  s1.save();

  const s2 = createGameState();
  assert.equal(s2.data.points, 150, '点数应持久化');
  assert.equal(s2.data.ticket, true);
  assert.equal(s2.data.records.sunwake.best, 5000);
  assert.deepEqual(s2.data.collected, [1, 2, 3], '海星索引应去重');
  assert.equal(s2.data.records.coaster.rides, 0, '嵌套 records 缺省合并应正常');

  // 旧存档兼容：只有 coins 没有 points
  store.clear();
  store.set('coral-bay-adventure-v1', JSON.stringify({ coins: 42, ticket: true, collected: [0, 5] }));
  const s3 = createGameState();
  assert.equal(s3.data.points, 300 + 42, '旧金币应并入点数');
  assert.equal(s3.data.ticket, true);
  assert.deepEqual(s3.data.collected, [0, 5]);

  // 损坏存档不崩溃
  store.clear();
  store.set('coral-bay-adventure-v1', '{not json');
  const s4 = createGameState();
  assert.equal(s4.data.points, 300);

  // reset 回到初始
  s4.data.points = 999;
  s4.save();
  s4.reset();
  assert.equal(s4.data.points, 300);
  assert.equal(s4.data.ticket, false);

  delete globalThis.localStorage;
}

// 3) 完成度逻辑（与 main.js 的 completionSnapshot 同规则，纯数据校验）
{
  const ALL = ['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship', 'sunwake'];
  function snapshot(G) {
    const done = new Set();
    for (const k of ALL) {
      const r = G.records?.[k];
      if ((r && (r.rides > 0 || (k === 'sunwake' && (r.runs > 0 || r.best > 0)))) || G.rides?.[k]) done.add(k);
    }
    return { done, stars: G.collected.length, total: ALL.length };
  }
  const empty = { records: {}, rides: {}, collected: [] };
  assert.equal(snapshot(empty).done.size, 0);
  const some = { records: { coaster: { rides: 1 }, sunwake: { runs: 1 } }, rides: {}, collected: [] };
  assert.deepEqual([...snapshot(some).done].sort(), ['coaster', 'sunwake']);
  const legacy = { records: {}, rides: { wheel: true }, collected: [] };
  assert.ok(snapshot(legacy).done.has('wheel'), '旧版 rides 标记也应计入完成度');
}

// 4) 步行连续转头：按住转向键可一圈接一圈地转，并沿新朝向行走
{
  const THREE = await import('three');
  const { createVisitor, turnYaw, normalizeYaw, TURN_SPEED } = await import('../src/shared/player/visitor.js');
  assert.ok(TURN_SPEED > 0);
  // 归一化与连续转弯
  assert.ok(Math.abs(turnYaw(0, 1, 1) + TURN_SPEED) < 1e-9, '右转应减小 yaw');
  assert.ok(Math.abs(turnYaw(0, -1, 1) - TURN_SPEED) < 1e-9, '左转应增大 yaw');
  let y = 0;
  for (let i = 0; i < 1000; i++) y = turnYaw(y, 1, 0.1);
  assert.ok(Number.isFinite(y) && Math.abs(y) <= Math.PI + 1e-9, '长时间转弯后 yaw 应保持归一化');
  assert.ok(Math.abs(normalizeYaw(Math.PI * 2 + 0.5) - 0.5) < 1e-9);

  // 模拟按住 W + 转向键：朝向连续旋转超过一整圈，同时沿朝向持续行走
  const v = createVisitor();
  const cam = new THREE.PerspectiveCamera(62, 1.6, 0.1, 900);
  v.attach(cam);
  v.setActive(true);
  const p0 = v.visitor.pos.clone();
  let yawAccum = 0, prevYaw = v.visitor.yaw;
  v.setKey('KeyW', true);
  v.setKey('ArrowRight', true);
  for (let i = 0; i < 180; i++) {
    v.update(1 / 60, i / 60);
    let d = v.visitor.yaw - prevYaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    yawAccum += d;
    prevYaw = v.visitor.yaw;
  }
  assert.ok(Math.abs(yawAccum) > Math.PI * 2, `连续转弯应超过一整圈（实际 ${Math.abs(yawAccum).toFixed(2)} rad）`);
  assert.ok(Number.isFinite(v.visitor.yaw), 'yaw 应保持有限数值');
  assert.ok(v.visitor.pos.distanceTo(p0) > 0.5, '转头时应沿朝向行走');
  // 松开转向键后不再旋转
  v.setKey('ArrowRight', false);
  const holdYaw = v.visitor.yaw;
  for (let i = 0; i < 30; i++) v.update(1 / 60, 3 + i / 60);
  assert.ok(Math.abs(normalizeYaw(v.visitor.yaw - holdYaw)) < 1e-6, '松开转向键应停止转弯');
  v.setKey('KeyW', false);
}

console.log('systems tests passed');
