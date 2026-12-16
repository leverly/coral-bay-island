import * as THREE from 'three';
import { createTerrain } from '../world/terrain.js';
import { createSky } from '../world/sky.js';
import { createWater } from '../world/water.js';
import { createPaths, createPlaza } from '../world/paths.js';
import { createPalms, createShrubsAndRocks } from '../world/palms.js';
import { createStalls } from '../world/stalls.js';
import {
  createLamps,
  createStringLights,
  createEntranceArch,
  createPier,
  createLighthouse,
  createBalloons,
  createBenchesAndPlanters,
} from '../world/props.js';
import { createCrowd } from '../world/crowd.js';
import { createFerrisWheel } from '../rides/ferrisWheel.js';
import { createCoaster } from '../rides/coaster.js';
import { createJetSkiRace } from '../races/jetSkiRace.js';
import { createCarousel, createPendulum, createPirateShip } from '../rides/carouselPendulumShip.js';
import { createSunChase } from '../rides/sunChase.js';
import { createEntranceComplex } from '../world/entranceProps.js';
import { createGuideSetup } from '../world/guideBoard.js';
import { createWildlife } from '../world/wildlife.js';

/**
 * 组装整个海岛场景，返回所有可更新对象的集合。
 */
export function buildWorld(scene) {
  const updatables = [];
  const add = (obj) => {
    scene.add(obj);
    return obj;
  };

  // ---- 地形 / 天空 / 海 ----
  const terrain = createTerrain();
  add(terrain.mesh);

  const sky = createSky();
  add(sky.mesh);

  const water = createWater();
  add(water.mesh);

  // ---- 小径 / 广场 / 喷泉 ----
  const paths = createPaths();
  add(paths);
  const plaza = createPlaza();
  add(plaza);
  const fountain = plaza.getObjectByName('fountain');
  if (fountain) updatables.push((t, dt) => fountain.userData.update(t));

  // ---- 植被 ----
  const palms = createPalms();
  add(palms);
  if (palms.userData.updateWind) updatables.push((t) => palms.userData.updateWind(t));
  const shrubs = createShrubsAndRocks();
  add(shrubs);

  // ---- 建筑与道具 ----
  const stalls = createStalls();
  add(stalls);
  updatables.push((t) => {
    for (const s of stalls.userData.stalls) {
      if (s.userData.pennant) {
        // 小旗随风轻摆
        s.userData.pennant.rotation.y = Math.sin(t * 2.2 + (s.position.x + s.position.z) * 0.7) * 0.35;
      }
    }
  });

  const lamps = createLamps();
  add(lamps.group);

  const stringLights = createStringLights(lamps.rimSpots);
  add(stringLights);

  const arch = createEntranceArch();
  add(arch);

  // ---- 入口建筑群：售票亭 + 验票围栏 + 闸机 ----
  const entranceComplex = createEntranceComplex();
  add(entranceComplex.group);
  updatables.push((t, dt) => entranceComplex.update(t, dt));

  const pier = createPier();
  add(pier);

  // 世界内导览：入口地图板 + 岔路方向指示牌（无 DOM 弹窗）
  const guides = createGuideSetup();
  add(guides);

  // 环境动态：海鸥 + 蝴蝶
  const wildlife = createWildlife();
  add(wildlife.group);
  updatables.push((t, dt) => wildlife.update(t, dt));

  const lighthouse = createLighthouse();
  add(lighthouse);
  updatables.push((t) => {
    const { glassMat, light, core } = lighthouse.userData.beacon;
    // 灯塔光束缓慢旋转呼吸
    const pulse = 0.65 + 0.35 * Math.sin(t * 1.8);
    glassMat.emissiveIntensity = 1.4 + pulse * 0.9;
    light.intensity = 18 + pulse * 12;
    if (core) { core.rotation.y = t * 1.4; core.scale.setScalar(1 + pulse * 0.08); }
  });

  const balloons = createBalloons();
  add(balloons);
  updatables.push((t) => {
    for (const b of balloons.userData.balloons) {
      const d = b.userData;
      b.position.y = d.baseY + Math.sin(t * 0.9 + d.phase) * 0.22;
      b.position.x = d.baseX + Math.sin(t * 0.55 + d.phase * 1.3) * d.drift * 0.5;
      b.rotation.z = Math.sin(t * 0.8 + d.phase) * 0.09;
      b.rotation.x = Math.cos(t * 0.7 + d.phase * 0.6) * 0.06;
    }
  });

  const benches = createBenchesAndPlanters();
  add(benches);

  const crowd = createCrowd();
  add(crowd);
  updatables.push((t, dt) => crowd.userData.update(t, dt));

  // ---- 游乐设施 ----
  const wheel = createFerrisWheel();
  add(wheel);
  updatables.push((t, dt) => wheel.userData.update(t, dt));

  const coaster = createCoaster();
  add(coaster);
  updatables.push((t, dt) => coaster.userData.update(t, dt));

  // ---- 摩托艇环岛大奖赛（环形赛道绕岛一周，3 圈，6 艇） ----
  const jetSkiRace = createJetSkiRace();
  add(jetSkiRace.group);
  // 更新时机由 main.js 在收集玩家输入后触发（见 race.update）

  // ---- 北岬新游乐区：旋转木马 / 大摆锤 / 海盗船 ----
  const carousel = createCarousel();
  add(carousel);
  updatables.push((t, dt) => carousel.userData.update(t, dt));
  const pendulum = createPendulum();
  add(pendulum);
  updatables.push((t, dt) => pendulum.userData.update(t, dt));
  const pirateShip = createPirateShip();
  add(pirateShip);
  updatables.push((t, dt) => pirateShip.userData.update(t, dt));

  // ---- 逐晖航线（环岛外海上空低空穿环，独立于摩托艇赛道） ----
  const sunChase = createSunChase();
  add(sunChase.group);
  updatables.push((t, dt) => sunChase.update(t, dt));

  // 水面由 atmosphere 统一更新 uTime

  return {
    updatables,
    entranceComplex,
    sunChase,
    terrain,
    palms,
    guides,
    wildlife,
    sky,
    water,
    coaster,
    wheel,
    race: jetSkiRace,
    scene,
    crowd,
    carousel,
    pendulum,
    pirateShip,
  };
}
