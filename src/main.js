import * as THREE from 'three';
import { buildWorld } from './scene/buildWorld.js';
import { createAtmosphere } from './scene/atmosphere.js';
import { createVisitor, createIslandInteractables, getVisitorSpawn } from './visitor/visitor.js';
import { createJetSkiRide, createWheelRide, createCoasterRide, createCarouselRide, createPendulumRide, createShipRide, createSpeedFx, createSunChaseRide } from './visitor/rides.js';
import { SUN } from './rides/sunChaseSim.js';
import { createSunChaseHud } from './rides/sunChaseHud.js';
import { createGameState } from './game/state.js';
import { createCollectibles } from './game/collectibles.js';
import { createSfx } from './game/audio.js';

/* ================================================================== */
/*  渲染器                                                             */
/* ================================================================== */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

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
const atmosphere = createAtmosphere(scene, world.sky, world.water);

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
const speedFx = createSpeedFx(scene);
const jetRide = createJetSkiRide(race);
const wheelRide = createWheelRide(world.wheel);
const coasterRide = createCoasterRide(world.coaster);
const carouselRide = createCarouselRide(world.carousel);
const pendulumRide = createPendulumRide(world.pendulum);
const shipRide = createShipRide(world.pirateShip);
const sunChase = world.sunChase;
const sunRide = createSunChaseRide(sunChase);
let sunBest = 0;
let sunResultShown = false;
const sunHud = createSunChaseHud({
  onRetry: () => {
    if (mode !== 'sunwake') return;
    sunResultShown = false;
    sunRide.retry();
    sunHud.hideCard();
  },
  onExit: () => { if (mode === 'sunwake') exitRideToWalk(); },
});
sunHud.setCourseLen(sunChase.length);

const interact = createIslandInteractables(scene, world, onMarkerAction);

const sfx = createSfx();
const gameState = createGameState();
const G = gameState.data;
const collectibles = createCollectibles(scene, G.collected, onStarPickup);

/* ================================================================== */
/*  模式：进入即第一人称步行                                            */
/* ================================================================== */
let mode = 'walk'; // walk | jetski | wheel | coaster | carousel | pendulum | ship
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
  mode = 'walk';
  document.body.classList.add('mode-walk');
  document.body.classList.remove('mode-riding');
  visitor.setActive(true);
  const sp = spawn || getVisitorSpawn();
  visitor.teleport(sp.x, sp.z, sp.yaw, 0);
  interact.setVisible(true);
  interact.inter.update(visitor.visitor.pos);
  camera.fov = 62;
  camera.updateProjectionMatrix();
  beginBlend(0.6);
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

function startRide(kind) {
  if (mode !== 'walk') return;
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
    sunBest = Math.max(Number(G.sunChase?.best) || 0, lsBest, sunBest);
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

/** 一轮设施体验完成：自动返回步行 + 结算金币 */
function finishRide(rideId) {
  if (rideGoalDone.has(rideId)) return;
  rideGoalDone.add(rideId);
  exitRideToWalk();
  completeRide(rideId);
}

function onMarkerAction(key, action) {
  if (mode !== 'walk') return;
  if (key === 'jetski' || key === 'wheel' || key === 'coaster' || key === 'carousel' || key === 'pendulum' || key === 'ship' || key === 'sunwake') {
    startRide(key);
  } else if (action === 'wish') {
    sfx.pickup();
  }
}

/* ================================================================== */
/*  游戏结算                                                            */
/* ================================================================== */
const RIDE_COINS = { coaster: 80, wheel: 60, carousel: 50, pendulum: 60, ship: 70, jetski: 120, sunwake: 150 };

function completeRide(rideId) {
  sfx.reward();
  if (!G.rides[rideId]) {
    G.rides[rideId] = true;
    G.coins += RIDE_COINS[rideId] || 50;
  } else {
    G.coins += 20;
  }
  gameState.save();
}

function onStarPickup(index) {
  if (G.collected.includes(index)) return;
  G.collected.push(index);
  G.coins += 10;
  sfx.pickup();
  if (G.collected.length >= collectibles.total) {
    G.coins += 150;
    sfx.collectAll();
  }
  gameState.save();
}

const greetedPeople = new WeakSet();
world.crowd.userData.onPlayerGreet = (person) => {
  if (person && greetedPeople.has(person)) return;
  if (person) greetedPeople.add(person);
  G.greets += 1;
  G.coins += 5;
  sfx.click();
  gameState.save();
};

/* ================================================================== */
/*  输入：键盘 / 鼠标视角（拖拽或指针锁定）                              */
/* ================================================================== */
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

window.addEventListener('keydown', (e) => {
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
    if (mode === 'walk') {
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
}
window.addEventListener('resize', onResize);

/* ================================================================== */
/*  动画循环                                                           */
/* ================================================================== */
let elapsed = 0;
let lastTime = performance.now();
const LEN = race.length;

let lastTick = performance.now();
function animate() {
  requestAnimationFrame(animate);
  lastTick = performance.now();
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  frame(dt);
}
// 兜底：部分后台/内嵌浏览器会暂停 requestAnimationFrame，用定时器维持画面推进
setInterval(() => {
  if (performance.now() - lastTick > 140) {
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    frame(dt);
  }
}, 40);

function frame(dt) {
  elapsed += dt;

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
        if (G.bestPlace !== null && race.state.playerPlace < (prevPlace ?? 99)) { G.coins += 40; gameState.save(); }
        else if (prevBest !== null && race.state.playerTime < prevBest) { G.coins += 30; gameState.save(); }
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
        else if (e.type === 'smash') sfx.smash();
        else if (e.type === 'graze') sfx.graze();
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
    interact.update(elapsed);
    interact.inter.update(visitor.visitor.pos);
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
  _fxCamPos.copy(camera.position);
  speedFx.update(dt, elapsed, camera, (mode === 'jetski' && jetRide.state.phase === 'riding') || (mode === 'sunwake' && sunRide.state.phase === 'riding'));

  renderer.render(scene, camera);
}

const _fxPos = new THREE.Vector3();
const _fxBack = new THREE.Vector3();
const _fxRight = new THREE.Vector3();
const _fxCamPos = new THREE.Vector3();

/* ================================================================== */
/*  启动                                                               */
/* ================================================================== */
setupTouchUI();
enterWalk();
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
}
requestAnimationFrame(() => requestAnimationFrame(finishLoading));
setTimeout(finishLoading, 1400);

window.__park = {
  scene, camera, renderer, world, race, atmosphere, THREE,
  visitor, jetRide, wheelRide, coasterRide, carouselRide, pendulumRide, shipRide, interact, speedFx,
  sunChase, sunRide, sunHud,
  enterWalk, exitRideToWalk, startRide,
  game: { G, collectibles, completeRide, getState: () => gameState },
  getMode: () => mode,
  stepFrames: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); },
};
