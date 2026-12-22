import * as THREE from 'three';
import { TAU } from '../../../config.js';
import { RACE, waveHeightAt } from '../races/jetSkiRace.js';

const { clamp, damp, euclideanModulo } = THREE.MathUtils;

// 登乘动画由主循环混合。每帧都采样机械座位，只有坐稳后才累计行程、响应油门。
function createRide(mode, defaults, { start, stop, advance, sample }) {
  const initial = { active: false, phase: 'ready', entering: 0, timeRiding: 0,
    yawLook: 0, pitchLook: 0, lookIdle: 0, progress: 0, finished: false, ...defaults };
  const state = { ...initial };
  let enterCb;
  return {
    state, keys: {}, setKey: () => false, clearKeys: () => {},
    start(cb) {
      Object.assign(state, initial, { active: true, phase: 'entering', entering: 0.85 });
      enterCb = cb;
      start?.(state);
    },
    stop() {
      if (!state.active) return;
      stop?.(state);
      state.active = false;
      state.phase = 'ready';
      state.finished = false;
      enterCb = null;
    },
    addLook(dx, dy) {
      if (!state.active) return;
      state.yawLook = euclideanModulo(state.yawLook - dx * 0.0026 + Math.PI, TAU) - Math.PI;
      state.pitchLook = clamp(state.pitchLook - dy * 0.0022, -1.05, 1.05);
      state.lookIdle = 0;
    },
    update(dt, t, camera) {
      if (!state.active) return;
      if (state.phase === 'riding') {
        state.timeRiding += dt;
        if (state.duration) state.progress = Math.min(1, state.timeRiding / state.duration);
        advance?.(state, dt);
        state.finished = state.progress >= 1;
      }
      state.lookIdle += dt;
      camera.up.set(0, 1, 0);
      sample(state, dt, t, camera);
      if (state.phase === 'entering') {
        state.entering = Math.max(0, state.entering - dt);
        if (state.entering < 1e-8) {
          state.entering = 0;
          state.phase = 'riding';
          enterCb?.({ mode });
        }
      }
    },
  };
}

// 视角叠加在座位局部坐标系上；不从主循环上一帧混合过的相机反推目标视野。
function applyView(camera, state, dt, pitch, roll, fov) {
  camera.rotateY(state.yawLook);
  camera.rotateX(pitch + state.pitchLook);
  camera.rotateZ(roll);
  state.fov = damp(state.fov, fov, 5, dt);
  camera.fov = state.fov;
  camera.updateProjectionMatrix();
}

