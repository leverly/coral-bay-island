import * as THREE from 'three';
import { buildWorld } from './scene/buildWorld.js';
import { createAtmosphere } from './scene/atmosphere.js';
import { createVisitor, createIslandInteractables, getVisitorSpawn } from './visitor/visitor.js';
import { createJetSkiRide, createWheelRide, createCoasterRide, createCarouselRide, createPendulumRide, createShipRide, createSpeedFx, createSunChaseRide, createSunwakeFx } from './visitor/rides.js';
import { SUN } from './rides/sunChaseSim.js';
import { createSunChaseHud } from './rides/sunChaseHud.js';
import { createGameState } from './game/state.js';
import { createCollectibles } from './game/collectibles.js';
import { createSfx } from './game/audio.js';
import { createPointsHud } from './game/pointsHud.js';
import {
  TICKET_PRICE, STARTING_POINTS, GIFT_MIN_POINTS, RIDE_COSTS,
  STAR_POINTS, STAR_BONUS_ALL, GREET_POINTS,
} from './game/economy.js';
import { makeAdmissionRule } from './world/entrance.js';
import { LAYOUT } from './world/layout.js';
import { createOpeningShot } from './scene/openingShot.js';
import { createPost } from './scene/post.js';
import { createSettingsUI } from './ui/settingsUI.js';
import { createCarpetFx } from './game/ambientAudio.js';
import { surfaceAt } from './game/surface.js';

/* ================================================================== */
/*  渲染器                                                             */
/* ================================================================== */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true; // 每 2 帧更新一次阴影（静态场景节省开销）
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

/* ================================================================== */
/*  WebGL 上下文丢失保护                                               */
/* ================================================================== */
let contextLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  console.warn('[park] WebGL context lost');
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  location.reload();
}, false);

/* ================================================================== */
/*  场景与相机                                                         */
/* ================================================================== */
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe9ff');

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 900);
camera.position.set(0, 40, 60);

/* ================================================================== */
/*  构建世界                                                           */
/* ================================================================== */
const world = buildWorld(scene);
world.crowd.userData.camera = camera;
const race = world.race;
const atmosphere = createAtmosphere(scene, world.sky, world.water, renderer);
const post = createPost(renderer, scene, camera);

scene.traverse((obj) => {
  if (obj.isPointLight) atmosphere.registerNightLight(obj, obj.intensity, 'light');
  if (obj.isMesh && obj.material && obj.material.emissive && obj.material.emissiveIntensity > 0.5) {
    if (!obj.userData.noNightBoost) {
      const name = obj.name || '';
      const parentName = obj.parent?.name || '';
      if (name !== 'lamp' && parentName !== 'lighthouse' && parentName !== 'ferrisWheel') {
        atmosphere.registerNightLight(obj.material, obj.material.emissiveIntensity, 'emissive');
      }
    }
  }
});

/* ================================================================== */
/*  控制器 / 交互 / 收集物 / 音效                                        */
/* ================================================================== */
const visitor = createVisitor();
visitor.attach(camera);
if (world.palms?.userData?.palmSpots) {
  visitor.addObstacles?.(world.palms.userData.palmSpots.map((p) => [p.x, p.z, 0.34]));
}
const speedFx = createSpeedFx(scene);
const sunwakeFx = createSunwakeFx(scene);
const jetRide = createJetSkiRide(race);
const wheelRide = createWheelRide(world.wheel);
const coasterRide = createCoasterRide(world.coaster);
const carouselRide = createCarouselRide(world.carousel);
const pendulumRide = createPendulumRide(world.pendulum);
const shipRide = createShipRide(world.pirateShip);
const sunChase = world.sunChase;
sunChase.setDisplay(false);
const sunRide = createSunChaseRide(sunChase);
let sunBest = 0;
let sunResultShown = false;
const sunHud = createSunChaseHud({
  onRetry: () => {
    if (mode !== 'sunwake') return;
    if (!chargeRide('sunwake')) return;
    sunResultShown = false;
    sunRide.retry();
    sunHud.hideCard();
  },
  onExit: () => { if (mode === 'sunwake') exitRideToWalk(); },
});
sunHud.setCourseLen(sunChase.length);

const interact = createIslandInteractables(scene, world, onMarkerAction);

const sfx = createSfx();
const ambient = createCarpetFx();
const settingsUI = createSettingsUI({
  atmosphere,
  onVolume: (v) => { sfx.setVolume?.(v); ambient.setVolume?.(v); },
  onSensitivity: (v) => visitor.setLookSensitivity?.(v),
  onQuality: (q) => { qualityLevel = q; applyQuality(); },
  onMusic: (on) => ambient.setMusic?.(on),
});
const gameState = createGameState();
const G = gameState.data;
const collectibles = createCollectibles(scene, G.collected, onStarPickup);
const pointsHud = createPointsHud();
const festival = { lit: false, glow: 0 };
const entranceComplex = world.entranceComplex;
const openingShot = createOpeningShot();

