import * as THREE from 'three';
import { clamp, up, baseState, updateLook } from '../extreme/rideBase.js';

/* ================================================================== */
/*  海底隧道第一人称乘坐：穿过透明海底隧道，看两侧鱼群与珊瑚、远处海面     */
/* ================================================================== */

export function createTunnelRide() {
  const state = baseState({ progress: 0, duration: 2.6, from: null, to: null });
  let enterCb = null, doneCb = null;
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const look = { dx: 0, dy: 0 };
  let keysActive = false;

  function start({ from, to, duration = 2.6, onEnter, onDone }) {
    state.active = true; state.phase = 'entering'; state.entering = 0.6;
    state.progress = 0; state.duration = duration; state.from = from; state.to = to;
    state.yawLook = 0; state.pitchLook = 0; state.bank = 0;
    enterCb = onEnter || null; doneCb = onDone || null;
  }
  function stop() { state.active = false; state.phase = 'ready'; doneCb = null; enterCb = null; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) { state.phase = 'riding'; enterCb?.(); }
      return;
    }
    state.progress = Math.min(1, state.progress + dt / state.duration);
    // 拱形潜行轨迹（相机坐标系内做动画；实际场景在 tunnel 自己的 group）
    const k = state.progress;
    const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const depth = Math.sin(ease * Math.PI) * 22;
    camPos.set(0, 3.2 - depth, 26 - ease * 52);
    // 轻微俯仰随下潜/上浮
    const pitch = Math.cos(ease * Math.PI) * 0.22;
    camera.position.copy(camPos);
    lookAt.set(0, 3.0 - depth + Math.sin(ease * Math.PI) * 0.5, -40);
    camera.up.copy(up);
    camera.lookAt(lookAt);
    camera.rotateX(pitch * 0.35);
    updateLook(state, look, dt, 0.0022, 0.0018, 1.2);
    camera.rotateY(state.yawLook);
    const targetFov = 66 + Math.sin(ease * Math.PI) * 6;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    if (state.progress >= 1) {
      state.phase = 'done';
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