/* ------------------------------------------------------------------ */
/*  1) 摩托艇：手动驾驶 —— W 油门、S 刹车/倒艇、A/D 转向、Shift 氮气     */
/*     不再沿赛道自动巡航或自动转向；松开油门艇自然减速，可自由掉头/倒艇  */
/* ------------------------------------------------------------------ */
export function createJetSkiRide(race) {
  const MAX_SPEED = RACE.cruise;       // W 全油门（m/s，表速约 130 km/h）
  const NITRO_SPEED = 48;     // Shift 氮气
  const REVERSE_SPEED = -9;   // S 倒艇
  const ACCEL = 16;           // 加速
  const BRAKE = 26;           // 刹车
  const COAST = 6.5;          // 松开油门后的自然减速（不会自动前进）
  const REV_ACCEL = 10;       // 倒艇加速
  const TURN_RATE = 2.6;      // 满速转向角速度（rad/s）
  const TURN_AUTH = 12;       // 低于此速度转向权重递减
  const LANE_MIN = -2.5;      // 浮标线内侧可行驶范围
  const LANE_MAX = 2.25;
  const START_U = 0.012;
  const NS = 480;

  /* 预采样赛道中心线：自由行驶时投影到赛道，得到横向偏移与圈进度 */
  const samples = [];
  for (let i = 0; i < NS; i++) {
    const u = i / NS;
    const p = race.curve.getPointAt(u);
    const tn = race.curve.getTangentAt(u).normalize();
    samples.push({ u, x: p.x, z: p.z, tx: tn.x, tz: tn.z });
  }
  const startP = race.curve.getPointAt(START_U);
  const startT = race.curve.getTangentAt(START_U).normalize();

  function projectToCourse(x, z) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < NS; i++) {
      const s = samples[i];
      const dx = x - s.x, dz = z - s.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    let best = null;
    for (const off of [-1, 0]) {
      const a = samples[(bi + off + NS) % NS];
      const b = samples[(bi + off + 1) % NS];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1e-9;
      const tt = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
      const qx = a.x + dx * tt, qz = a.z + dz * tt;
      const ex = x - qx, ez = z - qz;
      const d2 = ex * ex + ez * ez;
      if (!best || d2 < best.d2) {
        const inv = 1 / Math.sqrt(len2);
        const tx = dx * inv, tz = dz * inv;
        const rx = -tz, rz = tx; // cross(tangent, up)
        let u = a.u + tt / NS;
        if (u >= 1) u -= 1;
        best = { d2, x: qx, z: qz, tx, tz, rx, rz, lateral: ex * rx + ez * rz, u };
      }
    }
    return best;
  }

  const keys = { left: false, right: false, up: false, down: false, nitro: false };
  const ride = createRide('jetski', {
    x: startP.x, z: startP.z, yaw: Math.atan2(startT.x, startT.z),
    u: START_U, prevU: START_U, lane: 0, speed: 0, nitro: 1, nitroActive: false,
    gatesHit: 0, gateMask: 0, nitroEmpty: false, pitch: 0,
    bank: 0, steerSmooth: 0, scrape: 0, lapsDone: 0, fov: 67,
  }, {
    start: clearKeys,
    stop(state) { state.speed = 0; state.nitroActive = false; clearKeys(); },
    advance, sample,
  });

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

  function advance(state, dt) {
    const steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    state.steerSmooth += (steer - state.steerSmooth) * Math.min(1, dt * 8);

    const canDrive = !race?.state || race.state.phase === 'racing';
    if (state.nitro < 0.04) state.nitroEmpty = true;
    if (state.nitro >= 0.32) state.nitroEmpty = false;
    const wantNitro = canDrive && keys.nitro && keys.up && !state.nitroEmpty;
    state.nitroActive = wantNitro;
    if (wantNitro) state.nitro = Math.max(0, state.nitro - dt * 0.34);
    else state.nitro = Math.min(1, state.nitro + dt * 0.13);

    // 油门 / 刹车 / 松开自然减速：不按 W 就不会自动前进
    if (canDrive && keys.up) {
      const target = wantNitro ? NITRO_SPEED : MAX_SPEED;
      if (state.speed < target) {
        const a = wantNitro ? ACCEL * 1.5 : (state.speed < MAX_SPEED * 0.7 ? ACCEL : ACCEL * 0.55);
        state.speed = Math.min(target, state.speed + a * dt);
      } else {
        state.speed = Math.max(target, state.speed - COAST * dt);
      }
    } else if (canDrive && keys.down) {
      if (state.speed > 0.15) state.speed = Math.max(0, state.speed - BRAKE * dt);
      else state.speed = Math.max(REVERSE_SPEED, state.speed - REV_ACCEL * dt);
    } else if (state.speed > 0) {
      state.speed = Math.max(0, state.speed - COAST * dt);
    } else if (state.speed < 0) {
      state.speed = Math.min(0, state.speed + COAST * dt);
    }

    // 转向：低速转向权重降低，倒艇时方向相反
    const absSpeed = Math.abs(state.speed);
    if (absSpeed > 0.2) {
      const auth = THREE.MathUtils.clamp(absSpeed / TURN_AUTH, 0, 1);
      const turn = state.steerSmooth * TURN_RATE * auth / (1 + (absSpeed / 40) ** 2);
      state.yaw += turn * Math.sign(state.speed) * dt;
      state.speed *= Math.exp(-0.00038 * absSpeed * absSpeed * turn * turn * dt);
    }

    // 按艇身实际朝向自由前进
    const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
    state.x += fx * state.speed * dt;
    state.z += fz * state.speed * dt;

    // 投影回赛道：限制在浮标线内，擦到边界减速并顺墙滑行
    let pr = projectToCourse(state.x, state.z);
    state.scrape = 0;
    const over = pr.lateral < LANE_MIN ? -1 : pr.lateral > LANE_MAX ? 1 : 0;
    if (over) {
      state.scrape = 1;
      const limit = over > 0 ? LANE_MAX : LANE_MIN;
      state.x = pr.x + pr.rx * limit;
      state.z = pr.z + pr.rz * limit;
      const vx = fx * state.speed, vz = fz * state.speed;
      const outX = pr.rx * over, outZ = pr.rz * over;
      const vn = vx * outX + vz * outZ;
      if (vn > 0 && absSpeed > 0.1) {
        state.speed *= Math.max(0, 1 - dt * (1.6 + 2.4 * Math.abs(vn) / absSpeed));
      }
      const fwdDot = fx * pr.tx + fz * pr.tz;
      const sgn = fwdDot >= 0 ? 1 : -1;
      const targetYaw = Math.atan2(pr.tx * sgn, pr.tz * sgn);
      const dY = Math.atan2(Math.sin(targetYaw - state.yaw), Math.cos(targetYaw - state.yaw));
      state.yaw += dY * Math.min(1, dt * 6);
      pr = projectToCourse(state.x, state.z);
    }
    const prevLane = state.lane;
    state.u = pr.u;
    state.lane = pr.lateral;

    // 圈数：沿赛道正向越过起跑线才算一圈，倒车越线则回退（允许为负，避免起点倒艇刷进度）
    const trackV = (Math.sin(state.yaw) * pr.tx + Math.cos(state.yaw) * pr.tz) * state.speed;
    if (state.prevU > 0.75 && state.u < 0.25 && trackV > 0) state.lapsDone += 1;
    else if (state.prevU < 0.25 && state.u > 0.75 && trackV < 0) state.lapsDone -= 1;
    // 用穿越瞬间的横向位置判定，每圈每门只判一次，倒艇不可重复补充氮气。
    if (trackV > 0 && state.lapsDone >= 0 && state.lapsDone < RACE.laps) {
      for (const [index, gate] of RACE.gates.entries()) {
        const bit = 1 << (state.lapsDone * RACE.gates.length + index);
        if ((state.gateMask & bit) || state.prevU >= gate.u || state.u < gate.u) continue;
        state.gateMask |= bit;
        const fraction = (gate.u - state.prevU) / (state.u - state.prevU);
        const lane = THREE.MathUtils.lerp(prevLane, state.lane, fraction);
        if (Math.abs(lane - gate.lane) <= RACE.gateRadius) {
          state.gatesHit++;
          state.nitro = Math.min(1, state.nitro + 0.25);
        }
      }
    }
    state.prevU = state.u;

    const lean = state.steerSmooth * 0.20 * Math.min(1, absSpeed / 16);
    state.bank = damp(state.bank, lean, 6, dt);
  }

  function sample(state, dt, t, camera) {
    const speed = Math.min(1.33, Math.abs(state.speed) / MAX_SPEED);
    // 只有行驶中才缓慢回正；停车可以持续观景，转头不会改变行驶方向。
    if (speed > 0.05 && state.lookIdle > 0.6) {
      state.yawLook = damp(state.yawLook, 0, 1.6, dt);
      state.pitchLook = damp(state.pitchLook, 0, 1.6, dt);
    }
    const wave = waveHeightAt(state.x, state.z, t);
    const y = wave - 0.025 + Math.sin(t * 3.4) * 0.025 * speed;
    const roll = state.bank + Math.sin(t * 1.7) * 0.015;
    const dx = Math.sin(state.yaw), dz = Math.cos(state.yaw);
    const rise = waveHeightAt(state.x + dx, state.z + dz, t) - waveHeightAt(state.x - dx, state.z - dz, t);
    state.pitch = damp(state.pitch, -Math.atan2(rise, 2) - 0.035 * speed, 6, dt);
    const boat = race.posePlayer(state.x, y, state.z, state.yaw, roll, speed, state.steerSmooth, state.pitch);
    // 艇首沿 +Z；眼睛稍靠后，让把手和仪表落在画面下缘。
    boat.localToWorld(camera.position.set(0, 1.48, 0));
    boat.getWorldQuaternion(camera.quaternion);
    camera.rotateY(Math.PI + state.steerSmooth * 0.06);
    applyView(camera, state, dt, -0.095, 0, 67 + speed * 14 + (state.nitroActive ? 6 : 0));
  }

  return { ...ride, keys, setKey, clearKeys };
}

