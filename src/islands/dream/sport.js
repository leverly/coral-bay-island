import * as THREE from 'three';
import { EXTREME_WORLDS } from '../../extreme/sims.js';
import { clamp, up, baseState, bindKeys, updateLook, finishHandler } from '../../extreme/rideBase.js';

/* ------------------------------------------------------------------ */
/*  3) 星穹翼行：在浮岛之间三维飞行，双轴控制 + 冲刺穿环                  */
/* ------------------------------------------------------------------ */
export function createSkygliderRide(worldData) {
  const sim = EXTREME_WORLDS.skyglider();
  const keys = { left: false, right: false, up: false, down: false, boost: false };
  const k = bindKeys(keys);
  const look = { dx: 0, dy: 0 };
  const state = baseState({ crashT: 0 });
  let run = null, enterCb = null;
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const pTan = new THREE.Vector3();
  const pRight = new THREE.Vector3();

  function routePoint(s, x, y, out) {
    // 围绕王城与水晶树的三维环线：半径随 s 变化，经过浮岛之间
    const a = (s / sim.LENGTH) * Math.PI * 1.62 + 0.4;
    const rad = 15.5 + Math.sin(a * 1.7) * 3.2;
    const baseY = 20.5 + Math.sin(a * 2.1 + 0.8) * 5.2;
    out.set(Math.cos(a) * rad, baseY + y, Math.sin(a) * rad);
    // 横向：沿径向偏移
    out.x += Math.cos(a) * x;
    out.z += Math.sin(a) * x;
    return out;
  }

  function start(cb) {
    enterCb = cb; run = sim.createRun(); run.__reported = false;
    state.active = true; state.phase = 'entering'; state.entering = 1.0;
    state.yawLook = 0; state.pitchLook = 0; state.bank = 0; state.crashT = 0;
    k.clearKeys();
  }
  function stop() { state.active = false; state.phase = 'ready'; run = null; k.clearKeys(); }
  function retry() { if (!state.active) return; run = sim.createRun(); run.__reported = false; state.phase = 'entering'; state.entering = 0.7; state.crashT = 0; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) { state.phase = 'riding'; enterCb?.({ mode: 'skyglider', sim: run }); }
      return;
    }
    if (!run) return;
    const sx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const sy = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    const wantBoost = !!keys.boost;
    sim.step(run, dt, { steer: sx, lift: sy, boost: wantBoost });
    for (const e of run.events || []) {
      if (e.type === 'hit' || (e.type === 'finish' && !e.ok)) state.crashT = 1;
      if (e.type === 'ring') state.punch = 1;
    }
    state.punch = Math.max(0, (state.punch || 0) - dt * 3.4);
    state.crashT = Math.max(0, state.crashT - dt * 1.5);

    const before = routePoint(run.s, run.x * sim.LANE_X, run.y * sim.LANE_Y, new THREE.Vector3());
    const after = routePoint(run.s + 2, run.x * sim.LANE_X, run.y * sim.LANE_Y, new THREE.Vector3());
    pTan.copy(after).sub(before).normalize();
    pRight.crossVectors(pTan, up).normalize();
    camPos.copy(before).addScaledVector(pTan, 0.8);
    camera.position.copy(camPos);

    state.bank += (-sx * 0.42 - state.bank) * Math.min(1, dt * 5);
    updateLook(state, look, dt, 0.0022, 0.0020, 1.2);
    lookAt.copy(camPos).addScaledVector(pTan, 11);
    lookAt.y += state.pitchLook * 7 - sy * 1.2;
    lookAt.addScaledVector(pRight, Math.sin(state.yawLook) * 9);
    camera.up.copy(up);
    camera.lookAt(lookAt);
    camera.rotateZ(state.bank + Math.sin(t * 26) * 0.018 * state.crashT);

    const speedNorm = clamp((run.speed - 18) / 18, 0, 1);
    const targetFov = 68 + speedNorm * 16 + (run.boosting ? 7 : 0) + (state.punch || 0) * 3;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
    state.speedNorm = speedNorm;
  }

  return {
    state, keys, sim: () => run, start, stop, retry, addLook(dx, dy) { look.dx += dx; look.dy += dy; },
    setKey: k.setKey, clearKeys: k.clearKeys, update, world: sim, finishHandler,
    routePoint: (s, x, y) => routePoint(s, x, y, new THREE.Vector3()),
  };
}