/* ---- 设施圆牌个人记录 ---- */
const RIDE_MARKER_KEYS = ['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship', 'sunwake'];
const ALL_RIDE_KEYS = RIDE_MARKER_KEYS;
function formatRecord(key) {
  const r = G.records?.[key] || {};
  if (key === 'coaster') {
    if (!r.rides) return ['未体验 · 按 E 上车'];
    return [`最高 ${Math.round(r.bestKmh || 0)} km/h · ×${r.rides}`];
  }
  if (key === 'sunwake') {
    const best = Math.max(Number(r.best) || 0, Number(G.sunChase?.best) || 0);
    if (!best) return [r.runs ? `${r.runs} 次航行` : '未挑战 · 按 E 起飞'];
    return [`最高 ${Math.round(best).toLocaleString()} 分 · 日核 ${r.bestCores || 0}/3`];
  }
  if (key === 'jetski') {
    if (!r.rides) return ['未参赛 · 按 E 登艇'];
    const t = r.bestTime != null ? `${Number(r.bestTime).toFixed(1)}s` : '';
    return [`最佳 ${r.bestPlace ? `第${r.bestPlace}名` : ''} ${t} · ×${r.rides}`.trim()];
  }
  if (key === 'pendulum' || key === 'ship') {
    if (!r.rides) return ['未体验 · 按 E 登乘'];
    return [`最高刺激 ${Math.round((r.bestExcite || 0) * 100)}% · ×${r.rides}`];
  }
  if (!r.rides) return ['未体验 · 按 E 登乘'];
  return [`乘坐 ${r.rides} 次`];
}
function refreshMarkerRecords() {
  for (const key of RIDE_MARKER_KEYS) {
    const m = interact.inter.findByKey(key);
    if (!m) continue;
    const lines = formatRecord(key);
    m.setRecord(lines);
  }
}
// 圆牌副标题：票价 + 状态（未购买门票时提示先购票）
const RIDE_SUB = {
  jetski: { title: '摩托艇大赛', sub: '按 E 登艇出发', icon: '⚡', bg: '#ffd166', fg: '#7a2c14', ring: '#ffd166' },
  sunwake: { title: '逐晖航线', sub: '按 E 起飞穿环', icon: '🌅', bg: '#0c6ea8', fg: '#fff3c4', ring: '#7ff6ff' },
  wheel: { title: '珊瑚之眼', sub: '按 E 乘摩天轮', icon: '🎡', bg: '#2ec4b6', fg: '#f4fffd', ring: '#6fe6d8' },
  coaster: { title: '飞龙过山车', sub: '按 E 上车 · 第一人称', icon: '🎢', bg: '#ff6b5e', fg: '#fff8ea', ring: '#ffb3a8' },
  carousel: { title: '梦幻旋转木马', sub: '按 E 骑上木马', icon: '🎠', bg: '#ff8a5b', fg: '#fff8ea', ring: '#ffd0a8' },
  pendulum: { title: '疯狂大摆锤', sub: '按 E 挑战极速摆荡', icon: '⚡', bg: '#7d5cf5', fg: '#fff8ea', ring: '#c9b8ff' },
  ship: { title: '黑珍珠海盗船', sub: '按 E 登船出海', icon: '🏴‍☠️', bg: '#c0392b', fg: '#ffe9b0', ring: '#ffb3a0' },
};
function refreshRideSubtitles() {
  for (const key of RIDE_MARKER_KEYS) {
    const m = interact.inter.findByKey(key);
    const cfg = RIDE_SUB[key];
    if (!m || !cfg) continue;
    const cost = RIDE_COSTS[key] || 0;
    const locked = !G.ticket;
    const sub = locked ? `需先购票 · ${cost} 点` : `${cost} 点 · ${cfg.sub.replace('按 E ', '')}`;
    m.setSign({ title: cfg.title, sub, icon: cfg.icon });
  }
}
refreshMarkerRecords();

// 点数初始化：首次进入 300 点；若余额不足以买票，园方补足到 GIFT_MIN_POINTS，避免卡关
if (!G.ticket) {
  if (!(G.points > 0)) G.points = STARTING_POINTS;
  if (G.points < GIFT_MIN_POINTS) G.points = GIFT_MIN_POINTS;
}
G.points = Math.max(0, Math.round(Number(G.points) || 0));
gameState.save();
pointsHud.set(G.points, G.ticket);

// 验票围栏：未购票或不在闸口开口处不能穿入围栏线
visitor.setMoveRule(makeAdmissionRule(() => !!G.ticket));

function refreshEntryState(instant = true) {
  pointsHud.set(G.points, G.ticket);
  entranceComplex.setOpen(!!G.ticket, instant);
  const ticketMarker = interact.inter.findByKey('ticket');
  if (ticketMarker) {
    if (G.ticket) ticketMarker.setSign({ title: '售票处', sub: '已购票 · 入园畅玩', icon: '🎫' });
    else ticketMarker.setSign({ title: '售票处', sub: `${TICKET_PRICE} 点 · 按 E 购票`, icon: '🎫' });
  }
}
refreshEntryState();
refreshRideSubtitles();
refreshGuideBoard();
if (G.finaleDone) { festival.lit = true; applyFestivalLights(true); }

/* ================================================================== */
/*  模式：进入即第一人称步行                                            */
/* ================================================================== */
let qualityLevel = 'high';
// 自适应分辨率：低帧时逐级降 DPR，高帧时缓慢恢复（滑动手动设置除外）
const adaptive = {
  enabled: true,
  base: Math.min(window.devicePixelRatio, 2),
  current: Math.min(window.devicePixelRatio, 2),
  min: 0.7,
  acc: 0, frames: 0, cooldown: 0,
};
function updateAdaptive(rawDt) {
  if (!adaptive.enabled || qualityLevel === 'low') return;
  adaptive.acc += rawDt;
  adaptive.frames++;
  adaptive.cooldown -= rawDt;
  if (adaptive.frames >= 45) {
    const avg = adaptive.acc / adaptive.frames;
    adaptive.acc = 0; adaptive.frames = 0;
    if (adaptive.cooldown <= 0) {
      if (avg > 1 / 42 && adaptive.current > adaptive.min) {
        adaptive.current = Math.max(adaptive.min, adaptive.current - 0.15);
        renderer.setPixelRatio(adaptive.current);
        onResize();
        adaptive.cooldown = 2.5;
      } else if (avg < 1 / 56 && adaptive.current < adaptive.base) {
        adaptive.current = Math.min(adaptive.base, adaptive.current + 0.1);
        renderer.setPixelRatio(adaptive.current);
        onResize();
        adaptive.cooldown = 2.5;
      }
    }
  }
}
let mode = 'opening'; // opening | walk | jetski | wheel | coaster | carousel | pendulum | ship | sunwake
let enterBlend = null;
let exitBlend = null;
let coasterNotified = false;
const rideGoalDone = new Set();
const RIDE_MODES = new Set(['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship', 'sunwake']);
const isRideMode = (m) => RIDE_MODES.has(m);

