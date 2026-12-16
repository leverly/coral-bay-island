import * as THREE from 'three';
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

  const poleMat = new THREE.MeshStandardMaterial({ color: '#3b4250', roughness: 0.5, metalness: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, height, 8), poleMat);
  pole.position.y = height / 2;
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
  sign.position.y = 0;
  sign.castShadow = true;
  signPivot.add(sign);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.63 * signScale, 0.06, 8, 40),
    new THREE.MeshStandardMaterial({ color: ring, roughness: 0.35, metalness: 0.2, emissive: ring, emissiveIntensity: 0.15 })
  );
  rim.position.y = 0;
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
  recordPlane.position.set(0, -0.86 * signScale, 0.03);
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

  // 地面光圈
  const ringGeo = new THREE.RingGeometry(radius - 0.32, radius - 0.14, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.position.y = 0.14;
  groundRing.renderOrder = 3;
  group.add(groundRing);

  const discGeo = new THREE.CircleGeometry(radius - 0.32, 40);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.1, depthWrite: false });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.y = 0.13;
  disc.renderOrder = 3;
  group.add(disc);

  const phase = (x * 0.7 + z * 0.3) % 6.28;
  const marker = {
    key,
    group,
    sign, signMat, rim,
    groundRing, ringMat, discMat,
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
      ringMat.opacity = 0.3 + 0.4 * p;
      signMat.emissiveIntensity = 0.25 + 0.25 * p;
      signPivot.position.y = height + 0.32 * signScale + Math.sin(t * 1.8 + phase) * 0.06;
      signPivot.rotation.z = Math.sin(t * 1.1 + phase) * 0.03;
      if (extraUpdater) extraUpdater(t, dt => {});
    },
    /** 平滑转向面对玩家（每帧由 main 调用） */
    trackPlayer(px, pz, dt) {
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
