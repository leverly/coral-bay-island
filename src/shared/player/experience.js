import * as THREE from 'three';
import { ISLAND_ORIGIN } from '../world/origins.js';

const clamp = THREE.MathUtils.clamp;

// 项目只提供岛内眼位、注视点和动作；输入、视角和生命周期由所有岛共用。
export function createExperience(islandId, project, factory, cue, hint = () => {}) {
  const scene = factory();
  const keys = new Set();
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const frame = {
    eye: new THREE.Vector3(), target: new THREE.Vector3(), cue, hint,
    action: false, t: 0, dt: 0, yaw: 0, pitch: 0,
  };
  let stopped = false;
  function clearKeys() {
    keys.clear();
    frame.action = false;
  }
  function addLook(dx, dy) {
    frame.yaw -= dx * 0.003;
    frame.pitch = clamp(frame.pitch - dy * 0.0026, -1.35, 1.35);
  }
  function update(dt, camera, stick) {
    if (stopped) return false;
    frame.t += dt;
    frame.dt = dt;
    frame.aspect = camera.aspect;
    frame.up = keys.has('KeyW') || stick.y > 0.25;
    frame.down = keys.has('KeyS') || stick.y < -0.25;
    frame.left = keys.has('KeyA') || stick.x < -0.25;
    frame.right = keys.has('KeyD') || stick.x > 0.25;
    addLook((keys.has('ArrowRight') - keys.has('ArrowLeft')) * 420 * dt,
      (keys.has('ArrowDown') - keys.has('ArrowUp')) * 360 * dt);
    const done = scene.update(frame);
    frame.action = false;
    camera.position.copy(frame.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(frame.target);
    angles.setFromQuaternion(camera.quaternion, 'YXZ');
    angles.y += frame.yaw;
    angles.x = clamp(angles.x + frame.pitch, -1.48, 1.48);
    camera.quaternion.setFromEuler(angles);
    camera.position.add(ISLAND_ORIGIN[islandId]);
    if (camera.near !== 0.045 || camera.fov !== 64) {
      camera.near = 0.045;
      camera.fov = 64;
      camera.updateProjectionMatrix();
    }
    return done === true;
  }
  return {
    project, hint: scene.hint, update, addLook, clearKeys,
    get result() { return scene.result; },
    get gauge() { return scene.gauge; },
    setKey(code, down) { if (down) keys.add(code); else keys.delete(code); },
    act() { if (!stopped) frame.action = true; },
    stop() {
      if (stopped) return;
      stopped = true;
      clearKeys();
      scene.stop?.();
    },
  };
}

const commands = {
  act: ['E', '互动'],
  look: ['鼠标 / 方向键', '滑动环视'],
  horizontal: ['A / D', '摇杆左右'],
  vertical: ['W / S', '摇杆上下'],
  horizontalAct: ['A / D + E', '摇杆左右 + 互动'],
  verticalAct: ['W / S + E', '摇杆上下 + 互动'],
  rappel: ['E 蹬壁 · W 减速 · S 放绳', '互动蹬壁 · 上推减速 · 下拉放绳'],
  tea: ['E 起壶 / 收水', '互动起壶 / 收水'],
  cart: ['E 发车 · W 加速 · S 制动', '互动发车 · 上推加速 · 下拉制动'],
  whale: ['E 启程 · A/D 转向 · W/S 调速', '互动启程 · 左右转向 · 上下调速'],
  bloom: ['A/D 左右 · W/S 升降', '摇杆左右移动、上下升降'],
  fishing: ['E 抛竿或提竿 · W 收线 · S 放线', '互动抛竿或提竿 · 上推收线 · 下拉放线'],
  echo: ['E 试听 · A 左 · W 中 · D 右', '互动试听 · 摇杆左、上、右'],
  kite: ['A/D 转向 · W/S 收放 · E 起飞', '摇杆左右转向、上下收放 · 互动起飞'],
  steerSpeedAct: ['A/D 转向 · W/S 调速 · E 下水', '摇杆转向和调速 · 互动下水'],
};

export function controlLabel(project, touch) {
  const legacy = { dream_moon: 'look', dream_balloon: 'vertical', neon_tower: 'vertical' };
  const controls = project.controls ?? legacy[project.key] ?? 'act';
  return commands[controls][touch ? 1 : 0];
}

export function awardExperience(game, project) {
  if (game.world.projects[project.key]) return 0;
  const reward = project.reward ?? 20;
  game.world.projects[project.key] = true;
  game.points += reward;
  return reward;
}