function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function beginBlend(dur) {
  enterBlend = { t: 0, dur, fromPos: camera.position.clone(), fromQuat: camera.quaternion.clone(), fromFov: camera.fov };
}
function beginExitBlend(dur = 0.55) {
  exitBlend = { t: 0, dur, fromPos: camera.position.clone(), fromQuat: camera.quaternion.clone(), fromFov: camera.fov };
}

/** 开始步行（初始进入 + 骑乘结束返回） */
function enterWalk(spawn = null) {
  if (isRideMode(mode)) endAnyRide(false);
  rideGoalDone.clear();
  coasterNotified = false;
  const fromOpening = mode === 'opening' || mode === 'none';
  mode = 'walk';
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  visitor.setActive(true);
  const sp = spawn || getVisitorSpawn();
  visitor.teleport(sp.x, sp.z, sp.yaw, sp.pitch || 0);
  interact.setVisible(true);
  interact.inter.update(visitor.visitor.pos);
  camera.fov = 62;
  camera.updateProjectionMatrix();
  refreshEntryState();
  refreshMarkerRecords();
  pointsHud.show(true);
  if (fromOpening) {
    // 开场镜头最后一帧已与步行视角重合，直接接管，不做混合
    visitor.snap(camera);
    enterBlend = null;
  } else {
    beginBlend(0.6);
  }
}

function endAnyRide(resetRace = true) {
  if (jetRide.state.active) {
    jetRide.stop();
    if (resetRace) race.endPlayerRide();
  }
  if (wheelRide.state.active) wheelRide.stop();
  if (coasterRide.state.active) coasterRide.stop();
  if (carouselRide.state.active) carouselRide.stop();
  if (pendulumRide.state.active) pendulumRide.stop();
  if (shipRide.state.active) shipRide.stop();
  if (sunRide.state.active) { sunRide.stop(); sunHud.hide(); }
  speedFx.setState(0, false);
}

function buyTicket() {
  if (G.ticket) {
    sfx.click();
    return true;
  }
  if (mode !== 'walk') return false;
  if (G.points < TICKET_PRICE) {
    sfx.deny();
    pointsHud.flashFail();
    return false;
  }
  G.points -= TICKET_PRICE;
  G.ticket = true;
  gameState.save();
  sfx.ticket();
  sfx.gate();
  refreshEntryState(false);
  refreshRideSubtitles();
  pointsHud.pulseGain();
  return true;
}

function chargeRide(kind) {
  const cost = RIDE_COSTS[kind] || 0;
  if (cost <= 0) return true;
  if (G.points < cost) {
    // 点数不足：拒绝登乘，角标抖动提示
    sfx.deny();
    pointsHud.flashFail();
    return false;
  }
  G.points -= cost;
  G.paidRides = (G.paidRides || 0) + 1;
  gameState.save();
  pointsHud.set(G.points, G.ticket);
  return true;
}

function startRide(kind) {
  if (mode !== 'walk') return;
  if (!chargeRide(kind)) return;
  rideGoalDone.delete(kind);
  coasterNotified = false;
  sfx.click();
  visitor.setActive(false);
  if (document.pointerLockElement === canvas || document.pointerLockElement === document.body) document.exitPointerLock?.();
  if (kind === 'jetski') {
    mode = 'jetski';
    race.beginPlayerRide();
    jetRide.start(() => {});
  } else if (kind === 'wheel') {
    mode = 'wheel';
    wheelRide.start(() => {});
  } else if (kind === 'coaster') {
    mode = 'coaster';
    coasterRide.start(() => {});
  } else if (kind === 'carousel') {
    mode = 'carousel';
    carouselRide.start(() => {});
  } else if (kind === 'pendulum') {
    mode = 'pendulum';
    pendulumRide.start(() => {});
  } else if (kind === 'ship') {
    mode = 'ship';
    shipRide.start(() => {});
  } else if (kind === 'sunwake') {
    mode = 'sunwake';
    sunResultShown = false;
    let lsBest = 0;
    try { lsBest = parseInt(localStorage.getItem(SUN.bestKey), 10) || 0; } catch { /* ignore */ }
    const recSun = G.records?.sunwake?.best || 0;
    sunBest = Math.max(Number(G.sunChase?.best) || 0, lsBest, sunBest, recSun);
    sunRide.start(() => {
      sunHud.show();
      sunHud.showToast('逐晖航线：A/D 或 ←/→ 转向 · 按住 空格/Shift/鼠标左键 冲刺 · 穿青环、撞红礁、集日核 · R 返回海滩', 6000);
    });
  }
  document.body.classList.remove('mode-walk');
  document.body.classList.add('mode-riding');
  if (interact.inter.getActive()) interact.inter.update({ x: 1e9, z: 1e9 });
  beginBlend(0.85);
}

function exitRideToWalk() {
  if (mode === 'walk') return;
  const prev = mode;
  rideGoalDone.delete(prev);
  coasterNotified = false;
  let spawn = null;
  if (prev === 'jetski') spawn = { x: 8.9, z: 30.0, yaw: 0.35 };
  else if (prev === 'wheel') spawn = { x: -17.4, z: 8.0, yaw: -1.54 };
  else if (prev === 'coaster') spawn = { x: 8.4, z: 0.8, yaw: 2.35 };
  else if (prev === 'carousel') spawn = { x: -8.9, z: -12.0, yaw: 0.9 };
  else if (prev === 'pendulum') spawn = { x: 1.1, z: -14.5, yaw: 0.1 };
  else if (prev === 'ship') spawn = { x: 4.9, z: -18.4, yaw: 0.05 };
  else if (prev === 'sunwake') spawn = { x: 38.0, z: 13.4, yaw: -0.9 };
  endAnyRide(true);
  mode = 'walk';
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  visitor.teleport(spawn.x, spawn.z, spawn.yaw, 0);
  visitor.setActive(true);
  interact.setVisible(true);
  interact.inter.update(visitor.visitor.pos);
  camera.fov = 62;
  camera.updateProjectionMatrix();
  beginExitBlend(0.55);
}

