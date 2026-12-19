import { heightAt } from './terrain.js';
import { LAYOUT } from './layout.js';
import { ADMISSION, entranceToWorld, getEntranceSpawn } from './entrance.js';
import { zoneIdAt } from './zoneMap.js';
import { createInteractables, createMarker } from '../../shared/world/interactables.js';

/* ================================================================== */
/*  岛屿交互点：指示牌 + 触发回调                                       */
/* ================================================================== */

export function createIslandInteractables(scene, world, onAction, { zone = null, inter: sharedInter = null } = {}) {
  const inter = sharedInter || createInteractables();
  const markers = [];
  const markerUpdaters = [];

  function addMarker(cfg, action) {
    // 按区域创建属于本区域的交互圆牌
    if (zone && zoneIdAt(cfg.x, cfg.z) !== zone) return null;
    const m = createMarker({
      ...cfg,
      onUse: () => onAction(cfg.key, action, cfg),
    });
    // 传给 marker 用于提示文案
    m.title = cfg.title;
    m.sub = cfg.sub;
    m.icon = cfg.icon;
    if (cfg.facility) m.facility = cfg.facility;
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
    title: '摩托艇大赛', sub: '按 E 登艇 · 手动驾驶',
  }, 'jetski');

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

  /* ---- 中央广场能力补给点：复用东侧小吃亭，购买食物恢复行走体力 ---- */
  addMarker({
    key: 'energy-shop', facility: 'energy', x: 5.4, z: 8.85, y: heightAt(5.4, 8.85), height: 2.45, radius: 2.6, signScale: 0.96,
    bg: '#2c9a68', fg: '#f4fff1', ring: '#9affb2', icon: '🍙',
    title: '能力补给点', sub: '20 点 · 按 E 购买食物',
  }, 'energy-shop');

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
