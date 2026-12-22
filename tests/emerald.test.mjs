import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { buildEmerald } from '../src/islands/emerald/builder.js';
import { createZiplineWorld } from '../src/islands/emerald/extreme.js';
import { height, riverX, waterLevel, BRIDGES, LAUNCH, SPAWN } from '../src/islands/emerald/terrain.js';
import { sampled } from '../src/islands/emerald/trailProfile.js';
import { createVisitor } from '../src/shared/player/visitor.js';
import { ISLAND_ORIGIN } from '../src/shared/world/origins.js';
import { createServiceFacilities } from '../src/shared/world/facilities.js';

function build() {
  const ctx = new Proxy(
    {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    { get: (obj, key) => obj[key] ?? (() => ctx) },
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const data = buildEmerald();
    const facilities = createServiceFacilities({ islandId: 'emerald', parent: data.root, heightAt: height });
    data.colliders.push(...facilities.colliders, { t: 'c', ...data.station, r: 3.35 });
    return data;
  } finally {
    delete globalThis.document;
  }
}
const island = build();

test('雨林地形覆盖新海岸，河床低于水面，水面向南单调下降', () => {
  let area = 0;
  for (let x = -132; x <= 132; x++) {
    for (let z = -132; z <= 132; z++) if (height(x, z) > 0) area++;
    assert.ok(height(x, -132) < 0 && height(x, 132) < 0 && height(-132, x) < 0 && height(132, x) < 0);
  }
  assert.ok(area > 34000);
  for (let z = -53; z < 80; z += 0.25) {
    assert.ok(waterLevel(z) - height(riverX(z), z) > 1);
    assert.ok(waterLevel(z) >= waterLevel(z + 0.25));
  }
});

test('雨林步道避开所有固定障碍，桥面随弧度下垂，桥外禁止涉水', () => {
  const p = createVisitor();
  const origin = ISLAND_ORIGIN.emerald;
  p.setIsland('emerald');
  p.setWorldObstacles('emerald', island.colliders, island.walkDecks);
  const stand = (x, z) => p.canStand(origin.x + x, origin.z + z);
  assert.ok(stand(SPAWN.x, SPAWN.z));
  for (const line of sampled) {
    for (const [x, z] of line) assert.ok(stand(x, z), '步道被挡住 ' + [x, z]);
  }
  for (const pad of Object.values(LAUNCH)) {
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++) {
        // 取到离边缘 1 mm 处，避免世界坐标换算的浮点误差。
        const x = pad.x + ((pad.width - 0.002) * i) / 10,
          z = pad.z + ((pad.depth - 0.002) * j) / 10;
        assert.ok(height(x, z) <= pad.y - 0.22);
        assert.ok(Math.abs(p.groundAt(origin.x + x, origin.z + z) - pad.y) < 1e-5);
      }
  }
  for (const b of BRIDGES) {
    for (let i = -60; i <= 60; i++) {
      const x = b.x + (b.span * i) / 120;
      assert.ok(stand(x, b.z));
      const y = p.groundAt(origin.x + x, origin.z + b.z);
      assert.ok(Math.abs(y - b.y + b.sag * (1 - (i / 60) ** 2)) < 1e-5);
      assert.ok(y > waterLevel(b.z) + 2.8);
    }
    assert.equal(stand(riverX(b.z + 3), b.z + 3), false);
  }
});

test('漂流、绳降和滑翔的操控会改变轨迹，沿途眼位有净空，退出可复位', () => {
  for (const key of ['emerald_rafting', 'emerald_rappel', 'emerald_paraglide']) {
    const runs = [-1, 0, 1].map((steer) => {
      const scene = island.experiences[key]();
      const eye = new Vector3(),
        target = new Vector3(),
        poses = [];
      const vertical = key === 'emerald_rappel';
      for (let i = 0; i < 900; i++) {
        const done = scene.update({
          t: i / 30,
          dt: 1 / 30,
          eye,
          target,
          action: i === 1,
          left: !vertical && steer < 0,
          right: !vertical && steer > 0,
          up: vertical && steer < 0,
          down: vertical && steer > 0,
          cue() {},
          hint() {},
        });
        poses.push(eye.clone());
        assert.ok(eye.distanceTo(target) > 1);
        assert.ok(eye.y > height(eye.x, eye.z) + 0.9);
        if (key === 'emerald_rafting') assert.ok(eye.y > waterLevel(eye.z) + 0.9);
        if (done) {
          scene.stop();
          return poses;
        }
      }
      assert.fail(key + ' 未到达终点');
    });
    assert.ok(runs[0][0].equals(runs[2][0]));
    assert.ok(runs[0][126].distanceTo(runs[2][126]) > 1);
  }
});

test('峡谷飞行穿环同时校验横移和高度', () => {
  const world = createZiplineWorld();
  for (const altitude of [0, 1]) {
    const run = world.createRun();
    run.lane = run.rings[0].lane;
    run.height = altitude;
    run.s = run.rings[0].s - 0.01;
    world.step(run, 1 / 60);
    assert.equal(run.ringsHit, altitude ? 0 : 1);
  }
});
