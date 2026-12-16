import * as THREE from 'three';
import { TAU } from '../config.js';
import { heightAt } from '../world/terrain.js';
import { LAYOUT } from '../world/layout.js';
import { waveHeightAt } from '../races/jetSkiRace.js';
import { stepRun as stepSunRideSim } from '../rides/sunChaseSim.js';

/* ================================================================== */
/*  三套「第一人称乘坐」控制器：摩托艇 / 摩天轮 / 过山车                 */
/*  统一接口：start(enterCb) · update(dt, t, camera) · stop()           */
/*            addLook(dx,dy) · setKey(code,down) · clearKeys()          */
/*  enterCb({ mode }) 在登乘过渡结束时调用，通知 main 切换到该骑乘状态   */
/* ================================================================== */

const up = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------------ */
/*  1) 摩托艇：高速、急转、压浪、氮气加速、水花扑面                       */
/* ------------------------------------------------------------------ */
export function createJetSkiRide(race) {
  const BASE_U = 0.21;   // 巡航 ≈ 54 m/s（视觉换算 ~160 km/h 表速）
  const NITRO_U = 0.33;  // 氮气全开

  const state = {
    active: false,
    phase: 'ready', // ready | entering | riding
    entering: 0,
    u: 0.014,
    lane: 0,
    yawLook: 0,
    pitchLook: 0,
    speedU: 0,
    nitro: 1,
    nitroActive: false,
    bank: 0,
    steerSmooth: 0,
    timeRiding: 0,
    hitFlash: 0,
    lapsDone: 0,
    prevU: 0,
  };
  const keys = { left: false, right: false, up: false, down: false, nitro: false };
  let enterCb = null;

  const look = { dx: 0, dy: 0 };
  const pPos = new THREE.Vector3();
  const pTan = new THREE.Vector3();
  const pRight = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();

  function poseAt(u, lane, t, outPos, outTan, outRight) {
    u = ((u % 1) + 1) % 1;
    race.curve.getPointAt(u, outPos);
    race.curve.getTangentAt(u, outTan).normalize();
    outRight.crossVectors(outTan, up).normalize();
    outPos.addScaledVector(outRight, lane);
    return outPos;
  }

  function start(cb) {
    state.active = true;
    state.phase = 'entering';
    state.entering = 0.85;
    state.u = 0.012;
    state.lane = 0;
    state.yawLook = 0;
    state.pitchLook = 0;
    state.speedU = 0;
    state.nitro = 1;
    state.nitroActive = false;
    state.bank = 0;
    state.steerSmooth = 0;
    state.timeRiding = 0;
    state.hitFlash = 0;
    state.lapsDone = 0;
    state.prevU = state.u;
    enterCb = cb;
    clearKeys();
  }

  function stop() {
    state.active = false;
    state.phase = 'ready';
    state.speedU = 0;
    clearKeys();
  }

  function setKey(code, down) {
    const map = {
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
      KeyW: 'up', ArrowUp: 'up',
      KeyS: 'down', ArrowDown: 'down',
      ShiftLeft: 'nitro', ShiftRight: 'nitro',
    };
    const k = map[code];
    if (!k) return false;
    keys[k] = down;
    return true;
  }

  function clearKeys() {
    keys.left = keys.right = keys.up = keys.down = keys.nitro = false;
  }

  function addLook(dx, dy) {
    look.dx += dx;
    look.dy += dy;
  }

  function update(dt, t, camera) {
    if (!state.active) return;

    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        if (enterCb) enterCb({ mode: 'jetski' });
      }
      return;
    }

    state.timeRiding += dt;
    const steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    state.steerSmooth += (steer - state.steerSmooth) * Math.min(1, dt * 9);

    // 氮气
    const wantNitro = keys.nitro && state.nitro > 0.04;
    state.nitroActive = wantNitro;
    if (wantNitro) state.nitro = Math.max(0, state.nitro - dt * 0.36);
    else state.nitro = Math.min(1, state.nitro + dt * 0.14);

    // 速度
    const throttle = keys.up ? 1.24 : keys.down ? 0.62 : 1.0;
    const targetSpeed = BASE_U * throttle * (wantNitro ? 1.45 : 1);
    state.speedU += (targetSpeed - state.speedU) * Math.min(1, dt * (wantNitro ? 4.2 : 2.2));

    // 转向（高速下更敏捷），限制在浮标之间
    const laneRate = 5.2 + state.speedU * 5.0;
    state.lane = THREE.MathUtils.clamp(state.lane + steer * laneRate * dt, -2.15, 1.95);

    // 前进（跨过起点线即完成一圈）
    const prevU = state.u;
    state.u = (((state.u + state.speedU * dt) % 1) + 1) % 1;
    if (state.phase === 'riding' && state.u < prevU && prevU > 0.7 && state.u < 0.3) {
      state.lapsDone += 1;
    }

    // 鼠标环视（带自动回中）
    state.yawLook += look.dx * 0.0024;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0021, -0.75, 0.75);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 0.9);
    state.pitchLook *= Math.exp(-dt * 1.1);

    // 位置与姿态
    poseAt(state.u, state.lane, t, pPos, pTan, pRight);
    const wave = waveHeightAt(pPos.x, pPos.z, t);
    const speedNorm = Math.min(1.3, state.speedU / NITRO_U);
    const bob = wave + 1.46 + Math.sin(t * 3.4) * 0.035 * speedNorm;
    camPos.set(pPos.x, bob, pPos.z).addScaledVector(pTan, 0.16);

    state.bank += (-state.steerSmooth * 0.30 - state.bank) * Math.min(1, dt * 6);

    camera.position.copy(camPos);
    // 看向前方，加上转向侧倾与鼠标环视
    const yawTurn = -state.steerSmooth * 0.10;
    lookAt.copy(camPos).addScaledVector(pTan, 10);
    lookAt.y += state.pitchLook * 6 - 0.12;
    // 偏航 += 环视 + 转向
    const side = pRight.clone().multiplyScalar(Math.sin(state.yawLook + yawTurn) * 10);
    lookAt.add(side);
    camera.up.copy(up);
    camera.lookAt(lookAt);
    camera.rotateZ(state.bank + Math.sin(t * 1.7) * 0.02);

    // FOV：速度感（氮气更广）
    const fov = 68 + state.speedU * 58 + (state.nitroActive ? 10 : 0);
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  return { state, keys, start, stop, setKey, clearKeys, addLook, update };
}

