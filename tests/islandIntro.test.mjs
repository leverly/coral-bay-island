import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createIslandIntro } from '../src/shared/scene/islandIntro.js';
import { getVisitorSpawn } from '../src/islands/coral/markers.js';
import { ISLAND_ORIGIN } from '../src/shared/world/origins.js';
import { ISLANDS, PROJECT_BY_KEY, voyageProgress } from '../src/shared/world/registry.js';

test('五岛环绕全程减雾，下降平滑恢复，跳过时立即恢复步行能见度', async () => {
  const intro = createIslandIntro();
  const camera = new THREE.PerspectiveCamera();
  for (const { id } of ISLANDS) {
    const terrain = await import(`../src/islands/${id}/terrain.js`);
    intro.prepare({ islandId: id, origin: ISLAND_ORIGIN[id],
      heightAt: terrain.height ?? terrain.heightAt, spawn: terrain.SPAWN ?? getVisitorSpawn() });
    intro.seekSeconds(2.39, camera);
    assert.equal(intro.aerialBlend, 0, id);
    for (const t of [2.4, 3.6, 4.7, 5.8, 7, 8.3]) {
      intro.seekSeconds(t, camera);
      assert.equal(intro.aerialBlend, 1, id);
    }
    for (let i = 1; i <= 126; i++) {
      const prev = intro.aerialBlend;
      intro.seekSeconds(8.3 + i / 60, camera);
      assert.ok(intro.aerialBlend <= prev && prev - intro.aerialBlend < .06, id);
    }
    assert.equal(intro.aerialBlend, 0, id);
    intro.begin();
    intro.update(4.7, camera);
    assert.equal(intro.aerialBlend, 1, id);
    intro.skip();
    assert.equal(intro.update(1 / 60, camera), true);
    assert.equal(intro.aerialBlend, 0, id);
  }
});

test('引潮航路按各站首通记录计数，兼容旧存档和任意顺序', () => {
  const game = { records: { jetski: { rides: 1 } }, world: { projects: {} } };
  assert.equal(voyageProgress(), 0);
  assert.equal(voyageProgress(game), 1);
  game.rides = { jetski: true };
  assert.equal(voyageProgress(game), 1);
  for (const island of [...ISLANDS].reverse()) {
    if (island.legacy) continue;
    assert.equal(PROJECT_BY_KEY[island.voyage].islandId, island.id);
    game.world.projects[island.voyage] = true;
  }
  assert.equal(voyageProgress(game), 5);
});

for (const aspect of [16 / 9, 390 / 844]) test(`五岛地标入镜且跳过后回到步行眼位 · ${aspect.toFixed(2)}`, () => {
  const landmarks = {
    coral: [-15, 12, 18], emerald: [-3, 33, -53], cloudveil: [8, 2, 26],
    dream: [0, 23, 0], neon: [0, 10.4, 0],
  };
  const camera = new THREE.PerspectiveCamera(62, aspect, .12, 900);
  const intro = createIslandIntro();
  for (const { id } of ISLANDS) {
    const origin = ISLAND_ORIGIN[id];
    const spawn = { x: 0, z: 15, yaw: 0 };
    intro.prepare({ islandId: id, origin, heightAt: (x, z) => Math.hypot(x, z) < 20 ? 2 : 0, spawn });
    for (const t of [0, 1.2, 2.39]) {
      intro.seekSeconds(t, camera);
      camera.updateMatrixWorld();
      const ndc = new THREE.Vector3(...landmarks[id]).add(origin).project(camera);
      assert.ok(ndc.toArray().every(x => Math.abs(x) < 1), id + ' ' + ndc.toArray());
    }
    intro.begin();
    intro.skip();
    assert.equal(intro.update(1 / 30, camera), true);
    assert.ok(camera.position.distanceTo(new THREE.Vector3(0, 3.68, 15).add(origin)) < 1e-6, id);
    assert.equal(camera.fov, 62);
  }
});
