import * as THREE from 'three';
import { buildWorld } from './islands/coral/buildWorld.js';
import { createAtmosphere } from './shared/scene/atmosphere.js';
import { createVisitor } from './shared/player/visitor.js';
import { coralWalkOptions } from './islands/coral/walkProfile.js';
import { createIslandInteractables, getVisitorSpawn } from './islands/coral/markers.js';
import { createInteractables } from './shared/world/interactables.js';
import { createJetSkiRide, createWheelRide, createCoasterRide, createCarouselRide, createPendulumRide, createShipRide, createSpeedFx, createSunChaseRide, createSunwakeFx } from './islands/coral/visitor/rides.js';
import { SUN } from './islands/coral/rides/sunChaseSim.js';
import { createSunChaseHud } from './islands/coral/rides/sunChaseHud.js';
import { createGameState } from './shared/game/state.js';
import { createCollectibles, STARFISH_SPOTS } from './islands/coral/collectibles.js';
import { createZoneLoader } from './islands/coral/zoneLoader.js';
import { createZoneLoaderUI, createZoneBadge } from './islands/coral/zoneLoaderUI.js';
import { ZONES, ZONE_BY_ID, ZONE_IDS, zoneIdAt, zoneOfProject, isProjectDone, isZoneDone } from './islands/coral/zoneMap.js';
import { createSfx } from './shared/game/audio.js';
import { createPointsHud } from './shared/game/pointsHud.js';
import {
  TICKET_PRICE, STARTING_POINTS, GIFT_MIN_POINTS, RIDE_COSTS, EXTREME_COSTS, projectCost,
  STAR_POINTS, STAR_BONUS_ALL, GREET_POINTS,
} from './shared/game/economy.js';
import { makeAdmissionRule } from './islands/coral/entrance.js';
import { createOpeningShot } from './islands/coral/openingShot.js';
import { createPost } from './shared/scene/post.js';
import { createSettingsUI } from './shared/ui/settingsUI.js';
import { createCarpetFx } from './shared/game/ambientAudio.js';
import { createTourMap } from './islands/coral/tourMap.js';
import { surfaceAt } from './islands/coral/surface.js';
import { LAYOUT } from './islands/coral/layout.js';
import { createStarMap } from './tunnel/starMap.js';
import { createWorldManager } from './shared/world/worldManager.js';
import { ISLANDS, ISLAND_BY_ID, NEW_ISLAND_IDS, PROJECT_BY_KEY, SPORT_BY_KEY, islandProgress } from './shared/world/registry.js';
import { getTunnelRoute } from './tunnel/routes.js';
import { ISLAND_ORIGIN } from './shared/world/origins.js';
import { createZiplineRide } from './islands/emerald/sport.js';
import { createHighlineRide } from './islands/cloudveil/sport.js';
import { createSkygliderRide } from './islands/dream/sport.js';
import { createMaglevRide } from './islands/neon/sport.js';
import { createTunnelRide } from './tunnel/ride.js';
import { createExtremeHud } from './extreme/hud.js';
import { buildEmerald } from './islands/emerald/builder.js';
import { buildCloudveil } from './islands/cloudveil/builder.js';
import { buildDream } from './islands/dream/builder.js';
import { buildNeon } from './islands/neon/builder.js';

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
/*  构建世界（底座常驻；各主题区域首次进入时按需加载）                      */
/* ================================================================== */
const world = buildWorld(scene);
const baseCoralObjects = [...world.coralObjects];
const atmosphere = createAtmosphere(scene, world.sky, world.water, renderer);
const post = createPost(renderer, scene, camera);

/* ---- 延迟绑定的控制器/对象（区域加载后绑定真实实例） ---- */
function makeDeferredObject(defaults = {}) {
  const holder = { real: null };
  return new Proxy({}, {
    get(_, k) {
      if (k === '_bind') return (r) => { holder.real = r; return r; };
      if (k === '_real') return holder.real;
      if (!holder.real) {
        if (k in defaults) return defaults[k];
        return () => undefined;
      }
      const v = holder.real[k];
      return typeof v === 'function' ? v.bind(holder.real) : v;
    },
    set(_, k, v) {
      if (holder.real) holder.real[k] = v;
      return true;
    },
  });
}
function makeDeferredRide(stateDefaults = {}) {
  const holder = { real: null, stubState: { active: false, phase: 'ready', ...stateDefaults } };
  return new Proxy({}, {
    get(_, k) {
      if (k === '_bind') return (r) => { holder.real = r; return r; };
      if (k === '_real') return holder.real;
      if (!holder.real) {
        if (k === 'state') return holder.stubState;
        if (k === 'keys') return {};
        if (k === 'setKey') return () => false;
        if (k === 'sim') return () => null;
        return () => undefined;
      }
      const v = holder.real[k];
      return typeof v === 'function' ? v.bind(holder.real) : v;
    },
    set(_, k, v) {
      if (k === 'state' && holder.real) { holder.real.state = v; return true; }
      if (holder.real) holder.real[k] = v;
      return true;
    },
  });
}

const race = makeDeferredObject({ length: 450, state: {} });
const jetRide = makeDeferredRide();
const wheelRide = makeDeferredRide({ finished: false });
const coasterRide = makeDeferredRide({ finished: false, peakKmh: 0, timeRiding: 0 });
const carouselRide = makeDeferredRide({ finished: false });
const pendulumRide = makeDeferredRide({ finished: false, excite: 0 });
const shipRide = makeDeferredRide({ finished: false, excite: 0 });
const sunChase = makeDeferredObject({ length: 324 });
const sunRide = makeDeferredRide();
const speedFx = createSpeedFx(scene);
const sunwakeFx = createSunwakeFx(scene);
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

/* ---- 第一人称步行控制器（珊瑚湾按区域懒加载，也负责四座新岛的步行） ---- */
const visitor = createVisitor(coralWalkOptions);
visitor.attach(camera);