/* ------------------------------------------------------------------ */
/*  2) 摩天轮：吊舱内缓慢旋转，越过最高点俯瞰全园与大海；可加速 & 环视     */
/* ------------------------------------------------------------------ */
export function createWheelRide(wheel) {
  const info = wheel.userData.info;
  const state = {
    active: false,
    phase: 'ready',
    entering: 0,
    cabinIndex: null,
    yawLook: 0,
    pitchLook: 0,
    boost: 1,
    ridesDone: 0,
    finished: false,
    progress: 0,
    angleSum: 0,
    lastAngle: 0,
    peakY: 0,
  };
  let enterCb = null;
  const look = { dx: 0, dy: 0 };

  function pickCabinIndex() {
    // 选一个此刻靠近登乘口（低处）的吊舱，便于"登舱"
    const cabins = info.cabins;
    const entry = info.entryAngle;
    let best = 0, bestScore = Infinity;
    for (let i = 0; i < cabins.length; i++) {
      const a = cabins[i].userData.angle;
      const d = Math.abs(Math.atan2(Math.sin(a - entry), Math.cos(a - entry)));
      // 轮盘当前转角也折算进去
      const worldA = a; // 角度已含轮盘初始相位
      if (d < bestScore) { bestScore = d; best = i; }
    }
    return best;
  }

  function start(cb) {
    state.active = true;
    state.phase = 'entering';
    state.entering = 0.9;
    state.yawLook = 0;
    state.pitchLook = 0;
    state.boost = 1;
    state.finished = false;
    state.progress = 0;
    state.angleSum = 0;
    state.peakY = 0;
    enterCb = cb;
  }

  function stop() {
    state.active = false;
    state.phase = 'ready';
    wheel.userData.setSpeedBoost?.(1);
    state.boost = 1;
    state.finished = false;
  }

  function addLook(dx, dy) {
    look.dx += dx;
    look.dy += dy;
  }

  const camPos = new THREE.Vector3();
  const camQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  const target = new THREE.Vector3();
  const radial = new THREE.Vector3();

  const hubPos = new THREE.Vector3();
  const outDir = new THREE.Vector3();

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        if (state.cabinIndex === null) state.cabinIndex = pickCabinIndex();
        if (enterCb) enterCb({ mode: 'wheel' });
      }
      return;
    }

    // 乘坐期间轮盘加速到 1.7×
    state.boost += (1.7 - state.boost) * Math.min(1, dt * 1.8);
    wheel.userData.setSpeedBoost?.(state.boost);

    // 进度：吊舱转过一整圈即完成
    const wheelAng = wheel.userData.getAngle();
    let dW = wheelAng - state.lastAngle;
    if (dW < 0) dW += Math.PI * 2;
    state.lastAngle = wheelAng;
    state.angleSum += dW;
    state.progress = Math.min(1, state.angleSum / TAU);
    state.finished = state.progress >= 1;

    if (state.cabinIndex === null) state.cabinIndex = pickCabinIndex();
    const cabin = info.cabins[state.cabinIndex];
    cabin.getWorldPosition(camPos);
    state.peakY = Math.max(state.peakY, camPos.y);
    // 轮毂世界坐标
    if (info.hubWorld) hubPos.copy(info.hubWorld); else hubPos.set(info.worldX + wheel.position.x, info.hubY + wheel.position.y, info.worldZ + wheel.position.z);
    // 相机：吊舱内视点（吊点下方 1.5m，略向舱外偏移）
    outDir.set(camPos.x - hubPos.x, 0, camPos.z - hubPos.z);
    if (outDir.lengthSq() < 1e-4) outDir.set(1, 0, 0);
    outDir.normalize();
    camPos.y -= 1.52;
    camPos.addScaledVector(outDir, 0.34); // 靠近舱壁看风景
    camera.position.copy(camPos);

    // 环视
    state.yawLook += look.dx * 0.0026;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0022, -0.95, 0.95);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 0.4);
    state.pitchLook *= Math.exp(-dt * 0.55);

    // 视线：以「舱外方向」为主（这样 A 字支架永远在身后），加一点切向与岛心，
    // 舱在靠海一侧时看大海与海岸线，转到靠岛一侧时看乐园全貌
    const islandDir = new THREE.Vector3(-camPos.x, 0, -camPos.z);
    if (islandDir.lengthSq() < 1e-4) islandDir.copy(outDir);
    islandDir.normalize();
    const tangent = new THREE.Vector3(-outDir.z, 0, outDir.x).multiplyScalar(Math.cos(t * 0.22) > 0 ? 1 : -1);
    const dir = outDir.clone().multiplyScalar(0.92).addScaledVector(islandDir, 0.12).addScaledVector(tangent, 0.26).normalize();
    let yaw = Math.atan2(dir.x, dir.z) + state.yawLook;
    let pitch = -0.16 + state.pitchLook + Math.sin(t * 0.8) * 0.012;
    target.set(
      camPos.x + Math.sin(yaw) * Math.cos(pitch) * 14,
      camPos.y + Math.sin(pitch) * 14,
      camPos.z + Math.cos(yaw) * Math.cos(pitch) * 14
    );
    camera.up.copy(up);
    camera.lookAt(target);
    camera.rotateZ(Math.sin(t * 1.5 + 0.4) * 0.025);

    // 升至最高点附近：轻微拉宽视野、视线偏向岛心落日
    const hubY = (info.hubWorld ? info.hubWorld.y : 0);
    const heightK = THREE.MathUtils.clamp((camPos.y - hubY) / Math.max(1, info.radius || 8), -1, 1);
    state.peakK = (state.peakK || 0) + (Math.max(0, heightK) - (state.peakK || 0)) * Math.min(1, dt * 2);
    const fov = 73 + state.peakK * 5;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  return { state, keys: {}, start, stop, setKey: () => false, clearKeys: () => {}, addLook, update };
}