/** 一轮设施体验完成：自动返回步行 */
function finishRide(rideId) {
  if (rideGoalDone.has(rideId)) return;
  rideGoalDone.add(rideId);
  exitRideToWalk();
  completeRide(rideId);
}

function onMarkerAction(key, action) {
  if (mode !== 'walk') return;
  if (key === 'ticket') {
    buyTicket();
  } else if (key === 'jetski' || key === 'wheel' || key === 'coaster' || key === 'carousel' || key === 'pendulum' || key === 'ship' || key === 'sunwake') {
    startRide(key);
  } else if (action === 'wish') {
    sfx.pickup();
  }
}

/* ================================================================== */
/*  公园完成度暗线（无弹窗，由世界自己回应）                             */
/*  - 7 座设施体验印章 + 12 颗海星 + 灯塔亮起                          */
/*  - 导览板地图实时盖章；全部完成触发“日落庆典”：全园灯光变亮 + 红霞 */
/* ================================================================== */
function completionSnapshot() {
  const done = new Set();
  for (const k of ALL_RIDE_KEYS) {
    const r = G.records?.[k];
    if (r && (r.rides > 0 || (k === 'sunwake' && (r.runs > 0 || r.best > 0))) || G.rides?.[k]) done.add(k);
  }
  return { done, stars: G.collected.length, total: ALL_RIDE_KEYS.length };
}
function refreshGuideBoard() {
  const board = world.guides?.userData?.board;
  if (board?.userData?.setCompletion) board.userData.setCompletion(completionSnapshot());
}
function checkParkCompletion() {
  const snap = completionSnapshot();
  refreshGuideBoard();
  const allRides = snap.done.size >= snap.total;
  const allStars = snap.stars >= collectibles.total;
  if (G.finaleDone) {
    applyFestivalLights(true);
    return;
  }
  if (allRides && allStars) {
    G.finaleDone = true;
    gameState.save();
    applyFestivalLights(false);
    festival.lit = true;
    sfx.fanfare?.();
    // 不弹窗：只在世界里点亮灯塔/灯串并让天空短暂染成日落色
    settingsUI?.showToast?.('珊瑚湾的灯光为你亮起', 3200);
  }
}
// 日落庆典：把夜间灯光基线整体抬高一档（永久生效，可在设置里切时段观察）
function applyFestivalLights(instant) {
  if (!G.finaleDone) return;
  for (const item of atmosphere.nightLights) {
    if (item.kind === 'light') item.base = Math.max(item.base, 1.6);
    else if (item.kind === 'emissive') item.base = Math.max(item.base, 1.2);
  }
  if (!instant && atmosphere.getTime() === 'golden') {
    // 庆典瞬间给一点时段变化，再回到 golden 让灯光更明显
    festival.glow = 1;
  }
}
/* ================================================================== */
/*  游戏结算                                                            */
/* ================================================================== */
function completeRide(rideId) {
  sfx.reward();
  if (!G.rides[rideId]) G.rides[rideId] = true;
  const rec = G.records[rideId] || (G.records[rideId] = { rides: 0 });
  rec.rides = (rec.rides || 0) + 1;
  if (rideId === 'coaster') {
    rec.bestKmh = Math.max(rec.bestKmh || 0, coasterRide.state.peakKmh || 0);
    rec.bestTime = Math.max(rec.bestTime || 0, coasterRide.state.timeRiding || 0);
  } else if (rideId === 'pendulum') {
    rec.bestExcite = Math.max(rec.bestExcite || 0, pendulumRide.state.excite || 0);
  } else if (rideId === 'ship') {
    rec.bestExcite = Math.max(rec.bestExcite || 0, shipRide.state.excite || 0);
  } else if (rideId === 'jetski') {
    rec.bestTime = (rec.bestTime == null || (race.state.playerTime && race.state.playerTime < rec.bestTime)) ? race.state.playerTime : rec.bestTime;
    rec.bestPlace = (rec.bestPlace == null || (race.state.playerPlace && race.state.playerPlace < rec.bestPlace)) ? race.state.playerPlace : rec.bestPlace;
  }
  gameState.save();
  refreshMarkerRecords();
  checkParkCompletion();
  pointsHud.set(G.points, G.ticket);
}

function onStarPickup(index) {
  if (G.collected.includes(index)) return;
  G.collected.push(index);
  G.points += STAR_POINTS;
  sfx.pickup();
  if (G.collected.length >= collectibles.total) {
    G.points += STAR_BONUS_ALL;
    sfx.collectAll();
  }
  gameState.save();
  pointsHud.set(G.points, G.ticket);
  pointsHud.pulseGain();
  checkParkCompletion();
}

const greetedPeople = new WeakSet();
world.crowd.userData.onPlayerGreet = (person) => {
  if (person && greetedPeople.has(person)) return;
  if (person) greetedPeople.add(person);
  G.greets += 1;
  G.points += GREET_POINTS;
  sfx.click();
  gameState.save();
  pointsHud.set(G.points, G.ticket);
};

/* ================================================================== */
/*  输入：键盘 / 鼠标视角（拖拽或指针锁定）                              */
/* ================================================================== */
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP') {
    settingsUI.toggle();
    return;
  }
  if (e.code === 'KeyT' && mode !== 'opening') {
    const name = atmosphere.cycleTime();
    settingsUI.syncTime();
    settingsUI.showToast(`时段：${atmosphere.getTimeLabel()}`);
    return;
  }
  if (mode === 'opening') {
    openingShot.skip();
    return;
  }
  if (e.code === 'KeyR') {
    if (isRideMode(mode)) exitRideToWalk();
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (mode === 'walk' && interact.inter.getActive()) { interact.inter.activate(); return; }
  }
  if (e.code === 'Space' && mode === 'walk') {
    e.preventDefault();
    if (visitor.jump()) sfx.click();
    return;
  }
  if (mode === 'walk') {
    if (WALK_KEYS.has(e.code)) {
      visitor.setKey(e.code, true);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
    return;
  }
  if (mode === 'jetski') {
    if (jetRide.setKey(e.code, true)) {
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
  }
  if (mode === 'sunwake') {
    if (sunRide.setKey(e.code, true)) {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }
  }
});
window.addEventListener('keyup', (e) => {
  if (mode === 'walk') visitor.setKey(e.code, false);
  if (mode === 'jetski') jetRide.setKey(e.code, false);
  if (mode === 'sunwake') sunRide.setKey(e.code, false);
});
window.addEventListener('blur', () => {
  visitor.clearKeys();
  jetRide.clearKeys();
  sunRide.clearKeys();
  sunRide.setBoostOverride(false);
});

