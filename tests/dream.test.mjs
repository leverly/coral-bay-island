import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { buildDream } from '../src/islands/dream/builder.js';
import { CASTLE, height } from '../src/islands/dream/terrain.js';
import { createVisitor } from '../src/shared/player/visitor.js';
import { ISLAND_ORIGIN } from '../src/shared/world/origins.js';
import { createServiceFacilities } from '../src/shared/world/facilities.js';
import { ISLES, KEEP, SCALE, obstacleHeight, groundHeight } from '../src/flight/geography.js';
import { crossings, bridgeY } from '../src/islands/dream/paths.js';
import { glidePoint } from '../src/islands/dream/sport.js';

function build() {
  const ctx = new Proxy(
    {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    },
    { get: (obj, key) => obj[key] ?? (() => ctx) },
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const data = buildDream();
    const facilities = createServiceFacilities({ islandId: 'dream', parent: data.root, heightAt: height });
    const visitor = createVisitor();
    visitor.setIsland('dream');
    visitor.setWorldObstacles(
      'dream',
      [...(data.obstacles || []), ...data.colliders, ...facilities.colliders, { t: 'c', ...data.station, r: 3.35 }],
      data.walkDecks,
    );
    return { data, visitor, services: facilities.services };
  } finally {
    delete globalThis.document;
  }
}
const { data, visitor, services } = build();
const origin = ISLAND_ORIGIN.dream;
const stand = (x, z) => visitor.canStand(x + origin.x, z + origin.z);

test('从月湖南岸出发，可走区域超过 2 万平方米，全部项目、服务点和隧道都能到达', () => {
  // 半米网格上的四邻域连通面积。按角色半径检查地形、水域与所有静态碰撞体。
  const n = 461;
  const idx = (x, z) => Math.round(x * 2) + 230 + (Math.round(z * 2) + 230) * n;
  const visited = new Uint8Array(n * n);
  const start = idx(data.spawn.x, data.spawn.z);
  const queue = [start];
  assert.ok(stand(data.spawn.x, data.spawn.z));
  visited[start] = 2;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const k of [p - 1, p + 1, p + n, p - n]) {
      if (visited[k]) continue;
      const x = ((k % n) - 230) / 2,
        z = (Math.floor(k / n) - 230) / 2;
      if (stand(x, z)) {
        visited[k] = 2;
        queue.push(k);
      } else visited[k] = 1;
    }
  }
  assert.ok(queue.length / 4 > 20000);
  assert.equal(data.projects.length, 13);
  for (const p of [...data.projects, ...services, { ...data.station, key: 'tunnel', radius: 4.3 }]) {
    let reachable = false;
    for (let i = -9; i <= 9; i++)
      for (let j = -9; j <= 9; j++) {
        const x = Math.round(p.x * 2) / 2 + i / 2,
          z = Math.round(p.z * 2) / 2 + j / 2;
        if (Math.hypot(x - p.x, z - p.z) < p.radius && visited[idx(x, z)] === 2) reachable = true;
      }
    assert.ok(reachable, p.key);
  }
});

function controls() {
  return {
    t: 0,
    dt: 1 / 30,
    eye: new Vector3(),
    target: new Vector3(),
    action: false,
    left: false,
    right: false,
    up: false,
    down: false,
    cue() {},
    hint() {},
  };
}
test('两条环路与各支路均无碰撞，三座星桥在前庭会合，湖面和临空处禁止通行', () => {
  let length = 0;
  for (const route of data.routes) {
    for (const [j, [x, z]] of route.entries()) {
      assert.ok(stand(x, z), '路段中断 ' + [x, z]);
      if (!j) continue;
      const [a, b] = route[j - 1],
        d = Math.hypot(a - x, b - z);
      assert.ok(Math.abs(height(x, z) - height(a, b)) < d * 0.8, '路段坡度超限 ' + [x, z]);
      length += d;
    }
  }
  assert.ok(length > 1300);
  const ground = (x, z) => visitor.groundAt(x + origin.x, z + origin.z);
  for (const c of crossings) {
    for (let v = 0; v <= (c.side ? 17 : 27); v += 0.125) {
      const x = c.x - c.side * v,
        z = c.side ? c.z : c.z - v;
      assert.ok(stand(x, z));
      assert.ok(Math.abs(ground(x, z) - bridgeY(c, x, z)) < 0.05);
    }
  }
  for (let j = -16; j <= 16; j++) {
    const a = (j * Math.PI) / 32,
      x = 8.58 * Math.sin(a),
      z = CASTLE.z + 8.58 * Math.cos(a);
    assert.ok(stand(x, z));
    assert.equal(ground(x, z), CASTLE.y);
  }
  assert.ok(stand(0, -1.3));
  for (const [x, z] of [
    [6, 13],
    [-6, 8],
    [12, -16],
    [0, -20],
    [9, -18],
    [0, -9],
  ])
    assert.ok(!stand(x, z));
});