/* ------------------------------------------------------------------ */
/*  3) 过山车：坐在车头，弯道压弯、俯冲失重、极速；鼠标可环顾            */
/* ------------------------------------------------------------------ */
export function createCoasterRide(coaster) {
  const meta = coaster.userData.meta;
  const DURATION = 24;
  const state = {
    active: false, phase: 'ready', entering: 0,
    trainIndex: 0, seatOffset: meta.offsets[0] + 0.25, // 车头（最前一节）座位，略靠前
    yawLook: 0, pitchLook: 0, speedKmh: 0, timeRiding: 0,
    finished: false, duration: DURATION, progress: 0, laps: 0, lastU: null, peakKmh: 0,
  };
  let enterCb = null;
  const look = { dx: 0, dy: 0 };

  function start(cb) {
    state.active = true;
    state.phase = 'entering';
    state.entering = 0.9;
    state.yawLook = 0; state.pitchLook = 0;
    state.timeRiding = 0; state.speedKmh = 0;
    state.finished = false; state.progress = 0; state.laps = 0; state.lastU = null; state.peakKmh = 0;
    // 选车头离站台最近的一列
    enterCb = cb;
  }

  function stop() {
    state.active = false;
    state.phase = 'ready';
    state.finished = false;
    meta.setThrill?.(0);
  }

  function addLook(dx, dy) {
    look.dx += dx; look.dy += dy;
  }

  const camPos = new THREE.Vector3();
  const camQuat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tan = new THREE.Vector3();
  const upV = new THREE.Vector3(0, 1, 0);

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        meta.setThrill?.(1);
        if (enterCb) enterCb({ mode: 'coaster' });
      }
      return;
    }

    state.timeRiding += dt;
    const train = meta.trains[state.trainIndex] || meta.trains[0];
    const u = (((train.u - state.seatOffset / meta.length) % 1) + 1) % 1;

    // 进度：过一整圈（或时长到达）即完成一轮
    if (state.lastU !== null && u < state.lastU - 0.5) state.laps += 1;
    state.lastU = u;
    state.progress = Math.min(1, Math.max(state.timeRiding / DURATION, state.laps));
    state.finished = state.progress >= 1;

    // 座位位姿：轨道点 + 上方向偏移 1.46
    meta.getSeatPose(u, camPos, camQuat);
    camera.position.copy(camPos);
    camera.quaternion.copy(camQuat);

    // 环视（附加到座位朝向之上）
    state.yawLook += look.dx * 0.0026;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0022, -0.85, 0.85);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 0.8);
    state.pitchLook *= Math.exp(-dt * 1.0);

    euler.set(state.pitchLook - 0.10, state.yawLook, 0, 'YXZ');
    camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));

    // 失重检测：轨道高度变化率 → 俯冲瞬间轻微抬视线+相机上浮，爬升时下压
    const curY = camPos.y;
    if (state.prevY === undefined) state.prevY = curY;
    const vy = (curY - state.prevY) / Math.max(dt, 1e-3);
    state.prevY = curY;
    state.airtime = (state.airtime || 0) + ((THREE.MathUtils.clamp(-vy / 12, -1, 1)) - (state.airtime || 0)) * Math.min(1, dt * 6);
    camera.position.y += state.airtime * 0.24;
    camera.rotateX(state.airtime * 0.018);

    // 失重/极速颤抖（贴地视角）
    const mult = train.speedMult || 1;
    const shake = Math.min(1.3, mult * 0.75 + Math.abs(state.airtime) * 0.25);
    camera.rotateZ(Math.sin(t * 8.3) * 0.007 * shake);
    camera.rotateX(Math.sin(t * 11.7) * 0.005 * shake);
    // 过弯侧倾（用轨道切线变化近似）
    if (state.prevTan) {
      const dot = THREE.MathUtils.clamp(state.prevTan.dot(tan.set(0, 0, 0)), -1, 1);
      void dot;
    }

    // 轨道切线变化 → 弯道侧倾（沿曲率方向压弯）
    {
      const tanN = meta.curve.getTangentAt(u);
      if (!state.prevTan) state.prevTan = tanN.clone();
      const cross = state.prevTan.x * tanN.z - state.prevTan.z * tanN.x;
      state.bank = (state.bank || 0) + ((THREE.MathUtils.clamp(-cross * 9, -0.22, 0.22)) - (state.bank || 0)) * Math.min(1, dt * 5);
      state.prevTan.copy(tanN);
      camera.rotateZ(state.bank);
    }

    // 表速（1.6× 换算，给足速度感）
    const ms = (train.speedMult || 1) * meta.speedU * meta.length * 1.55;
    state.speedKmh = ms * 3.6 * 1.55;
    state.peakKmh = Math.max(state.peakKmh, state.speedKmh);
    // FOV：俯冲时拉满
    const fov = 72 + Math.min(26, mult * 13);
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  return { state, keys: {}, start, stop, setKey: () => false, clearKeys: () => {}, addLook, update };
}