/* ---- 共享交互注册表与区域交互门面 ---- */
const sharedInter = createInteractables();
const interactFacade = {
  inter: sharedInter,
  update(t, dt, pos) {
    for (const rec of zoneLoader?.records?.() || []) {
      if (rec.inter) rec.inter.update(t, dt, pos);
    }
  },
  setVisible(v) {
    for (const rec of zoneLoader?.records?.() || []) {
      if (rec.inter) rec.inter.setVisible(v);
    }
  },
};
const interact = interactFacade;
// 保留对 world.crowd 的兼容访问：所有已加载区域的游客共用同一套玩家/相机状态
const crowdHub = {
  userData: {
    camera,
    playerActive: false,
    onPlayerGreet: null,
    playerPos: new THREE.Vector3(),
    setPlayer(x, y, z, active) {
      this.playerPos.set(x, y, z);
      this.playerActive = !!active;
      for (const rec of zoneLoader?.records?.() || []) {
        rec.crowd?.userData?.setPlayer?.(x, y, z, active);
      }
    },
    setActive(active) {
      this.playerActive = !!active;
      for (const rec of zoneLoader?.records?.() || []) {
        if (rec.crowd) rec.crowd.userData.playerActive = !!active;
      }
    },
  },
};
// 兼容旧引用：world.crowd 指向共享 crowdHub
world.crowd = crowdHub;

/* ---- 区域加载器（稍后传入回调，回调可引用下方函数声明） ---- */
let zoneLoader = null;
let zoneUI = null;
let zoneBadge = null;
let currentZoneId = 'arrival';
let zoneLoading = false;
let zoneEnterToken = 0;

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
const worldManager = createWorldManager(scene, {
  builders: { emerald: buildEmerald, cloudveil: buildCloudveil, dream: buildDream, neon: buildNeon },
  onTravelRequest: () => starMap.open(),
});
const extremeHud = createExtremeHud();
extremeHud.onRetry = () => { if (isExtremeMode(mode)) retryExtreme(); };
extremeHud.onExit = () => { if (isExtremeMode(mode)) exitExtremeToWalk(); };
const tunnelRide = createTunnelRide();
const extremeRideCache = {};
function getExtremeRide(key) {
  if (extremeRideCache[key]) return extremeRideCache[key];
  const islandId = SPORT_BY_KEY[key]?.islandId;
  const data = worldManager.ensureIsland(islandId)?.data || null;
  const factory = {
    zipline: createZiplineRide, highline: createHighlineRide,
    skyglider: createSkygliderRide, maglev: createMaglevRide,
  }[key];
  extremeRideCache[key] = factory ? factory(data) : null;
  return extremeRideCache[key];
}
const extremeRides = new Proxy({}, { get: (_, k) => getExtremeRide(k) });
const tourMap = createTourMap({
  getState: () => G,
  getPlayer: () => ({ x: visitor.visitor.pos.x, z: visitor.visitor.pos.z, yaw: visitor.visitor.yaw }),
  getZoneInfo: () => ({ current: currentZoneId, loaded: zoneLoader ? zoneLoader.loadedIds() : [] }),
});
const starMap = createStarMap({
  getState: () => G,
  getCurrentIsland: () => currentIsland,
  onTravel: (targetId) => travelToIsland(targetId),
});
// 任一浮层打开时：清空移动/骑乘按键、释放鼠标锁，避免浮层期间角色滑动
function onOverlayVisibilityChange(open) {
  if (!open) return;
  visitor.clearKeys();
  jetRide.clearKeys();
  sunRide.clearKeys();
  sunRide.setBoostOverride(false);
  if (typeof touchJoy !== 'undefined') { touchJoy.active = false; touchJoy.x = 0; touchJoy.y = 0; touchJoy.running = false; }
  if (document.pointerLockElement === canvas || document.pointerLockElement === document.body) document.exitPointerLock?.();
}
function syncZoneBadge() {
  if (!zoneBadge) return;
  const z = ZONE_BY_ID[currentZoneId];
  if (!z || currentIsland !== 'coral') { zoneBadge.hide(); return; }
  zoneBadge.set(z, { index: ZONE_IDS.indexOf(currentZoneId) + 1, total: ZONE_IDS.length, show: !tourMap.isOpen() && !starMap.isOpen(), pulse: false });
}
tourMap.onVisibilityChange = (open) => { onOverlayVisibilityChange(open); syncZoneBadge(); };
starMap.onVisibilityChange = (open) => { onOverlayVisibilityChange(open); syncZoneBadge(); };
// 珊瑚湾海底隧道站圆牌并入本岛交互注册表
{
  const stMarker = worldManager.stations.coral.marker;
  stMarker.onUse = () => onMarkerAction('tunnel-coral', 'tunnel');
  sharedInter.add(stMarker);
  // 珊瑚湾隧道站（穹顶+下潜门框+圆牌立杆）加入步行碰撞
  const cs = worldManager.stations.coral;
  if (cs) {
    visitor.addColliders?.([
      { t: 'c', x: cs.x, z: cs.z, r: 3.35 },
    ]);
  }
}
// 海星门面：各区域的海星在区域加载时按所属区域创建（总数仍为 12）
const collectibles = {
  total: STARFISH_SPOTS.length,
  get group() { return null; },
  update(dt, t, pos) {
    for (const rec of zoneLoader?.records?.() || []) rec.stars?.update(dt, t, pos);
  },
};
const pointsHud = createPointsHud();
const festival = { lit: false, glow: 0 };
const openingShot = createOpeningShot();
zoneUI = createZoneLoaderUI();
zoneBadge = createZoneBadge();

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

