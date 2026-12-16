import * as THREE from 'three';
import { LAYOUT } from '../world/layout.js';
import { heightAt } from '../world/terrain.js';
import { ADMISSION, entranceToWorld, getEntranceSpawn } from '../world/entrance.js';

/* ================================================================== */
/*  开场镜头：海岛全景 → 逐步推近 → 落到入口沙滩                        */
/*  - 纯 3D 镜头运动，无任何文字/界面                                    */
/* ================================================================== */

const DURATION = 7.4; // 秒（收紧节奏，低太阳开场）

export function createOpeningShot() {
  const spawn = getEntranceSpawn();
  const [archX, archZ] = entranceToWorld(ADMISSION.pathLx, 0);
  const archEyeY = heightAt(archX, archZ) + 2.9;
  const spawnEyeY = heightAt(spawn.x, spawn.z) + 1.68;
  // 步行起始视角（最终一帧必须和第一人称视角重合，避免切换时跳变）
  const eye = new THREE.Vector3(spawn.x, spawnEyeY, spawn.z);
  const fwd = new THREE.Vector3(
    -Math.sin(spawn.yaw) * Math.cos(spawn.pitch),
    Math.sin(spawn.pitch),
    -Math.cos(spawn.yaw) * Math.cos(spawn.pitch)
  );
  const finalLook = eye.clone().addScaledVector(fwd, 14);
  const prePos = eye.clone().addScaledVector(fwd, -3.6);
  prePos.y += 1.5;

  // 旅行路径：低太阳渐高的逆光全景 → 掠海而降 → 穿过入口拱门落到沙滩
  const posCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(96, 52, 116),
    new THREE.Vector3(78, 42, 98),
    new THREE.Vector3(58, 30, 78),
    new THREE.Vector3(38, 15, 52),
    prePos,
    eye.clone(),
  ], false, 'centripetal', 0.5);

  // 视线目标：迎着低太阳看岛 → 摩天轮与游乐区 → 入口拱门 → 第一人称朝向
  const lookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-22, 10, -20),
    new THREE.Vector3(-12, 8, -6),
    new THREE.Vector3(-2, 6, 6),
    new THREE.Vector3(8, 4, 20),
    new THREE.Vector3(archX, archEyeY - 0.4, archZ),
    finalLook,
  ], false, 'centripetal', 0.5);

  const fovKey = [
    [0, 40],
    [0.35, 44],
    [0.7, 52],
    [1, 62],
  ];

  let time = 0;
  let active = false;
  let done = false;
  let skipped = false;
  const _pos = new THREE.Vector3();
  const _look = new THREE.Vector3();
  const _tmp = new THREE.Vector3();

  // 开场前先摆到全景起点
  function applyAt(u) {
    const k = Math.min(1, Math.max(0, u));
    posCurve.getPointAt(k, _pos);
    lookCurve.getPointAt(k, _look);
    return { pos: _pos, look: _look };
  }

  function fovAt(u) {
    for (let i = 1; i < fovKey.length; i++) {
      if (u <= fovKey[i][0]) {
        const [u0, f0] = fovKey[i - 1];
        const [u1, f1] = fovKey[i];
        const t = (u - u0) / (u1 - u0 || 1);
        return f0 + (f1 - f0) * t;
      }
    }
    return fovKey[fovKey.length - 1][1];
  }

  function applyCamera(camera, u) {
    const { pos, look } = applyAt(u);
    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    camera.fov = fovAt(u);
    camera.updateProjectionMatrix();
  }

  /** 仅摆好全景初始机位（不推进时间） */
  function poseInitial(camera) {
    applyCamera(camera, 0);
  }

  /** 加载遮罩消失后开始计时 */
  function begin() {
    if (done) return;
    active = true;
    time = 0;
  }

  function skip() {
    if (done) return;
    skipped = true;
  }

  function update(dt, camera) {
    if (done) return true;
    if (skipped) {
      done = true;
      active = false;
      return true;
    }
    if (!active) {
      poseInitial(camera);
      return false;
    }
    time = Math.min(DURATION, time + dt);
    const raw = time / DURATION;
    // 缓入缓出：前半段缓慢推进，后半段加速贴近入口，结尾收稳
    const u = raw < 0.5
      ? 2 * raw * raw
      : 1 - Math.pow(-2 * raw + 2, 2) / 2;
    applyCamera(camera, u);
    // 推近途中轻微横向漂移 + 类似手持的细碎呼吸，画面更生动
    const sway = Math.sin(raw * Math.PI * 1.4) * (1 - raw) * 0.55;
    _tmp.set(1, 0, 0).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(_tmp, sway);
    const breathe = (1 - raw * 0.5) * 0.05;
    camera.rotateZ(Math.sin(time * 0.9) * 0.006 * breathe * 10);
    camera.rotateX(Math.sin(time * 1.3 + 0.7) * 0.004 * breathe * 10);
    camera.position.y += Math.sin(time * 1.1) * 0.12 * (1 - raw * 0.6);
    if (time >= DURATION) {
      done = true;
      active = false;
      return true;
    }
    return false;
  }

  return {
    poseInitial,
    begin,
    skip,
    update,
    get active() { return active; },
    get done() { return done; },
    duration: DURATION,
    get progress() { return time / DURATION; },
    /** 调试用：直接跳到某一进度 */
    seek(u, camera) { applyCamera(camera, u); },
  };
}
