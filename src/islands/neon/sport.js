import * as THREE from 'three';
import { EXTREME_WORLDS } from '../../extreme/sims.js';
import { clamp, up, baseState, bindKeys, updateLook, finishHandler } from '../../extreme/rideBase.js';

/* ------------------------------------------------------------------ */
/*  4) 磁浮环道：贴地高速竞速，过弯离心 + 加速带 + 热量管理               */
/* ------------------------------------------------------------------ */
export function createMaglevRide(worldData) {
  const sim = EXTREME_WORLDS.maglev();
  const keys = { left: false, right: false, up: false, down: false, boost: false };
  const k = bindKeys(keys);
  const look = { dx: 0, dy: 0 };
  const state = baseState({ scrape: 0, heatWarnT: 0 });
  let run = null, enterCb = null;
  const loop = worldData?.sport?.maglev?.curve || null;
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const pTan = new THREE.Vector3();
  const pRight = new THREE.Vector3();
  const pPos = new THREE.Vector3();

  function start(cb) {
    enterCb = cb; run = sim.createRun(); run.__reported = false;
    state.active = true; state.phase = 'entering'; state.entering = 1.0;
    state.yawLook = 0; state.pitchLook = 0; state.bank = 0; state.scrape = 0; state.heatWarnT = 0;
    k.clearKeys();
  }
  function stop() { state.active = false; state.phase = 'ready'; run = null; k.clearKeys(); }
  function retry() { if (!state.active) return; run = sim.createRun(); run.__reported = false; state.phase = 'entering'; state.entering = 0.7; state.scrape = 0; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) { state.phase = 'riding'; enterCb?.({ mode: 'maglev', sim: run }); }
      return;
    }
    if (!run) return;
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const throttle = keys.up || keys.boost ? 1 : (keys.down ? 0 : 1);
    const brake = keys.down ? 1 : 0;
    sim.step(run, dt, { steer, throttle, brake, boost: !!keys.boost });
    for (const e of run.events || []) {
      if (e.type === 'pad') state.punch = 1;
      if (e.type === 'overheat') state.heatWarnT = 1;
    }
    state.punch = Math.max(0, (state.punch || 0) - dt * 3.6);
    state.heatWarnT = Math.max(0, state.heatWarnT - dt * 1.6);
    const edge = Math.abs(run.lane) > sim.LANE_HALF - 0.22;
    state.scrape = edge ? 1 : 0;

    const u = (((run.s % sim.LENGTH) + sim.LENGTH) % sim.LENGTH) / sim.LENGTH;
    if (loop) {
      loop.getPointAt(u, pPos);
      loop.getTangentAt(u, pTan).normalize();
    } else {
      pPos.set(21.5, 5.4, 0); pTan.set(0, 0, 1);
    }
    pRight.crossVectors(pTan, up).normalize();
    camPos.copy(pPos).addScaledVector(pRight, run.lane);
    camPos.y += 0.95 + Math.sin(t * 18) * 0.012 * (run.speed / 50);
    camera.position.copy(camPos);

    const steerN = steer;
    state.steerSmooth += (steerN - state.steerSmooth) * Math.min(1, dt * 8);
    state.bank += (-state.steerSmooth * 0.34 - run.laneVel * 0.05 - state.bank) * Math.min(1, dt * 6);
    updateLook(state, look, dt, 0.0022, 0.0020, 1.5);
    lookAt.copy(camPos).addScaledVector(pTan, 12);
    lookAt.y += state.pitchLook * 6 - 0.1;
    lookAt.addScaledVector(pRight, Math.sin(state.yawLook) * 9);
    camera.up.copy(up);
    camera.lookAt(lookAt);
    camera.rotateZ(state.bank + (state.scrape ? Math.sin(t * 52) * 0.012 : 0));
    const speedNorm = clamp((run.speed - 18) / 44, 0, 1);
    const targetFov = 66 + speedNorm * 18 + (run.boosting && !run.overheating ? 6 : 0) + (state.punch || 0) * 3;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
    state.speedNorm = speedNorm;
  }

  return {
    state, keys, sim: () => run, start, stop, retry, addLook(dx, dy) { look.dx += dx; look.dy += dy; },
    setKey: k.setKey, clearKeys: k.clearKeys, update, world: sim, finishHandler,
  };
}