// 摩天轮：登乘时固定最低的吊舱，以吊舱局部 +Z 为窗外，避免经过顶点时翻转。
export function createWheelRide(wheel) {
  const { info, getAngle, setSpeedBoost } = wheel.userData;
  return createRide('wheel', {
    cabinIndex: null, boost: 1, angleSum: 0, lastAngle: 0, peakY: 0, fov: 73,
  }, {
    start(s) {
      s.lastAngle = getAngle();
      let lowest = Infinity;
      info.cabins.forEach((c, i) => {
        const y = Math.sin(c.userData.angle - s.lastAngle);
        if (y < lowest) { lowest = y; s.cabinIndex = i; }
      });
      info.cabins[s.cabinIndex].userData.passengers.visible = false;
    },
    stop(s) {
      info.cabins[s.cabinIndex].userData.passengers.visible = true;
      setSpeedBoost(1);
    },
    advance(s, dt) {
      s.boost = damp(s.boost, 1.7, 1.8, dt);
      setSpeedBoost(s.boost);
      const delta = getAngle() - s.lastAngle;
      s.angleSum += delta < -Math.PI ? delta + TAU : Math.max(0, delta);
      s.progress = Math.min(1, s.angleSum / TAU);
    },
    sample(s, dt, t, camera) {
      s.lastAngle = getAngle();
      const cabin = info.cabins[s.cabinIndex];
      cabin.localToWorld(camera.position.set(0, -1.59, -0.055));
      cabin.getWorldQuaternion(camera.quaternion);
      camera.rotateY(Math.PI);
      const phase = cabin.userData.angle - s.lastAngle;
      const height = (1 + Math.sin(phase)) * 0.5;
      s.peakY = Math.max(s.peakY, camera.position.y);
      camera.rotateY(0.18 * Math.cos(phase));
      applyView(camera, s, dt, -0.065 - height * 0.23, 0, 73 + height * 4);
    },
  });
}