function getEntranceComplex() { return zoneLoader?.get('arrival')?.entranceComplex || null; }
function refreshEntryState(instant = true) {
  pointsHud.set(G.points, G.ticket);
  getEntranceComplex()?.setOpen?.(!!G.ticket, instant);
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
let mode = 'opening'; // opening | walk | jetski | ... | zipline | highline | skyglider | maglev | tunnel
let currentIsland = 'coral';
let pendingSpawn = null;
const EXTREME_MODES = new Set(['zipline', 'highline', 'skyglider', 'maglev']);
const isExtremeMode = (m) => EXTREME_MODES.has(m);
const ISLAND_SPAWNS = {
  coral: null,
  emerald: { x: 19.5, z: 15.0, yaw: 0.844 },
  cloudveil: { x: 18.4, z: 8.3, yaw: 1.339 },
  dream: { x: 14.4, z: 10.4, yaw: 1.217 },
  neon: { x: 19.5, z: 4.5, yaw: 1.305 },
};
let enterBlend = null;
let exitBlend = null;
let coasterNotified = false;
const rideGoalDone = new Set();
const RIDE_MODES = new Set(['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship', 'sunwake']);
const isRideMode = (m) => RIDE_MODES.has(m);

function setCoralVisible(v) {
  for (const o of baseCoralObjects) o.visible = v;
  zoneLoader?.setAllVisible(v);
  const sky = world.sky?.mesh; if (sky) sky.visible = v;
  const water = world.water?.mesh; if (water) water.visible = v;
  if (worldManager.stations.coral?.marker) worldManager.stations.coral.marker.group.visible = v;
  sunwakeFx.setVisible?.(v && mode === 'sunwake');
  if (!v) { interact.setVisible(false); interact.inter.update({ x: 1e9, z: 1e9 }); }
}

function ensureIslandVisible(id) {
  // 进入时完成加载：构建新岛 3D 模型与交互点（若尚未构建）
  if (id !== 'coral') {
    const mod = worldManager.ensureIsland(id);
    const d = mod?.data;
    if (d) {
      visitor.setIsland(id);
      visitor.setWorldObstacles(id, [...(d.obstacles || []), ...(d.colliders || [])]);
      // 新岛项目圆牌接上交互回调（体验项目 / 极限运动 / 海底隧道站）
      if (mod) {
        for (const m of mod.markers) {
          if (m.project) {
            const key = m.project.key;
            m.onUse = () => onMarkerAction(key, 'use');
          }
        }
      }
    }
    return mod;
  }
  visitor.setIsland('coral');
  return null;
}

function applyIslandEnv(id) {
  if (id === 'coral') { atmosphere.setEnvironmentOverride(null); return; }
  const d = worldManager.getIsland(id)?.data;
  const o = ISLAND_ORIGIN[id];
  atmosphere.setEnvironmentOverride(d?.env ? { ...d.env, center: [o.x, 0, o.z] } : null);
}

function teleportToIslandSpawn(id, spawn = null) {
  let sp = spawn || ISLAND_SPAWNS[id] || { x: 0, z: 0, yaw: 0 };
  if (id === 'coral' && !spawn) {
    const cs = worldManager.stations.coral;
    if (cs) sp = { x: cs.x + 3.2, z: cs.z + 1.5, yaw: 2.4 };
  }
  if (id === 'coral') {
    visitor.teleport(sp.x, sp.z, sp.yaw, sp.pitch || 0);
  } else {
    const o = ISLAND_ORIGIN[id];
    visitor.teleport(o.x + sp.x, o.z + sp.z, sp.yaw, sp.pitch || 0);
  }
  visitor.snap(camera);
}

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
  tourMap.setChromeVisible(currentIsland === 'coral');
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
  for (const k of EXTREME_MODES) {
    if (extremeRides[k]?.state.active) { extremeRides[k].stop(); extremeHud.hide(); }
  }
  if (tunnelRide.state.active) tunnelRide.stop();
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
  tourMap.refresh();
  starMap.refresh();
  return true;
}

function chargeRide(kind, costOverride = null) {
  const cost = costOverride != null ? costOverride : projectCost(kind);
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
  if (tourMap.isOpen()) tourMap.close();
  tourMap.setChromeVisible(false);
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
  tourMap.setChromeVisible(currentIsland === 'coral');
  beginExitBlend(0.55);
}

/** 一轮设施体验完成：自动返回步行 */
function finishRide(rideId) {
  if (rideGoalDone.has(rideId)) return;
  rideGoalDone.add(rideId);
  exitRideToWalk();
  completeRide(rideId);
}

function startExtreme(key) {
  if (mode !== 'walk') return;
  const cfg = SPORT_BY_KEY[key];
  if (!cfg) return;
  const islandId = cfg.islandId;
  if (currentIsland !== islandId) return;
  const ride = extremeRides[key];
  if (!ride) return;
  if (!chargeRide(key, cfg.cost)) return;
  visitor.setActive(false);
  if (document.pointerLockElement === canvas || document.pointerLockElement === document.body) document.exitPointerLock?.();
  mode = key;
  document.body.classList.remove('mode-walk');
  document.body.classList.add('mode-riding');
  if (tourMap.isOpen()) tourMap.close();
  tourMap.setChromeVisible(false);
  interact.setVisible(false);
  extremeHud.hideCard();
  extremeHud.configure({
    title: cfg.name, en: key.toUpperCase(),
    hint: EXTREME_HINTS[key] || '',
    extraLabel: EXTREME_META[key].extraLabel,
    m1Label: EXTREME_META[key].m1Label, m2Label: EXTREME_META[key].m2Label,
    m2Cool: EXTREME_META[key].m2Cool !== false,
  });
  ride.start(() => {
    extremeHud.hideCard();
    if (EXTREME_HINTS[key]) extremeHud.showToast(EXTREME_HINTS[key], 3200);
  });
  beginBlend(0.85);
  sfx.click();
}

const EXTREME_HINTS = {
  zipline: 'A/D 左右摆荡穿靶环 · 终点前按住 S 制动到安全速度',
  highline: 'A/D 向反侧倾斜稳住重心 · 顶住山谷横风走到终点',
  skyglider: 'A/D 左右横滚 · W/S 升降 · 按住 Shift/空格 冲刺穿环',
  maglev: 'A/D 走线躲弯心 · W/Shift 推进 · S 制动给引擎散热',
};
const EXTREME_META = {
  zipline: { extraLabel: '进度 m', m1Label: '速度', m2Label: '连击', m2Cool: true },
  highline: { extraLabel: '距离 m', m1Label: '重心', m2Label: '风力', m2Cool: true },
  skyglider: { extraLabel: '进度', m1Label: '能量', m2Label: '连击', m2Cool: true },
  maglev: { extraLabel: '圈数', m1Label: '热量', m2Label: '车速', m2Cool: false },
};

function retryExtreme() {
  if (!isExtremeMode(mode)) return;
  const key = mode;
  const cfg = SPORT_BY_KEY[key];
  if (!chargeRide(key, cfg.cost)) return;
  extremeHud.hideCard();
  extremeRides[key].retry();
}

