import * as THREE from 'three';
import { EXTREME_WORLDS } from '../../extreme/sims.js';
import { clamp, up, baseState, bindKeys, updateLook, finishHandler } from '../../extreme/rideBase.js';

/* ------------------------------------------------------------------ */
/*  2) 云峡走钢丝：第一人称站在扁带上，按平衡偏移倾斜视角                 */
/* ------------------------------------------------------------------ */
export function createHighlineRide(worldData) {
  const sim = EXTREME_WORLDS.highline();
  const keys = { left: false, right: false, up: false, down: false, boost: false };
  const k = bindKeys(keys);
  const look = { dx: 0, dy: 0 };
  const state = baseState({ fallT: 0 });
  let run = null, enterCb = null;
  const hl = worldData?.sport?.highline;
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();

  function start(cb) {
    enterCb = cb; run = sim.createRun(); run.__reported = false;
    state.active = true; state.phase = 'entering'; state.entering = 1.0;
    state.yawLook = 0; state.pitchLook = 0; state.bank = 0; state.fallT = 0;
    k.clearKeys();
  }
  function stop() { state.active = false; state.phase = 'ready'; run = null; k.clearKeys(); }
  function retry() { if (!state.active) return; run = sim.createRun(); run.__reported = false; state.phase = 'entering'; state.entering = 0.7; state.fallT = 0; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) { state.phase = 'riding'; enterCb?.({ mode: 'highline', sim: run }); }
      return;
    }
    if (!run) return;
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    sim.step(run, dt, { steer });
    for (const e of run.events || []) {
      if (e.type === 'fall') state.fallT = 1;
      if (e.type === 'checkpoint') state.punch = 1;
    }
    state.punch = Math.max(0, (state.punch || 0) - dt * 2.6);

    const u = clamp(run.s / sim.LENGTH, 0, 1);
    if (hl?.startPos && hl?.endPos) {
      camPos.lerpVectors(hl.startPos, hl.endPos, u);
      const sag = Math.sin(u * Math.PI) * 1.1;
      camPos.y = camPos.y - sag + 1.58 - (state.fallT > 0 ? (1 - state.fallT) * 10 : 0);
      // 平衡倾斜横移：重心偏离中线
      const dir = hl.endPos.clone().sub(hl.startPos).normalize();
      const side = new THREE.Vector3().crossVectors(dir, up).normalize();
      camPos.addScaledVector(side, run.tilt * 3.0);
    } else {
      camPos.set(0, 16, run.s - 32);
    }
    camera.position.copy(camPos);
    updateLook(state, look, dt, 0.0023, 0.0020, 0.9);
    const yaw = state.yawLook;
    lookAt.copy(camPos);
    if (hl?.startPos && hl?.endPos) {
      const dir = hl.endPos.clone().sub(hl.startPos).normalize();
      lookAt.addScaledVector(dir, 10);
      const side = new THREE.Vector3().crossVectors(dir, up).normalize();
      lookAt.addScaledVector(side, Math.sin(yaw) * 10);
    } else {
      lookAt.z += 10;
    }
    lookAt.y += state.pitchLook * 6;
    camera.up.copy(up);
    camera.lookAt(lookAt);
    // 身体随重心倾斜（倾斜+横风晃动）
    camera.rotateZ(-run.tilt * 1.35 + Math.sin(t * 2.8) * 0.004);
    const targetFov = 64 + Math.abs(run.tilt) * 8 + (state.punch || 0) * 3;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  return {
    state, keys, sim: () => run, start, stop, retry, addLook(dx, dy) { look.dx += dx; look.dy += dy; },
    setKey: k.setKey, clearKeys: k.clearKeys, update, world: sim, finishHandler,
  };
}