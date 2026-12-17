import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createExperience, awardExperience } from '../src/shared/player/experience.js';
import { createVisitor, WALK_SPEED, RUN_SPEED } from '../src/shared/player/visitor.js';
import { ISLAND_ORIGIN } from '../src/shared/world/origins.js';
import { createTunnelRide } from '../src/tunnel/ride.js';

const cam = new THREE.PerspectiveCamera(62, 1.6, 0.1, 900);
const player = createVisitor();
player.attach(cam);
player.setActive(true);
player.teleport(0, 0, 0);
const step = (n) => { for (let i = 0; i < n; i++) player.update(1 / 60, i / 60); };
player.setAnalog(0, 0.25);
step(60);
assert.ok(Math.abs(player.visitor.speed - WALK_SPEED / 4) < 0.001);
player.setAnalog(0, 1, true);
step(60);
assert.ok(Math.abs(player.visitor.speed - RUN_SPEED) < 0.001);
assert.ok(player.jump());
step(10);
assert.equal(player.visitor.footfall, false);
player.teleport(0, 0, 0);
step(10);
assert.equal(player.getJumpY(), 0);
assert.equal(player.visitor.speed, 0);
player.addColliders([[0, -1, 0.6]]);
player.setKey('KeyW', true);
step(100);
assert.ok(player.visitor.speed < 0.001 && !player.visitor.footfall);

// 乘坐期间有游客走到了原位：下车要避让，不能把玩家放回游客身体内。
player.setActive(false);
player.setDynamicColliders([{ t: 'c', x: 0, z: 0, r: 0.28 }]);
player.teleport(0, 0, 0);
assert.ok(player.canStand(player.visitor.pos.x, player.visitor.pos.z));
assert.ok(player.visitor.pos.length() >= 0.62);
player.setDynamicColliders([]);
player.setActive(true);

const origin = ISLAND_ORIGIN.emerald;
const group = new THREE.Group();
group.position.set(18, 8, 14);
group.rotation.y = Math.PI / 2;
const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 6));
mesh.position.y = 0.3;
player.setIsland('emerald');
player.setWorldObstacles('emerald', [], [{ group, mesh, material: 'wood' }]);
player.teleport(origin.x + 20, origin.z + 14, 0);
step(1);
assert.equal(player.visitor.surface, 'wood');
assert.ok(Math.abs(player.visitor.pos.y - 8.4) < 1e-6);

const project = { key: 'emerald_spring', reward: 20 };
const game = { points: 300, world: { projects: {} } };
let actions = 0, stops = 0;
const factory = () => ({
  update({ action, eye, target, up }) {
    eye.set(0, 2, 3); target.set(0, 2, 0);
    if (action) actions++;
    return action && up;
  },
  stop() { stops++; },
});
const play = createExperience('emerald', project, factory, () => {});
const tick = () => play.update(1 / 60, cam, { x: 0, y: 0 });
assert.equal(tick(), false);
assert.equal(cam.position.distanceTo(origin.clone().add(new THREE.Vector3(0, 2, 3))), 0);
play.act(); tick(); tick();
assert.equal(actions, 1);
play.addLook(60, -10); tick();
assert.ok(cam.getWorldDirection(new THREE.Vector3()).x > 0);
play.setKey('KeyW', true); play.act(); play.clearKeys();
assert.equal(tick(), false);
play.act(); play.setKey('KeyW', true);
assert.equal(tick(), true);
play.stop(); play.stop();
assert.equal(stops, 1);
assert.equal(awardExperience(game, project), 20);
assert.equal(awardExperience(game, project), 0);
assert.equal(game.points, 320);

const tube = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, -7, 0), new THREE.Vector3(0, -4, -8)]);
const tunnel = createTunnelRide(tube);
let arrivals = 0;
tunnel.start({ from: 'emerald', to: 'dream', onDone: () => arrivals++ });
for (let i = 0; i < 240; i++) {
  tunnel.update(1 / 60, i / 60, cam);
  const u = tunnel.state.progress;
  assert.ok(cam.position.distanceTo(tube.getPointAt(u < 0.5 ? 2*u*u : 1-2*(1-u)**2)) < 1e-6);
}
assert.equal(arrivals, 1);
console.log('first-person tests passed');