function exitExtremeToWalk() {
  if (!isExtremeMode(mode)) return;
  const key = mode;
  const cfg = SPORT_BY_KEY[key];
  const mod = worldManager.getIsland(cfg.islandId)?.data;
  const p = (mod?.projects || []).find((x) => x.key === key);
  extremeRides[key].stop();
  extremeHud.hide();
  mode = 'walk';
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  const o = ISLAND_ORIGIN[cfg.islandId];
  const sx = (p?.x ?? 0) + 1.8, sz = (p?.z ?? 0) + 2.2;
  const yaw = Math.atan2(-(0), -(1));
  visitor.setIsland(cfg.islandId);
  visitor.teleport(o.x + sx, o.z + sz, yaw, 0);
  visitor.setActive(true);
  interact.setVisible(false);
  const islandInter = worldManager.getInteractables(cfg.islandId);
  if (islandInter) islandInter.update({ x: 1e9, z: 1e9 });
  camera.fov = 62;
  camera.updateProjectionMatrix();
  beginExitBlend(0.55);
}

function recordExtremeResult(key, result) {
  if (!result) return;
  const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
  W.projects[key] = true;
  const rec = W.records[key] || (W.records[key] = { runs: 0, best: 0 });
  rec.runs = (rec.runs || 0) + 1;
  rec.best = Math.max(rec.best || 0, result.score || 0);
  if (result.success) {
    if (key === 'highline') rec.bestTime = rec.bestTime == null ? result.time : Math.min(rec.bestTime, result.time);
    if (key === 'maglev') rec.bestLap = rec.bestLap == null ? result.bestLap : Math.min(rec.bestLap, result.bestLap);
  }
  gameState.save();
  refreshMarkerRecords();
  tourMap.refresh();
  starMap.refresh();
  pointsHud.set(G.points, G.ticket);
}

function doExperience(project, key) {
  const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
  const first = !W.projects[project.key];
  if (!first) {
    sfx.click();
    settingsUI.showToast(`${project.name} · 已体验过`, 1800);
    extremeHud.showToast(`${project.icon} ${project.name}`, 1800);
    return;
  }
  W.projects[project.key] = true;
  const reward = project.reward || 20;
  G.points += reward;
  gameState.save();
  pointsHud.set(G.points, G.ticket);
  pointsHud.pulseGain();
  sfx.reward?.() || sfx.pickup?.();
  settingsUI.showToast(`${project.icon} ${project.name} · +${reward} 点`, 2600);
  extremeHud.floatText?.(`+${reward}`, '#ffe6a8');
  tourMap.refresh();
  starMap.refresh();
}

/* ---- 跳岛：从海底隧道站打开星图后选择目标岛 ---- */
let travelLock = false;
function travelToIsland(targetId) {
  if (zoneNav.loading) return;
  if (travelLock || !ISLAND_BY_ID[targetId] || targetId === currentIsland) return;
  if (mode !== 'walk') return;
  const route = getTunnelRoute(currentIsland, targetId);
  travelLock = true;
  visitor.setActive(false);
  interact.setVisible(false);
  settingsUI.showToast('海底隧道 · 潜航中…', 2200);
  tunnelRide.start({
    from: currentIsland, to: targetId, duration: 2.4,
    onEnter: () => {
      mode = 'tunnel';
      document.body.classList.remove('mode-walk');
      document.body.classList.add('mode-riding');
      if (tourMap.isOpen()) tourMap.close();
      tourMap.setChromeVisible(false);
      // 显示隧道场景
      syncZoneBadge();
      if (currentIsland === 'coral') setCoralVisible(false);
      else worldManager.islands[currentIsland]?.root && (worldManager.islands[currentIsland].root.visible = false);
      worldManager.tunnelScenery.group.visible = true;
      // 提前完成目标岛加载
      ensureIslandVisible(targetId);
      applyIslandEnv(targetId);
    },
    onDone: () => {
      worldManager.tunnelScenery.group.visible = false;
      const prev = currentIsland;
      currentIsland = targetId;
      const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
      W.current = targetId;
      W.visited[targetId] = true;
      gameState.save();
      travelLock = false;
      mode = 'walk';
      document.body.classList.add('mode-walk');
      document.body.classList.remove('mode-riding');
      if (targetId === 'coral') {
        setCoralVisible(true);
        if (worldManager.islands[prev]?.root) worldManager.islands[prev].root.visible = false;
        syncZoneBadge();
      } else {
        const mod = worldManager.ensureIsland(targetId);
        if (mod?.root) mod.root.visible = true;
        // 隐藏其它新岛
        for (const id of NEW_ISLAND_IDS) {
          if (id !== targetId && worldManager.islands[id]?.built) worldManager.islands[id].root.visible = false;
        }
      }
      visitor.setActive(true);
      ensureIslandVisible(targetId);
      teleportToIslandSpawn(targetId);
      applyIslandEnv(targetId);
      interact.setVisible(targetId === 'coral');
      const islandInter = worldManager.getInteractables(targetId);
      if (islandInter) {
        const oo = ISLAND_ORIGIN[targetId] || { x: 0, z: 0 };
        islandInter.update({ x: visitor.visitor.pos.x - oo.x, z: visitor.visitor.pos.z - oo.z });
      }
      camera.fov = 62;
      camera.updateProjectionMatrix();
      pointsHud.show(true);
      tourMap.setChromeVisible(targetId === 'coral');
      syncZoneBadge();
      settingsUI.showToast(`抵达 · ${ISLAND_BY_ID[targetId].name}`, 2600);
      sfx.fanfare?.() || sfx.pickup?.();
      tourMap.refresh();
      starMap.refresh();
    },
  });
  mode = 'tunnel';
  document.body.classList.remove('mode-walk');
  document.body.classList.add('mode-riding');
  beginBlend(0.6);
}

