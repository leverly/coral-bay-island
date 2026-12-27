import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { buildCloudveil } from '../src/islands/cloudveil/builder.js';
import { BRIDGES, CANAL, bridgeHeight, height } from '../src/islands/cloudveil/terrain.js';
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
    const data = buildCloudveil();
    const facilities = createServiceFacilities({ islandId: 'cloudveil', parent: data.root, heightAt: height });
    const visitor = createVisitor();
    visitor.setIsland('cloudveil');
    visitor.setWorldObstacles(
      'cloudveil',
      [...(data.obstacles || []), ...data.colliders, ...facilities.colliders],
      data.walkDecks,
    );
    return { data, visitor, services: facilities.services };
  } finally {
    delete globalThis.document;
  }
}
const { data, visitor, services } = build();
const origin = ISLAND_ORIGIN.cloudveil;
const stand = (x, z) => visitor.canStand(x + origin.x, z + origin.z);

test('从南市出发，可走区域超过 2.3 万平方米，全部项目和服务点都能到达', () => {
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
  assert.ok(queue.length / 4 > 23000);
  assert.equal(data.projects.length, 15);
  for (const p of [...data.projects, ...services]) {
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

test('街巷不穿建筑，山路坡度受控，桥面与石券对应且桥外不涉水', () => {
  for (const line of data.routes)
    for (const [i, [x, z]] of line.entries()) {
      assert.ok(stand(x, z), '步道中断 ' + [x, z]);
      if (i === 0) continue;
      const [a, b] = line[i - 1];
      assert.ok(Math.abs(height(x, z) - height(a, b)) < 0.8 * Math.hypot(x - a, z - b), '路面过陡 ' + [x, z]);
    }
  for (const x of BRIDGES) {
    for (let j = -36; j <= 36; j++) {
      const z = CANAL.z + j / 4;
      assert.ok(stand(x, z));
      assert.ok(Math.abs(visitor.groundAt(origin.x + x, origin.z + z) - bridgeHeight(z)) < 1e-6);
    }
    assert.equal(stand(x + 4, CANAL.z), false);
  }
  assert.ok(Math.abs(data.sport.highline.startPos.distanceTo(data.sport.highline.endPos) - 64) < 0.1);
  for (const person of data.crowd.userData.people) assert.ok(Number.isFinite(person.group.position.y));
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

test('孔明灯点亮后等玩家松手，分批升空，退出时还原灯案和晚霞', () => {
  const night = data.root.getObjectByName('theme-sky').material.uniforms.uNight;
  const lantern = data.root.getObjectByName('cloudveil-wish');
  const fleet = data.root.getObjectByName('cloudveil-sky-lanterns');
  const start = lantern.position.clone();
  const ride = data.experiences.cloudveil_skylantern();
  const frame = controls();
  const tick = (t, action = false) => ride.update(Object.assign(frame, { t, action }));
  assert.equal(night.value, 0);
  assert.equal(tick(1, true), false);
  assert.equal(tick(20), false);
  assert.equal(night.value, 1);
  assert.equal(fleet.visible, false);
  assert.ok(lantern.position.equals(start));
  tick(21, true);
  tick(23);
  const first = fleet.count;
  assert.ok(first > 0 && lantern.position.y > start.y);
  assert.equal(tick(28), false);
  assert.ok(fleet.visible && fleet.count > first && fleet.count > 300);
  assert.ok(frame.target.y > frame.eye.y && lantern.position.z < start.z);
  // 只统计镜头内的灯，确保横竖屏的四个方向都有灯群。
  const matrix = new Matrix4(), point = new Vector3();
  for (const aspect of [16 / 9, 390 / 844]) {
    frame.aspect = aspect;
    tick(28);
    const camera = new PerspectiveCamera(64, aspect, .045, 360);
    camera.position.copy(frame.eye);
    camera.lookAt(frame.target);
    camera.updateMatrixWorld();
    const quadrants = [0, 0, 0, 0];
    for (let i = 0; i < fleet.count; i++) {
      fleet.getMatrixAt(i, matrix);
      const { x, y, z } = point.setFromMatrixPosition(matrix).project(camera);
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 1) quadrants[Number(x > 0) + 2 * Number(y > 0)]++;
    }
    assert.ok(quadrants.every(n => n >= 5), '灯群分布 ' + quadrants);
  }
  const before = fleet.instanceMatrix.array.slice();
  tick(29);
  for (let i = 0; i < fleet.count; i++) {
    fleet.getMatrixAt(i, matrix);
    assert.ok(matrix.elements.every(Number.isFinite));
    assert.ok(matrix.elements[13] > before[16 * i + 13]);
  }
  ride.stop();
  assert.equal(night.value, 0);
  assert.equal(fleet.visible, false);
  assert.ok(lantern.position.equals(start));
});

test('乌篷船贴边行驶能穿过三座拱桥，船身和长橹不碰泊船', () => {
  const hull = data.root.getObjectByName('cloudveil-skiff');
  const moored = data.root.getObjectsByProperty('name', 'cloudveil-moored').map((o) => new Box3().setFromObject(o));
  assert.equal(moored.length, 3);
  const bounds = new Box3();
  for (const dir of ['left', 'right']) {
    const ride = data.experiences.cloudveil_skiff();
    const f = controls();
    f[dir] = true;
    const passed = new Set();
    for (let i = 0; i < 800; i++) {
      f.t = i * f.dt;
      f.action = i === 0;
      const done = ride.update(f);
      assert.ok(f.eye.y > CANAL.water + 1);
      if (moored.some((b) => f.eye.x > b.min.x - 4 && f.eye.x < b.max.x + 4)) {
        bounds.setFromObject(hull, true);
        assert.ok(moored.every((b) => !bounds.intersectsBox(b)), '船只重叠 ' + f.eye.x);
      }
      for (const x of BRIDGES) {
        if (Math.abs(f.eye.x - x) < 2) {
          const roof = 0.3 + 3.63 * Math.sqrt(1 - ((f.eye.z - CANAL.z) / 5.22) ** 2);
          assert.ok(roof > f.eye.y + 0.5);
          passed.add(x);
        }
      }
      if (done) break;
    }
    assert.equal(passed.size, 3);
    assert.ok(f.eye.x > 56);
    ride.stop();
  }
});
test('园林、工艺、昆曲和山海活动需要操作，不能进入后只互动一次就自动完成', () => {
  for (const key of ['garden', 'stone', 'print', 'kunqu', 'kite', 'archery', 'stars']) {
    const ride = data.experiences['cloudveil_' + key](),
      f = controls();
    for (let i = 0; i < 450; i++) {
      f.action = i === 0;
      f.t = i * f.dt;
      assert.equal(ride.update(f), false, key);
      assert.ok(f.eye.y > height(f.eye.x, f.eye.z) + 0.95, key);
      assert.ok(f.eye.distanceTo(f.target) > 0.5, key);
    }
    ride.stop?.();
  }
});
