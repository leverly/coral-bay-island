import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCoaster } from '../src/islands/coral/rides/coaster.js';
import { createFerrisWheel } from '../src/islands/coral/rides/ferrisWheel.js';
import { createCarousel, createPendulum, createPirateShip } from '../src/islands/coral/rides/carouselPendulumShip.js';
import { createJetSkiRace, RACE } from '../src/islands/coral/races/jetSkiRace.js';
import { createPier } from '../src/islands/coral/world/props.js';
import {
  createCoasterRide, createWheelRide, createCarouselRide, createPendulumRide, createShipRide, createJetSkiRide,
} from '../src/islands/coral/visitor/rides.js';

// 仅替代程序贴图所需的画笔；机械动画、矩阵、车身几何都使用实际实现。
const noop = () => {};
const gradient = () => ({ addColorStop: noop });
const ctx = { createLinearGradient: gradient, createRadialGradient: gradient };
for (const key of 'arc arcTo beginPath bezierCurveTo clearRect closePath ellipse fill fillRect fillText lineTo moveTo rect stroke strokeRect'.split(' ')) ctx[key] = noop;
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.12, 900);
const direction = () => camera.getWorldDirection(new THREE.Vector3());
const dt = 1 / 60;
let t = 0;
function step(ride, model, delta = dt) {
  t += delta;
  model?.userData.update(t, delta);
  ride.update(delta, t, camera);
  assert.ok([...camera.position, ...camera.quaternion, camera.fov].every(Number.isFinite));
}
// 沿座位视线检测近处实体；环窗玻璃、隐藏的乘客不应触发。
function checkClearView(model) {
  model.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(camera.position, direction(), 0, 1.4);
  const hit = ray.intersectObject(model).find(({ object }) => {
    if (object.material.transparent) return false;
    for (let node = object; node; node = node.parent) if (!node.visible) return false;
    return true;
  });
  assert.ok(!hit, `${model.name}: blocked at ${hit?.distance} m`);
}
function board(mode, ride, model) {
  let calls = 0;
  ride.start(event => { assert.equal(event.mode, mode); calls++; });
  camera.position.setScalar(1000);
  step(ride, model);
  assert.equal(ride.state.phase, 'entering');
  assert.ok(camera.position.length() < 100, `${mode}: missing seat pose on first frame`);
  const position = camera.position.clone();
  const forward = direction();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  ride.addLook(100, 0);
  step(ride, model, 0);
  assert.ok(direction().dot(right) > 0.2, `${mode}: turning right`);
  assert.ok(camera.position.distanceTo(position) < 1e-6, `${mode}: looking moves seat`);
  ride.addLook(-100, 0);
  step(ride, model, 0);
  assert.ok(direction().dot(forward) > 0.99999);
  while (ride.state.phase === 'entering') {
    const prev = camera.position.clone();
    step(ride, model);
    assert.ok(camera.position.distanceTo(prev) < 0.8, `${mode}: entry discontinuity`);
    assert.equal(ride.state.progress, 0);
    assert.equal(ride.state.timeRiding, 0);
  }
  assert.equal(ride.state.phase, 'riding');
  assert.equal(calls, 1);
}

const coaster = createCoaster();
const meta = coaster.userData.meta;
const coasterRide = createCoasterRide(coaster);
meta.trains[1].u = 0.91 - meta.offsets[0] / meta.length;
meta.trains[0].u = 0.45;
board('coaster', coasterRide, coaster);
assert.equal(coasterRide.state.trainIndex, 1);
const train = meta.trains[1];
let distance = 0;
for (let i = 0; i < 1500 && !coasterRide.state.finished; i++) {
  step(coasterRide, coaster);
  if (i % 5 === 0) checkClearView(coaster);
  distance += dt * meta.speedU * train.speedMult;
  assert.ok(Math.abs(coasterRide.state.speedKmh - train.speed * 3.6) < 1e-6);
  const front = train.cars[0];
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(front.quaternion);
  assert.ok(direction().dot(axis) > 0.98, 'camera must face along car +X');
  assert.ok(front.position.clone().sub(train.cars[1].position).dot(axis) > 0, 'lead car must be in front');
  const localEye = front.worldToLocal(camera.position.clone());
  assert.ok(Math.abs(localEye.x + 0.1) < 1e-5 && localEye.y > 1.55 && Math.abs(localEye.z) < 1e-5);
  assert.ok(Math.abs(coasterRide.state.progress - Math.min(1, distance)) < 1e-6);
}
assert.ok(coasterRide.state.finished && distance >= 1 && distance < 1.01);
coasterRide.stop();

const wheel = createFerrisWheel();
const wheelRide = createWheelRide(wheel);
const cabins = wheel.userData.info.cabins;
for (const idle of [63, 48]) {
  wheel.userData.update(t += idle, idle);
  const heights = cabins.map(c => c.getWorldPosition(new THREE.Vector3()).y);
  board('wheel', wheelRide, wheel);
  const cabin = cabins[wheelRide.state.cabinIndex];
  assert.equal(heights[wheelRide.state.cabinIndex], Math.min(...heights));
  assert.equal(cabin.userData.passengers.visible, false);
  const angle = wheel.userData.getAngle();
  for (let i = 0; i < 1600 && !wheelRide.state.finished; i++) {
    const before = direction();
    step(wheelRide, wheel);
    if (i % 12 === 0) checkClearView(wheel);
    assert.ok(direction().dot(before) > 0.999, 'no reversal at wheel apex');
    const travel = (wheel.userData.getAngle() - angle) / (2 * Math.PI);
    assert.ok(Math.abs(wheelRide.state.progress - Math.min(1, travel)) < 1e-6);
  }
  assert.ok(wheelRide.state.finished && wheelRide.state.timeRiding > 20);
  wheelRide.stop();
  assert.equal(cabin.userData.passengers.visible, true);
}