/* ================================================================== */
/*  逐晖航线：撞礁/擦身/穿环 3D 粒子（对象池，跟随相机位置）                */
/* ================================================================== */
export function createSunwakeFx(scene) {
  const group = new THREE.Group();
  group.name = 'sunwakeFx';
  scene.add(group);

  const POOL = 96;
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#ff8a5c', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.InstancedMesh(geo, mat, POOL);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  group.add(mesh);
  const parts = Array.from({ length: POOL }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2, kind: 0 }));
  let cursor = 0;
  const dummy = new THREE.Object3D();
  const colors = [new THREE.Color('#ff8a5c'), new THREE.Color('#ffd166'), new THREE.Color('#7ff6ff'), new THREE.Color('#ffffff')];

  function emit(x, y, z, count, speed, kind = 0) {
    for (let k = 0; k < count; k++) {
      const p = parts[cursor];
      cursor = (cursor + 1) % POOL;
      p.life = 1;
      p.x = x; p.y = y; p.z = z;
      const a = Math.random() * Math.PI * 2;
      const el = Math.random() * Math.PI * 0.5;
      const v = speed * (0.45 + Math.random() * 0.85);
      p.vx = Math.cos(a) * Math.cos(el) * v;
      p.vy = Math.sin(el) * v + 1.2;
      p.vz = Math.sin(a) * Math.cos(el) * v;
      p.size = (kind === 2 ? 0.10 : 0.16) * (0.6 + Math.random() * 0.9);
      p.kind = kind;
    }
  }

  function update(dt, cam) {
    if (!group.visible) return;
    for (let i = 0; i < POOL; i++) {
      const p = parts[i];
      if (p.life > 0) {
        p.life -= dt * (p.kind === 2 ? 2.6 : 1.8);
        p.vy -= 7.5 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      const sc = Math.max(0, p.life) * p.size;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(i * 0.7, i * 1.3, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const c = colors[p.kind % colors.length];
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  return {
    group, emit, update,
    setVisible(v) { group.visible = !!v; },
    clear() { for (const p of parts) p.life = 0; },
  };
}

/* ================================================================== */
/*  游客第一人称的粒子效果（摩托艇极速水花 / 速度线）                       */
/* ================================================================== */

export function createSpeedFx(scene) {
  const group = new THREE.Group();
  group.name = 'speedFx';

  // 水花粒子（白色泡沫球，玩家艇周围爆开）
  const SPRAY_COUNT = 90;
  const sprayIM = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }),
    SPRAY_COUNT
  );
  sprayIM.frustumCulled = false;
  sprayIM.renderOrder = 6;
  group.add(sprayIM);
  const spray = Array.from({ length: SPRAY_COUNT }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.2 }));
  let cursor = 0;

  // 速度线：从屏幕两侧掠过的白色细条（贴在相机前方）
  const LINE_COUNT = 26;
  const lineGeo = new THREE.BufferGeometry();
  const linePos = new Float32Array(LINE_COUNT * 2 * 3);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.frustumCulled = false;
  lines.renderOrder = 8;
  group.add(lines);
  const lineSeeds = Array.from({ length: LINE_COUNT }, (_, i) => ({
    a: (i / LINE_COUNT) * Math.PI * 2,
    r: 0.6 + (i % 5) * 0.18,
    z: (i * 0.37) % 1,
  }));

  // 本帧数据由 main 传入
  let intensity = 0; // 0..1
  let nitro = 0;

  const camera = new THREE.PerspectiveCamera();

  function setState(speedNorm, nitroOn) {
    intensity = Math.min(1, Math.max(0, speedNorm));
    nitro = nitroOn ? 1 : 0;
  }

  function emitSpray(pos, right, forward, amount) {
    for (let k = 0; k < amount; k++) {
      const s = spray[cursor];
      cursor = (cursor + 1) % SPRAY_COUNT;
      s.life = 1;
      s.x = pos.x + (Math.random() - 0.5) * 1.6 * right + (Math.random() - 0.5) * 0.5 * forward;
      s.y = 0.2 + Math.random() * 0.4;
      s.z = pos.z + (Math.random() - 0.5) * 1.6 * right.z + (Math.random() - 0.5) * 0.5 * forward.z;
      s.vx = right.x * (Math.random() - 0.5) * 6 + forward.x * (Math.random() - 0.2) * 3;
      s.vz = right.z * (Math.random() - 0.5) * 6 + forward.z * (Math.random() - 0.2) * 3;
      s.vy = 2 + Math.random() * 3.5;
      s.size = 0.5 + Math.random() * 1.1;
    }
  }

  const dummy = new THREE.Object3D();

  function update(dt, t, cam, active) {
    if (!active) {
      sprayIM.visible = false;
      lines.visible = false;
      return;
    }
    sprayIM.visible = true;
    lines.visible = intensity > 0.5 || nitro > 0.01;

    // 粒子
    for (let k = 0; k < SPRAY_COUNT; k++) {
      const s = spray[k];
      if (s.life > 0) {
        s.life -= dt * 1.6;
        s.vy -= 9 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      const sc = Math.max(0, s.life) * s.size;
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(k, k * 2, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      sprayIM.setMatrixAt(k, dummy.matrix);
    }
    sprayIM.instanceMatrix.needsUpdate = true;

    // 速度线：在相机前方空间内把短线沿 z 拉长，绕相机轴旋绕
    if (lines.visible) {
      const rad = cam.fov * Math.PI / 180;
      const base = 1.6;
      for (let i = 0; i < LINE_COUNT; i++) {
        const sd = lineSeeds[i];
        // 越高速越快，环流
        const zz = base + ((sd.z + t * (2.5 + intensity * 3.5)) % 1) * 9;
        const ang = sd.a + Math.sin(t * 0.7 + i) * 0.2;
        const rx = Math.cos(ang) * sd.r * (1 + zz * 0.5);
        const ry = Math.sin(ang) * sd.r * (1 + zz * 0.5);
        const p = new THREE.Vector3(rx, ry, -zz);
        p.applyQuaternion(cam.quaternion).add(cam.position);
        const len = (0.4 + intensity * 1.3) * (1 + nitro);
        const q = new THREE.Vector3(rx * 1.02, ry * 1.02, -zz - len);
        q.applyQuaternion(cam.quaternion).add(cam.position);
        linePos[i * 6] = p.x; linePos[i * 6 + 1] = p.y; linePos[i * 6 + 2] = p.z;
        linePos[i * 6 + 3] = q.x; linePos[i * 6 + 4] = q.y; linePos[i * 6 + 5] = q.z;
      }
      lineGeo.attributes.position.needsUpdate = true;
      lineMat.opacity = 0.16 + 0.26 * intensity + nitro * 0.25;
      lineMat.color.set(nitro > 0.5 ? '#fff3b0' : '#ffffff');
    }
  }

  return { group, setState, emitSpray, update };
}

/* ------------------------------------------------------------------ */
/*  4) 旋转木马第一人称：骑上木马随转盘旋转，上下起伏，可加速与环视       */
/* ------------------------------------------------------------------ */
export function createCarouselRide(carousel) {
  const info = carousel.userData.carousel;
  const DURATION = 16; // 骑一圈完整的木马：约 16 秒
  const state = {
    active: false, phase: 'ready', entering: 0,
    yawLook: 0, pitchLook: 0, boost: 1, timeRiding: 0,
    horseIndex: 2, finished: false, duration: DURATION, progress: 0, lapAngle: 0, lastAngle: 0,
  };
  let enterCb = null;
  const look = { dx: 0, dy: 0 };
  const camPos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();

  function start(cb) {
    state.active = true; state.phase = 'entering'; state.entering = 0.9;
    state.yawLook = 0; state.pitchLook = 0; state.boost = 1; state.timeRiding = 0;
    state.finished = false; state.progress = 0; state.lapAngle = 0; state.lastAngle = info.getAngle();
    state.horseIndex = 2;
    enterCb = cb;
  }
  function stop() {
    state.active = false; state.phase = 'ready';
    carousel.userData.setSpeedBoost?.(1);
    state.boost = 1;
    state.finished = false;
  }
  function addLook(dx, dy) { look.dx += dx; look.dy += dy; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        if (enterCb) enterCb({ mode: 'carousel' });
      }
      return;
    }
    state.timeRiding += dt;
    // 乘坐期间转速提升到 1.75×
    state.boost += (1.75 - state.boost) * Math.min(1, dt * 1.6);
    carousel.userData.setSpeedBoost?.(state.boost);

    const ang = info.getAngle();
    // 进度：转满约 1.5 圈（或时长到达）即完成一轮
    let dAng = ang - state.lastAngle;
    if (dAng < 0) dAng += Math.PI * 2;
    state.lastAngle = ang;
    state.lapAngle += dAng;
    state.progress = Math.min(1, Math.max(state.timeRiding / DURATION, state.lapAngle / (Math.PI * 2.6)));
    state.finished = state.progress >= 1;
    const H = info.horses.length;
    const h = info.horses[state.horseIndex % H];
    const radius = info.R * 0.68;
    const a = h.a + ang;
    // 与 carousel 里的木马动画一致：上下起伏
    const bobY = Math.sin(t * 3.0 * state.boost + h.phase) * 0.2;
    const px = info.center.x + Math.cos(a) * radius;
    const pz = info.center.z + Math.sin(a) * radius;
    const py = info.center.y + 0.52 + 1.18 + bobY + 0.82; // 骑手头部在木马鞍上方的视点

    // 切线方向（逆时针旋转的朝向）：d/dθ (cosθ, sinθ) = (-sinθ, cosθ)
    fwd.set(-Math.sin(a), 0, Math.cos(a));
    right.set(fwd.z, 0, -fwd.x);

    state.yawLook += look.dx * 0.0026;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0022, -0.85, 0.85);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 0.5);
    state.pitchLook *= Math.exp(-dt * 0.7);

    camPos.set(px, py, pz);
    const yaw = state.yawLook;
    target.copy(camPos)
      .addScaledVector(fwd, Math.cos(yaw) * 10)
      .addScaledVector(right, Math.sin(yaw) * 10);
    target.y += state.pitchLook * 7 - 0.8;
    camera.position.copy(camPos);
    camera.up.copy(up);
    camera.lookAt(target);
    // 木马起伏
    camera.rotateZ(Math.sin(t * 3.0 * state.boost + h.phase) * 0.045);

    const fov = 68;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }

  return { state, keys: {}, start, stop, setKey: () => false, clearKeys: () => {}, addLook, update };
}

