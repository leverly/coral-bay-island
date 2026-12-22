import * as THREE from 'three';
import { applySurface } from '../core/realMaterials.js';
import { makeSignTexture } from './textures.js';

/**
 * 园区可交互点注册表。
 * 游客走近时显示屏幕提示（按 E），按 E 或点击提示即可触发。
 */
export function createInteractables() {
  const items = [];
  let active = null;
  const listeners = new Set();

  function add(item) {
    items.push(item);
    return item;
  }

  /** 每帧调用：传入玩家位置，选出范围内最近的可交互点 */
  function update(pos) {
    let best = null;
    let bestDist = Infinity;
    for (const it of items) {
      if (it.enabled === false) continue;
      const d = Math.hypot(pos.x - it.position.x, pos.z - it.position.z);
      if (d < it.radius && d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    if (best !== active) {
      active = best;
      for (const fn of listeners) fn(active);
    }
    return active;
  }

  function activate() {
    if (!active) return false;
    if (active.onUse) active.onUse(active);
    return true;
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getActive() {
    return active;
  }

  function findByKey(key) {
    return items.find((it) => it.key === key) || null;
  }

  return { add, update, activate, onChange, getActive, findByKey, items };
}

/**
 * 在场景里竖一块圆形指示牌（双面）+ 地面光圈 + 立杆。
 * 返回 marker 对象（含 group，可整体 add 到场景）。
 */
export function createMarker({
  key, x, z, y = null, height = 2.7, radius = 2.8,
  bg, fg, title, sub = '', icon = '', ring = '#fff8ea',
  onUse = null, enabled = true, signScale = 1, extraUpdater = null,
  faceYaw = null,   // 圆牌朝向（yaw，面向路径/游客来路）；null 时保持双面默认
}) {
  const groundY = y ?? 1.05;
  const group = new THREE.Group();
  group.position.set(x, groundY, z);

  // 铸铁底座、锥形杆与固定环一体车削，避免在斜坡上悬空。
  const poleMat = applySurface(new THREE.MeshStandardMaterial({ color: '#46524f', roughness: 0.54, metalness: 0.52 }), 'metal', { repeat: [1, 4], strength: 0.58 });
  const socket = height - .3 * signScale;
  const profile = [[0.145,-0.32],[0.145,0.065],[0.118,0.09],[0.085,0.105],[0.073,0.24],
    [0.08,0.25],[0.08,0.28],[0.058,0.3],[0.044,socket-0.11],[0.065,socket-0.10],[0.065,socket-0.05],[0.048,socket-0.04],[0.048,socket+.026]];
  const pole = new THREE.Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 14), poleMat);
  pole.castShadow = true;
  group.add(pole);

  // 圆牌（双面）
  const signTex = makeSignTexture({ bg, fg, title, sub, icon });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    transparent: true,
    roughness: 0.45,
    metalness: 0,
    emissive: '#ffffff',
    emissiveMap: signTex,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  // 圆牌装在一个可转向的支架上：默认面向路径方向，游客从任何方向都能看到正面
  const signPivot = new THREE.Group();
  signPivot.position.y = height + 0.32 * signScale;
  group.add(signPivot);
  const sign = new THREE.Mesh(new THREE.CircleGeometry(0.62 * signScale, 40), signMat);
  sign.position.z = 0.045;
  sign.castShadow = true;
  signPivot.add(sign);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.61 * signScale, 0.026, 8, 48),
    new THREE.MeshStandardMaterial({ color: ring, emissive: ring, emissiveIntensity: 0, roughness: 0.37, metalness: 0.55 })
  );
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.625 * signScale, 0.625 * signScale, 0.08, 48), poleMat);
  back.rotation.x = Math.PI / 2;
  signPivot.add(back);
  rim.position.z = 0.04;
  signPivot.add(rim);

  // 记录小徽章（由 main 通过 setRecord 更新，显示个人最佳/次数）
  const recordCanvas = document.createElement('canvas');
  recordCanvas.width = 512; recordCanvas.height = 128;
  const recordCtx = recordCanvas.getContext('2d');
  const recordTex = new THREE.CanvasTexture(recordCanvas);
  recordTex.colorSpace = THREE.SRGBColorSpace;
  recordTex.anisotropy = 4;
  const recordMat = new THREE.MeshBasicMaterial({ map: recordTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const recordPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.02 * signScale, 0.26 * signScale), recordMat);
  recordPlane.position.set(0, -0.86 * signScale, 0.076);
  recordPlane.visible = false;
  signPivot.add(recordPlane);
  function drawRecord(lines) {
    if (!lines || !lines.length) { recordPlane.visible = false; return; }
    recordCtx.clearRect(0, 0, 512, 128);
    // 小票券底
    recordCtx.fillStyle = 'rgba(44,30,18,0.88)';
    recordCtx.strokeStyle = 'rgba(255,214,140,0.75)';
    recordCtx.lineWidth = 5;
    recordCtx.beginPath();
    if (recordCtx.roundRect) recordCtx.roundRect(6, 10, 500, 108, 26);
    else recordCtx.rect(6, 10, 500, 108);
    recordCtx.fill(); recordCtx.stroke();
    recordCtx.fillStyle = '#ffe3aa';
    recordCtx.textAlign = 'center';
    recordCtx.textBaseline = 'middle';
    const fs = lines.length > 1 ? 34 : 42;
    recordCtx.font = `bold ${fs}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
    lines.forEach((ln, i) => {
      recordCtx.fillText(ln, 256, lines.length > 1 ? 46 + i * 38 : 66);
    });
    recordTex.needsUpdate = true;
    recordPlane.visible = true;
  }
  signPivot.rotation.y = faceYaw ?? 0;

  // 用牌边反光表示已进入交互距离，不在斜坡和海面上铺悬空光盘。
  let nearby = false;
  const phase = (x * 0.7 + z * 0.3) % 6.28;
  const marker = {
    key,
    group,
    sign, signMat, rim,
    baseY: groundY,
    position: new THREE.Vector3(x, groundY, z),
    radius,
    height,
    enabled,
    onUse,
    baseSignY: 0,
    signPivot,
    setRecord(lines) { drawRecord(lines); },
    setFaceYaw(yaw) { signPivot.rotation.y = yaw; },
    update(t) {
      const p = 0.5 + 0.5 * Math.sin(t * 2.4 + phase);
      const on = marker.enabled;
      group.visible = on;
      if (!on) return;
      signMat.emissiveIntensity = nearby ? 0.30 + 0.12 * p : 0.17;
      rim.material.emissiveIntensity = nearby ? 0.45 + p * 0.45 : 0;
      // 圆牌保持固定高度与垂直，不做上下晃动/摇摆（保留呼吸式发光与地面光圈提示）
      signPivot.position.y = height + 0.32 * signScale;
      signPivot.rotation.z = 0;
      if (extraUpdater) extraUpdater(t, dt => {});
    },
    /** 平滑转向面对玩家（每帧由 main 调用） */
    trackPlayer(px, pz, dt) {
      nearby = Math.hypot(px - marker.position.x, pz - marker.position.z) < radius;
      const tx = Math.atan2(px - x, pz - z);
      const cur = signPivot.rotation.y;
      let d = tx - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      signPivot.rotation.y += d * Math.min(1, dt * 4.5);
    },
    /** 更新圆牌文字（重新生成贴图） */
    setSign({ title = marker.title || '', sub = marker.sub || '', icon = marker.icon || '' } = {}) {
      marker.title = title;
      marker.sub = sub;
      marker.icon = icon;
      const tex = makeSignTexture({ bg, fg, title, sub, icon });
      signMat.map = tex;
      signMat.emissiveMap = tex;
      signMat.needsUpdate = true;
    },
  };

  return marker;
}