test('热气球从西岸起飞，环绕王城整周，退出后吊篮归位', () => {
  const f = controls(),
    ride = data.experiences.dream_balloon();
  const sectors = new Set();
  let done = false;
  for (let i = 0; i < 960 && !done; i++) {
    f.t = i * f.dt;
    f.action = i === 0;
    done = ride.update(f);
    const x = f.eye.x,
      z = f.eye.z - CASTLE.z;
    assert.ok(Math.hypot(x, z) > 34);
    assert.ok(f.eye.y > height(f.eye.x, f.eye.z) + 1.4);
    sectors.add(Math.floor((Math.atan2(x, z) / Math.PI + 1) * 6) % 12);
  }
  assert.ok(done);
  assert.equal(sectors.size, 12);
  ride.stop();
  const again = data.experiences.dream_balloon();

  const pose = controls();
  again.update(pose);
  assert.ok(pose.eye.x < -33 && pose.eye.y < 12);
  again.stop();
});

test('矿车需要进站制动，星门、垂钓和音乐项目不能靠等待通关', () => {
  for (const key of ['cart', 'gate', 'fishing', 'mill', 'echo', 'bloom']) {
    const ride = data.experiences['dream_' + key](),
      f = controls();
    for (let j = 0; j < 1080; j++) {
      f.t = j * f.dt;
      f.action = j === 0;
      assert.equal(ride.update(f), false, key);
      assert.ok(f.eye.y > height(f.eye.x, f.eye.z) + 0.8, key + ' 视点低于地形');
    }
    if (key === 'cart') {
      f.down = true;
      let done = false;
      for (let j = 0; j < 180 && !done; j++) done = ride.update(f);
      assert.ok(done);
    }
    ride.stop();
  }
});
test('三维翼行按真实米制环绕，最低航线与山体留有间距', () => {
  let length = 0;
  for (let i = 0; i < 360; i++) {
    length += glidePoint(i)
      .setY(0)
      .distanceTo(glidePoint(i + 1).setY(0));
    for (const lane of [-7.5, 0, 7.5]) {
      const { x, y, z } = glidePoint(i, lane, -4.2);
      assert.ok(y > height(x, z) + 4);
    }
  }
  assert.ok(Math.abs(length - 360) < 0.02);
});

test('空中视角与步行王城的位置一致，扩大后的外沿有碰撞，石锥下方留有空隙', () => {
  const island = ISLES.find((i) => i.id === 'dream');
  const x = island.x + CASTLE.x * SCALE;
  const z = island.z + CASTLE.z * SCALE;
  assert.equal(obstacleHeight(x, z, KEEP.y), KEEP.top);
  const rim = x + CASTLE.r * SCALE * 0.95;
  assert.equal(obstacleHeight(rim, z, KEEP.y - 8), KEEP.y);
  assert.equal(obstacleHeight(rim, z, KEEP.y - 60), groundHeight(rim, z));
});

test('挂入世界后，乘坐模型的正前方与相机航向保持一致', () => {
  const island = new Group();
  island.position.copy(origin);
  island.add(data.root);
  island.updateMatrixWorld(true);
  for (const key of ['whale', 'cart']) {
    const vehicle = data.root.getObjectByName('dream-' + key);
    const ride = data.experiences['dream_' + key](),
      f = controls();
    let done = false;
    for (let j = 0; j < 850 && !done; j++) {
      f.t = j * f.dt;
      f.action = j === 0;
      f.down = key === 'cart' && j > 460;
      done = ride.update(f);
      const dir = vehicle.getWorldDirection(new Vector3());
      const aim = f.target.clone().sub(f.eye).normalize();
      assert.ok(dir.dot(aim) > 0.72, key + ' 视线偏差 ' + j);
    }
    assert.ok(done, key);
    ride.stop();
  }
  island.remove(data.root);
});
