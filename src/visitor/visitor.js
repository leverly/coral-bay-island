import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';
import { islandHeightAt } from '../world/islands/fields.js';
import { samplePath } from '../world/pathBuilder.js';
import { LAYOUT } from '../world/layout.js';
import { createInteractables, createMarker } from './interactables.js';
import { ADMISSION, entranceToWorld, getEntranceSpawn } from '../world/entrance.js';
import { zoneIdAt } from '../world/zoneMap.js';

/* ================================================================== */
/*  游客模式（第一人称步行）：WASD 移动、Shift 奔跑、鼠标环视            */
/*  - 在岛上自由逛，海岸线阻挡不落水                                   */
/* ================================================================== */

export const VISITOR_EYE = 1.68;
export const WALK_SPEED = 5.6;
export const RUN_SPEED = 11.5;
/** 键盘连续转头角速度（rad/s）：按住转向键可一圈接一圈地持续转弯 */
export const TURN_SPEED = 2.3;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** 把 yaw 归一化到 (-π, π]，长时间连续转弯也不会让数值无限增大 */
export function normalizeYaw(yaw) {
  return Math.atan2(Math.sin(yaw), Math.cos(yaw));
}

/**
 * 连续转头：turn>0 向右转（yaw 减小）、turn<0 向左转，可连续转任意多圈。
 * 返回值归一化到 (-π, π]，但前向方向是连续的，不会在 ±π 处跳变。
 */
export function turnYaw(yaw, turn, dt, speed = TURN_SPEED) {
  return normalizeYaw(yaw - turn * speed * dt);
}

