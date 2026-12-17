/* ================================================================== */
/*  主题极限运动第一人称控制器公共工具（状态/按键/视角/结算回调）         */
/*  - 各岛的 sport.js 通过 createExtremeRideBase() 复用按键和视角处理      */
/* ================================================================== */

import * as THREE from 'three';
import { toWorld } from '../shared/world/origins.js';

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

// pose 只写岛内的眼点和目标点；相机、朝向和过渡统一在世界空间处理。
export function createExtremeRideBase(island, world, initial, pose, { resetScene, steerSign = 1 } = {}) {
  const keys = {};
  const { setKey, clearKeys } = bindKeys(keys);
  const state = baseState(initial);
  const look = { dx: 0, dy: 0 };
  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  let run = null, onEnter = null, equipment = null;
  clearKeys();

  function reset(duration) {
    clearKeys();
    look.dx = look.dy = 0;
    Object.assign(state, baseState(initial), {
      active: true, phase: 'entering', entering: duration, punch: 0, speedNorm: 0,
    });
    run = world.createRun();
    resetScene?.();
  }
  function start(cb) { onEnter = cb; reset(1); }
  function retry() { if (state.active) reset(0.7); }
  function stop() {
    state.active = false; state.phase = 'ready';
    run = null; onEnter = null;
    if (equipment) equipment.rig.visible = false;
    clearKeys();
    resetScene?.();
  }
  function update(dt, t, camera) {
    if (!run) return;
    const entering = state.phase === 'entering';
    const steer = Number(keys.right) - Number(keys.left);
    const lift = Number(keys.up) - Number(keys.down);
    run.events.length = 0;
    if (entering) {
      state.entering = Math.max(0, state.entering - dt);
      if (state.entering <= 1e-9) {
        state.phase = 'riding';
        onEnter?.({ mode: world.key, sim: run });
      }
    } else if (!run.result) {
      const events = world.step(run, dt, {
        steer: steer * steerSign, lift, brake: Number(keys.down), boost: keys.boost,
        throttle: keys.up || keys.boost || !keys.down ? 1 : 0,
      });
      // 普通帧 step 返回并清空事件；结算帧返回结果，事件仍留在 run 中。
      if (Array.isArray(events)) run.events = events;
    }
    if (!run) return;
    state.punch = Math.max(0, state.punch - dt * 3.2);
    for (const e of run.events) {
      if (e.type === 'ring' || e.type === 'checkpoint' || e.type === 'pad') state.punch = 1;
    }
    const fov = pose(run, state, eye, target, entering ? 0 : dt, t, entering ? 0 : steer, entering ? 0 : lift);
    toWorld(island, eye.x, eye.y, eye.z, camera.position);
    toWorld(island, target.x, target.y, target.z, target);
    camera.up.copy(up);
    camera.lookAt(target);
    if (equipment) {
      const { rig, move } = equipment;
      rig.visible = true;
      rig.position.copy(camera.position);
      rig.quaternion.copy(camera.quaternion);
      rig.rotateZ(state.bank);
      move(run, state, keys);
    }
    updateLook(state, look, dt, 0.0022, 0.002, 1.2);
    camera.rotateY(-clamp(state.yawLook, -0.75, 0.75));
    camera.rotateX(state.pitchLook * 0.6);
    camera.rotateZ(state.bank);
    camera.fov += (fov + state.punch * 3 - camera.fov) * (entering ? 1 : 1 - Math.exp(-dt * 5));
    camera.updateProjectionMatrix();
  }
  return {
    state, keys, sim: () => run, start, stop, retry, setKey, clearKeys, update, world, finishHandler,
    attachEquipment(gear) { equipment = gear; },
    addLook(dx, dy) { look.dx += dx; look.dy += dy; },
  };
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