/* ------------------------------------------------------------------ */
/*  5) 大摆锤第一人称：坐在环形座舱里，随摆臂冲向 60° 高空              */
/* ------------------------------------------------------------------ */
export function createPendulumRide(pendulum) {
  const info = pendulum.userData.pendulum;
  const DURATION = 18;
  const state = { active: false, phase: 'ready', entering: 0, yawLook: 0, pitchLook: 0, timeRiding: 0, theta: 0, excite: 0, finished: false, duration: DURATION, progress: 0, peakDeg: 0 };
  let enterCb = null;
  const look = { dx: 0, dy: 0 };
  const camPos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const localFwd = new THREE.Vector3(1, 0, 0);
  const seatLocal = new THREE.Vector3(0, 0.42, 0);

  function start(cb) {
    state.active = true; state.phase = 'entering'; state.entering = 0.9;
    state.yawLook = 0; state.pitchLook = 0; state.timeRiding = 0;
    state.finished = false; state.progress = 0; state.peakDeg = 0;
    enterCb = cb;
  }
  function stop() {
    state.active = false; state.phase = 'ready';
    state.finished = false;
  }
  function addLook(dx, dy) { look.dx += dx; look.dy += dy; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        if (enterCb) enterCb({ mode: 'pendulum' });
      }
      return;
    }
    state.timeRiding += dt;
    state.progress = Math.min(1, state.timeRiding / DURATION);
    state.peakDeg = Math.max(state.peakDeg, Math.abs(info.getTheta()) * 180 / Math.PI);
    state.finished = state.progress >= 1;
    // 相机跟着座舱的真实世界位姿（座舱位于吊点下方；local +x 是乘坐时的"前方"）
    // 视点前移到座舱外沿，避开中心鼓与乘客，看到的是开阔的乐园与天空
    info.cabin.getWorldQuaternion(q);
    camPos.set(0.95, 0.26, 0.18).applyQuaternion(q).add(info.cabin.getWorldPosition(new THREE.Vector3()));
    fwd.copy(localFwd).applyQuaternion(q); fwd.y *= 0.18; fwd.normalize(); // 摆动时略微仰视，但保持地平线稳定
    right.crossVectors(fwd, worldUp).normalize();

    // 摆动幅度 → 刺激度
    const th = info.getTheta();
    const swingSpeed = Math.abs(th - (state.prevTheta ?? th)) / Math.max(dt, 1e-3);
    state.prevTheta = th;
    state.excite += (Math.min(1, swingSpeed * 0.55) - state.excite) * Math.min(1, dt * 5);

    state.yawLook += look.dx * 0.0026;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0022, -0.9, 0.9);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 0.55);
    state.pitchLook *= Math.exp(-dt * 0.8);

    const yaw = state.yawLook;
    target.copy(camPos)
      .addScaledVector(fwd, Math.cos(yaw) * 10)
      .addScaledVector(right, Math.sin(yaw) * 10);
    target.y += state.pitchLook * 7;
    camera.position.copy(camPos);
    camera.up.copy(worldUp);
    camera.lookAt(target);
    // 摆到高处时身体后仰的感觉（只倾斜一点点，避免看着晕）
    camera.rotateZ(-th * 0.12 + Math.sin(t * 17) * 0.004 * state.excite);

    const fov = 68 + state.excite * 18;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  return { state, keys: {}, start, stop, setKey: () => false, clearKeys: () => {}, addLook, update };
}

