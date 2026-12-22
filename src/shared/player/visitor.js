import * as THREE from 'three';
import { islandHeightAt, islandRadiusAt, islandDef } from '../world/fields.js';
import { ISLAND_ORIGIN } from '../world/origins.js';
import { collides, moveWithCollision, findFreeSpot } from '../core/collision.js';

/* ================================================================== */
/*  游客模式（第一人称步行）：WASD 移动、Shift 奔跑、鼠标环视            */
/*  - 在岛上自由逛，海岸线阻挡不落水                                   */
/* ================================================================== */

export const VISITOR_EYE = 1.68;
export const WALK_SPEED = 3.15;
export const RUN_SPEED = 7.2;
/** 玩家碰撞半径（米） */
export const PLAYER_RADIUS = 0.34;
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

/**
 * 第一人称步行控制器（与具体岛屿解耦）。
 * options:
 *   groundAt(x, z)      珊瑚湾地形高度（缺省返回 0，便于纯逻辑测试）
 *   deckAt(x, z)        珊瑚湾栈桥甲板覆盖（返回 {height, k} 或 null）
 *   staticColliders     珊瑚湾静态兜底碰撞体数组
 */
export function createVisitor({ groundAt: coralGroundAt = null, deckAt: coralDeckAt = null, staticColliders = [] } = {}) {
  const CORAL_GROUND = typeof coralGroundAt === 'function' ? coralGroundAt : () => 0;
  const CORAL_DECK = typeof coralDeckAt === 'function' ? coralDeckAt : () => null;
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
  visitor.pos.y = CORAL_GROUND(visitor.pos.x, visitor.pos.z);

  const keys = new Set();
  let lookScale = 1.0;
  let movementLocked = false;
  const analog = { x: 0, y: 0, run: false }; // 触屏摇杆：x 右、y 前
  let jumpVy = 0, jumpY = 0, grounded = true;
  let camRef = null;
  let stride = 0, landing = 0, eyeGround = visitor.pos.y;
  const velocity = new THREE.Vector3();
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  // 静态兜底碰撞体（由当前岛屿的步行配置提供；区域构建后还会追加更精确的碰撞体）
  const OBSTACLES = Array.isArray(staticColliders) ? staticColliders.slice() : [];

  function normalizeColliders(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const o of list) {
      if (!o) continue;
      if (Array.isArray(o)) {
        if (o.length >= 3) out.push({ t: 'c', x: +o[0], z: +o[1], r: +o[2] });
      } else if (o.t === 'c' || o.t === 'r') {
        out.push(o);
      }
    }
    return out;
  }

  // 动态追加的碰撞体（棕榈树干、建筑道具由 zoneLoader 在区域构建后注入）
  function addObstacles(list) {
    for (const o of normalizeColliders(list)) OBSTACLES.push(o);
  }
  function addColliders(list) { addObstacles(list); }

  // ---- 多岛地形适配：当前所在岛屿决定高度函数与可行走范围 ----
  let activeIsland = 'coral';
  const ORIGIN = ISLAND_ORIGIN;
  function setIsland(id) { activeIsland = id || 'coral'; }
  function localXY(x, z) {
    const o = ORIGIN[activeIsland] || ORIGIN.coral;
    return [x - o.x, z - o.z];
  }
  const decks = {};
  function deckAt(x, z) {
    for (const deck of decks[activeIsland] || []) {
      const dx = x - deck.x, dz = z - deck.z;
      if (Math.abs(dx * deck.c - dz * deck.s) <= deck.hx &&
          Math.abs(dx * deck.s + dz * deck.c) <= deck.hz &&
          (!deck.contains || deck.contains(x, z))) return deck;
    }
    return null;
  }
  function groundAt(x, z) {
    if (activeIsland === 'coral') {
      const base = CORAL_GROUND(x, z);
      const deck = CORAL_DECK(x, z);
      if (!deck) return base;
      return Math.max(base, base + (deck.height - base) * deck.k);
    }
    const [lx, lz] = localXY(x, z);
    const base = islandHeightAt(activeIsland, lx, lz);
    const deck = deckAt(lx, lz);
    return deck ? (deck.heightAt?.(lx, lz) ?? deck.height) : base;
  }

  // 新岛碰撞表（输入为岛屿局部坐标，存储时换算到世界坐标）
  const worldObstacles = {};
  function setWorldObstacles(id, list, walkDecks = []) {
    // 从静态合并前的甲板读取局部尺寸，避免碰撞和可见模型各自维护一套坐标。
    decks[id] = walkDecks.map(({ group, mesh, material, heightAt, contains }) => {
      const { width, height, depth, radius } = mesh.geometry.parameters;
      const { x, y, z } = group.position;
      if (mesh.geometry.type === 'CircleGeometry') {
        return { x, z, hx: radius, hz: radius, c: 1, s: 0, material, height: y + mesh.position.y,
          contains: (px, pz) => (px - x) ** 2 + (pz - z) ** 2 <= radius ** 2 };
      }
      return { x, z, heightAt, contains, hx: width / 2, hz: depth / 2, c: Math.cos(group.rotation.y),
        s: Math.sin(group.rotation.y), height: y + mesh.position.y + height / 2, material };
    });
    const o = ORIGIN[id] || ORIGIN.coral;
    worldObstacles[id] = normalizeColliders(list).map((c) => ({ ...c, x: c.x + o.x, z: c.z + o.z }));
  }

  // 可插拔的移动限制（如验票围栏）；返回 false 时该步不可走
  let moveRule = null;
  function setMoveRule(fn) { moveRule = fn; }
  function stepAllowed(x0, z0, x1, z1) {
    return !moveRule || moveRule(x0, z0, x1, z1);
  }

  function terrainAllowed(x, z) {
    if (activeIsland === 'coral') {
      // 与 terrain.js 的外扩海岸线匹配（外扩后岛屿最远处约 71m）
      if (Math.hypot(x, z) > 86) return false;
      if (CORAL_DECK(x, z)) return true; // 栈桥甲板可行走（即使下方是海）
      const h = CORAL_GROUND(x, z);
      if (h < -0.1) return false;
    } else {
      const [lx, lz] = localXY(x, z);
      // 先判断桥面，再判断桥下的不可通行水域。
      const edge = islandRadiusAt(activeIsland, Math.atan2(lz, lx));
      if (Math.hypot(lx, lz) > edge + 1.5) return false;
      if (deckAt(lx, lz)) return true;
      if (islandDef(activeIsland)?.walkable?.(lx, lz) === false) return false;
      const h = islandHeightAt(activeIsland, lx, lz);
      if (h < -0.1) return false;
    }
    return true;
  }

  // 动态碰撞体（如当前区域的 NPC 行人），由外部每帧注入
  let dynamicColliders = [];
  function setDynamicColliders(list) {
    dynamicColliders = Array.isArray(list) ? list : [];
  }

  function collidersNow() {
    const base = activeIsland === 'coral' ? OBSTACLES : (worldObstacles[activeIsland] || []);
    return dynamicColliders.length ? base.concat(dynamicColliders) : base;
  }

  function canStand(x, z) {
    if (!terrainAllowed(x, z)) return false;
    return !collides(x, z, PLAYER_RADIUS, collidersNow());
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

  function clearKeys() {
    keys.clear();
    setAnalog(0, 0);
    velocity.set(0, 0, 0);
    visitor.speed = visitor.turnVel = 0;
    visitor.running = false;
  }

  function setActive(on) {
    visitor.active = on;
    if (!on) clearKeys();
  }

  /** 只锁定平面移动，保留相机视角和转头能力。 */
  function setMovementLocked(locked) {
    movementLocked = !!locked;
    if (movementLocked) {
      velocity.set(0, 0, 0);
      visitor.speed = 0;
      visitor.running = false;
    }
  }

  function teleport(x, z, yaw, pitch = 0) {
    let tx = x, tz = z;
    if (!canStand(tx, tz)) {
      const spot = findFreeSpot(tx, tz, PLAYER_RADIUS, collidersNow(), terrainAllowed);
      if (spot) { tx = spot.x; tz = spot.z; }
    }
    visitor.pos.set(tx, groundAt(tx, tz), tz);
    visitor.yaw = yaw;
    visitor.pitch = pitch;
    clearKeys();
    jumpY = jumpVy = landing = stride = visitor.bobT = 0;
    visitor.footfall = visitor.landed = false;
    grounded = true;
    eyeGround = visitor.pos.y;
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
    if (!movementLocked) {
      if (keys.has('up')) wish.add(fwd);
      if (keys.has('down')) wish.sub(fwd);
      if (keys.has('right')) wish.add(right);
      if (keys.has('left')) wish.sub(right);
      if (analog.x !== 0 || analog.y !== 0) {
        wish.addScaledVector(right, analog.x);
        wish.addScaledVector(fwd, analog.y);
      }
    }

    const running = keys.has('run') || analog.run;
    const maxSpeed = running ? RUN_SPEED : WALK_SPEED;
    wish.clampLength(0, 1).multiplyScalar(maxSpeed);
    velocity.lerp(wish, 1 - Math.exp(-dt * (wish.lengthSq() ? 12 : 20)));
    if (velocity.lengthSq() < 0.0004) velocity.set(0, 0, 0);
    let distance = 0;
    if (velocity.lengthSq()) {
      const px = visitor.pos.x, pz = visitor.pos.z;
      const res = moveWithCollision(px, pz, px + velocity.x * dt, pz + velocity.z * dt,
        PLAYER_RADIUS, collidersNow(), {
          allowed: (x, z) => terrainAllowed(x, z) && stepAllowed(px, pz, x, z),
        });
      visitor.pos.x = res.x;
      visitor.pos.z = res.z;
      distance = res.moved;
    }
    visitor.speed = dt > 0 ? Math.min(RUN_SPEED, distance / dt) : 0;
    visitor.running = running && visitor.speed > WALK_SPEED;
    const ground = groundAt(visitor.pos.x, visitor.pos.z);
    visitor.pos.y = ground;
    if (activeIsland !== 'coral') {
      const [x, z] = localXY(visitor.pos.x, visitor.pos.z);
      visitor.surface = deckAt(x, z)?.material || (activeIsland === 'neon' ? 'metal'
        : ground < 0.65 ? 'sand' : activeIsland === 'cloudveil' || ground > 7 ? 'stone' : 'grass');
    }
    visitor.landed = visitor.footfall = false;
    landing *= Math.exp(-dt * 14);
    if (!grounded) {
      jumpVy -= 22 * dt;
      jumpY += jumpVy * dt;
      if (jumpY <= 0) {
        jumpY = jumpVy = 0;
        grounded = visitor.landed = true;
        landing = 0.065;
        stride = 0;
      }
    }
    // 实际走过的距离驱动脚步声与视角，不在顶墙、起跳时原地踏步。
    if (grounded) {
      const steps = distance / (visitor.running ? 1.8 : 1.18);
      stride += steps;
      visitor.bobT += steps * Math.PI;
      if (stride >= 1) { visitor.footfall = true; stride %= 1; }
    }
    const bobAmp = grounded && !reduce?.matches ? Math.min(1, visitor.speed / WALK_SPEED) : 0;
    const bob = Math.sin(visitor.bobT * 2) * 0.023 * bobAmp;
    const sway = Math.cos(visitor.bobT) * 0.015 * bobAmp;
    eyeGround = ground + clamp(eyeGround - ground, -0.26, 0.26) * Math.exp(-dt * 14);
    const eye = eyeGround + VISITOR_EYE + bob + jumpY - (reduce?.matches ? 0 : landing);
    cam.position.set(visitor.pos.x, eye, visitor.pos.z);
    const cp = Math.cos(visitor.pitch), sp = Math.sin(visitor.pitch);
    tmp.set(-Math.sin(visitor.yaw) * cp, sp, -Math.cos(visitor.yaw) * cp);
    cam.lookAt(cam.position.x + tmp.x, cam.position.y + tmp.y, cam.position.z + tmp.z);
    // 行走摆动 + 转头时的轻微侧倾，让“转头行走”更有身体感
    if (!reduce?.matches) cam.rotateZ(sway * 0.35 + visitor.turnVel * 0.016);

    const sprint = clamp((visitor.speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1);
    const targetFov = 62 + (reduce?.matches ? 0 : sprint * 4);
    const targetNear = 0.085;
    if (Math.abs(cam.fov - targetFov) > 0.05 || Math.abs(cam.near - targetNear) > 0.02) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);
      cam.near += (targetNear - cam.near) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    }
  }

  function setAnalog(x, y, run = false) { analog.x = x; analog.y = y; analog.run = run; }
  function jump() {
    if (!grounded || !visitor.active) return false;
    grounded = false;
    jumpVy = 7.6;
    return true;
  }
  function isJumping() { return !grounded; }

  return { visitor, attach, setActive, setMovementLocked, update, teleport, snap, canStand, setMoveRule, addObstacles, addColliders, setKey, clearKeys, addLook, setAnalog, jump, isJumping, setLookSensitivity, getJumpY: () => jumpY, setIsland, setWorldObstacles, groundAt, localXY, getColliders: collidersNow, setDynamicColliders };
}