export function createVisitor() {
  const visitor = {
    active: false,
    pos: new THREE.Vector3(18.6, 0, 32.4),
    yaw: 0.42, // yaw=0 朝 -z（岛内）；前向 = (-sin(yaw), 0, -cos(yaw))
    pitch: 0,
    speed: 0,
    running: false,
    turnVel: 0,
    bobT: 0,
    camera: null,
  };
  visitor.pos.y = heightAt(visitor.pos.x, visitor.pos.z);

  const keys = new Set();
  let lookScale = 1.0;
  const analog = { x: 0, y: 0 }; // 触屏摇杆：x 右、y 前
  let jumpVy = 0, jumpY = 0, grounded = true;
  let camRef = null;

  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  // 需要绕开的实体（圆形障碍）：帐篷、售货亭、喷泉、摩天轮平台、灯塔、拱门柱
  const OBSTACLES = [];
  for (const st of LAYOUT.stalls) OBSTACLES.push([st.x, st.z, st.type === 'tent' ? 2.25 : 1.85]);
  OBSTACLES.push([LAYOUT.plaza.x, LAYOUT.plaza.z, 2.65]); // 喷泉水池
  OBSTACLES.push([LAYOUT.wheel.x, LAYOUT.wheel.z, 4.55]); // 摩天轮平台
  OBSTACLES.push([LAYOUT.lighthouse.x, LAYOUT.lighthouse.z, 2.6]);
  // 入口拱门两根立柱（精确放到局部 ±2.6 处，拱门中间留空供通行）
  for (const s of [-1, 1]) {
    const [px, pz] = entranceToWorld(2.6 * s, 0);
    OBSTACLES.push([px, pz, 0.55]);
  }
  // 北岬新游乐区：旋转木马基座、大摆锤底座、海盗船水池
  OBSTACLES.push([LAYOUT.carousel.x, LAYOUT.carousel.z, 3.6]);
  OBSTACLES.push([LAYOUT.pendulum.x, LAYOUT.pendulum.z, 4.4]);
  OBSTACLES.push([LAYOUT.ship.x, LAYOUT.ship.z, 5.9]);
  // 入口售票亭
  {
    const [bx, bz] = entranceToWorld(ADMISSION.booth.lx, ADMISSION.booth.lz);
    OBSTACLES.push([bx, bz, ADMISSION.booth.radius]);
  }

  // 动态追加的障碍（棕榈树干等由 main 在构建世界后注入）
  function addObstacles(list) {
    if (!Array.isArray(list)) return;
    for (const o of list) if (o && o.length >= 3) OBSTACLES.push(o);
  }

  // ---- 多岛地形适配：当前所在岛屿决定高度函数与可行走范围 ----
  let activeIsland = 'coral';
  const ORIGIN = {
    coral: [0, 0],
    emerald: [260, -40],
    cloudveil: [-250, -180],
    dream: [240, -260],
    neon: [300, 200],
  };
  function setIsland(id) { activeIsland = id || 'coral'; }
  function localXY(x, z) {
    const o = ORIGIN[activeIsland] || ORIGIN.coral;
    return [x - o[0], z - o[1]];
  }
  function groundAt(x, z) {
    if (activeIsland === 'coral') return heightAt(x, z);
    const [lx, lz] = localXY(x, z);
    return islandHeightAt(activeIsland, lx, lz);
  }

  // 新岛障碍表（世界坐标的局部偏移，由 worldManager 注入）
  const worldObstacles = {};
  function setWorldObstacles(id, list) { worldObstacles[id] = Array.isArray(list) ? list : []; }

  // 可插拔的移动限制（如验票围栏）；返回 false 时该步不可走
  let moveRule = null;
  function setMoveRule(fn) { moveRule = fn; }
  function stepAllowed(x0, z0, x1, z1) {
    return !moveRule || moveRule(x0, z0, x1, z1);
  }

  function canStand(x, z) {
    if (activeIsland === 'coral') {
      if (Math.hypot(x, z) > 78) return false;
      const h = heightAt(x, z);
      if (h < -0.1) return false;
    } else {
      const [lx, lz] = localXY(x, z);
      if (Math.hypot(lx, lz) > 46) return false;
      const h = islandHeightAt(activeIsland, lx, lz);
      if (h < -0.1) return false;
      const obs = worldObstacles[activeIsland] || [];
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        const dx = lx - o[0], dz = lz - o[1];
        if (dx * dx + dz * dz < o[2] * o[2]) return false;
      }
    }
    for (let i = 0; i < OBSTACLES.length; i++) {
      const o = OBSTACLES[i];
      const dx = x - o[0], dz = z - o[1];
      if (dx * dx + dz * dz < o[2] * o[2]) return false;
    }
    return true;
  }

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left',
    KeyD: 'right',
    ShiftLeft: 'run', ShiftRight: 'run',
    // 转向键：按住可持续多次转弯（可配合 W 实现转头行走）
    ArrowLeft: 'turnLeft', KeyZ: 'turnLeft', Comma: 'turnLeft',
    ArrowRight: 'turnRight', KeyC: 'turnRight', Period: 'turnRight',
  };

  /** 返回 true 表示该键被移动系统消费 */
  function setKey(code, down) {
    const k = KEYMAP[code];
    if (!k) return false;
    if (down) keys.add(k); else keys.delete(k);
    return true;
  }

  function clearKeys() { keys.clear(); }

  function setActive(on) {
    visitor.active = on;
    if (!on) clearKeys();
  }

  function teleport(x, z, yaw, pitch = 0) {
    visitor.pos.set(x, groundAt(x, z), z);
    visitor.yaw = yaw;
    visitor.pitch = pitch;
    visitor.speed = 0;
  }

  /** 立即把相机对齐当前步行视角（开场镜头接管用，不产生过渡） */
  function snap(cam) {
    const c = cam || visitor.camera || camRef;
    if (!c) return;
    const ground = groundAt(visitor.pos.x, visitor.pos.z);
    c.position.set(visitor.pos.x, ground + VISITOR_EYE + jumpY, visitor.pos.z);
    const cp = Math.cos(visitor.pitch), sp = Math.sin(visitor.pitch);
    tmp.set(-Math.sin(visitor.yaw) * cp, sp, -Math.cos(visitor.yaw) * cp);
    c.lookAt(c.position.x + tmp.x, c.position.y + tmp.y, c.position.z + tmp.z);
  }

  function addLook(dx, dy) {
    visitor.yaw = normalizeYaw(visitor.yaw - dx * 0.0030 * lookScale);
    visitor.pitch = clamp(visitor.pitch - dy * 0.0026 * lookScale, -1.1, 1.15);
  }
  function setLookSensitivity(s) {
    if (Number.isFinite(s) && s > 0.1) lookScale = Math.max(0.3, Math.min(2.5, s));
  }

  function attach(camera) {
    visitor.camera = camera;
    camRef = camera;
  }

  let bob = 0;

  function update(dt, t) {
    const cam = visitor.camera || camRef;
    if (!visitor.active || !cam) return;
    // 键盘连续转头：按住转向键可以一圈接一圈地转（与鼠标环视叠加）
    const turn = (keys.has('turnRight') ? 1 : 0) - (keys.has('turnLeft') ? 1 : 0);
    if (turn !== 0) {
      visitor.yaw = turnYaw(visitor.yaw, turn, dt);
      visitor.turnVel += (turn - visitor.turnVel) * Math.min(1, dt * 10);
    } else {
      visitor.turnVel += (0 - visitor.turnVel) * Math.min(1, dt * 8);
    }
    fwd.set(-Math.sin(visitor.yaw), 0, -Math.cos(visitor.yaw));
    right.set(Math.cos(visitor.yaw), 0, -Math.sin(visitor.yaw));
    wish.set(0, 0, 0);
    if (keys.has('up')) wish.add(fwd);
    if (keys.has('down')) wish.sub(fwd);
    if (keys.has('right')) wish.add(right);
    if (keys.has('left')) wish.sub(right);
    if (analog.x !== 0 || analog.y !== 0) {
      wish.addScaledVector(right, analog.x);
      wish.addScaledVector(fwd, analog.y);
    }

    const running = keys.has('run');
    visitor.running = running;
    const maxSpeed = running ? RUN_SPEED : WALK_SPEED;
    const moving = wish.lengthSq() > 0.0001;
    if (moving) wish.normalize();

    const targetSpeed = moving ? maxSpeed : 0;
    visitor.speed += (targetSpeed - visitor.speed) * Math.min(1, dt * 10);
    if (visitor.speed < 0.02) visitor.speed = 0;

    const step = visitor.speed * dt;
    if (step > 0.0001) {
      const dx = wish.x * step;
      const dz = wish.z * step;
      const px = visitor.pos.x, pz = visitor.pos.z;
      const nx = px + dx, nz = pz + dz;
      if (canStand(nx, nz) && stepAllowed(px, pz, nx, nz)) {
        visitor.pos.x = nx; visitor.pos.z = nz;
      } else if (canStand(nx, pz) && stepAllowed(px, pz, nx, pz)) {
        visitor.pos.x = nx;
      } else if (canStand(px, nz) && stepAllowed(px, pz, px, nz)) {
        visitor.pos.z = nz;
      } else {
        visitor.speed *= 0.4;
      }
    }

    const ground = groundAt(visitor.pos.x, visitor.pos.z);
    visitor.pos.y = ground;
    // 跳跃（空格欢呼）
    if (!grounded) {
      jumpVy -= 22 * dt;
      jumpY += jumpVy * dt;
      if (jumpY <= 0) { jumpY = 0; jumpVy = 0; grounded = true; }
    }
    const bobAmp = Math.min(1, visitor.speed / WALK_SPEED);
    visitor.bobT += dt * (running ? 13.5 : 9.4) * (0.25 + 0.75 * bobAmp);
    bob = Math.sin(visitor.bobT) * 0.055 * bobAmp;
    const sway = Math.cos(visitor.bobT * 0.5) * 0.035 * bobAmp;

    cam.position.set(visitor.pos.x, ground + VISITOR_EYE + bob + jumpY, visitor.pos.z);
    const cp = Math.cos(visitor.pitch), sp = Math.sin(visitor.pitch);
    tmp.set(-Math.sin(visitor.yaw) * cp, sp, -Math.cos(visitor.yaw) * cp);
    cam.lookAt(cam.position.x + tmp.x, cam.position.y + tmp.y, cam.position.z + tmp.z);
    // 行走摆动 + 转头时的轻微侧倾，让“转头行走”更有身体感
    cam.rotateZ(sway * 0.35 + (visitor.turnVel || 0) * 0.045);

    const targetFov = 62 + (running && moving ? 6 : 0);
    const targetNear = 0.34;
    if (Math.abs(cam.fov - targetFov) > 0.05 || Math.abs(cam.near - targetNear) > 0.02) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
      cam.near += (targetNear - cam.near) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    }
  }

  function setAnalog(x, y) { analog.x = x; analog.y = y; }
  function jump() {
    if (!grounded || !visitor.active) return false;
    grounded = false;
    jumpVy = 7.6;
    return true;
  }
  function isJumping() { return !grounded; }

  return { visitor, attach, setActive, update, teleport, snap, canStand, setMoveRule, addObstacles, setKey, clearKeys, addLook, setAnalog, jump, isJumping, setLookSensitivity, getJumpY: () => jumpY, setIsland, setWorldObstacles, groundAt, localXY };
}

