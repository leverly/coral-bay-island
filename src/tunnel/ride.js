import * as THREE from 'three';
import { up, baseState, updateLook } from '../extreme/rideBase.js';

/* ================================================================== */
/*  海底隧道第一人称乘坐：穿过透明海底隧道，看两侧鱼群与珊瑚、远处海面     */
/* ================================================================== */

export function createTunnelRide(curve) {
  const state = baseState({ progress: 0, duration: 2.6, from: null, to: null });
  let doneCb = null;
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const look = { dx: 0, dy: 0 };

  function start({ from, to, duration = 2.6, onEnter, onDone }) {
    state.active = true; state.phase = 'entering'; state.entering = 0.6;
    state.progress = 0; state.duration = duration; state.from = from; state.to = to;
    state.yawLook = 0; state.pitchLook = 0; state.bank = 0;
    look.dx = look.dy = 0;
    doneCb = onDone;
    onEnter?.();
  }
  function stop() { state.active = false; state.phase = 'ready'; doneCb = null; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) state.phase = 'riding';
    } else {
      state.progress = Math.min(1, state.progress + dt / state.duration);
    }
    // 拱形潜行轨迹（相机坐标系内做动画；实际场景在 tunnel 自己的 group）
    const k = state.progress;
    const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    // 直接沿玻璃管的中心样条前进，转弯时略微看向前方。
    curve.getPointAt(ease, camPos);
    curve.getTangentAt(Math.min(1, ease + 0.035), lookAt).add(camPos);
    camera.position.copy(camPos);
    camera.up.copy(up);
    camera.lookAt(lookAt);
    updateLook(state, look, dt, 0.0022, 0.0018, 1.2);
    camera.rotateY(-state.yawLook);
    camera.rotateX(state.pitchLook);
    const targetFov = 66 + Math.sin(ease * Math.PI) * 6;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    if (state.progress >= 1) {
      state.phase = 'done';
      state.active = false;
      const cb = doneCb; doneCb = null;
      cb?.();
    }
  }

  return {
    state, keys: {}, start, stop, update,
    addLook(dx, dy) { look.dx += dx; look.dy += dy; },
    setKey: () => false, clearKeys: () => {}, sim: () => null,
  };
}