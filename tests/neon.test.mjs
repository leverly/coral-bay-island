import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { buildNeon } from '../src/islands/neon/builder.js';
import { DISTRICTS, MERIDIAN } from '../src/islands/neon/meta.js';
import { promenadePoint } from '../src/islands/neon/promenade.js';
import { BRIDGE_Y } from '../src/islands/neon/planet.js';
import { createVisitor } from '../src/shared/player/visitor.js';
import { ISLAND_ORIGIN } from '../src/shared/world/origins.js';
import { createServiceFacilities } from '../src/shared/world/facilities.js';
import { height } from '../src/islands/neon/terrain.js';

function build() {
  const ctx = new Proxy(
    { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
    { get: (obj, k) => obj[k] ?? (() => ctx) },
  );
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const data = buildNeon();
    const services = createServiceFacilities({ islandId: 'neon', parent: data.root, heightAt: height });
    const visitor = createVisitor();
    visitor.setIsland('neon');
    visitor.setWorldObstacles(
      'neon',
      [...data.obstacles, ...data.colliders, ...services.colliders],
      data.walkDecks,
    );
    return { visitor, data };
  } finally {
    delete globalThis.document;
  }
}
const { visitor, data } = build();
const origin = ISLAND_ORIGIN.neon;
const canWalk = (x, z) => visitor.canStand(x + origin.x, z + origin.z);
const ground = (x, z) => visitor.groundAt(x + origin.x, z + origin.z);

test('湖面下仍是潟湖，子午桥全程有行走面和护栏，两岸入口无障碍', () => {
  assert.ok(height(0, 0) < 0);
  for (let x = -20; x <= 20; x += 0.125) {
    assert.ok(canWalk(x, 0), '桥面受阻 ' + x);
    if (Math.abs(x) <= 17) {
      assert.equal(ground(x, 0), BRIDGE_Y);
      assert.ok(!canWalk(x, 1.91));
      assert.ok(!canWalk(x, -1.91));
    }
  }
  for (const { x, z } of DISTRICTS) {
    for (let i = 0.63; i <= 0.98; i += 0.005) assert.ok(canWalk(x * i, z * i), '街道受阻 ' + [x, z, i]);
  }
});

test('南岸观海廊从两端可连续步行到最高处，角色和实际桥面高度一致', () => {
  for (const offset of [-0.4, 0, 0.4]) {
    let last;
    for (let i = 0; i <= 320; i++) {
      const { x, y, z } = promenadePoint((Math.PI * i) / 320, offset);
      assert.ok(canWalk(x, z), '廊道受阻 ' + [x, z]);
      assert.ok(Math.abs(ground(x, z) - y) < 1e-5, '高差 ' + [x, y, z, ground(x, z)]);
      if (last) assert.ok(Math.abs(y - last) < 0.11);
      last = y;
    }
  }
  assert.ok(ground(0, 53.4) > 6.9);
  for (const s of [-1, 1]) assert.ok(canWalk(s * 11.7, 34.7));
});

test('任意顺序首通五项才出现无人机巡游，复访可恢复且演出可跳过', () => {
  const done = { neon_launch: true, maglev: true };
  const manta = data.root.getObjectByName('neon-manta');
  for (const { key } of [...DISTRICTS, MERIDIAN]) {
    data.syncProgress(done);
    assert.equal(manta.visible, false);
    done[key] = true;
  }
  data.syncProgress(done);
  assert.equal(manta.visible, true);
  assert.equal(data.firstClear('neon_launch'), undefined);
  const scene = data.firstClear(MERIDIAN.key).finale();
  const eye = new T.Vector3(),
    target = eye.clone();
  for (const aspect of [390 / 844, 16 / 9]) {
    for (const update of data.updatables) update(7, 1 / 60);
    assert.equal(scene.update({ eye, target, t: 2, aspect, action: false }), false);
    assert.ok(target.equals(manta.position));
    assert.ok(eye.distanceTo(target) > 10);
    assert.equal(scene.update({ eye, target, t: 2, aspect, action: true }), true);
  }
  data.syncProgress({});
  assert.equal(manta.visible, false);
  data.syncProgress(done);
  assert.equal(manta.visible, true);
});

test('游客合批后保留衣物顶点色', () => {
  let cloth = 0;
  data.root.traverse((o) => {
    if (!o.isMesh || !o.material?.vertexColors || !o.material.isMeshStandardMaterial || o.isInstancedMesh) return;
    assert.equal(o.geometry.attributes.color?.count, o.geometry.attributes.position.count);
    cloth++;
  });
  assert.ok(cloth > 0);
});