let dragging = false, lastX = 0, lastY = 0;
function firstPersonActive() { return mode === 'walk' || isRideMode(mode); }
function applyLook(dx, dy) {
  if (mode === 'walk') visitor.addLook(dx, dy);
  else if (mode === 'jetski') jetRide.addLook(dx, dy);
  else if (mode === 'wheel') wheelRide.addLook(dx, dy);
  else if (mode === 'coaster') coasterRide.addLook(dx, dy);
  else if (mode === 'carousel') carouselRide.addLook(dx, dy);
  else if (mode === 'pendulum') pendulumRide.addLook(dx, dy);
  else if (mode === 'ship') shipRide.addLook(dx, dy);
  else if (mode === 'sunwake') sunRide.addLook(dx, dy);
}

canvas.addEventListener('pointerdown', (e) => {
  if (mode === 'opening') { openingShot.skip(); return; }
  if (!firstPersonActive()) return;
  if (e.pointerType === 'mouse' && e.button === 0 && document.pointerLockElement !== canvas) {
    // 桌面端：点击画面锁定鼠标，之后移动鼠标直接环视
    try {
      const pl = canvas.requestPointerLock?.();
      if (pl && typeof pl.catch === 'function') pl.catch(() => {});
    } catch { /* ignore */ }
  }
  if (mode === 'sunwake' && e.pointerType === 'mouse' && e.button === 0) sunRide.setBoostOverride(true);
  dragging = true;
  lastX = e.clientX; lastY = e.clientY;
}, { capture: true });

window.addEventListener('pointermove', (e) => {
  if (!firstPersonActive() || !dragging) return;
  if (document.pointerLockElement === canvas) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  applyLook(dx, dy);
});
window.addEventListener('pointerup', () => {
  dragging = false;
  if (mode === 'sunwake') sunRide.setBoostOverride(false);
});
window.addEventListener('pointercancel', () => {
  dragging = false;
  if (mode === 'sunwake') sunRide.setBoostOverride(false);
});
document.addEventListener('mousemove', (e) => {
  if (!firstPersonActive()) return;
  if (document.pointerLockElement === canvas) applyLook(e.movementX, e.movementY);
});

/* ================================================================== */
/*  触屏摇杆                                                            */
/* ================================================================== */
const touchJoy = { active: false, x: 0, y: 0, running: false, wasActive: false, pointerId: null, cx: 0, cy: 0 };
function setupTouchUI() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const ui = document.createElement('div');
  ui.className = 'touch-ui';
  const joy = document.createElement('div');
  joy.className = 'touch-joy';
  const knob = document.createElement('div');
  knob.className = 'touch-joy__knob';
  joy.appendChild(knob);
  ui.appendChild(joy);
  const btns = document.createElement('div');
  btns.className = 'touch-btns';
  btns.innerHTML = `
    <button class="touch-btn touch-btn--act" id="touch-act">互动</button>
    <button class="touch-btn touch-btn--run" id="touch-run">奔跑</button>`;
  ui.appendChild(btns);
  document.body.appendChild(ui);

  const setKnob = (dx, dy) => {
    const maxR = 40;
    const len = Math.hypot(dx, dy);
    const k = len > maxR ? maxR / len : 1;
    dx *= k; dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    touchJoy.x = dx / maxR;
    touchJoy.y = -dy / maxR;
  };
  joy.addEventListener('pointerdown', (e) => {
    touchJoy.pointerId = e.pointerId;
    touchJoy.active = true;
    joy.setPointerCapture(e.pointerId);
    const r = joy.getBoundingClientRect();
    touchJoy.cx = r.left + r.width / 2; touchJoy.cy = r.top + r.height / 2;
    setKnob(e.clientX - touchJoy.cx, e.clientY - touchJoy.cy);
    e.preventDefault();
  });
  joy.addEventListener('pointermove', (e) => {
    if (!touchJoy.active || e.pointerId !== touchJoy.pointerId) return;
    setKnob(e.clientX - touchJoy.cx, e.clientY - touchJoy.cy);
  });
  const endJoy = (e) => {
    if (e.pointerId !== touchJoy.pointerId) return;
    touchJoy.active = false; touchJoy.pointerId = null;
    knob.style.transform = 'translate(0px, 0px)';
    touchJoy.x = 0; touchJoy.y = 0;
  };
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);

  document.getElementById('touch-act')?.addEventListener('click', () => {
    if (mode === 'opening') {
      openingShot.skip();
    } else if (mode === 'walk') {
      if (interact.inter.getActive()) interact.inter.activate();
      else visitor.jump();
    } else if (isRideMode(mode)) {
      exitRideToWalk();
    }
  });
  const runBtn = document.getElementById('touch-run');
  runBtn?.addEventListener('pointerdown', () => { touchJoy.running = true; runBtn.classList.add('is-on'); });
  runBtn?.addEventListener('pointerup', () => { touchJoy.running = false; runBtn.classList.remove('is-on'); });
  runBtn?.addEventListener('pointercancel', () => { touchJoy.running = false; runBtn.classList.remove('is-on'); });
}

/* ================================================================== */
/*  自适应                                                             */
/* ================================================================== */
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  post.setSize(w, h);
}
window.addEventListener('resize', onResize);

