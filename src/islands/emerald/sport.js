import * as THREE from 'three';
import { EXTREME_WORLDS } from '../../extreme/sims.js';
import { clamp, up, baseState, bindKeys, updateLook, finishHandler } from '../../extreme/rideBase.js';

/* ------------------------------------------------------------------ */
/*  1) 火山飞索：沿斜拉索滑行，左右摆过靶环，终点前减速                   */
/* ------------------------------------------------------------------ */
export function createZiplineRide(worldData) {
  const sim = EXTREME_WORLDS.zipline();
  const keys = { left: false, right: false, up: false, down: false, boost: false };
  const k = bindKeys(keys);
  const look = { dx: 0, dy: 0 };
  const state = baseState({ crashT: 0 });
  let run = null, enterCb = null;
  const curve = worldData?.sport?.zipline?.curve || null;
  const camPos = new THREE.Vector3();
  const pPos = new THREE.Vector3();
  const pTan = new THREE.Vector3();
  const pRight = new THREE.Vector3();
  const lookAt = new THREE.Vector3();

  function start(cb) {
    enterCb = cb; run = sim.createRun(); run.__reported = false;
    state.active = true; state.phase = 'entering'; state.entering = 1.0;
    state.yawLook = 0; state.pitchLook = 0; state.bank = 0; state.steerSmooth = 0; state.crashT = 0; state.finishedShown = false;
    k.clearKeys();
  }
  function stop() { state.active = false; state.phase = 'ready'; run = null; k.clearKeys(); }
  function retry() { if (!state.active) return; run = sim.createRun(); run.__reported = false; state.phase = 'entering'; state.entering = 0.7; state.finishedShown = false; state.crashT = 0; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) { state.phase = 'riding'; enterCb?.({ mode: 'zipline', sim: run }); }
      return;
    }
    if (!run) return;
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const brake = keys.down ? 1 : 0;
    sim.step(run, dt, { steer, brake });
    state.steerSmooth += (steer - state.steerSmooth) * Math.min(1, dt * 6);
    state.bank += (-state.steerSmooth * 0.32 - state.bank) * Math.min(1, dt * 5);
    state.crashT = Math.max(0, state.crashT - dt * 1.4);
    for (const e of run.events || []) {
      if (e.type === 'ring') state.punch = 1;
      if (e.type === 'finish') state.crashT = e.ok ? 0 : 1;
    }
    state.punch = Math.max(0, (state.punch || 0) - dt * 3.2);

    // 世界位置：沿钢索曲线 + 横向摆动
    const u = clamp(run.s / sim.LENGTH, 0, 1);
    if (curve) {
      curve.getPointAt(u, pPos);
      curve.getTangentAt(u, pTan);
    } else {
      pPos.set(0, 20, 0); pTan.set(0, -0.2, 1).normalize();
    }
    pRight.crossVectors(pTan, up).normalize();
    const bob = Math.sin(t * 2.2 + run.s * 0.16) * 0.06;
    camPos.copy(pPos).addScaledVector(pRight, run.lane * 0.9);
    camPos.y += 0.62 + bob;
    camera.position.copy(camPos);
    updateLook(state, look, dt, 0.0022, 0.0019, 1.2);
    lookAt.copy(camPos).addScaledVector(pTan, 10);
    lookAt.y += state.pitchLook * 6 - 0.75;
    lookAt.addScaledVector(pRight, Math.sin(state.yawLook) * 9);
    camera.up.copy(up);
    camera.lookAt(lookAt);
    camera.rotateZ(state.bank + Math.sin(t * 24) * 0.014 * state.crashT);
    const speedNorm = clamp((run.speed - 5) / 28, 0, 1);
    const targetFov = 66 + speedNorm * 14 + (state.punch || 0) * 3;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  return {
    state, keys, sim: () => run, start, stop, retry, addLook(dx, dy) { look.dx += dx; look.dy += dy; },
    setKey: k.setKey, clearKeys: k.clearKeys, update, world: sim, finishHandler,
  };
}