/* ------------------------------------------------------------------ */
/*  6) 海盗船第一人称：坐在甲板船舷边，船头随摇臂上下翻飞               */
/* ------------------------------------------------------------------ */
export function createShipRide(ship) {
  const info = ship.userData.ship;
  const DURATION = 18;
  const state = { active: false, phase: 'ready', entering: 0, yawLook: 0, pitchLook: 0, timeRiding: 0, excite: 0, finished: false, duration: DURATION, progress: 0, peakDeg: 0 };
  let enterCb = null;
  const look = { dx: 0, dy: 0 };
  const camPos = new THREE.Vector3();
  const target = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const seatLocal = new THREE.Vector3(1.75, 1.38, -0.42); // 甲板前部座位视点（在主桅之前，船头方向 +x，靠左舷 -z）
  const localFwd = new THREE.Vector3(1, 0, 0);

  function start(cb) {
    state.active = true; state.phase = 'entering'; state.entering = 0.9;
    state.yawLook = 0; state.pitchLook = 0; state.timeRiding = 0;
    state.finished = false; state.progress = 0; state.peakDeg = 0;
    enterCb = cb;
  }
  function stop() {
    state.active = false; state.phase = 'ready';
    state.finished = false;
  }
  function addLook(dx, dy) { look.dx += dx; look.dy += dy; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        if (enterCb) enterCb({ mode: 'ship' });
      }
      return;
    }
    state.timeRiding += dt;
    state.progress = Math.min(1, state.timeRiding / DURATION);
    state.peakDeg = Math.max(state.peakDeg, Math.abs(info.getTheta()) * 180 / Math.PI);
    state.finished = state.progress >= 1;
    // 座位世界坐标（ship 局部 → 世界）
    info.ship.updateWorldMatrix(true, false);
    camPos.copy(seatLocal).applyMatrix4(info.ship.matrixWorld);
    info.ship.getWorldQuaternion(q);
    fwd.copy(localFwd).applyQuaternion(q); fwd.y *= 0.2; fwd.normalize(); // 压低俯仰，保持视野较平
    right.crossVectors(fwd, worldUp).normalize();

    const th = info.getTheta();
    const swingSpeed = Math.abs(th - (state.prevTheta ?? th)) / Math.max(dt, 1e-3);
    state.prevTheta = th;
    state.excite += (Math.min(1, swingSpeed * 0.6) - state.excite) * Math.min(1, dt * 5);

    state.yawLook += look.dx * 0.0026;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0022, -0.9, 0.9);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 0.55);
    state.pitchLook *= Math.exp(-dt * 0.8);

    const yaw = state.yawLook;
    target.copy(camPos)
      .addScaledVector(fwd, Math.cos(yaw) * 10)
      .addScaledVector(right, Math.sin(yaw) * 10);
    target.y += state.pitchLook * 7;
    camera.position.copy(camPos);
    camera.up.copy(worldUp);
    camera.lookAt(target);
    camera.rotateZ(-th * 0.10 + Math.sin(t * 16) * 0.004 * state.excite);

    const fov = 68 + state.excite * 16;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }

  return { state, keys: {}, start, stop, setKey: () => false, clearKeys: () => {}, addLook, update };
}