/* ================================================================== */
/*  动画循环                                                           */
/* ================================================================== */
let elapsed = 0;
let lastTime = performance.now();
const LEN = race.length;

let lastTick = performance.now();
let lastRawDt = 1 / 60;
function animate() {
  requestAnimationFrame(animate);
  lastTick = performance.now();
  const now = performance.now();
  lastRawDt = Math.min((now - lastTime) / 1000, 0.25);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  updateAdaptive(lastRawDt);
  frame(dt);
}
// 兜底：部分后台/内嵌浏览器会暂停 requestAnimationFrame，用定时器维持画面推进
setInterval(() => {
  if (performance.now() - lastTick > 140) {
    const now = performance.now();
    lastRawDt = Math.min((now - lastTime) / 1000, 0.25);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    frame(dt);
  }
}, 40);

function frame(dt) {
  if (contextLost) return;
  elapsed += dt;

  if (mode === 'opening') {
    for (const fn of world.updatables) fn(elapsed, dt);
    // 开场全景推近镜头；加载遮罩消失后开始走时间（帧间隔用未截断的真实值，低帧率下也按真实时长完成）
    const finished = openingShot.update(Math.max(dt, lastRawDt), camera);
    atmosphere.update(dt, elapsed);
    shadowTick++;
    if (shadowTick % 2 === 0) renderer.shadowMap.needsUpdate = true;
    ambient.update(dt, elapsed, { mode: 'opening' });
    post.render(dt, elapsed, atmosphere, 0);
    if (finished) enterWalk();
    return;
  }

  if (mode !== 'walk') world.crowd.userData.playerActive = false;
  for (const fn of world.updatables) fn(elapsed, dt);

  if (mode === 'jetski') {
    jetRide.update(dt, elapsed, camera);
    if (jetRide.state.phase === 'riding') {
      race.update(elapsed, dt, null);
      const rs = jetRide.state;
      const kmh = Math.round(rs.speedU * LEN * 2.9);
      const info = race.syncPlayerRide(rs.u, rs.lane, rs.speedU, kmh, rs.lapsDone);
      const speedNorm = Math.min(1, rs.speedU / 0.33);
      speedFx.setState(speedNorm, rs.nitroActive);
      _fxBack.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _fxRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _fxPos.copy(camera.position).addScaledVector(_fxBack, -2.4);
      _fxPos.y = 0.35;
      speedFx.emitSpray(_fxPos, _fxRight, _fxBack, 1 + Math.round(speedNorm * 2) + (rs.nitroActive ? 2 : 0));
      if (info.finished) {
        const prevBest = G.bestRace;
        const prevPlace = G.bestPlace;
        G.racePlayed = true;
        if (prevBest === null || race.state.playerTime < prevBest) G.bestRace = race.state.playerTime;
        if (prevPlace === null || race.state.playerPlace < prevPlace) G.bestPlace = race.state.playerPlace;
        gameState.save();
        rideGoalDone.add('jetski');
        exitRideToWalk();
        completeRide('jetski');
        if (G.bestPlace !== null && race.state.playerPlace < (prevPlace ?? 99)) { G.points += 40; gameState.save(); pointsHud.set(G.points, G.ticket); }
        else if (prevBest !== null && race.state.playerTime < prevBest) { G.points += 30; gameState.save(); pointsHud.set(G.points, G.ticket); }
      }
    }
  } else if (mode === 'wheel') {
    wheelRide.update(dt, elapsed, camera);
    race.update(elapsed, dt, null);
    if (wheelRide.state.phase === 'riding' && wheelRide.state.finished) finishRide('wheel');
  } else if (mode === 'coaster') {
    coasterRide.update(dt, elapsed, camera);
    race.update(elapsed, dt, null);
    if (coasterRide.state.phase === 'riding' && coasterRide.state.finished && !coasterNotified) {
      coasterNotified = true;
      finishRide('coaster');
    }
  } else if (mode === 'carousel') {
    carouselRide.update(dt, elapsed, camera);
    race.update(elapsed, dt, null);
    if (carouselRide.state.phase === 'riding' && carouselRide.state.finished) finishRide('carousel');
  } else if (mode === 'pendulum') {
    pendulumRide.update(dt, elapsed, camera);
    race.update(elapsed, dt, null);
    if (pendulumRide.state.phase === 'riding' && pendulumRide.state.finished) finishRide('pendulum');
  } else if (mode === 'ship') {
    shipRide.update(dt, elapsed, camera);
    race.update(elapsed, dt, null);
    if (shipRide.state.phase === 'riding' && shipRide.state.finished) finishRide('ship');
  } else if (mode === 'sunwake') {
    race.update(elapsed, dt, null);
    // 触屏：摇杆左右转向 + 奔跑键冲刺
    if (touchJoy.active) {
      sunRide.keys.left = touchJoy.x < -0.25;
      sunRide.keys.right = touchJoy.x > 0.25;
      if (touchJoy.running) sunRide.keys.boost = true;
      touchJoy.wasActive = true;
    } else if (touchJoy.wasActive) {
      sunRide.clearKeys();
      touchJoy.wasActive = false;
    }
    sunRide.update(dt, elapsed, camera);
    const sim = sunRide.sim();
    if (sim) {
      for (const e of sim.events || []) {
        if (e.type === 'gate') { sfx.gate(e.perfect); if (e.perfect) sunHud.floatText('完美穿环', '#fffbe6'); }
        else if (e.type === 'core') { sfx.core(); sunHud.floatText('日核！', '#ffdf8b'); }
        else if (e.type === 'smash') {
          sfx.smash();
          _fxBack.set(0, 0, -1).applyQuaternion(camera.quaternion);
          const bx = camera.position.x + _fxBack.x * 5, bz = camera.position.z + _fxBack.z * 5;
          sunwakeFx.emit(bx, camera.position.y - 0.6, bz, 16, 9, 0);
          sunwakeFx.emit(bx, camera.position.y - 0.6, bz, 8, 7, 3);
        }
        else if (e.type === 'graze') {
          sfx.graze();
          _fxBack.set(0, 0, -1).applyQuaternion(camera.quaternion);
          sunwakeFx.emit(camera.position.x + _fxBack.x * 3, camera.position.y - 1.0, camera.position.z + _fxBack.z * 3, 5, 5, 2);
        }
        else if (e.type === 'hit') { sfx.hit(); sunHud.flashHit(1); }
        else if (e.type === 'crash') sfx.crash();
        else if (e.type === 'energyEmpty') sunHud.showToast('能量见底，等待回升…', 1600);
        else if (e.type === 'score') sunHud.floatText(e.text, e.kind === 'core' ? '#ffdf8b' : e.kind === 'smash' ? '#ffda90' : e.kind === 'graze' ? '#ffe6ab' : '#85fff8');
        else if (e.type === 'finish') {
          if (!sunResultShown) {
            sunResultShown = true;
            const r = sim.result;
            if (r) {
              // persist best + runs
              const sc = G.sunChase || (G.sunChase = { best: 0, runs: 0, bestCores: 0 });
              sc.runs = (sc.runs || 0) + 1;
              if (r.total > (sc.best || 0)) sc.best = r.total;
              sc.bestCores = Math.max(sc.bestCores || 0, r.cores);
              sunBest = Math.max(sunBest, sc.best);
              try { if (sunBest > (parseInt(localStorage.getItem(SUN.bestKey), 10) || 0)) localStorage.setItem(SUN.bestKey, String(sunBest)); } catch { /* ignore */ }
              gameState.save();
              sunHud.update(sim, sunBest);
              sunHud.showCard(r, sunBest);
              if (r.success) sfx.fanfare(); else sfx.crash();
              const sr = G.records.sunwake || (G.records.sunwake = { best: 0, runs: 0, bestCores: 0 });
              sr.runs = (sr.runs || 0) + 1;
              sr.best = Math.max(sr.best || 0, r.total || 0);
              sr.bestCores = Math.max(sr.bestCores || 0, r.cores || 0);
              G.sunChase = { ...(G.sunChase || {}), best: Math.max(G.sunChase?.best || 0, sr.best), runs: sr.runs, bestCores: sr.bestCores };
              gameState.save();
              refreshMarkerRecords();
              if (!rideGoalDone.has('sunwake')) {
                rideGoalDone.add('sunwake');
                completeRide('sunwake');
              }
            }
          }
        }
      }
      sunHud.update(sim, sunBest);
      const speedNorm = THREE.MathUtils.clamp((sim.speed - 18) / 24, 0, 1);
      speedFx.setState(speedNorm, !!sim.boosting || sim.freeBoost > 0);
    }
  } else if (mode === 'walk') {
    race.update(elapsed, dt, null);
    visitor.update(dt, elapsed);
    if (touchJoy.active) {
      visitor.setAnalog(touchJoy.x, touchJoy.y);
      visitor.visitor.running = touchJoy.running;
      touchJoy.wasActive = true;
    } else if (touchJoy.wasActive) {
      visitor.setAnalog(0, 0);
      touchJoy.wasActive = false;
    }
    interact.update(elapsed, dt, visitor.visitor.pos);
    interact.inter.update(visitor.visitor.pos);
    // 未购票走到入口闸口前：自动售票放行（点数不足仍被围栏挡住）
    if (!G.ticket) {
      const wp = visitor.visitor.pos;
      const c = Math.cos(LAYOUT.entrance.rot), sn = Math.sin(LAYOUT.entrance.rot);
      const dx = wp.x - LAYOUT.entrance.x, dz = wp.z - LAYOUT.entrance.z;
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (lz > 0 && lz < 2.4 && lx > -1.1 && lx < 1.45) buyTicket();
    }

    world.crowd.userData.setPlayer(visitor.visitor.pos.x, visitor.visitor.pos.y, visitor.visitor.pos.z, true);
    collectibles.update(dt, elapsed, visitor.visitor.pos);
  }

  if (enterBlend) {
    enterBlend.t += dt / enterBlend.dur;
    const k = easeOutCubic(Math.min(1, enterBlend.t));
    camera.position.lerp(enterBlend.fromPos, 1 - k);
    camera.quaternion.slerp(enterBlend.fromQuat, 1 - k);
    if (enterBlend.t >= 1) enterBlend = null;
  }
  if (exitBlend) {
    exitBlend.t += dt / exitBlend.dur;
    const k = easeOutCubic(Math.min(1, exitBlend.t));
    camera.position.lerp(exitBlend.fromPos, 1 - k);
    camera.quaternion.slerp(exitBlend.fromQuat, 1 - k);
    if (exitBlend.t >= 1) exitBlend = null;
  }

  atmosphere.update(dt, elapsed);
  // 阴影节流：每 2 帧刷新一次（动态设施仍平滑；时段切换时强制刷新）
  shadowTick++;
  if (shadowTick % 2 === 0 || atmosphere._lastTime !== atmosphere.getTime()) {
    atmosphere._lastTime = atmosphere.getTime();
    renderer.shadowMap.needsUpdate = true;
  }
  if (festival.glow > 0) {
    festival.glow = Math.max(0, festival.glow - dt * 0.35);
    renderer.toneMappingExposure = atmosphere.params.exposure * (1 + festival.glow * 0.12);
  }
  _fxCamPos.copy(camera.position);
  speedFx.update(dt, elapsed, camera, (mode === 'jetski' && jetRide.state.phase === 'riding') || (mode === 'sunwake' && sunRide.state.phase === 'riding'));

  // 音效环境层 + 镜头体感
  let speedBlur = 0;
  if (mode === 'sunwake') {
    sunwakeFx.setVisible(true);
    sunwakeFx.update(dt, camera);
  } else {
    sunwakeFx.setVisible(false);
    sunwakeFx.clear();
  }
  if (mode === 'jetski' && jetRide.state.phase === 'riding') {
    const sn = Math.min(1, jetRide.state.speedU / 0.33);
    speedBlur = 0.25 + sn * 0.75 + (jetRide.state.nitroActive ? 0.35 : 0);
    applyShake(dt, Math.min(1.2, 0.25 + sn * 0.9 + (jetRide.state.nitroActive ? 0.4 : 0)), 0);
    ambient.update(dt, elapsed, { mode, speed: sn, nitro: jetRide.state.nitroActive });
  } else if (mode === 'coaster' && coasterRide.state.phase === 'riding') {
    const sn = Math.min(1, (coasterRide.state.speedKmh || 0) / 170);
    speedBlur = 0.18 + sn * 0.72;
    applyShake(dt, sn * 0.75, Math.sin(elapsed * 5.2) * 0.012 * sn);
    ambient.update(dt, elapsed, { mode, speed: sn });
  } else if (mode === 'sunwake' && sunRide.state.phase === 'riding') {
    const sim = sunRide.sim();
    const sn = sim ? Math.min(1, (sim.speed - 18) / 26) : 0;
    speedBlur = 0.15 + sn * 0.7 + (sim && sim.boosting ? 0.35 : 0);
    applyShake(dt, (sunRide.state.crashT || 0) * 1.6 + sn * 0.35, (sunRide.state.steerSmooth || 0) * 0.012);
    ambient.update(dt, elapsed, { mode, speed: sn, boost: sim && (sim.boosting || sim.freeBoost > 0) });
  } else if (mode === 'pendulum' || mode === 'ship') {
    const excite = (mode === 'pendulum' ? pendulumRide.state.excite : shipRide.state.excite) || 0;
    speedBlur = excite * 0.22;
    applyShake(dt, excite * 0.5, 0);
    ambient.update(dt, elapsed, { mode, speed: excite });
  } else if (mode === 'walk') {
    const sp = Math.min(1, visitor.visitor.speed / 11.5);
    speedBlur = sp > 0.75 ? (sp - 0.75) * 0.35 : 0;
    applyShake(dt, sp * 0.14 + Math.abs(visitor.getJumpY?.() || 0) * 0.05, 0);
    ambient.update(dt, elapsed, { mode: 'walk', speed: sp, running: visitor.running, surface: surfaceAt(visitor.visitor.pos.x, visitor.visitor.pos.z) });
  } else if (mode === 'wheel' || mode === 'carousel') {
    applyShake(dt, 0.04, 0);
    ambient.update(dt, elapsed, { mode, speed: 0.2 });
  } else {
    ambient.update(dt, elapsed, { mode });
  }

  post.render(dt, elapsed, atmosphere, speedBlur);
}

