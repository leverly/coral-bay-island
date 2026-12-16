/* ================================================================== */
/*  主题极限运动第一人称控制器公共工具（状态/按键/视角/结算回调）         */
/*  - 各岛的 sport.js 通过 createExtremeRideBase() 复用按键和视角处理      */
/* ================================================================== */

import * as THREE from 'three';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const up = new THREE.Vector3(0, 1, 0);

export function baseState(extra = {}) {
  return {
    active: false, phase: 'ready', entering: 0,
    yawLook: 0, pitchLook: 0, bank: 0, steerSmooth: 0, exc: 0,
    finishedShown: false, ...extra,
  };
}

export function bindKeys(keys) {
  const actions = {
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    ShiftLeft: 'boost', ShiftRight: 'boost', Space: 'boost',
    KeyR: null,
  };
  function setKey(code, down) {
    const k = actions[code];
    if (!k) return false;
    keys[k] = down;
    return true;
  }
  function clearKeys() { keys.left = keys.right = keys.up = keys.down = keys.boost = false; }
  return { setKey, clearKeys };
}

export function updateLook(state, look, dt, sx = 0.0024, sy = 0.0021, decay = 1.0) {
  state.yawLook += look.dx * sx;
  state.pitchLook = clamp(state.pitchLook - look.dy * sy, -0.8, 0.8);
  look.dx = 0; look.dy = 0;
  state.yawLook *= Math.exp(-dt * decay);
  state.pitchLook *= Math.exp(-dt * decay * 1.2);
}

export function finishHandler(run, cb) {
  // 结算一次
  if (run.result && !run.__reported) {
    run.__reported = true;
    cb(run.result);
    return true;
  }
  return !!run.result;
}