/* ================================================================== */
/*  7) 逐晖航线：第一人称低空飞行（贴海穿环、冲刺、翻滚）                  */
/*  接口对齐其他骑乘：start(cb) / stop() / update(dt,t,camera) / addLook  */
/*  setKey(code,down) 处理左右转向与冲刺；状态机在 sunChaseSim.js          */
/* ================================================================== */
export function createSunChaseRide(course) {
  const look = { dx: 0, dy: 0 };
  const state = {
    active: false,
    phase: 'ready', // ready | entering | riding
    entering: 0,
    yawLook: 0,
    pitchLook: 0,
    bank: 0,
    steerSmooth: 0,
    kmh: 0,
    boosting: false,
    rollAnim: 0,
    crashT: 0,
  };
  const keys = { left: false, right: false, boost: false };
  let enterCb = null;
  let sim = null; // sunChaseSim state

  const camPos = new THREE.Vector3();
  const pPos = new THREE.Vector3();
  const pTan = new THREE.Vector3();
  const pRight = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const rollQ = new THREE.Quaternion();

  function start(cb) {
    enterCb = cb;
    state.active = true;
    state.phase = 'entering';
    state.entering = 1.0;
    state.yawLook = 0;
    state.pitchLook = 0;
    state.bank = 0;
    state.steerSmooth = 0;
    state.kmh = 0;
    state.boosting = false;
    state.rollAnim = 0;
    state.crashT = 0;
    state.boostOverride = false;
    keys.left = keys.right = keys.boost = false;
    sim = course.beginRun();
  }

  function stop() {
    state.active = false;
    state.phase = 'ready';
    state.boostOverride = false;
    keys.left = keys.right = keys.boost = false;
    sim = null;
    course.endRun();
  }

  function setKey(code, down) {
    const map = {
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
      Space: 'boost', KeyW: 'boost', ArrowUp: 'boost',
      ShiftLeft: 'boost', ShiftRight: 'boost',
    };
    const k = map[code];
    if (!k) return false;
    keys[k] = down;
    return true;
  }

  function clearKeys() { keys.left = keys.right = keys.boost = false; }

  function retry() {
    if (!state.active) return;
    course.endRun();
    sim = course.beginRun();
    state.rollAnim = 0;
    state.crashT = 0;
    state.bank = 0;
    state.steerSmooth = 0;
    state.boostOverride = false;
    keys.left = keys.right = keys.boost = false;
  }

  function addLook(dx, dy) { look.dx += dx; look.dy += dy; }

  function update(dt, t, camera) {
    if (!state.active) return;
    if (state.phase === 'entering') {
      state.entering -= dt;
      if (state.entering <= 0) {
        state.phase = 'riding';
        if (enterCb) enterCb({ mode: 'sunwake', sim });
      }
      return;
    }
    if (!sim) return;

    // ---- 输入（键盘；触屏/鼠标按住左键冲刺由 main 通过 setKey 或 boostOverride 传入）----
    const steerIn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const wantBoost = keys.boost || !!state.boostOverride;
    stepSunRideSim(sim, dt, { steer: steerIn, boost: wantBoost });
    const ev = sim.events || [];

    // 反应到骑乘表现
    for (const e of ev) {
      if (e.type === 'hit' || e.type === 'crash') state.crashT = 1;
      if (e.type === 'core') state.rollAnim = 1;
      if (e.type === 'smash') state.smashKick = 1;
      if (e.type === 'graze') state.grazeKick = 1;
    }
    state.smashKick = Math.max(0, (state.smashKick || 0) - dt * 4.5);
    state.grazeKick = Math.max(0, (state.grazeKick || 0) - dt * 5.5);
    state.crashT = Math.max(0, state.crashT - dt * 1.6);
    state.rollAnim = Math.max(0, state.rollAnim - dt * 1.1);
    state.boosting = !!sim.boosting;

    // ---- 位置与姿态 ----
    course.poseAt(sim.dist, sim.lane, pPos, pTan, pRight);
    // 贴海微浮动 + 转弯压坡
    const waveBob = Math.sin(t * 1.9 + sim.dist * 0.12) * 0.06;
    camPos.copy(pPos).addScaledVector(pRight, 0);
    camPos.y = pPos.y + 1.15 + waveBob;
    camPos.addScaledVector(pTan, 0.25);

    // 压弯
    const steerNorm = THREE.MathUtils.clamp(sim.steer / 6.4, -1, 1);
    state.steerSmooth += (steerNorm - state.steerSmooth) * Math.min(1, dt * 8);
    state.bank += (-state.steerSmooth * 0.42 - state.bank) * Math.min(1, dt * 6);

    // 环视
    state.yawLook += look.dx * 0.0024;
    state.pitchLook = THREE.MathUtils.clamp(state.pitchLook - look.dy * 0.0021, -0.7, 0.7);
    look.dx = 0; look.dy = 0;
    state.yawLook *= Math.exp(-dt * 1.0);
    state.pitchLook *= Math.exp(-dt * 1.2);

    camera.position.copy(camPos);
    lookAt.copy(camPos).addScaledVector(pTan, 12);
    lookAt.y += state.pitchLook * 8 - 0.15;
    lookAt.addScaledVector(pRight, Math.sin(state.yawLook) * 12);
    camera.up.copy(worldUp);
    camera.lookAt(lookAt);

    // 滚转：压弯 + 撞礁抖动 + 金环翻滚 + 自然浮动
    let roll = state.bank * 0.9 + Math.sin(t * 1.6) * 0.018;
    if (state.rollAnim > 0) {
      const k = 1 - state.rollAnim;
      roll += Math.sin(k * Math.PI * 2) * Math.PI * 2 * Math.min(1, state.rollAnim * 2.2);
    }
    roll += Math.sin(t * 33) * 0.02 * state.crashT;
    camera.rotateZ(roll);
    camera.rotateX(Math.sin(t * 27) * 0.006 * state.crashT);

    // FOV：速度 + 冲刺 + 撞礁瞬间的镜头冲拳
    const speedNorm = THREE.MathUtils.clamp((sim.speed - 24) / 22, 0, 1);
    const kick = (state.smashKick || 0) * 7 + (state.grazeKick || 0) * 2.5;
    const targetFov = 68 + speedNorm * 16 + (sim.boosting ? 6 : 0) - kick * 0.6;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
    state.kmh = Math.round(sim.speed * 3.6 * 1.9); // 街机表速放大
  }

  return {
    state, keys, sim: () => sim,
    start, stop, setKey, clearKeys, addLook, update, retry,
    setBoostOverride(v) { state.boostOverride = v; },
  };
}