function onMarkerAction(key, action) {
  if (mode !== 'walk') return;
  if (key === 'ticket') {
    buyTicket();
  } else if (key.startsWith('tunnel-')) {
    starMap.open();
  } else if (SPORT_BY_KEY[key]) {
    startExtreme(key);
  } else if (PROJECT_BY_KEY[key] && PROJECT_BY_KEY[key].type === 'experience') {
    doExperience(PROJECT_BY_KEY[key], action === 'wish' ? 'wish' : key);
  } else if (key === 'jetski' || key === 'wheel' || key === 'coaster' || key === 'carousel' || key === 'pendulum' || key === 'ship' || key === 'sunwake') {
    startRide(key);
  } else if (action === 'wish') {
    sfx.pickup();
    if (!(G.visits && G.visits.fountain)) {
      G.visits = { ...(G.visits || {}), fountain: true };
      gameState.save();
      tourMap.refresh();
      starMap.refresh();
    }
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
  const snap = completionSnapshot();
  snap.zone = currentZoneId;
  for (const rec of zoneLoader?.records?.() || []) {
    const board = rec.guides?.userData?.board;
    if (board?.userData?.setCompletion) board.userData.setCompletion(snap);
  }
  tourMap.refresh();
  starMap.refresh();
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
crowdHub.userData.onPlayerGreet = (person) => {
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
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyC', 'Comma', 'Period', 'ShiftLeft', 'ShiftRight']);

window.addEventListener('keydown', (e) => {
  if (zoneNav?.loading) { e.preventDefault(); return; }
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
  if (e.code === 'KeyM') {
    e.preventDefault();
    if (tourMap.isOpen()) tourMap.close();
    else if (starMap.isOpen()) starMap.close();
    else if (currentIsland === 'coral') tourMap.open();
    else starMap.open();
    return;
  }
  if (e.code === 'Escape') {
    if (tourMap.isOpen()) { tourMap.close(); return; }
    if (starMap.isOpen()) { starMap.close(); return; }
  }
  if (tourMap.isOpen() || starMap.isOpen()) {
    if (WALK_KEYS.has(e.code) || e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'KeyR') e.preventDefault();
    return;
  }
  if (e.code === 'KeyR') {
    if (isRideMode(mode)) exitRideToWalk();
    else if (isExtremeMode(mode)) exitExtremeToWalk();
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (mode === 'walk') {
      if (currentIsland !== 'coral') {
        const islandInter = worldManager.getInteractables(currentIsland);
        if (islandInter?.getActive()) { islandInter.activate(); return; }
      } else if (interact.inter.getActive()) { interact.inter.activate(); return; }
    }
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
  if (isExtremeMode(mode)) {
    const ride = extremeRides[mode];
    if (ride.setKey(e.code, true)) {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }
  }
});
window.addEventListener('keyup', (e) => {
  if (mode === 'walk') visitor.setKey(e.code, false);
  if (mode === 'jetski') jetRide.setKey(e.code, false);
  if (mode === 'sunwake') sunRide.setKey(e.code, false);
  if (isExtremeMode(mode)) extremeRides[mode].setKey(e.code, false);
});
window.addEventListener('blur', () => {
  visitor.clearKeys();
  jetRide.clearKeys();
  sunRide.clearKeys();
  sunRide.setBoostOverride(false);
  for (const k of EXTREME_MODES) extremeRides[k]?.clearKeys();
});

let dragging = false, lastX = 0, lastY = 0;
function firstPersonActive() { return mode === 'walk' || isRideMode(mode) || isExtremeMode(mode) || mode === 'tunnel'; }
function applyLook(dx, dy) {
  if (mode === 'walk') visitor.addLook(dx, dy);
  else if (mode === 'jetski') jetRide.addLook(dx, dy);
  else if (mode === 'wheel') wheelRide.addLook(dx, dy);
  else if (mode === 'coaster') coasterRide.addLook(dx, dy);
  else if (mode === 'carousel') carouselRide.addLook(dx, dy);
  else if (mode === 'pendulum') pendulumRide.addLook(dx, dy);
  else if (mode === 'ship') shipRide.addLook(dx, dy);
  else if (mode === 'sunwake') sunRide.addLook(dx, dy);
  else if (isExtremeMode(mode)) extremeRides[mode].addLook(dx, dy);
  else if (mode === 'tunnel') tunnelRide.addLook(dx, dy);
}

canvas.addEventListener('pointerdown', (e) => {
  if (zoneNav.loading) return;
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
    if (zoneNav.loading) return;
    if (mode === 'opening') {
      openingShot.skip();
    } else if (mode === 'walk') {
      if (currentIsland !== 'coral') {
        const islandInter = worldManager.getInteractables(currentIsland);
        if (islandInter?.getActive()) islandInter.activate(); else visitor.jump();
      } else if (interact.inter.getActive()) interact.inter.activate();
      else visitor.jump();
    } else if (isRideMode(mode)) {
      exitRideToWalk();
    } else if (isExtremeMode(mode)) {
      exitExtremeToWalk();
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
let LEN = race.length;
function syncRaceLength() { const l = getRace()?.length; if (l) LEN = l; }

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

function islandLocalPosForInteract(islandInter, worldPos, origin) {
  return { x: worldPos.x - origin.x, z: worldPos.z - origin.z };
}

function markLocalZone(islandId, localPos) {
  const isl = ISLAND_BY_ID[islandId];
  if (!isl) return;
  const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
  for (const zn of isl.zones || []) {
    const projs = zn.projects || [];
    for (const p of projs) {
      if (Math.hypot(localPos.x - p.x, localPos.z - p.z) < 5.2) {
        const key = `${islandId}:${zn.id}`;
        if (!W.zones[key]) {
          W.zones[key] = true;
          gameState.save();
        }
      }
    }
  }
}

function updateExtremeHud(key, sim, ride) {
  const meta = EXTREME_META[key];
  const prog = key === 'highline' ? sim.s
    : key === 'maglev' ? (sim.lap * sim.LENGTH + sim.s)
    : sim.s;
  const total = key === 'highline' ? 64 : key === 'maglev' ? sim.LENGTH * 2 : key === 'zipline' ? 152 : 360;
  const score = sim.score || 0;
  const time = sim.time || 0;
  if (key === 'zipline') {
    extremeHud.update({ score, time, extra: Math.round(prog), m1: sim.speed / 34, m1Text: `${Math.round(sim.speed * 3.6 * 1.25)}km/h`, m2: Math.min(1, sim.combo / 6), m2Text: `x${sim.combo}` });
  } else if (key === 'highline') {
    extremeHud.update({ score, time, extra: prog.toFixed(1), m1: 1 - Math.abs(sim.tilt) / 0.36, m1Text: `${Math.round((1 - Math.abs(sim.tilt) / 0.36) * 100)}%`, m2: (sim.wind + 1) / 2, m2Text: `${sim.wind > 0 ? '→' : '←'} ${Math.abs(sim.wind).toFixed(2)}` });
  } else if (key === 'skyglider') {
    extremeHud.update({ score, time, extra: Math.round(prog), m1: sim.energy, m1Text: `${Math.round(sim.energy * 100)}%`, m2: Math.min(1, sim.combo / 6), m2Text: `x${sim.combo}` });
  } else if (key === 'maglev') {
    extremeHud.update({ score, time, extra: `${sim.lap}/2`, m1: sim.heat, m1Text: `${Math.round(sim.heat * 100)}%`, m2: Math.min(1, sim.speed / 66), m2Text: `${Math.round(sim.speed * 3.6 * 1.85)}km/h` });
  }
  void total;
  void meta;
}

function showExtremeResult(key, result) {
  const cfg = SPORT_BY_KEY[key] || {};
  const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
  const rec = W.records[key] || (W.records[key] = { runs: 0, best: 0 });
  const best = Math.max(rec.best || 0, result.score || 0);
  // 首次结算即记录完成（不必等退出）
  recordExtremeResult(key, result);
  const rows = [];
  if (key === 'zipline') {
    rows.push(['用时', `${result.time.toFixed(1)}s`], ['穿过靶环', `${result.ringsHit}/${result.ringsTotal}`], ['落地速度', `${result.landingSpeed} km/h`], ['最佳连击', `x${result.maxCombo}`]);
  } else if (key === 'highline') {
    rows.push(['用时', `${result.time.toFixed(1)}s`], ['走到距离', `${result.distance} m`], ['检查点', `${result.checkpoints}/${result.checkpointsTotal}`], ['结果', result.success ? '稳稳走完' : '重心失衡 · 坠绳']);
  } else if (key === 'skyglider') {
    rows.push(['得分', `${Math.round(result.score)}`], ['穿环', `${result.ringsHit}/${result.ringsTotal}`], ['机体', `${result.hull}/3`], ['最佳连击', `x${result.maxCombo}`]);
  } else if (key === 'maglev') {
    rows.push(['总用时', `${result.time.toFixed(2)}s`], ['最快单圈', result.bestLap != null ? `${result.bestLap.toFixed(2)}s` : '—'], ['加速带', `${result.padsHit}/5`], ['极速', `${result.speedKmh} km/h`]);
  }
  extremeHud.showCard({ ...result, rows }, Math.round(best), result.success ? `${cfg.name} · 挑战成功` : `${cfg.name} · 挑战失败`, configSubTitle(key));
  if (result.success) sfx.fanfare?.(); else sfx.crash?.();
  pointsHud.set(G.points, G.ticket);
  const bonus = result.success ? Math.round(result.score / 25) : 0;
  if (bonus > 0) {
    G.points += bonus;
    gameState.save();
    pointsHud.set(G.points, G.ticket);
    pointsHud.pulseGain();
    extremeHud.floatText(`+${bonus} 点`, '#ffd97a');
  }
}

function configSubTitle(key) {
  return { zipline: 'VOLCANO ZIPLINE', highline: 'CLOUD GORGE HIGHLINE', skyglider: 'SKYGLIDER', maglev: 'MAGLEV LOOP' }[key] || 'EXTREME';
}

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

  if (mode !== 'walk') crowdHub.userData.setActive(false);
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
  } else if (isExtremeMode(mode)) {
    const key = mode;
    const ride = extremeRides[key];
    if (touchJoy.active) {
      const steer = touchJoy.x < -0.25 ? -1 : touchJoy.x > 0.25 ? 1 : 0;
      const lift = touchJoy.y > 0.3 ? 1 : touchJoy.y < -0.3 ? -1 : 0;
      ride.keys.left = steer < 0; ride.keys.right = steer > 0;
      ride.keys.up = lift > 0 || (key === 'maglev' && touchJoy.running);
      ride.keys.down = lift < 0 && key !== 'maglev';
      if (key === 'maglev' && touchJoy.y < -0.4) ride.keys.down = true;
      if (touchJoy.running) ride.keys.boost = true;
      touchJoy.wasActive = true;
    } else if (touchJoy.wasActive) {
      ride.clearKeys();
      touchJoy.wasActive = false;
    }
    ride.update(dt, elapsed, camera);
    const sim = ride.sim();
    if (sim) {
      for (const e of sim.events || []) {
        if (e.type === 'ring') { sfx.gate(e.perfect); extremeHud.floatText(e.perfect ? `完美 +${e.gain}` : `+${e.gain}`, e.perfect ? '#fffbe6' : '#85fff8'); }
        else if (e.type === 'checkpoint') { sfx.gate(true); extremeHud.floatText(`检查点 +${e.gain}`, '#ffdf8b'); }
        else if (e.type === 'pad') { sfx.gate(true); extremeHud.floatText(`加速带 +${e.gain}`, '#ff9ae8'); }
        else if (e.type === 'hit') { sfx.hit(); extremeHud.flashHit(); extremeHud.floatText('撞击！', '#ff9a8a'); }
        else if (e.type === 'fall') { sfx.crash(); extremeHud.flashHit(); }
        else if (e.type === 'overheat') { sfx.deny(); extremeHud.showToast('引擎过热，制动散热！', 1200); }
        else if (e.type === 'lap') { sfx.gate(true); extremeHud.showToast(`第 ${e.lap} 圈 · ${e.lapTime.toFixed(1)}s`, 1500); }
      }
      sim.events.length = 0;
      updateExtremeHud(key, sim, ride);
      const result = sim.result;
      if (result && !ride.state.finishedShown) {
        ride.state.finishedShown = true;
        showExtremeResult(key, result);
      }
    }
  } else if (mode === 'tunnel') {
    tunnelRide.update(dt, elapsed, camera);
    worldManager.tunnelScenery.updatables.forEach((fn) => fn(elapsed, dt));
  } else if (mode === 'walk') {
    if (currentIsland === 'coral') {
      if (zoneNav.loading) {
        visitor.setAnalog(0, 0);
      } else {
        const zid = zoneIdAt(visitor.visitor.pos.x, visitor.visitor.pos.z);
        if (zid !== currentZoneId) enterZone(zid);
      }
    }
    race.update(elapsed, dt, null);
    if (tourMap.isOpen() || starMap.isOpen() || zoneNav.loading) {
      visitor.setAnalog(0, 0);
    } else if (touchJoy.active) {
      visitor.setAnalog(touchJoy.x, touchJoy.y);
      visitor.visitor.running = touchJoy.running;
      touchJoy.wasActive = true;
    } else if (touchJoy.wasActive) {
      visitor.setAnalog(0, 0);
      touchJoy.wasActive = false;
    }
    visitor.update(dt, elapsed);
    worldManager.update(elapsed, dt, currentIsland, visitor.visitor.pos);
    if (currentIsland === 'coral') {
      interact.update(elapsed, dt, visitor.visitor.pos);
      interact.inter.update(visitor.visitor.pos);
      // 未购票走到入口闸口前：自动售票放行（避免卡在围栏前；点数不足仍被挡）
      if (!G.ticket && mode === 'walk') {
        const wp = visitor.visitor.pos;
        const c = Math.cos(LAYOUT.entrance.rot), sn = Math.sin(LAYOUT.entrance.rot);
        const dx = wp.x - LAYOUT.entrance.x, dz = wp.z - LAYOUT.entrance.z;
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        if (lz > 0 && lz < 2.4 && lx > -1.1 && lx < 1.45) buyTicket();
      }
      if (!(G.visits && G.visits.lighthouse)
        && Math.hypot(visitor.visitor.pos.x - LAYOUT.lighthouse.x, visitor.visitor.pos.z - LAYOUT.lighthouse.z) < 6.2) {
        G.visits = { ...(G.visits || {}), lighthouse: true };
        gameState.save();
        tourMap.refresh();
      }
      crowdHub.userData.setPlayer(visitor.visitor.pos.x, visitor.visitor.pos.y, visitor.visitor.pos.z, true);
      // 当前区域 NPC 动态碰撞：玩家不能从游客身体里穿过
      {
        const wp = visitor.visitor.pos;
        const recZ = zoneLoader.get(currentZoneId);
        const dyn = [];
        if (recZ?.crowd) {
          for (const person of recZ.crowd.userData.people || []) {
            if (Math.abs(person.x - wp.x) < 4 && Math.abs(person.z - wp.z) < 4) {
              dyn.push({ t: 'c', x: person.x, z: person.z, r: 0.26 * (person.scale || 1) });
            }
          }
        }
        visitor.setDynamicColliders?.(dyn);
      }
      collectibles.update(dt, elapsed, visitor.visitor.pos);
    } else {
      visitor.setDynamicColliders?.([]);
      const o = ISLAND_ORIGIN[currentIsland];
      const islandInter = worldManager.getInteractables(currentIsland);
      if (islandInter) islandInter.update({ x: visitor.visitor.pos.x - o.x, z: visitor.visitor.pos.z - o.z });
      markLocalZone(currentIsland, { x: visitor.visitor.pos.x - o.x, z: visitor.visitor.pos.z - o.z });
    }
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
  if (mode === 'sunwake' && currentIsland === 'coral') {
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
  } else if (isExtremeMode(mode)) {
    const ride = extremeRides[mode];
    const sim = ride.sim();
    const sn = mode === 'maglev' ? Math.min(1, (sim?.speed || 0) / 60)
      : mode === 'zipline' ? Math.min(1, (sim?.speed || 0) / 32)
      : mode === 'skyglider' ? Math.min(1, (sim?.speed || 0) / 32)
      : Math.max(0, 1 - Math.abs(sim?.tilt || 0) / 0.36);
    speedBlur = 0.12 + sn * 0.62 + (sim?.boosting ? 0.3 : 0);
    if (mode === 'highline') {
      const tilt = sim?.tilt || 0, wind = sim?.wind || 0;
      applyShake(dt, 0.12 + Math.abs(tilt) * 1.4 + Math.abs(wind) * 0.15, -tilt * 0.05);
      ambient.update(dt, elapsed, { mode: 'walk', speed: 0.3, surface: 'stone' });
    } else {
      const twitch = (mode === 'maglev' && ride.state.scrape ? 1 : 0);
      applyShake(dt, 0.18 + sn * 0.55 + twitch * 0.5, (ride.state.steerSmooth || 0) * 0.02);
      ambient.update(dt, elapsed, { mode: mode === 'maglev' ? 'jetski' : 'sunwake', speed: sn, boost: !!sim?.boosting });
    }
  } else if (mode === 'tunnel') {
    applyShake(dt, 0.05, 0);
    ambient.update(dt, elapsed, { mode: 'carousel', speed: 0.28 });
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
/*  区域懒加载系统：进入区域时才构建该区域，并播放统一的加载动效            */
/* ================================================================== */
function getRace() { return zoneLoader?.get('harbor')?.rides?.jetski || null; }
function registerZoneLights(root) {
  root.traverse((obj) => {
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
}

function onZoneBuilt(rec) {
  const id = rec.id;
  // 绑定真实设施实例到延迟控制器
  if (id === 'wheel' && rec.rides.wheel) wheelRide._bind(createWheelRide(rec.rides.wheel));
  if (id === 'coaster' && rec.rides.coaster) coasterRide._bind(createCoasterRide(rec.rides.coaster));
  if (id === 'carousel' && rec.rides.carousel) carouselRide._bind(createCarouselRide(rec.rides.carousel));
  if (id === 'pendulum' && rec.rides.pendulum) pendulumRide._bind(createPendulumRide(rec.rides.pendulum));
  if (id === 'ship' && rec.rides.ship) shipRide._bind(createShipRide(rec.rides.ship));
  if (id === 'harbor' && rec.rides.jetski) {
    race._bind(rec.rides.jetski);
    jetRide._bind(createJetSkiRide(rec.rides.jetski));
    syncRaceLength();
  }
  if (id === 'east' && rec.rides.sunwake) {
    sunChase._bind(rec.rides.sunwake);
    sunRide._bind(createSunChaseRide(rec.rides.sunwake));
    sunHud.setCourseLen(rec.rides.sunwake.length);
    rec.rides.sunwake.setDisplay(false);
  }
  // 区域游客共享相机与问候回调
  if (rec.crowd) {
    rec.crowd.userData.camera = camera;
    rec.crowd.userData.onPlayerGreet = (person) => {
      if (person && greetedPeople.has(person)) return;
      if (person) greetedPeople.add(person);
      G.greets += 1;
      G.points += GREET_POINTS;
      sfx.click();
      gameState.save();
      pointsHud.set(G.points, G.ticket);
    };
    if (G.finaleDone) applyFestivalLights(true);
  }
  // 新区域灯光注册进时段/夜景系统
  for (const o of rec.objects) registerZoneLights(o);
  if (G.finaleDone) applyFestivalLights(true);
}

const zoneNav = { loading: false, token: 0, pending: null };

zoneLoader = createZoneLoader({
  scene,
  world,
  sharedInter,
  onMarkerAction,
  onRegisterLights: null,
  onColliders: (id, list) => {
    if (list?.length) visitor.addColliders?.(list);
  },
  gameData: G,
  onStarPickup,
  onZoneBuilt,
  updatables: world.updatables,
});
zoneLoader.loadZone; // (保留引用)

/** 进入某个区域：首次进入时按阶段构建并播放加载动效；已加载则播放快速掠过动效 */
async function enterZone(zoneId, { initial = false } = {}) {
  const zone = ZONE_BY_ID[zoneId];
  if (!zone) return;
  const prevZoneId = currentZoneId;
  if (!initial && zoneLoader.isLoaded(zoneId) && zoneId === currentZoneId) return;
  currentZoneId = zoneId;
  // 记录已到访区域
  const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
  if (!W.zones) W.zones = {};
  if (!W.zones[`coral:${zoneId}`]) {
    W.zones[`coral:${zoneId}`] = true;
    gameState.save();
  }
  const index = ZONE_IDS.indexOf(zoneId) + 1;
  const total = ZONE_IDS.length;

  if (!zoneLoader.isLoaded(zoneId)) {
    zoneNav.loading = true;
    const token = ++zoneNav.token;
    if (mode === 'walk') visitor.setActive(false);
    if (typeof touchJoy !== 'undefined') { touchJoy.active = false; touchJoy.x = 0; touchJoy.y = 0; }
    zoneUI.begin(zone, { zoneCount: zoneLoader.loadedIds().length + 1, total });
    zoneBadge.hide?.();
    let failed = false;
    try {
      await zoneLoader.loadZone(zoneId, (p, stepIdx) => zoneUI.setProgress(p, stepIdx));
    } catch (err) {
      failed = true;
      console.error('[zone] 区域加载失败:', zoneId, err);
    }
    if (token !== zoneNav.token) return;
    if (!failed) zoneUI.setProgress(1, zoneUI.steps.length);
    await zoneUI.end({ holdMs: failed ? 120 : 260 });
    zoneNav.loading = false;
    if (failed) {
      // 加载失败时不卡死：恢复步行并回到已加载区域
      currentZoneId = prevZoneId;
      if (mode === 'walk' && currentIsland === 'coral') visitor.setActive(true);
      return;
    }
    refreshEntryState(true);
    refreshRideSubtitles();
    refreshMarkerRecords();
    refreshGuideBoard();
    tourMap.refresh();
    starMap.refresh();
    if (mode === 'walk' && currentIsland === 'coral' && !tourMap.isOpen() && !starMap.isOpen()) {
      visitor.setActive(true);
    }
  } else if (!initial && prevZoneId !== zoneId) {
    // 已加载区域再次进入：播放统一的快速掠过动效（不阻塞自由探索）
    zoneUI.pulse(zone, { zoneCount: zoneLoader.loadedIds().length, total });
  }
  if (currentIsland === 'coral' && !tourMap.isOpen() && !starMap.isOpen()) {
    zoneBadge.set(zone, { index, total, show: true, pulse: true });
  } else {
    zoneBadge.hide();
  }
}

/* ================================================================== */
/*  启动                                                               */
/* ================================================================== */
setupTouchUI();
interact.setVisible(false);
crowdHub.userData.playerActive = false;
openingShot.poseInitial(camera);
animate();

// 首帧渲染后：先加载出生所在的入口区域（带区域加载动效），再移除全屏加载圈并启动开场镜头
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
let booted = false;
async function bootWorld() {
  if (booted) return;
  booted = true;
  const loading = document.getElementById('loading');
  if (loading) loading.style.display = 'none';
  await enterZone('arrival', { initial: true });
  // 入口区域的导览板/售票标记就绪后刷新一次
  refreshEntryState(true);
  refreshRideSubtitles();
  refreshMarkerRecords();
  refreshGuideBoard();
  finishLoading();
}
requestAnimationFrame(() => requestAnimationFrame(() => {
  bootWorld().catch((err) => { console.error('[boot] 失败:', err); finishLoading(); });
}));
setTimeout(() => { if (!zoneLoader.isLoaded('arrival')) bootWorld().catch(() => finishLoading()); }, 4200);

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
  sunChase, sunRide, sunHud, tourMap, starMap, worldManager, extremeHud, tunnelRide,
  extremeRides, ISLANDS,
  travelToIsland, startExtreme, exitExtremeToWalk,
  getCurrentIsland: () => currentIsland,
  enterWalk, exitRideToWalk, startRide, buyTicket, openingShot, refreshMarkerRecords, refreshRideSubtitles, refreshGuideBoard, checkParkCompletion, completionSnapshot, festival,
  game: { G, collectibles, completeRide, getState: () => gameState, pointsHud, RIDE_COSTS, TICKET_PRICE },
  getMode: () => mode,
  zoneLoader, zoneUI, zoneBadge, enterZone, ZONES, ZONE_BY_ID,
  getCurrentZoneId: () => currentZoneId,
  getRace,
  stepFrames: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); },
};
