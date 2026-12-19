import * as THREE from 'three';
import { buildWorld } from './islands/coral/buildWorld.js';
import { createAtmosphere } from './shared/scene/atmosphere.js';
import { createEquipment } from './extreme/equipment.js';
import { createExperience, awardExperience, controlLabel } from './shared/player/experience.js';
import { createVisitor, RUN_SPEED } from './shared/player/visitor.js';
import { coralWalkOptions } from './islands/coral/walkProfile.js';
import { createIslandInteractables, getVisitorSpawn } from './islands/coral/markers.js';
import { createInteractables, createMarker } from './shared/world/interactables.js';
import { createJetSkiRide, createWheelRide, createCoasterRide, createCarouselRide, createPendulumRide, createShipRide, createSpeedFx } from './islands/coral/visitor/rides.js';
import { createGameState } from './shared/game/state.js';
import { createCollectibles, STARFISH_SPOTS } from './islands/coral/collectibles.js';
import { createZoneLoader } from './islands/coral/zoneLoader.js';
import { createZoneLoaderUI, createZoneBadge } from './islands/coral/zoneLoaderUI.js';
import { createIslandHome } from './shared/ui/islandHome.js';
import { ZONES, ZONE_BY_ID, ZONE_IDS, zoneIdAt, zoneOfProject, isProjectDone, isZoneDone } from './islands/coral/zoneMap.js';
import { createSfx } from './shared/game/audio.js';
import { createPointsHud } from './shared/game/pointsHud.js';
import { createEnergyHud } from './shared/game/energyHud.js';
import { createDayNightHud } from './shared/ui/dayNightHud.js';
import { createDayNightCycle } from './shared/game/dayNight.js';
import { createServiceFacilities } from './shared/world/facilities.js';
import { heightAt as coralHeightAt } from './islands/coral/terrain.js';
import { ENERGY_MAX, FOOD_COST, tickEnergy, buyEnergyFood as buyEnergyFoodState } from './shared/game/energy.js';
import {
  TICKET_PRICE, RIDE_COSTS, STAR_POINTS, STAR_BONUS_ALL, recordGreeting,
  unlockProject, completePaidProject, recordExtremeResult, projectOffer,
} from './shared/game/economy.js';
import { makeAdmissionRule } from './islands/coral/entrance.js';
import { createIslandIntro } from './shared/scene/islandIntro.js';
import { createPost } from './shared/scene/post.js';
import { createSettingsUI } from './shared/ui/settingsUI.js';
import { createCarpetFx } from './shared/game/ambientAudio.js';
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
/*  构建世界（底座常驻；所有区域与主题岛在启动时一次性全部构建）            */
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
const speedFx = createSpeedFx(scene);

/* ---- 第一人称步行控制器（负责珊瑚湾与四座主题岛的步行） ---- */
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
// 保留对 world.crowd 的兼容访问：所有区域的游客共用同一套玩家/相机状态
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

/* ---- 全岛区域构建器（稍后传入回调，回调可引用下方函数声明） ---- */
let zoneLoader = null;
let zoneUI = null;
let zoneBadge = null;
let islandHome = null;
let currentZoneId = 'arrival';
let zoneLoading = false;
let zoneEnterToken = 0;

const sfx = createSfx();
const ambient = createCarpetFx();
let sensitivity = 1;
const settingsUI = createSettingsUI({
  atmosphere,
  onVolume: (v) => { sfx.setVolume?.(v); ambient.setVolume?.(v); },
  onSensitivity: (v) => { sensitivity = v; visitor.setLookSensitivity(v); },
  onQuality: (q) => { qualityLevel = q; applyQuality(); },
  onMusic: (on) => ambient.setMusic?.(on),
});
let currentIsland = 'coral';
const gameState = createGameState();
const G = gameState.data;
const worldManager = createWorldManager(scene, {
  builders: { emerald: buildEmerald, cloudveil: buildCloudveil, dream: buildDream, neon: buildNeon },
  onTravelRequest: () => starMap.open(),
  onFacilityAction: (key, facility, islandId) => onMarkerAction(key, facility, islandId),
  onRegisterLights: (root) => registerZoneLights(root),
});
const extremeHud = createExtremeHud();
extremeHud.onRetry = () => { if (isExtremeMode(mode)) retryExtreme(); };
extremeHud.onExit = () => { if (isExtremeMode(mode)) exitExtremeToWalk(); };
const tunnelRide = createTunnelRide(worldManager.tunnelScenery.curve);
const extremeRideCache = {};
function getExtremeRide(key) {
  if (extremeRideCache[key]) return extremeRideCache[key];
  const islandId = SPORT_BY_KEY[key]?.islandId;
  const data = worldManager.ensureIsland(islandId)?.data || null;
  const factory = {
    zipline: createZiplineRide, highline: createHighlineRide,
    skyglider: createSkygliderRide, maglev: createMaglevRide,
  }[key];
  if (!factory) return null;
  const ride = factory(data);
  const gear = createEquipment(key);
  scene.add(gear.rig);
  ride.attachEquipment(gear);
  extremeRideCache[key] = ride;
  return ride;
}
const extremeRides = new Proxy({}, { get: (_, k) => getExtremeRide(k) });
const starMap = createStarMap({
  getState: () => G,
  getCurrentIsland: () => currentIsland,
  getLocalGuide: () => {
    const { pos, yaw } = visitor.visitor;
    const [x, z] = visitor.localXY(pos.x, pos.z);
    return { player: { x, z, yaw }, points: worldManager.getIsland(currentIsland)?.data?.projects || [] };
  },
  onTravel: (targetId) => travelToIsland(targetId),
});
// 任一浮层打开时：清空移动/骑乘按键、释放鼠标锁，避免浮层期间角色滑动
function onOverlayVisibilityChange(open) {
  if (!open) return;
  resetInput();
  if (document.pointerLockElement === canvas || document.pointerLockElement === document.body) document.exitPointerLock?.();
}
function syncZoneBadge() {
  if (!zoneBadge) return;
  const z = ZONE_BY_ID[currentZoneId];
  if (!z || currentIsland !== 'coral') { zoneBadge.hide(); return; }
  zoneBadge.set(z, { index: ZONE_IDS.indexOf(currentZoneId) + 1, total: ZONE_IDS.length, show: !starMap.isOpen(), pulse: false });
}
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
// 珊瑚湾已有能力补给点；这里补建一座独立酒店，并将服务灯纳入夜景系统。
const coralFacilities = createServiceFacilities({
  islandId: 'coral', parent: scene, heightAt: coralHeightAt, includeHotel: true, includeEnergy: false,
});
for (const service of coralFacilities.services) {
  const marker = createMarker(service);
  marker.facility = service.facility;
  marker.onUse = () => onMarkerAction(service.key, service.facility, 'coral');
  scene.add(marker.group);
  sharedInter.add(marker);
}
visitor.addColliders?.(coralFacilities.colliders);
registerZoneLights(coralFacilities.group);
// 海星门面：各区域的海星在区域加载时按所属区域创建（总数仍为 12）
const collectibles = {
  total: STARFISH_SPOTS.length,
  get group() { return null; },
  update(dt, t, pos) {
    for (const rec of zoneLoader?.records?.() || []) rec.stars?.update(dt, t, pos);
  },
};
const pointsHud = createPointsHud(() => {
  if (mode === 'walk' && !nightActivityDisabled && !zoneNav.loading && !settingsUI.isOpen()) starMap.open();
});
const energyHud = createEnergyHud();
const dayNight = createDayNightCycle();
const dayNightHud = createDayNightHud();
const festival = { lit: false, glow: 0 };
const openingShot = createIslandIntro();
zoneUI = createZoneLoaderUI();
zoneBadge = createZoneBadge();

/* ---- 设施圆牌个人记录 ---- */
const RIDE_MARKER_KEYS = ['jetski', 'wheel', 'coaster', 'carousel', 'pendulum', 'ship'];
const ALL_RIDE_KEYS = RIDE_MARKER_KEYS;
function formatRecord(key) {
  const r = G.records?.[key] || {};
  if (key === 'coaster') {
    if (!r.rides) return ['未体验 · 按 E 上车'];
    return [`最高 ${Math.round(r.bestKmh || 0)} km/h · ×${r.rides}`];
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
  jetski: { title: '摩托艇大赛', sub: '按 E 登艇 · 手动驾驶', icon: '⚡', bg: '#ffd166', fg: '#7a2c14', ring: '#ffd166' },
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
    const sub = G.ticket ? projectOffer(G, key) : `需先购票 · ${RIDE_COSTS[key]} 点`;
    m.setSign({ title: cfg.title, sub, icon: cfg.icon });
  }
}

