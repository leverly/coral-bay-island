import assert from 'node:assert/strict';
import { createDayNightCycle, DAY_DURATION, SLEEP_DURATION } from '../src/shared/game/dayNight.js';
import { FACILITY_SPOTS } from '../src/shared/world/facilities.js';

{
  const cycle = createDayNightCycle();
  cycle.enterIsland('emerald');
  assert.equal(cycle.phase, 'day');
  assert.equal(cycle.update(DAY_DURATION - 0.1).length, 0);
  assert.equal(cycle.phase, 'day');
  assert.deepEqual(cycle.update(0.1), ['night']);
  assert.equal(cycle.phase, 'night');
  assert.deepEqual(cycle.update(SLEEP_DURATION), [], '夜间未入住酒店不能自动天亮');
  assert.equal(cycle.phase, 'night');
  assert.equal(cycle.startSleep(), true);
  assert.equal(cycle.phase, 'sleeping');
  assert.deepEqual(cycle.update(SLEEP_DURATION - 0.01), []);
  assert.equal(cycle.phase, 'sleeping');
  assert.deepEqual(cycle.update(0.01), ['day']);
  assert.equal(cycle.phase, 'day');
  assert.equal(cycle.snapshot().dayElapsed, 0);
}

{
  const cycle = createDayNightCycle();
  cycle.enterIsland('emerald');
  cycle.update(120);
  cycle.enterIsland('dream');
  assert.equal(cycle.snapshot().dayElapsed, 0, '不同岛屿应各自计时');
  cycle.update(30);
  cycle.enterIsland('emerald');
  assert.equal(cycle.snapshot().dayElapsed, 120);
  assert.equal(cycle.startSleep(), false);
}

{
  const cycle = createDayNightCycle();
  cycle.enterIsland('neon');
  cycle.update(-5);
  assert.equal(cycle.snapshot().dayElapsed, 0, '异常 dt 不应倒退计时');
  cycle.update(Number.NaN);
  assert.equal(cycle.snapshot().dayElapsed, 0, '非有限 dt 应被忽略');
}

for (const id of ['coral', 'emerald', 'cloudveil', 'dream', 'neon']) {
  assert.ok(FACILITY_SPOTS[id].hotel, `${id} 应有酒店建设点`);
  assert.ok(FACILITY_SPOTS[id].energy, `${id} 应有能量补给建设点`);
}

console.log('day/night tests passed');