/* 镜头震动：每帧叠加在原相机位置上（相机位置已由各模式重算，不会累积） */
let shakeTime = 0;
let shadowTick = 0;
let shakeRoll = 0;
function applyShake(dt, amp, rollTarget) {
  shakeTime += dt;
  const a = Math.max(0, Math.min(1.4, amp));
  if (a > 0.001) {
    const sx = (Math.sin(shakeTime * 31.7) + Math.sin(shakeTime * 47.3 + 1.7)) * 0.5;
    const sy = (Math.sin(shakeTime * 39.1 + 0.6) + Math.sin(shakeTime * 53.9)) * 0.5;
    camera.position.x += sx * 0.006 * a;
    camera.position.y += sy * 0.005 * a;
    camera.rotateZ(Math.sin(shakeTime * 23.0) * 0.0022 * a);
  }
  if (rollTarget) {
    shakeRoll += (rollTarget - shakeRoll) * Math.min(1, dt * 5);
    camera.rotateZ(shakeRoll);
  }
}

const _fxPos = new THREE.Vector3();
const _fxBack = new THREE.Vector3();
const _fxRight = new THREE.Vector3();
const _fxCamPos = new THREE.Vector3();

/* ================================================================== */
/*  启动                                                               */
/* ================================================================== */
setupTouchUI();
interact.setVisible(false);
world.crowd.userData.playerActive = false;
openingShot.poseInitial(camera);
animate();

