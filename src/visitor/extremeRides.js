import * as THREE from 'three';
import { EXTREME_WORLDS } from '../rides/extremeSims.js';
import { islandHeightAt } from '../world/islands/fields.js';

/* ================================================================== */
/*  四套主题极限运动第一人称控制器（接口对齐 createSunChaseRide）          */
/*   start(cb) · stop() · update(dt,t,camera) · setKey(code,down) ·     */
/*   clearKeys() · addLook(dx,dy) · retry() · sim()                     */
/*  enterCb({ mode, sim }) 在进入过渡结束时通知 main 切换状态            */
/* ================================================================== */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const up = new THREE.Vector3(0, 1, 0);

function baseState(extra = {}) {
  return {
    active: false, phase: 'ready', entering: 0,
    yawLook: 0, pitchLook: 0, bank: 0, steerSmooth: 0, exc: 0,
    finishedShown: false, ...extra,
  };
}

function bindKeys(keys) {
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

function updateLook(state, look, dt, sx = 0.0024, sy = 0.0021, decay = 1.0) {
  state.yawLook += look.dx * sx;
  state.pitchLook = clamp(state.pitchLook - look.dy * sy, -0.8, 0.8);
  look.dx = 0; look.dy = 0;
  state.yawLook *= Math.exp(-dt * decay);
  state.pitchLook *= Math.exp(-dt * decay * 1.2);
}

function finishHandler(run, cb) {
  // 结算一次
  if (run.result && !run.__reported) {
    run.__reported = true;
    cb(run.result);
    return true;
  }
  return !!run.result;
}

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

/* ------------------------------------------------------------------ */
/*  海底隧道第一人称乘坐：穿过透明海底隧道，看两侧鱼群与珊瑚、远处海面     */
/* ------------------------------------------------------------------ */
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