let energyWarningLevel = null;
let energyDirty = false;
let energySaveAccumulator = 0;
function saveEnergyProgress(force = false) {
  if (!force && !energyDirty) return;
  gameState.save();
  energyDirty = false;
  energySaveAccumulator = 0;
}
function refreshEnergyHud() {
  energyHud.set(G.energy, ENERGY_MAX);
  if (G.energy > 1) energyWarningLevel = null;
}
function refreshEnergyShopSign() {
  const marker = facilityMarker('energy-shop');
  if (!marker) return;
  const full = G.energy >= ENERGY_MAX;
  marker.setSign({
    title: currentIsland === 'coral' ? '能力补给点' : '能量补给站',
    sub: full ? '体力已满 · 可继续探索' : `${FOOD_COST} 点 · 食物补充 1 格（${G.energy}/${ENERGY_MAX}）`,
    icon: '🍙',
  });
}
function syncEnergyWalkLock() {
  // 夜间即使体力耗尽也允许走到酒店；睡眠本身仍会保持锁定。
  visitor.setMovementLocked?.(G.energy <= 0 && dayNight.phase === 'day');
}
function buyEnergyFood() {
  if (mode !== 'walk') return false;
  const result = buyEnergyFoodState(G, G.points);
  if (!result.ok) {
    sfx.deny();
    if (result.reason === 'full') settingsUI.showToast('体力已满，无需购买食物', 1600);
    else {
      pointsHud.flashFail();
      settingsUI.showToast(`点数不足，还需要 ${FOOD_COST} 点购买食物`, 1800);
    }
    return false;
  }
  G.points = result.points;
  gameState.save();
  energyDirty = false;
  energySaveAccumulator = 0;
  refreshEnergyHud();
  refreshEnergyShopSign();
  pointsHud.set(G.points, G.ticket);
  pointsHud.pulseGain();
  energyHud.warn();
  energyWarningLevel = null;
  syncEnergyWalkLock();
  sfx.pickup();
  settingsUI.showToast(`购买食物 · 体力恢复 1 格（${G.energy}/${ENERGY_MAX}）`, 1800);
  return true;
}
function updateWalkingEnergy(dt) {
  const moving = mode === 'walk' && visitor.visitor.active && !starMap.isOpen()
    && !zoneNav.loading && visitor.visitor.speed > 0.08;
  if (moving) {
    energyDirty = true;
    energySaveAccumulator += Math.max(0, Number(dt) || 0);
  }
  const lost = tickEnergy(G, dt, moving);
  if (lost > 0) {
    saveEnergyProgress(true);
    refreshEnergyHud();
    refreshEnergyShopSign();
    energyHud.warn();
  } else if (energyDirty && (!moving || energySaveAccumulator >= 2)) {
    saveEnergyProgress();
  }
  if (G.energy <= 1 && energyWarningLevel !== G.energy) {
    energyWarningLevel = G.energy;
    settingsUI.showToast(G.energy <= 0
      ? '体力耗尽 · 请前往能力补给点购买食物'
      : '体力只剩 1 格 · 请前往能力补给点补充食物', 2600);
    energyHud.warn();
  }
  syncEnergyWalkLock();
}
refreshMarkerRecords();
window.addEventListener('beforeunload', () => saveEnergyProgress(true));

gameState.save();
pointsHud.set(G.points, G.ticket);
refreshEnergyHud();
refreshEnergyShopSign();

// 验票围栏：未购票或不在闸口开口处不能穿入围栏线（仅珊瑚湾生效）
const admissionRule = makeAdmissionRule(() => !!G.ticket);
visitor.setMoveRule(admissionRule);

function getEntranceComplex() { return zoneLoader?.get('arrival')?.entranceComplex || null; }
function refreshEntryState(instant = true) {
  pointsHud.set(G.points, G.ticket);
  refreshEnergyHud();
  refreshEnergyShopSign();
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
  if (!adaptive.enabled || qualityLevel === 'low' || mode === 'home' || mode === 'loading') return;
  adaptive.acc += rawDt;
  adaptive.frames++;
  adaptive.cooldown -= rawDt;
  if (adaptive.frames >= 45 || (adaptive.frames >= 8 && adaptive.acc >= 0.8)) {
    const avg = adaptive.acc / adaptive.frames;
    adaptive.acc = 0; adaptive.frames = 0;
    if (adaptive.cooldown <= 0) {
      // 在降低像素密度前先省下整场景的第二次几何绘制。恢复时反向操作。
      if (avg > 0.09 && (adaptive.current > adaptive.min || post.gtao.enabled)) {
        post.setGtaoEnabled(false);
        adaptive.current = adaptive.min;
        renderer.setPixelRatio(adaptive.current);
        onResize();
        adaptive.cooldown = 3;
      } else if (avg > 1 / 32 && post.gtao.enabled) {
        post.setGtaoEnabled(false);
        adaptive.cooldown = 2.5;
      } else if (avg > 1 / 42 && adaptive.current > adaptive.min) {
        adaptive.current = Math.max(adaptive.min, adaptive.current - 0.15);
        renderer.setPixelRatio(adaptive.current);
        onResize();
        adaptive.cooldown = 2.5;
      } else if (avg < 1 / 56 && adaptive.current < adaptive.base) {
        adaptive.current = Math.min(adaptive.base, adaptive.current + 0.1);
        renderer.setPixelRatio(adaptive.current);
        onResize();
        adaptive.cooldown = 2.5;
      } else if (avg < 1 / 58 && !post.gtao.enabled) {
        post.setGtaoEnabled(true);
        adaptive.cooldown = 6;
      }
    }
  }
}
let mode = 'home'; // home | loading | opening | walk | jetski | ... | zipline | highline | skyglider | maglev | tunnel
let pendingSpawn = null;
const EXTREME_MODES = new Set(['zipline', 'highline', 'skyglider', 'maglev']);
const isExtremeMode = (m) => EXTREME_MODES.has(m);
const ISLAND_SPAWNS = {
  coral: null,
  emerald: { x: 19.5, z: 15.0, yaw: 0.844 },
  cloudveil: { x: 16.8, z: 9.7, yaw: 1.0 },
  dream: { x: 15.2, z: 11.4, yaw: 1.25 },
  neon: { x: 18.4, z: 6.0, yaw: 1.256 },
};
let cameraBlend = null;
let experience = null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coralRides = { jetski: jetRide, wheel: wheelRide, coaster: coasterRide,
  carousel: carouselRide, pendulum: pendulumRide, ship: shipRide };
const isRideMode = (m) => Object.hasOwn(coralRides, m);
const lookKeys = new Set();
let nightActivityDisabled = false;

function activeInteractables() {
  if (currentIsland === 'coral') return sharedInter;
  return worldManager.getInteractables(currentIsland) || null;
}
function facilityMarker(key) {
  return activeInteractables()?.findByKey?.(key) || null;
}
function syncActivityGate(enabled) {
  nightActivityDisabled = !enabled;
  const registry = activeInteractables();
  if (!registry?.items) return;
  for (const marker of registry.items) {
    const service = marker.facility === 'hotel' || marker.facility === 'energy';
    marker.enabled = service || enabled;
    if (!marker.enabled) marker.group.visible = false;
  }
  if (enabled) {
    for (const marker of registry.items) marker.group.visible = true;
    refreshExperienceSigns(currentIsland);
    refreshRideSubtitles();
  }
  registry.update?.({ x: 1e9, z: 1e9 });
}
function syncDayNightHud() {
  const snapshot = dayNight.snapshot(currentIsland);
  dayNightHud.set(snapshot);
  dayNightHud.show(mode !== 'home' && mode !== 'loading' && (snapshot.phase !== 'day' || snapshot.remaining < 12));
}
function stopActivityForNight() {
  if (experience) endExperience(false);
  else if (isRideMode(mode)) exitRideToWalk();
  else if (isExtremeMode(mode)) exitExtremeToWalk();
}
function enterNight() {
  stopActivityForNight();
  atmosphere.setNight?.(true);
  syncActivityGate(false);
  visitor.setMovementLocked?.(false);
  dayNightHud.show(true);
  settingsUI.showToast('夜幕降临 · 活动暂停，请回酒店睡觉', 3600);
}
function finishHotelSleep() {
  atmosphere.setNight?.(false);
  atmosphere.setTime('day');
  syncActivityGate(true);
  G.energy = ENERGY_MAX;
  G.energyWalkSeconds = 0;
  gameState.save();
  visitor.setMovementLocked?.(false);
  refreshEnergyHud();
  refreshEnergyShopSign();
  dayNightHud.show(true);
  settingsUI.showToast('天亮了 · 体力已补满，所有活动恢复', 2600);
}
function startHotelSleep() {
  if (dayNight.phase !== 'night') {
    settingsUI.showToast('现在还是白天，夜间再回酒店休息', 1800);
    return false;
  }
  if (!dayNight.startSleep(currentIsland)) return false;
  resetInput();
  visitor.setMovementLocked?.(true);
  dayNightHud.show(true);
  settingsUI.showToast('已入住酒店 · 请休息 30 秒', 1800);
  return true;
}
function updateDayNight(dt) {
  if (mode === 'tunnel' || mode === 'opening') return;
  const events = dayNight.update(dt, currentIsland);
  for (const event of events) {
    if (event === 'night') enterNight();
    if (event === 'day') finishHotelSleep();
  }
  if (dayNight.phase === 'sleeping') visitor.setMovementLocked?.(true);
  syncDayNightHud();
}