// 过山车：沿实际车头累计弧长，穿过站台只是跨过参数零点，不代表已乘满一圈。
export function createCoasterRide(coaster) {
  const meta = coaster.userData.meta;
  const forward = new THREE.Vector3();
  const prev = new THREE.Vector3();
  return createRide('coaster', {
    trainIndex: 0, speedKmh: 0, peakKmh: 0, laps: 0, lastU: 0, bank: 0, airtime: 0, fov: 77,
  }, {
    start(s) {
      let nearest = Infinity;
      meta.trains.forEach((train, i) => {
        const u = meta.leadU(train);
        const distance = Math.min(u, 1 - u);
        if (distance < nearest) { nearest = distance; s.trainIndex = i; }
      });
      s.lastU = meta.leadU(meta.trains[s.trainIndex]);
      prev.set(0, 0, 0);
    },
    stop() { meta.setThrill(0); },
    advance(s) {
      meta.setThrill(1);
      const train = meta.trains[s.trainIndex];
      const delta = meta.leadU(train) - s.lastU;
      s.progress = Math.min(1, s.progress + (delta < -0.5 ? delta + 1 : Math.max(0, delta)));
      s.laps = Math.floor(s.progress);
      s.speedKmh = train.speed * 3.6;
      s.peakKmh = Math.max(s.peakKmh, s.speedKmh);
    },
    sample(s, dt, t, camera) {
      const train = meta.trains[s.trainIndex];
      s.lastU = meta.leadU(train);
      meta.getSeatPose(s.lastU, camera.position, camera.quaternion);
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const turn = (prev.x * forward.z - prev.z * forward.x) / Math.max(dt, 0.001);
      prev.copy(forward);
      s.bank = damp(s.bank, clamp(-turn * 0.09, -0.18, 0.18), 5, dt);
      s.airtime = damp(s.airtime, -forward.y, 6, dt);
      camera.translateY(s.airtime * 0.08);
      applyView(camera, s, dt, -0.08 + s.airtime * 0.025, s.bank, 69 + Math.min(19, (train.speedMult || 1) * 8));
    },
  });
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

  function setState(speedNorm, nitroOn) {
    intensity = Math.min(1, Math.max(0, speedNorm));
    nitro = nitroOn ? 1 : 0;
  }

  function emitSpray(pos, right, forward, amount) {
    for (let k = 0; k < amount; k++) {
      const s = spray[cursor];
      cursor = (cursor + 1) % SPRAY_COUNT;
      s.life = 1;
      const across = (Math.random() - 0.5) * 1.6, along = (Math.random() - 0.5) * 0.5;
      s.x = pos.x + across * right.x + along * forward.x;
      s.y = 0.2 + Math.random() * 0.4;
      s.z = pos.z + across * right.z + along * forward.z;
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

// 旋转木马：直接取鞍座所在木马的世界位姿，不再重复推算转盘相位和起伏。
export function createCarouselRide(carousel) {
  const info = carousel.userData.carousel;
  return createRide('carousel', { horseIndex: info.seatIndex, duration: 16, boost: 1, fov: 68 }, {
    stop() { info.setSpeedBoost(1); },
    advance(s, dt) {
      s.boost = damp(s.boost, 1.3, 1.6, dt);
      info.setSpeedBoost(s.boost);
    },
    sample(s, dt, t, camera) {
      const { horse } = info.horses[s.horseIndex];
      horse.localToWorld(camera.position.set(-0.09, 1.03, 0));
      horse.getWorldQuaternion(camera.quaternion);
      camera.rotateY(-Math.PI / 2);
      applyView(camera, s, dt, -0.11 - horse.rotation.z * 0.75, 0, 68);
    },
  });
}

// 摆锤和海盗船的座位都面向局部 +X；适度抵消俯仰，仍让前方护栏留在视野下部。
function createSwingRide(mode, info, seat, eye, gain) {
  return createRide(mode, { duration: 18, theta: 0, peakDeg: 0, excite: 0, fov: 68 }, {
    advance(s, dt) {
      const th = info.getTheta();
      const speed = Math.abs(th - s.theta) / Math.max(dt, 0.001);
      s.excite = damp(s.excite, Math.min(1, speed * gain), 5, dt);
      s.peakDeg = Math.max(s.peakDeg, Math.abs(th) * 180 / Math.PI);
    },
    sample(s, dt, t, camera) {
      s.theta = info.getTheta();
      seat.localToWorld(camera.position.copy(eye));
      seat.getWorldQuaternion(camera.quaternion);
      camera.rotateY(-Math.PI / 2);
      applyView(camera, s, dt, -0.09 - s.theta * 0.2, 0, 68 + s.excite * 14);
    },
  });
}

export function createPendulumRide(pendulum) {
  const info = pendulum.userData.pendulum;
  return createSwingRide('pendulum', info, info.cabin, new THREE.Vector3(1.29, 0.37, 0), 0.55);
}

export function createShipRide(ship) {
  const info = ship.userData.ship;
  return createSwingRide('ship', info, info.ship, new THREE.Vector3(1.55, 1.55, -0.30), 0.6);
}