for (const [mode, model, make] of [
  ['carousel', createCarousel(), createCarouselRide],
  ['pendulum', createPendulum(), createPendulumRide],
  ['ship', createPirateShip(), createShipRide],
]) {
  const ride = make(model);
  board(mode, ride, model);
  const heights = [];
  for (let i = 0; i < 1200 && !ride.state.finished; i++) {
    const position = camera.position.clone();
    step(ride, model);
    if (i % 12 === 0) checkClearView(model);
    if (mode === 'carousel') {
      const d = camera.position.clone().sub(position);
      assert.ok(d.dot(direction()) > 0, 'carousel camera must face clockwise');
      assert.ok(model.userData.carousel.spin.rotation.y < 0);
      heights.push(camera.position.y);
    }
  }
  if (mode === 'carousel') assert.ok(Math.max(...heights) - Math.min(...heights) < 0.14);
  assert.ok(ride.state.finished);
  ride.stop();
}

const race = createJetSkiRace();
const jet = createJetSkiRide(race);
const player = race.beginPlayerRide();
board('jetski', jet);
checkClearView(player.model);
assert.equal(race.state.phase, 'idle');
assert.equal(player.model.visible, true);
assert.equal(player.model.userData.rider.visible, false);
race.startRace();
for (let i = 0; i < 30; i++) step(jet);
assert.equal(jet.state.speed, 0);
jet.setKey('KeyW', true);
jet.setKey('KeyA', true);
const yaw = jet.state.yaw;
for (let i = 0; i < 15; i++) step(jet);
assert.ok(jet.state.speed > 0 && jet.state.yaw > yaw);
const seat = player.model.worldToLocal(camera.position.clone());
assert.ok(seat.distanceTo(new THREE.Vector3(0, 1.48, 0)) < 1e-5);
jet.clearKeys();
jet.setKey('KeyS', true);
for (let i = 0; i < 30; i++) step(jet);
assert.ok(jet.state.speed < 0);
// 在同一扇门前重复穿过只能判一次。次圈重新开启，错过时不补氮气。
jet.clearKeys();
function crossGate(lap, lane) {
  const u = RACE.gates[0].u - 0.1 / race.curve.getLength();
  const tangent = race.curve.getTangentAt(u);
  const p = race.curve.getPointAt(u).addScaledVector(
    new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize(), lane);
  Object.assign(jet.state, { x: p.x, z: p.z, yaw: Math.atan2(tangent.x, tangent.z),
    lane, lapsDone: lap, prevU: u, u, speed: 18, nitro: 0.1 });
  step(jet);
  assert.ok(jet.state.u > RACE.gates[0].u);
}
crossGate(0, RACE.gates[0].lane);
assert.equal(jet.state.gatesHit, 1);
assert.ok(jet.state.nitro >= 0.35);
crossGate(0, RACE.gates[0].lane);
assert.equal(jet.state.gatesHit, 1);
assert.ok(jet.state.nitro < 0.11);
crossGate(1, -2);
assert.equal(jet.state.gatesHit, 1);
crossGate(2, RACE.gates[0].lane);
assert.equal(jet.state.gatesHit, 2);
jet.stop();
race.endPlayerRide();
assert.ok(player.model.userData.rider.visible);
assert.ok(!Object.values(jet.keys).some(Boolean));
assert.ok(createPier({ zone: 'harbor' }).children.length > 0);
console.log('Coral ride entry, motion, seating, progress and manual driving passed.');

// 按键跑完整个赛道，不直接改进度。只贴墙给油能完赛，但拿不到穿门挑战。
function slalom(steer) {
  race.beginPlayerRide();
  jet.start();
  race.startRace();
  jet.setKey('KeyW', true);
  const r = jet.state;
  for (let i = 0; i < 120 * 30 && r.lapsDone < RACE.laps; i++) {
    if (steer) {
      const p = race.curve.getPointAt((r.u + 6 / race.length) % 1);
      const delta = Math.atan2(p.x - r.x, p.z - r.z) - r.yaw;
      const correction = Math.atan2(Math.sin(delta), Math.cos(delta));
      jet.setKey('KeyA', correction > 0.045);
      jet.setKey('KeyD', correction < -0.045);
    }
    step(jet, null, 1 / 30);
  }
  assert.equal(r.lapsDone, RACE.laps);
  const result = { gates: r.gatesHit, time: r.timeRiding };
  jet.stop();
  race.endPlayerRide();
  return result;
}
const guided = slalom(true), straight = slalom(false);
assert.ok(guided.gates >= 6 && guided.gates <= 12);
assert.ok(straight.gates < 6);
assert.ok(guided.time < straight.time);