function setCoralVisible(v) {
  for (const o of baseCoralObjects) o.visible = v;
  zoneLoader?.setAllVisible(v);
  const sky = world.sky?.mesh; if (sky) sky.visible = v;
  const water = world.water?.mesh; if (water) water.visible = v;
  worldManager.stations.coral.group.visible = v;
  worldManager.stations.coral.marker.group.visible = v;
  if (!v) { interact.setVisible(false); interact.inter.update({ x: 1e9, z: 1e9 }); }
}

function ensureIslandVisible(id) {
  // 主题岛按需加载，这里只切换步行碰撞、移动规则与交互回调
  if (id !== 'coral') {
    visitor.setMoveRule(null);
    const mod = worldManager.ensureIsland(id);
    const d = mod?.data;
    if (d) {
      visitor.setIsland(id);
      visitor.setWorldObstacles(id, [...(d.obstacles || []), ...(d.colliders || [])], d.walkDecks);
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
    refreshExperienceSigns(id);
    return mod;
  }
  visitor.setIsland('coral');
  visitor.setMoveRule(admissionRule);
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

function beginBlend(dur) {
  canvas.style.opacity = '';
  cameraBlend = { t: 0, dur, fromPos: camera.position.clone(), fromQuat: camera.quaternion.clone(), fromFov: camera.fov };
}

// 短距离平滑入座；跨越建筑或高空时淡切，避免镜头快速穿过实物。
function blendCamera(dt) {
  const b = cameraBlend;
  if (!b) return;
  b.t = Math.min(1, b.t + dt / b.dur);
  b.cut ??= reducedMotion.matches || b.fromPos.distanceToSquared(camera.position) > 16;
  const k = b.cut ? Number(b.t >= 0.5) : b.t * b.t * (3 - 2 * b.t);
  if (b.cut) canvas.style.opacity = Math.abs(2 * b.t - 1).toFixed(3);
  camera.position.lerp(b.fromPos, 1 - k);
  camera.quaternion.slerp(b.fromQuat, 1 - k);
  camera.fov = THREE.MathUtils.lerp(b.fromFov, camera.fov, k);
  camera.updateProjectionMatrix();
  if (b.t >= 1) { cameraBlend = null; canvas.style.opacity = ''; }
}

function enterWalk(spawn = null) {
  if (isRideMode(mode)) endAnyRide(false);
  const fromOpening = mode === 'opening' || mode === 'none';
  mode = 'walk';
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  visitor.setActive(true);
  visitor.setMovementLocked?.(G.energy <= 0);
  const sp = spawn || getVisitorSpawn();
  visitor.teleport(sp.x, sp.z, sp.yaw, sp.pitch || 0);
  interact.setVisible(true);
  interact.inter.update(visitor.visitor.pos);
  camera.fov = 62;
  camera.updateProjectionMatrix();
  refreshEntryState();
  refreshRideSubtitles();
  refreshMarkerRecords();
  syncZoneBadge();
  pointsHud.show(true);
  energyHud.show(true);
  refreshEnergyHud();
  refreshEnergyShopSign();
  if (fromOpening) {
    // 开场镜头最后一帧已与步行视角重合，直接接管，不做混合
    visitor.snap(camera);
    cameraBlend = null; canvas.style.opacity = '';
  } else {
    beginBlend(0.6);
  }
}

/* ================================================================== */
/*  登岛开场：全景俯视环绕一周 → 缓慢切入出生点第一人称视角              */
/* ================================================================== */
let introContext = null; // { id, spawnLocal, arrived }
function startIslandIntro(id, spawnLocal, { arrived = false } = {}) {
  const o = ISLAND_ORIGIN[id] || { x: 0, z: 0 };
  const want = {
    x: spawnLocal?.x ?? 0, z: spawnLocal?.z ?? 0,
    yaw: spawnLocal?.yaw ?? 0, pitch: spawnLocal?.pitch ?? 0,
  };
  // 出生点落在障碍/坡地内时，先按步行碰撞解析到最近可站点，保证开场最后一帧与实际步行位置完全重合
  visitor.teleport(o.x + want.x, o.z + want.z, want.yaw, want.pitch);
  const sp = {
    x: visitor.visitor.pos.x - o.x,
    z: visitor.visitor.pos.z - o.z,
    yaw: want.yaw, pitch: want.pitch,
  };
  const heightAt = (x, z) => visitor.groundAt(o.x + x, o.z + z);
  openingShot.prepare({ islandId: id, origin: o, heightAt, spawn: sp });
  introContext = { id, spawnLocal: sp, arrived };
  mode = 'opening';
  visitor.setActive(false);
  visitor.clearKeys();
  visitor.setAnalog?.(0, 0);
  if (document.pointerLockElement === canvas || document.pointerLockElement === document.body) document.exitPointerLock?.();
  interact.setVisible(false);
  if (id === 'coral') interact.inter.update({ x: 1e9, z: 1e9 });
  zoneBadge.hide();
  pointsHud.show(false);
  energyHud.show(false);
  openingShot.poseInitial(camera);
  openingShot.begin();
}
function currentIslandIntro() { return openingShot; }

/** 主题岛开场结束：平滑接管为步行 */
function enterNewIslandWalk(id, spawnLocal = null) {
  const sp = spawnLocal || ISLAND_SPAWNS[id] || { x: 0, z: 0, yaw: 0 };
  mode = 'walk';
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  visitor.setDynamicColliders?.([]);
  visitor.setActive(true);
  visitor.setMovementLocked?.(G.energy <= 0);
  const o = ISLAND_ORIGIN[id];
  visitor.teleport(o.x + sp.x, o.z + sp.z, sp.yaw, sp.pitch || 0);
  visitor.snap(camera);
  camera.fov = 62;
  camera.updateProjectionMatrix();
  interact.setVisible(false);
  zoneBadge.hide();
  pointsHud.show(true);
  energyHud.show(true);
  refreshEnergyHud();
  const islandInter = worldManager.getInteractables(id);
  if (islandInter) islandInter.update({ x: visitor.visitor.pos.x - o.x, z: visitor.visitor.pos.z - o.z });
  sfx.fanfare?.() || sfx.pickup?.();
}

function finishIslandIntro() {
  const ctx = introContext;
  introContext = null;
  if (!ctx) return;
  if (ctx.id === 'coral') {
    enterWalk(ctx.spawnLocal);
  } else {
    enterNewIslandWalk(ctx.id, ctx.spawnLocal);
  }
  if (ctx.arrived) settingsUI.showToast(`抵达 · ${ISLAND_BY_ID[ctx.id]?.name || ''}`, 2600);
}

function endAnyRide(resetRace = true) {
  for (const [key, ride] of Object.entries(coralRides)) {
    if (!ride.state.active) continue;
    ride.stop();
    if (key === 'jetski' && resetRace) race.endPlayerRide();
  }
  for (const ride of Object.values(extremeRideCache)) {
    if (ride.state.active) { ride.stop(); extremeHud.hide(); }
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
  sfx.turnstile();
  refreshEntryState(false);
  refreshRideSubtitles();
  pointsHud.pulseGain();
  starMap.refresh();
  return true;
}

function chargeRide(key) {
  if (!unlockProject(G, key)) {
    sfx.deny();
    pointsHud.flashFail();
    settingsUI.showToast('点数不足 · 可先收集海星或完成免费体验', 2200);
    return false;
  }
  saveEnergyProgress(true);
  pointsHud.set(G.points, G.ticket);
  if (currentIsland === 'coral') refreshRideSubtitles();
  else refreshExperienceSigns(currentIsland);
  return true;
}

function startRide(kind) {
  if (mode !== 'walk' || nightActivityDisabled || currentIsland !== 'coral' || !isRideMode(kind)) return;
  if (!G.ticket) {
    settingsUI.showToast('请先在入口购买门票', 1800);
    return;
  }
  if (!chargeRide(kind)) return;
  resetInput();
  sfx.click();
  visitor.setActive(false);
  energyHud.show(false);
  mode = kind;
  if (kind === 'jetski') race.beginPlayerRide();
  coralRides[kind].start();
  document.body.classList.replace('mode-walk', 'mode-riding');
  interact.setVisible(false);
  if (interact.inter.getActive()) interact.inter.update({ x: 1e9, z: 1e9 });
  beginBlend(0.85);
}

function exitRideToWalk() {
  if (!isRideMode(mode)) return;
  resetInput();
  endAnyRide(true);
  returnToIsland();
  interact.setVisible(true);
  interact.inter.update(visitor.visitor.pos);
}

function startExtreme(key) {
  if (mode !== 'walk' || nightActivityDisabled) return;
  const cfg = SPORT_BY_KEY[key];
  if (!cfg) return;
  const islandId = cfg.islandId;
  if (currentIsland !== islandId) return;
  const ride = extremeRides[key];
  if (!ride) return;
  if (!chargeRide(key)) return;
  resetInput();
  visitor.setActive(false);
  energyHud.show(false);
  mode = key;
  document.body.classList.remove('mode-walk');
  document.body.classList.add('mode-riding');
  interact.setVisible(false);
  extremeHud.hideCard();
  const hint = touchJoy.reset ? {
    zipline: '峡谷滑翔：左右穿环、上下调高，终点前下拉刹停',
    highline: '左右轻推摇杆，对抗横风保持平衡',
    skyglider: '上下升降 · 左右横滚 · 按住冲刺穿环',
    maglev: '左右走线 · 上推加速 · 下拉制动散热',
  }[key] : EXTREME_HINTS[key];
  extremeHud.configure({
    title: cfg.name, en: key.toUpperCase(),
    hint,
    extraLabel: EXTREME_META[key].extraLabel,
    m1Label: EXTREME_META[key].m1Label, m2Label: EXTREME_META[key].m2Label,
    m2Cool: EXTREME_META[key].m2Cool !== false,
  });
  ride.start(() => {
    extremeHud.hideCard();
    if (!touchJoy.reset) extremeHud.showToast(hint, 3200);
  });
  beginBlend(0.85);
  sfx.click();
}

const EXTREME_HINTS = {
  zipline: 'A/D 左右穿越靶环 · W/S 调整高度 · 终点前按住 S 刹停',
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
  if (!isExtremeMode(mode) || !extremeRides[mode].state.finishedShown) return;
  const key = mode;
  extremeHud.hideCard();
  resetInput();
  extremeRides[key].retry();
  beginBlend(0.55);
}

function exitExtremeToWalk() {
  if (!isExtremeMode(mode)) return;
  const key = mode;
  resetInput();
  extremeRides[key].stop();
  extremeHud.hide();
  returnToIsland();
}

// 游客在乘坐期间仍会移动。下车前重新取样，分区边界两侧的游客都要避让。
function syncCrowdCollisions() {
  const wp = visitor.visitor.pos;
  const nearby = [];
  for (const rec of zoneLoader.records()) {
    for (const person of rec.crowd?.userData.people || []) {
      if (Math.abs(person.x - wp.x) < 4 && Math.abs(person.z - wp.z) < 4) {
        nearby.push({ t: 'c', x: person.x, z: person.z, r: 0.26 * person.scale });
      }
    }
  }
  visitor.setDynamicColliders(nearby);
}

function syncCloudveilCrowd() {
  const mod = worldManager.getIsland(currentIsland);
  const crowd = mod?.data?.crowd;
  if (!crowd?.userData) {
    visitor.setDynamicColliders([]);
    return;
  }
  const o = ISLAND_ORIGIN[currentIsland];
  const wp = visitor.visitor.pos;
  const lx = wp.x - o.x, lz = wp.z - o.z;
  crowd.userData.setPlayer?.(lx, wp.y, lz, mode === 'walk');
  if (mode !== 'walk') {
    visitor.setDynamicColliders([]);
    return;
  }
  const nearby = [];
  for (const person of crowd.userData.people || []) {
    if (Math.abs(person.x - lx) < 4 && Math.abs(person.z - lz) < 4) {
      nearby.push({ t: 'c', x: person.x + o.x, z: person.z + o.z, r: 0.24 * (person.group?.scale?.x || 1) });
    }
  }
  visitor.setDynamicColliders(nearby);
}

// 优先返回原有站位，若被占用则由 teleport 在附近寻找合法落点。
function returnToIsland() {
  mode = 'walk';
  document.body.classList.replace('mode-riding', 'mode-walk');
  if (currentIsland === 'coral') syncCrowdCollisions();
  else if (currentIsland === 'cloudveil') visitor.setDynamicColliders?.([]);
  const { pos, yaw, pitch } = visitor.visitor;
  visitor.teleport(pos.x, pos.z, yaw, pitch);
  visitor.setActive(true);
  visitor.setMovementLocked?.(G.energy <= 0);
  energyHud.show(true);
  refreshEnergyHud();
  refreshEnergyShopSign();
  beginBlend(0.55);
  visitor.snap(camera);
  if (currentIsland === 'cloudveil') syncCloudveilCrowd();
  camera.fov = 62;
  camera.updateProjectionMatrix();
}

function startExperience(project) {
  const factory = worldManager.getIsland(currentIsland)?.data.experiences?.[project.key];
  if (!factory || project.islandId !== currentIsland || mode !== 'walk' || nightActivityDisabled) return;
  saveEnergyProgress(true);
  resetInput();
  energyHud.show(false);
  const action = controlLabel(project, !!touchJoy.reset);
  const hint = text => settingsUI.showToast(`${action} · ${text}`, 4200);
  experience = createExperience(currentIsland, project, factory, sfx.experience, hint);
  visitor.setActive(false);
  mode = 'experience';
  document.body.classList.replace('mode-walk', 'mode-riding');
  hint(experience.hint);
  beginBlend(0.65);
}

function endExperience(completed) {
  if (!experience) return;
  resetInput();
  const { project } = experience;
  experience.stop();
  experience = null;
  settingsUI.showToast('', 0);
  if (completed && awardExperience(G, project)) {
    gameState.save();
    pointsHud.set(G.points, G.ticket);
    pointsHud.pulseGain();
    sfx.reward();
    starMap.refresh();
    refreshExperienceSigns(currentIsland);
  }
  returnToIsland();
}

function refreshExperienceSigns(id) {
  for (const marker of worldManager.getIsland(id)?.markers || []) {
    const p = marker.project;
    if (p?.type === 'sport') {
      const sub = projectOffer(G, p.key);
      if (marker.sub !== sub) marker.setSign({ title: p.name, sub, icon: p.icon });
    } else if (p?.type === 'experience' && G.world.projects[p.key] && !marker.completed) {
      marker.completed = true;
      const repeat = touchJoy.reset ? '点互动重玩' : '按 E 重玩';
      marker.setSign({ title: p.name, sub: `已完成 · ${repeat}`, icon: p.icon });
    }
  }
}

/* ---- 跳岛：从海底隧道站打开星图后选择目标岛 ---- */
let travelLock = false;
async function travelToIsland(targetId) {
  if (zoneNav.loading) return;
  if (travelLock || !ISLAND_BY_ID[targetId] || targetId === currentIsland) return;
  if (mode !== 'walk' || nightActivityDisabled || dayNight.phase === 'sleeping') return;
  const route = getTunnelRoute(currentIsland, targetId);
  saveEnergyProgress(true);
  travelLock = true;
  visitor.setActive(false);
  visitor.clearKeys();
  // 目标岛尚未加载（例如首页直接进入了其它岛）：先加载再出发
  if (!isIslandLoaded(targetId)) {
    zoneNav.loading = true;
    zoneUI.begin(islandLoaderMeta(targetId), {});
    zoneUI.setProgress(0.03);
    try {
      await loadIsland(targetId, (p) => zoneUI.setProgress(0.03 + p * 0.94));
    } catch (err) {
      console.error('[travel] 目标岛加载失败:', err);
    }
    zoneUI.setProgress(1);
    await zoneUI.end({ holdMs: 120 });
    zoneNav.loading = false;
    if (!isIslandLoaded(targetId) || targetId === currentIsland) {
      travelLock = false;
      if (mode === 'walk') visitor.setActive(true);
      return;
    }
  }
  interact.setVisible(false);
  energyHud.show(false);
  settingsUI.showToast('海底隧道 · 潜航中…', 2200);
  tunnelRide.start({
    from: currentIsland, to: targetId, duration: 4.2,
    onEnter: () => {
      mode = 'tunnel';
      document.body.classList.remove('mode-walk');
      document.body.classList.add('mode-riding');
      // 显示隧道场景
      syncZoneBadge();
      if (currentIsland === 'coral') setCoralVisible(false);
      else worldManager.islands[currentIsland]?.root && (worldManager.islands[currentIsland].root.visible = false);
      worldManager.tunnelScenery.group.visible = true;
      resetInput();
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
      document.body.classList.add('mode-walk');
      document.body.classList.remove('mode-riding');
      if (targetId === 'coral') {
        setCoralVisible(true);
        if (worldManager.islands[prev]?.root) worldManager.islands[prev].root.visible = false;
        refreshEntryState(true);
        refreshRideSubtitles();
        refreshMarkerRecords();
        refreshGuideBoard();
      } else {
        const mod = worldManager.ensureIsland(targetId);
        if (mod?.root) mod.root.visible = true;
        // 隐藏其它新岛
        for (const id of NEW_ISLAND_IDS) {
          if (id !== targetId && worldManager.islands[id]?.built) worldManager.islands[id].root.visible = false;
        }
      }
      ensureIslandVisible(targetId);
      dayNight.enterIsland(targetId);
      syncActivityGate(dayNight.phase === 'day');
      atmosphere.setNight?.(dayNight.phase !== 'day');
      applyIslandEnv(targetId);
      visitor.setDynamicColliders?.([]);
      // 抵达后同样播放「全景俯视环绕一周 → 切入出生点」开场
      let spLocal;
      if (targetId === 'coral') {
        const sp = getVisitorSpawn();
        spLocal = { x: sp.x, z: sp.z, yaw: sp.yaw, pitch: sp.pitch || 0 };
      } else {
        spLocal = ISLAND_SPAWNS[targetId] || { x: 0, z: 0, yaw: 0 };
      }
      startIslandIntro(targetId, spLocal, { arrived: true });
      starMap.refresh();
    },
  });
  beginBlend(0.6);
  cameraBlend.cut = true;
}

/* ---- 首页选岛与按需加载 ---- */
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

function isIslandLoaded(id) {
  if (id === 'coral') return zoneLoader.allLoaded();
  return !!worldManager.getIsland(id)?.built;
}

/** 按需构建一座岛屿（珊瑚湾构建全部 13 个区域；主题岛构建整岛） */
async function loadIsland(id, onProgress = null) {
  if (id === 'coral') {
    if (!zoneLoader.allLoaded()) {
      const total = ZONE_IDS.length;
      let done = 0;
      await zoneLoader.loadAll(() => {
        done += 1;
        onProgress?.(done / total);
      });
    } else {
      onProgress?.(1);
    }
    return;
  }
  const mod = worldManager.getIsland(id);
  if (mod?.built) { onProgress?.(1); return; }
  onProgress?.(0.08);
  await nextFrame();
  onProgress?.(0.3);
  await nextFrame();
  const built = worldManager.ensureIsland(id);
  // 预加载保持隐藏，真正进入时再由 showOnlyIsland 打开
  if (built?.root) built.root.visible = false;
  onProgress?.(1);
}

function islandLoaderMeta(id) {
  const isl = ISLAND_BY_ID[id] || {};
  return {
    id,
    label: id === 'coral' ? `${isl.name} · ${ZONE_IDS.length} 个主题区域` : `${isl.name} · ${isl.theme || ''}`,
  };
}

/** 只显示指定岛屿（珊瑚湾底座 + 区域 或 某一座主题岛） */
function showOnlyIsland(id) {
  const onCoral = id === 'coral';
  setCoralVisible(onCoral);
  for (const nid of NEW_ISLAND_IDS) {
    const mod = worldManager.islands[nid];
    if (mod?.built && mod.root) mod.root.visible = nid === id;
  }
}

function markIslandVisited(id) {
  const W = G.world || (G.world = { projects: {}, records: {}, visited: { coral: true }, zones: {}, current: 'coral' });
  if (!W.visited) W.visited = { coral: true };
  W.current = id;
  W.visited[id] = true;
  gameState.save();
}

/** 首次从首页进入珊瑚湾：接入场景与区域状态，播放开场推近镜头 */
function enterCoralInitial() {
  currentIsland = 'coral';
  dayNight.enterIsland(currentIsland);
  syncActivityGate(dayNight.phase === 'day');
  showOnlyIsland('coral');
  ensureIslandVisible('coral');
  applyIslandEnv('coral');
  markIslandVisited('coral');
  enterZone('arrival', { initial: true });
  refreshEntryState(true);
  refreshRideSubtitles();
  refreshMarkerRecords();
  refreshGuideBoard();
  starMap.refresh();
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  const sp = getVisitorSpawn();
  startIslandIntro('coral', sp);
}

/** 从首页进入某座主题岛：先播放全景开场，再落到岛上出生点开始步行 */
function enterNewIsland(id) {
  currentIsland = id;
  dayNight.enterIsland(currentIsland);
  syncActivityGate(dayNight.phase === 'day');
  showOnlyIsland(id);
  ensureIslandVisible(id);
  applyIslandEnv(id);
  markIslandVisited(id);
  visitor.setDynamicColliders?.([]);
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  startIslandIntro(id, ISLAND_SPAWNS[id] || { x: 0, z: 0, yaw: 0 });
}

let enterLock = false;
/** 首页点击岛屿：加载该岛并直接进入 */
async function enterIslandFromHome(id) {
  if (enterLock || !ISLAND_BY_ID[id]) return false;
  enterLock = true;
  mode = 'loading';
  zoneNav.loading = true;
  islandHome?.hide();
  visitor.setActive(false);
  visitor.clearKeys();
  zoneUI.begin(islandLoaderMeta(id), {});
  zoneUI.setProgress(0.03);
  let failed = false;
  try {
    await loadIsland(id, (p) => zoneUI.setProgress(0.03 + p * 0.94));
  } catch (err) {
    failed = true;
    console.error('[island] 加载失败:', err);
  }
  if (failed) {
    zoneUI.end({ holdMs: 80 });
    zoneNav.loading = false;
    enterLock = false;
    if (mode === 'walk') visitor.setActive(true);
    else { mode = 'home'; islandHome?.show(); }
    islandHome?.resetEnter();
    return false;
  }
  zoneUI.setProgress(1);
  await zoneUI.end({ holdMs: 160 });
  zoneNav.loading = false;
  enterLock = false;
  if (id === 'coral') enterCoralInitial();
  else enterNewIsland(id);
  islandHome?.resetEnter();
  return true;
}

function onMarkerAction(key, action) {
  if (mode !== 'walk') return;
  if (key === 'hotel') {
    startHotelSleep();
    return;
  }
  if (nightActivityDisabled && key !== 'energy-shop') {
    settingsUI.showToast('夜间活动已暂停 · 请先回酒店睡觉', 1800);
    return;
  }
  if (key === 'ticket') {
    buyTicket();
  } else if (key === 'energy-shop') {
    buyEnergyFood();
  } else if (key.startsWith('tunnel-')) {
    starMap.open();
  } else if (SPORT_BY_KEY[key]) {
    startExtreme(key);
  } else if (PROJECT_BY_KEY[key] && PROJECT_BY_KEY[key].type === 'experience') {
    startExperience(PROJECT_BY_KEY[key]);
  } else if (key === 'jetski' || key === 'wheel' || key === 'coaster' || key === 'carousel' || key === 'pendulum' || key === 'ship') {
    startRide(key);
  } else if (action === 'wish') {
    sfx.pickup();
    if (!(G.visits && G.visits.fountain)) {
      G.visits = { ...(G.visits || {}), fountain: true };
      gameState.save();
      starMap.refresh();
    }
  }
}

/* ================================================================== */
/*  公园完成度暗线（无弹窗，由世界自己回应）                             */
/*  - 6 座设施体验印章 + 12 颗海星 + 灯塔亮起                          */
/*  - 导览板地图实时盖章；全部完成触发“日落庆典”：全园灯光变亮 + 红霞 */
/* ================================================================== */
function completionSnapshot() {
  const done = new Set();
  for (const k of ALL_RIDE_KEYS) {
    const r = G.records?.[k];
    if (r && r.rides > 0 || G.rides?.[k]) done.add(k);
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
  const bonus = completePaidProject(G, rideId);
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
  pointsHud.set(G.points, G.ticket);
  if (bonus) {
    refreshRideSubtitles();
    sfx.reward();
    pointsHud.pulseGain();
    settingsUI.showToast(`首次完成 +${bonus} 点`, 1800);
  }
  refreshMarkerRecords();
  checkParkCompletion();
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
  recordGreeting(G);
  sfx.click();
  gameState.save();
  pointsHud.set(G.points, G.ticket);
};

/* ================================================================== */
/*  输入：键盘 / 鼠标视角（拖拽或指针锁定）                              */
/* ================================================================== */
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyC', 'Comma', 'Period', 'ShiftLeft', 'ShiftRight']);

window.addEventListener('keydown', (e) => {
  if (mode === 'home' || mode === 'loading') return;
  if (e.repeat && ['KeyR', 'KeyT', 'KeyP', 'KeyE', 'Enter'].includes(e.code)) return;
  if (zoneNav?.loading) { e.preventDefault(); return; }
  if (e.code === 'KeyP') {
    if (starMap.isOpen()) return;
    settingsUI.toggle();
    onOverlayVisibilityChange(settingsUI.isOpen());
    return;
  }
  if (settingsUI.isOpen()) {
    if (e.code === 'Escape') settingsUI.close();
    return;
  }
  if (e.code === 'KeyT' && mode !== 'opening') {
    const name = atmosphere.cycleTime();
    settingsUI.syncTime();
    settingsUI.showToast(`时段：${atmosphere.getTimeLabel()}`);
    return;
  }
  if (mode === 'opening') {
    // Enter / 空格只跳过镜头，不能再激活刚隐藏的选岛按钮。
    e.preventDefault();
    openingShot.skip();
    return;
  }
  if (e.code === 'KeyM' && mode === 'walk' && !e.repeat) {
    e.preventDefault();
    if (starMap.isOpen()) starMap.close();
    else if (!nightActivityDisabled) starMap.open();
    return;
  }
  if (e.code === 'Escape') {
    if (starMap.isOpen()) { starMap.close(); return; }
  }
  if (starMap.isOpen()) {
    if (WALK_KEYS.has(e.code) || e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'KeyR') e.preventDefault();
    return;
  }
  if (e.code === 'KeyR') {
    if (experience) { endExperience(false); return; }
    if (isRideMode(mode)) exitRideToWalk();
    else if (isExtremeMode(mode)) exitExtremeToWalk();
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (experience) { experience.act(); return; }
    if (mode === 'walk') {
      if (currentIsland !== 'coral') {
        const islandInter = worldManager.getInteractables(currentIsland);
        if (islandInter?.getActive()) { islandInter.activate(); return; }
      } else if (interact.inter.getActive()) { interact.inter.activate(); return; }
    }
  }
  if (isRideMode(mode) && mode !== 'jetski' && e.code.startsWith('Arrow')) {
    e.preventDefault();
    lookKeys.add(e.code);
    return;
  }
  if (experience && WALK_KEYS.has(e.code)) {
    e.preventDefault();
    experience.setKey(e.code, true);
    return;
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
  if (isExtremeMode(mode)) {
    const ride = extremeRides[mode];
    if (ride.setKey(e.code, true)) {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }
  }
});
window.addEventListener('keyup', (e) => {
  lookKeys.delete(e.code);
  experience?.setKey(e.code, false);
  if (mode === 'walk') visitor.setKey(e.code, false);
  if (mode === 'jetski') jetRide.setKey(e.code, false);
  if (isExtremeMode(mode)) extremeRides[mode].setKey(e.code, false);
});
function resetInput() {
  visitor.clearKeys();
  jetRide.clearKeys();
  experience?.clearKeys();
  for (const ride of Object.values(extremeRideCache)) ride.clearKeys();
  lookKeys.clear();
  lookPointer = null;
  touchJoy.reset?.();
}
window.addEventListener('blur', resetInput);

let lookPointer = null, lastX = 0, lastY = 0;
function firstPersonActive() {
  if (settingsUI.isOpen() || starMap.isOpen() || zoneNav.loading) return false;
  if (isExtremeMode(mode)) return !extremeRideCache[mode]?.state.finishedShown;
  return mode === 'walk' || isRideMode(mode) || mode === 'experience' || mode === 'tunnel';
}
function applyLook(dx, dy) {
  if (mode !== 'walk') { dx *= sensitivity; dy *= sensitivity; }
  if (experience) { experience.addLook(dx, dy); return; }
  if (mode === 'walk') visitor.addLook(dx, dy);
  else if (isRideMode(mode)) coralRides[mode].addLook(dx, dy);
  else if (isExtremeMode(mode)) extremeRides[mode].addLook(dx, dy);
  else if (mode === 'tunnel') tunnelRide.addLook(dx, dy);
}

canvas.addEventListener('pointerdown', (e) => {
  if (mode === 'home' || mode === 'loading') return;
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
  if (lookPointer !== null) return;
  lookPointer = e.pointerId;
  if (e.pointerType !== 'mouse') canvas.setPointerCapture(e.pointerId);
  lastX = e.clientX; lastY = e.clientY;
}, { capture: true });

window.addEventListener('pointermove', (e) => {
  if (!firstPersonActive() || e.pointerId !== lookPointer) return;
  if (document.pointerLockElement === canvas) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  applyLook(dx, dy);
});
function endLook(e) {
  if (e.pointerId === lookPointer) lookPointer = null;
}
window.addEventListener('pointerup', endLook);
window.addEventListener('pointercancel', endLook);
canvas.addEventListener('lostpointercapture', endLook);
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
    const strength = Math.max(0, (Math.min(len, maxR) - 5) / (maxR - 5));
    const scale = strength / Math.max(1, Math.min(len, maxR));
    touchJoy.x = dx * scale;
    touchJoy.y = -dy * scale;
  };
  joy.addEventListener('pointerdown', (e) => {
    if (!firstPersonActive() || touchJoy.active) return;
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
  joy.addEventListener('lostpointercapture', endJoy);

  document.getElementById('touch-act')?.addEventListener('click', () => {
    if (mode === 'home' || mode === 'loading') return;
    if (zoneNav.loading || settingsUI.isOpen() || starMap.isOpen()) return;
    if (experience) { experience.act(); return; }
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
  const actBtn = document.getElementById('touch-act');
  let previousMode;
  touchJoy.sync = () => {
    if (mode === previousMode) return;
    previousMode = mode;
    const ride = isRideMode(mode) || isExtremeMode(mode);
    ui.hidden = !ride && mode !== 'walk' && !experience;
    actBtn.textContent = ride ? '返回' : '互动';
    runBtn.textContent = experience ? '返回' : ride ? '冲刺' : '奔跑';
    runBtn.hidden = ride && !['jetski', 'skyglider', 'maglev'].includes(mode);
    joy.hidden = isRideMode(mode) && mode !== 'jetski';
  };
  touchJoy.sync();
  let runPointer = null;
  runBtn.addEventListener('pointerdown', (e) => {
    if (!firstPersonActive() || runPointer !== null) return;
    if (experience) { endExperience(false); return; }
    runPointer = e.pointerId;
    runBtn.setPointerCapture(runPointer);
    touchJoy.running = true;
    runBtn.classList.add('is-on');
  });
  function endRun(e) {
    if (e.pointerId !== runPointer) return;
    runPointer = null;
    touchJoy.running = false;
    runBtn.classList.remove('is-on');
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) runBtn.addEventListener(type, endRun);
  touchJoy.reset = () => {
    endJoy({ pointerId: touchJoy.pointerId });
    endRun({ pointerId: runPointer });
    touchJoy.wasActive = false;
  };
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

let lastRawDt = 1 / 60;
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  // 繁重场景不要再通过定时器插入额外的 GPU 帧，否则自适应画质会低估帧耗时。
  lastRawDt = THREE.MathUtils.clamp((now - lastTime) / 1000, 0, 0.25);
  lastTime = now;
  updateAdaptive(lastRawDt);
  frame(Math.min(lastRawDt, 0.05));
}

// 圆牌坐标来自实际构建的场景，而非只包含名称与奖分的旧版元数据。
function markLocalZone(islandId, localPos) {
  const visited = G.world.zones;
  let changed = false;
  for (const point of worldManager.getIsland(islandId).data.projects) {
    const zone = `${islandId}:${PROJECT_BY_KEY[point.key].zoneId}`;
    if (!visited[zone] && Math.hypot(localPos.x - point.x, localPos.z - point.z) < 5.2) {
      visited[zone] = true;
      changed = true;
    }
  }
  if (changed) gameState.save();
}

function updateExtremeHud(key, sim, ride) {
  const prog = sim.s;
  const score = sim.score || 0;
  const time = sim.time || 0;
  if (key === 'zipline') {
    extremeHud.update({ score, time, extra: Math.round(prog), m1: sim.speed / 34, m1Text: `${Math.round(sim.speed * 3.6)}km/h`, m2: Math.min(1, sim.combo / 6), m2Text: `x${sim.combo}` });
  } else if (key === 'highline') {
    extremeHud.update({ score, time, extra: prog.toFixed(1), m1: 1 - Math.abs(sim.tilt) / 0.36, m1Text: `${Math.round((1 - Math.abs(sim.tilt) / 0.36) * 100)}%`, m2: (sim.wind + 1) / 2, m2Text: `${sim.wind > 0 ? '→' : '←'} ${Math.abs(sim.wind).toFixed(2)}` });
  } else if (key === 'skyglider') {
    extremeHud.update({ score, time, extra: Math.round(prog), m1: sim.energy, m1Text: `${Math.round(sim.energy * 100)}%`, m2: Math.min(1, sim.combo / 6), m2Text: `x${sim.combo}` });
  } else if (key === 'maglev') {
    extremeHud.update({ score, time, extra: `${Math.min(ride.world.LAPS, sim.lap + 1)}/${ride.world.LAPS}`, m1: sim.heat, m1Text: `${Math.round(sim.heat * 100)}%`, m2: Math.min(1, sim.speed / 66), m2Text: `${Math.round(sim.speed * 3.6)}km/h` });
  }
}

function showExtremeResult(key, result) {
  const cfg = SPORT_BY_KEY[key] || {};
  const bonus = recordExtremeResult(G, key, result);
  const best = G.world.records[key].best;
  gameState.save();
  refreshExperienceSigns(currentIsland);
  starMap.refresh();
  const rows = [];
  if (key === 'zipline') {
    rows.push(['用时', `${result.time.toFixed(1)}s`], ['穿过靶环', `${result.ringsHit}/${result.ringsTotal}`], ['落地速度', `${result.landingSpeed} km/h`], ['最佳连击', `x${result.maxCombo}`]);
  } else if (key === 'highline') {
    rows.push(['用时', `${result.time.toFixed(1)}s`], ['走到距离', `${result.distance} m`], ['检查点', `${result.checkpoints}/${result.checkpointsTotal}`], ['结果', result.success ? '稳稳走完' : '重心失衡 · 坠绳']);
  } else if (key === 'skyglider') {
    rows.push(['得分', `${Math.round(result.score)}`], ['穿环', `${result.ringsHit}/${result.ringsTotal}`], ['机体', `${result.hull}/3`], ['最佳连击', `x${result.maxCombo}`]);
  } else if (key === 'maglev') {
    rows.push(['总用时', `${result.time.toFixed(2)}s`], ['最快单圈', result.bestLap != null ? `${result.bestLap.toFixed(2)}s` : '—'], ['加速带', `${result.padsHit}/${extremeRides[key].world.boostPads.length * extremeRides[key].world.LAPS}`], ['极速', `${result.speedKmh} km/h`]);
  }
  onOverlayVisibilityChange(true);
  const subtitle = bonus ? `首通奖励 +${bonus} 点` : G.world.projects[key] ? '首通奖励已领取' : '首次成功可领取奖励';
  extremeHud.showCard({ ...result, rows }, Math.round(best), `${cfg.name} · 挑战${result.success ? '成功' : '失败'}`, subtitle);
  if (result.success) sfx.fanfare?.(); else sfx.crash?.();
  pointsHud.set(G.points, G.ticket);
  if (bonus) pointsHud.pulseGain();
}

function frame(dt) {
  touchJoy.sync?.();
  if (contextLost || settingsUI.isOpen()) return;
  elapsed += dt;

  if (mode === 'home' || mode === 'loading') {
    atmosphere.update(dt, elapsed);
    return;
  }

  updateDayNight(dt);

  if (mode !== 'tunnel') {
    if (currentIsland === 'coral') {
      for (const fn of world.updatables) fn(elapsed, dt);
    }
    if (mode !== 'walk') worldManager.update(elapsed, dt, currentIsland, null);
  }
  if (mode === 'opening') {
    // 登岛开场：全景俯视环绕一周 → 缓慢切入出生点（用未截断的真实帧间隔保证低帧率下也按真实时长完成）
    const finished = openingShot.update(Math.max(dt, lastRawDt), camera);
    atmosphere.update(dt, elapsed);
    shadowTick++;
    if (shadowTick % 2 === 0) renderer.shadowMap.needsUpdate = true;
    ambient.update(dt, elapsed, { mode: 'opening' });
    post.render(dt, elapsed, atmosphere, 0);
    if (finished) finishIslandIntro();
    return;
  }

  if (currentIsland === 'coral' && mode !== 'walk') crowdHub.userData.setActive(false);
  if (currentIsland === 'cloudveil' && mode !== 'walk') syncCloudveilCrowd();
  if (experience) {
    if (experience.update(dt, camera, touchJoy)) endExperience(true);
  } else if (mode === 'jetski') {
    if (touchJoy.active || touchJoy.running) {
      const steer = touchJoy.x < -0.25 ? -1 : touchJoy.x > 0.25 ? 1 : 0;
      const drive = touchJoy.y > 0.3 ? 1 : touchJoy.y < -0.3 ? -1 : 0;
      jetRide.keys.left = steer < 0;
      jetRide.keys.right = steer > 0;
      jetRide.keys.up = drive > 0;
      jetRide.keys.down = drive < 0;
      jetRide.keys.nitro = touchJoy.running;
      touchJoy.wasActive = true;
    } else if (touchJoy.wasActive) {
      jetRide.clearKeys();
      touchJoy.wasActive = false;
    }
    jetRide.update(dt, elapsed, camera);
    if (jetRide.state.phase === 'riding') {
      race.startRace();
      race.update(elapsed, dt);
      const rs = jetRide.state;
      const speedAbs = Math.abs(rs.speed);
      // 表速换算（36 m/s ≈ 160 km/h 表速，氮气 48 m/s ≈ 215 km/h）
      const kmh = Math.round(speedAbs * 3.6);
      const info = race.syncPlayerRide(
        rs.u, rs.lane, speedAbs / 36, kmh, rs.lapsDone,
      );
      const speedNorm = Math.min(1.2, speedAbs / 48);
      speedFx.setState(speedNorm, rs.nitroActive);
      _fxBack.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _fxRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _fxPos.copy(camera.position).addScaledVector(_fxBack, -2.4);
      _fxPos.y = 0.35;
      speedFx.emitSpray(_fxPos, _fxRight, _fxBack, rs.scrape ? 6 : 1 + Math.round(speedNorm * 2) + (rs.nitroActive ? 2 : 0));
      if (info.finished) {
        const prevBest = G.bestRace;
        const prevPlace = G.bestPlace;
        G.racePlayed = true;
        if (prevBest === null || race.state.playerTime < prevBest) G.bestRace = race.state.playerTime;
        if (prevPlace === null || race.state.playerPlace < prevPlace) G.bestPlace = race.state.playerPlace;
        completeRide('jetski');
        exitRideToWalk();
      }
    }
  } else if (isRideMode(mode)) {
    const ride = coralRides[mode];
    if (lookKeys.size) {
      ride.addLook((lookKeys.has('ArrowRight') - lookKeys.has('ArrowLeft')) * dt * 550,
        (lookKeys.has('ArrowDown') - lookKeys.has('ArrowUp')) * dt * 480);
    }
    ride.update(dt, elapsed, camera);
    race.update(elapsed, dt);
    if (ride.state.finished) {
      completeRide(mode);
      exitRideToWalk();
    }
  } else if (isExtremeMode(mode)) {
    const key = mode;
    const ride = extremeRides[key];
    if (touchJoy.active || touchJoy.running) {
      const steer = touchJoy.x < -0.25 ? -1 : touchJoy.x > 0.25 ? 1 : 0;
      const lift = touchJoy.y > 0.3 ? 1 : touchJoy.y < -0.3 ? -1 : 0;
      ride.keys.left = steer < 0; ride.keys.right = steer > 0;
      ride.keys.up = lift > 0 || (key === 'maglev' && touchJoy.running);
      ride.keys.down = lift < 0;
      ride.keys.boost = touchJoy.running;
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
    if (currentIsland === 'coral') race.update(elapsed, dt);
    if (starMap.isOpen() || zoneNav.loading) {
      visitor.setAnalog(0, 0);
    } else if (touchJoy.active) {
      visitor.setAnalog(touchJoy.x, touchJoy.y, touchJoy.running);
      touchJoy.wasActive = true;
    } else if (touchJoy.wasActive) {
      visitor.setAnalog(0, 0);
      touchJoy.wasActive = false;
    }
    if (currentIsland === 'coral') syncCrowdCollisions();
    else if (currentIsland === 'cloudveil') syncCloudveilCrowd();
    else visitor.setDynamicColliders?.([]);
    visitor.update(dt, elapsed);
    updateWalkingEnergy(dt);
    worldManager.update(elapsed, dt, currentIsland, visitor.visitor.pos);
    if (currentIsland === 'coral') {
      interact.update(elapsed, dt, visitor.visitor.pos);
      interact.inter.update(visitor.visitor.pos);
      // 未购票走到入口闸口前：自动售票放行（避免卡在围栏前；点数不足仍被挡）
      if (!G.ticket && mode === 'walk' && !nightActivityDisabled) {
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
      }
      crowdHub.userData.setPlayer(visitor.visitor.pos.x, visitor.visitor.pos.y, visitor.visitor.pos.z, true);
      collectibles.update(dt, elapsed, visitor.visitor.pos);
    } else {
      const o = ISLAND_ORIGIN[currentIsland];
      const islandInter = worldManager.getInteractables(currentIsland);
      if (islandInter) islandInter.update({ x: visitor.visitor.pos.x - o.x, z: visitor.visitor.pos.z - o.z });
      markLocalZone(currentIsland, { x: visitor.visitor.pos.x - o.x, z: visitor.visitor.pos.z - o.z });
    }
  }

  blendCamera(dt);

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
  speedFx.update(dt, elapsed, camera, mode === 'jetski' && jetRide.state.phase === 'riding');

  // 音效环境层 + 镜头体感
  let speedBlur = 0;
  if (mode === 'jetski' && jetRide.state.phase === 'riding') {
    const sn = Math.min(1, Math.abs(jetRide.state.speed) / 48);
    speedBlur = 0.25 + sn * 0.75 + (jetRide.state.nitroActive ? 0.35 : 0);
    applyShake(dt, Math.min(1.2, 0.25 + sn * 0.9 + (jetRide.state.nitroActive ? 0.4 : 0)), 0);
    ambient.update(dt, elapsed, { mode, speed: sn, nitro: jetRide.state.nitroActive });
  } else if (mode === 'coaster' && coasterRide.state.phase === 'riding') {
    const sn = Math.min(1, (coasterRide.state.speedKmh || 0) / 170);
    speedBlur = 0.18 + sn * 0.72;
    applyShake(dt, sn * 0.75, Math.sin(elapsed * 5.2) * 0.012 * sn);
    ambient.update(dt, elapsed, { mode, speed: sn });
  } else if (isExtremeMode(mode)) {
    const ride = extremeRides[mode];
    const sim = ride.sim();
    const sn = ride.state.speedNorm;
    speedBlur = mode === 'highline' || sim.result ? 0 : sn * 0.42 + (sim.boosting ? 0.22 : 0);
    if (mode === 'highline') {
      const tilt = sim?.tilt || 0, wind = sim?.wind || 0;
      applyShake(dt, 0.12 + Math.abs(tilt) * 1.4 + Math.abs(wind) * 0.15, -tilt * 0.05);
      ambient.update(dt, elapsed, { mode, speed: 0.3 });
    } else {
      const twitch = (mode === 'maglev' && ride.state.scrape ? 1 : 0);
      applyShake(dt, 0.18 + sn * 0.55 + twitch * 0.5, (ride.state.steerSmooth || 0) * 0.02);
      ambient.update(dt, elapsed, { mode, speed: sn, boost: !!sim?.boosting });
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
    const sp = Math.min(1, visitor.visitor.speed / RUN_SPEED);
    speedBlur = sp > 0.75 ? (sp - 0.75) * 0.35 : 0;
    applyShake(dt, sp * 0.14 + Math.abs(visitor.getJumpY?.() || 0) * 0.05, 0);
    const player = visitor.visitor;
    const surface = currentIsland === 'coral' ? surfaceAt(player.pos.x, player.pos.z) : player.surface;
    ambient.update(dt, elapsed, { mode, island: currentIsland, speed: sp, running: player.running,
      surface, footfall: player.footfall, landed: player.landed });
  } else if (mode === 'wheel' || mode === 'carousel') {
    applyShake(dt, 0.04, 0);
    ambient.update(dt, elapsed, { mode, speed: 0.2 });
  } else {
    ambient.update(dt, elapsed, { mode });
  }

  post.render(dt, elapsed, atmosphere, reducedMotion.matches ? 0 : speedBlur);
}

/* 镜头震动：每帧叠加在原相机位置上（相机位置已由各模式重算，不会累积） */
let shakeTime = 0;
let shadowTick = 0;
let shakeRoll = 0;
function applyShake(dt, amp, rollTarget) {
  if (reducedMotion.matches) return;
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
/*  区域切换与全岛构建：所有区域已常驻场景，切换时只更新到访与 HUD          */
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
  // 区域游客共享相机与问候回调
  if (rec.crowd) {
    rec.crowd.userData.camera = camera;
    rec.crowd.userData.onPlayerGreet = crowdHub.userData.onPlayerGreet;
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
/** 进入某个区域：所有区域已常驻场景，这里只记录到访并更新区域 HUD */
function enterZone(zoneId, { initial = false } = {}) {
  const zone = ZONE_BY_ID[zoneId];
  if (!zone) return;
  const prevZoneId = currentZoneId;
  if (!initial && zoneId === currentZoneId) return;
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
  if (currentIsland === 'coral' && !starMap.isOpen()) {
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
islandHome = createIslandHome({
  getState: () => G,
  getCurrent: () => currentIsland,
  onEnter: (id) => enterIslandFromHome(id),
});
animate();

// 首帧渲染后：移除加载遮罩，展示五岛地图首页；点击岛屿后再按需加载该岛
let loadingRemoved = false;
function finishLoading() {
  if (loadingRemoved) return;
  loadingRemoved = true;
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList.add('is-hidden');
    setTimeout(() => loading.remove(), 800);
  }
  mode = 'home';
  zoneNav.loading = false;
  islandHome?.show();
  window.__PARK_READY__ = true;
}
let booted = false;
function bootHome() {
  if (booted) return;
  booted = true;
  const loading = document.getElementById('loading');
  if (loading) loading.style.display = 'none';
  finishLoading();
}
requestAnimationFrame(() => requestAnimationFrame(() => bootHome()));
setTimeout(() => { if (!booted) bootHome(); }, 2200);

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
  scene, camera, renderer, world, race, atmosphere, post, ambient, settingsUI, adaptive, THREE,
  dayNight, dayNightHud,
  visitor, jetRide, wheelRide, coasterRide, carouselRide, pendulumRide, shipRide, interact, speedFx,
  starMap, worldManager, extremeHud, tunnelRide,
  extremeRides, ISLANDS,
  travelToIsland, startExtreme, exitExtremeToWalk,
  getCurrentIsland: () => currentIsland,
  startHotelSleep, syncDayNightHud,
  islandHome, enterIsland: enterIslandFromHome, loadIsland, isIslandLoaded,
  enterWalk, exitRideToWalk, startRide, buyTicket, openingShot, refreshMarkerRecords, refreshRideSubtitles, refreshGuideBoard, checkParkCompletion, completionSnapshot, festival,
  game: { G, collectibles, completeRide, getState: () => gameState, pointsHud, energyHud, RIDE_COSTS, TICKET_PRICE, ENERGY_MAX, FOOD_COST },
  getMode: () => mode,
  zoneLoader, zoneUI, zoneBadge, enterZone, ZONES, ZONE_BY_ID,
  getCurrentZoneId: () => currentZoneId,
  getRace,
  stepFrames: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); },
};