/* ================================================================== */
/*  岛屿交互点：指示牌 + 触发回调                                       */
/* ================================================================== */

export function createIslandInteractables(scene, world, onAction, { zone = null, inter: sharedInter = null } = {}) {
  const inter = sharedInter || createInteractables();
  const markers = [];
  const markerUpdaters = [];

  function addMarker(cfg, action) {
    // 区域懒加载：只创建属于本区域的交互圆牌
    if (zone && zoneIdAt(cfg.x, cfg.z) !== zone) return null;
    const m = createMarker({
      ...cfg,
      onUse: () => onAction(cfg.key, action, cfg),
    });
    // 传给 marker 用于提示文案
    m.title = cfg.title;
    m.sub = cfg.sub;
    m.icon = cfg.icon;
    scene.add(m.group);
    inter.add(m);
    markers.push(m);
    markerUpdaters.push((t) => m.update(t));
    return m;
  }

  /* ---- 摩托艇码头（南侧新海滩，正对起跑拱门） ---- */
  addMarker({
    key: 'jetski', x: 8.9, z: 30.6, y: heightAt(8.9, 30.6), height: 2.6, radius: 3.0, signScale: 1.05,
    bg: '#ffd166', fg: '#7a2c14', ring: '#ffd166', icon: '⚡',
    title: '摩托艇大赛', sub: '按 E 登艇出发',
  }, 'jetski');

  /* ---- 逐晖航线起飞点（东侧海滩，面向外海航线） ---- */
  addMarker({
    key: 'sunwake', x: 38.6, z: 13.0, y: heightAt(38.6, 13.0), height: 2.8, radius: 3.0, signScale: 1.0,
    bg: '#0c6ea8', fg: '#fff3c4', ring: '#7ff6ff', icon: '🌅',
    title: '逐晖航线', sub: '按 E 起飞穿环',
  }, 'sunwake');

  /* ---- 摩天轮登乘口（台阶外侧，朝广场一侧） ---- */
  const wheelEntry = computeWheelEntry();
  addMarker({
    key: 'wheel', x: wheelEntry.x, z: wheelEntry.z, y: heightAt(wheelEntry.x, wheelEntry.z), height: 2.7, radius: 2.9,
    bg: '#2ec4b6', fg: '#f4fffd', ring: '#6fe6d8', icon: '🎡',
    title: '珊瑚之眼', sub: '按 E 乘摩天轮',
  }, 'wheel');

  /* ---- 过山车站台入口 ---- */
  const coasterEntry = computeCoasterEntry();
  addMarker({
    key: 'coaster', x: coasterEntry.x, z: coasterEntry.z, y: heightAt(coasterEntry.x, coasterEntry.z), height: 2.8, radius: 3.0,
    bg: '#ff6b5e', fg: '#fff8ea', ring: '#ffb3a8', icon: '🎢',
    title: '飞龙过山车', sub: '按 E 上车 · 第一人称',
  }, 'coaster');

  /* ---- 旋转木马登乘口 ---- */
  addMarker({
    key: 'carousel', x: -8.6, z: -12.4, y: heightAt(-8.6, -12.4), height: 2.7, radius: 2.6,
    bg: '#ff8a5b', fg: '#fff8ea', ring: '#ffd0a8', icon: '🎠',
    title: '梦幻旋转木马', sub: '按 E 骑上木马',
  }, 'carousel');

  /* ---- 大摆锤入口 ---- */
  addMarker({
    key: 'pendulum', x: 1.05, z: -14.75, y: heightAt(1.05, -14.75), height: 2.8, radius: 2.7,
    bg: '#7d5cf5', fg: '#fff8ea', ring: '#c9b8ff', icon: '⚡',
    title: '疯狂大摆锤', sub: '按 E 挑战极速摆荡',
  }, 'pendulum');

  /* ---- 海盗船入口 ---- */
  addMarker({
    key: 'ship', x: 4.9, z: -19.0, y: heightAt(4.9, -19.0), height: 2.7, radius: 2.8,
    bg: '#c0392b', fg: '#ffe9b0', ring: '#ffb3a0', icon: '🏴‍☠️',
    title: '黑珍珠海盗船', sub: '按 E 登船出海',
  }, 'ship');

  /* ---- 入口售票处（拱门外侧沙滩，主小径旁） ---- */
  {
    const [tx, tz] = entranceToWorld(ADMISSION.ticketMarker.lx, ADMISSION.ticketMarker.lz);
    const tm = addMarker({
      key: 'ticket', x: tx, z: tz, y: heightAt(tx, tz), height: 2.4, radius: ADMISSION.ticketMarker.radius, signScale: 0.95,
      bg: '#1c8f86', fg: '#fff8ea', ring: '#ffd166', icon: '🎫',
      title: '售票处', sub: '100 点 · 按 E 购票',
    }, 'ticket');
    if (tm) tm.dynamicSub = true;
  }

  /* ---- 广场喷泉旁（氛围互动） ---- */
  addMarker({
    key: 'fountain', x: LAYOUT.plaza.x + 3.0, z: LAYOUT.plaza.z, y: 1.05, height: 2.2, radius: 2.1, signScale: 0.85,
    bg: '#3da5ff', fg: '#f2fbff', ring: '#9fd8ff', icon: '⛲',
    title: '许愿喷泉', sub: '按 E 投币许愿',
  }, 'wish');

  const update = (t, dt = 1 / 60, playerPos = null) => {
    for (const u of markerUpdaters) u(t);
    if (playerPos) {
      for (const m of markers) {
        if (m.group.visible && m.trackPlayer) m.trackPlayer(playerPos.x, playerPos.z, dt);
      }
    }
  };

  const setVisible = (v) => {
    for (const m of markers) m.group.visible = v && m.enabled;
  };

  return { inter, markers, update, setVisible };
}

export function computeWheelEntry() {
  const { x, z } = LAYOUT.wheel;
  const rotY = 0.74;
  const entryAngle = Math.atan2(LAYOUT.plaza.z - z, LAYOUT.plaza.x - x) - rotY;
  const lx = Math.cos(entryAngle) * 7.3;
  const lz = Math.sin(entryAngle) * 7.3;
  const wx = x + lx * Math.cos(rotY) + lz * Math.sin(rotY);
  const wz = z - lx * Math.sin(rotY) + lz * Math.cos(rotY);
  return { x: wx, z: wz };
}

export function computeCoasterEntry() {
  // 轨道 u=0 处 p0=(4.4,?,1.6), yaw≈-2.87；站台在轨道局部 -x 方向 2.9m
  const p0 = { x: 4.4, z: 1.6 };
  const yaw = -2.87;
  const lx = -3.1, lz = 1.6;
  return {
    x: p0.x + Math.cos(yaw) * lx + Math.sin(yaw) * lz,
    z: p0.z - Math.sin(yaw) * lx + Math.cos(yaw) * lz,
  };
}

/** 步行初始位置（入口拱门外侧沙滩，面向拱门） */
export function getVisitorSpawn() {
  return getEntranceSpawn();
}
