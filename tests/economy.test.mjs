import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../src/shared/game/state.js';
import { awardExperience } from '../src/shared/player/experience.js';
import { ISLANDS, islandProgress } from '../src/shared/world/registry.js';
import {
  STARTING_POINTS, TICKET_PRICE, RIDE_COSTS, EXTREME_COSTS, FIRST_REWARDS,
  projectCost, projectOffer, unlockProject, completePaidProject, recordExtremeResult, recordGreeting,
} from '../src/shared/game/economy.js';

const paid = { ...RIDE_COSTS, ...EXTREME_COSTS };
const projects = ISLANDS.flatMap(i => i.zones.flatMap(z => z.projects));
const free = projects.filter(p => p.type === 'experience');

function saveSlot(t, initial) {
  let raw = JSON.stringify(initial);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => raw,
    setItem: (_, value) => { raw = value; },
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return createGameState();
}

test('五岛项目标价与实际一致，不依赖海星、问候或刷分就能解锁全部项目', t => {
  const state = saveSlot(t);
  const g = state.data;
  const keys = [...Object.keys(RIDE_COSTS), ...projects.map(p => p.key)];
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(Object.keys(paid).sort(), Object.keys(FIRST_REWARDS).sort());
  for (const island of ISLANDS.filter(i => i.sport)) {
    const sport = island.zones.flatMap(z => z.projects).find(p => p.key === island.sport.key);
    assert.equal(projectCost(sport.key), sport.cost);
    assert.equal(sport.cost, island.sport.cost);
  }
  for (const p of free) {
    assert.equal(projectCost(p.key), 0);
    assert.equal(awardExperience(g, p), p.reward);
    assert.equal(awardExperience(g, p), 0);
  }
  g.points -= TICKET_PRICE;
  g.ticket = true;
  for (const key of Object.keys(paid)) assert.ok(unlockProject(g, key), key);
  assert.equal(g.points, STARTING_POINTS + free.reduce((s, p) => s + p.reward, 0)
    - TICKET_PRICE - Object.values(paid).reduce((s, cost) => s + cost, 0));
  state.save();
  const reload = createGameState().data;
  for (const p of free) assert.equal(awardExperience(reload, p), 0);
  for (const key of Object.keys(paid)) assert.ok(unlockProject(reload, key));
  assert.equal(reload.points, g.points);
  assert.equal(reload.paidRides, Object.keys(paid).length);
});

test('逐项目验证：差一点拒绝、刚好解锁、退出读档、零余额重玩、首次完成只奖一次', t => {
  const state = saveSlot(t);
  for (const [key, price] of Object.entries(paid)) {
    state.reset();
    const g = state.data;
    g.ticket = true;
    g.points = price - 1;
    assert.equal(unlockProject(g, key), false);
    assert.equal(g.points, price - 1);
    assert.equal(g.paidRides, 0);
    assert.equal(completePaidProject(g, key), 0);
    g.points++;
    assert.ok(unlockProject(g, key));
    assert.equal(g.points, 0);
    state.save();
    const retry = createGameState();
    const r = retry.data;
    assert.match(projectOffer(r, key), /免费重试/);
    assert.ok(unlockProject(r, key));
    assert.equal(r.points, 0);
    assert.equal(r.paidRides, 1);
    if (key in EXTREME_COSTS) {
      const island = ISLANDS.find(i => i.sport?.key === key);
      assert.equal(recordExtremeResult(r, key, { success: false, score: 500 }), 0);
      assert.equal(islandProgress(island.id, r).done, 0);
      assert.equal(r.points, 0);
      assert.equal(recordExtremeResult(r, key, { success: true, score: 800, time: 40, bestLap: 19 }), FIRST_REWARDS[key]);
      assert.equal(islandProgress(island.id, r).done, 1);
    } else {
      assert.equal(completePaidProject(r, key), FIRST_REWARDS[key]);
      assert.ok(r.rides[key]);
    }
    retry.save();
    const again = createGameState().data;
    assert.match(projectOffer(again, key), /免费重玩/);
    assert.ok(unlockProject(again, key));
    if (key in EXTREME_COSTS) {
      assert.equal(recordExtremeResult(again, key, { success: true, score: 2000, time: 35, bestLap: 16 }), 0);
      const rec = again.world.records[key];
      assert.equal(rec.runs, 3);
      assert.equal(rec.best, 2000);
      if (key === 'highline') assert.equal(rec.bestTime, 35);
      if (key === 'maglev') assert.equal(rec.bestLap, 16);
    } else assert.equal(completePaidProject(again, key), 0);
    assert.equal(again.points, FIRST_REWARDS[key]);
    assert.ok(again.points > 0 && again.points < price);
  }
});

test('旧档从可识别记录恢复解锁，不重复发放历史奖励，也不把明确失败当首通', t => {
  const state = saveSlot(t, {
    points: 0, ticket: true, greets: 2, rides: { ship: true }, records: { wheel: { rides: 1 } }, racePlayed: true,
    world: {
      projects: { zipline: true, highline: true, skyglider: true },
      records: { highline: { runs: 1, best: 150 }, skyglider: { runs: 1, best: 220 }, zipline: { runs: 1, best: 300 } },
    },
  });
  const g = state.data;
  for (const key of ['ship', 'wheel', 'jetski', 'zipline']) {
    assert.ok(unlockProject(g, key));
    assert.equal(completePaidProject(g, key), 0);
  }
  assert.equal(recordGreeting(g), 0);
  assert.equal(g.points, 0);
  assert.match(projectOffer(g, 'skyglider'), /免费重试/);
  assert.ok(unlockProject(g, 'highline'));
  assert.equal(recordExtremeResult(g, 'highline', { success: true, time: 32, score: 1500 }), FIRST_REWARDS.highline);
  state.reset();
  assert.deepEqual(state.data.world.unlocked, {});
  assert.ok(recordGreeting(state.data) > 0);
  state.save();
  assert.equal(recordGreeting(createGameState().data), 0);
});

test('未买票的零余额旧档只补到门票价，不重新发放开局点数', t => {
  assert.equal(saveSlot(t, { points: 0, ticket: false }).data.points, TICKET_PRICE);
});