// 首帧渲染后移除加载圈；用定时器兜底，避免后台标签页 rAF 暂停时遮罩一直停留
let loadingRemoved = false;
function finishLoading() {
  if (loadingRemoved) return;
  loadingRemoved = true;
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList.add('is-hidden');
    setTimeout(() => loading.remove(), 800);
  }
  window.__PARK_READY__ = true;
  // 加载遮罩淡出后再启动开场全景镜头，避免推近前半段被遮住
  setTimeout(() => {
    if (mode === 'opening' && !openingShot.done) openingShot.begin();
  }, 420);
}
requestAnimationFrame(() => requestAnimationFrame(finishLoading));
setTimeout(finishLoading, 1400);

// 画质档：低档关闭泛光与高 DPR
function applyQuality() {
  const low = qualityLevel === 'low';
  adaptive.base = low ? Math.min(window.devicePixelRatio, 1) : Math.min(window.devicePixelRatio, 2);
  adaptive.current = adaptive.base;
  adaptive.enabled = !low;
  renderer.setPixelRatio(adaptive.base);
  post.bloom.enabled = !low;
  post.setGtaoEnabled?.(!low);
  onResize();
}

window.__park = {
  scene, camera, renderer, world, race, atmosphere, post, ambient, settingsUI, adaptive, sunwakeFx, THREE,
  visitor, jetRide, wheelRide, coasterRide, carouselRide, pendulumRide, shipRide, interact, speedFx,
  sunChase, sunRide, sunHud,
  enterWalk, exitRideToWalk, startRide, buyTicket, openingShot, refreshMarkerRecords, refreshRideSubtitles, refreshGuideBoard, checkParkCompletion, completionSnapshot, festival,
  game: { G, collectibles, completeRide, getState: () => gameState, pointsHud, RIDE_COSTS, TICKET_PRICE },
  getMode: () => mode,
  stepFrames: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); },
};
