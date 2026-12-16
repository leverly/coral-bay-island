import * as THREE from 'three';
import { createPaths, createPlaza } from './world/paths.js';
import { createPalms, createShrubsAndRocks } from './world/palms.js';
import { createStalls } from './world/stalls.js';
import {
  createLamps, createStringLights, createEntranceArch, createPier,
  createLighthouse, createBalloons, createBenchesAndPlanters,
} from './world/props.js';
import { createCrowd } from './world/crowd.js';
import { createFerrisWheel } from './rides/ferrisWheel.js';
import { createCoaster } from './rides/coaster.js';
import { createJetSkiRace } from './races/jetSkiRace.js';
import { createCarousel, createPendulum, createPirateShip } from './rides/carouselPendulumShip.js';
import { createSunChase } from './rides/sunChase.js';
import { createEntranceComplex } from './entranceProps.js';
import { createGuideSetup } from './world/guideBoard.js';
import { createWildlife } from './world/wildlife.js';
import { createMeadowProps } from './world/meadow.js';
import { createCollectibles } from './collectibles.js';
import { createIslandInteractables } from './markers.js';
import { ZONE_BY_ID, ZONE_IDS, zoneOfProject } from './zoneMap.js';

/* ================================================================== */
/*  珊瑚湾全岛构建器                                                      */
/*  - 启动时一次性构建所有区域的小径、植被、建筑、游乐项目、游客、         */
/*    互动圆牌与海星（loadAll）；区域之间不再按进入时机分步懒加载。        */
/*  - 构建过程仍分步让出帧，避免长时间阻塞主线程。                         */
/*  - 新并入场景的灯光/自发光材质会交给回调注册到 atmosphere。            */
/* ================================================================== */

const nextFrame = () => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 0);
});

export function createZoneLoader({ scene, world, sharedInter, onMarkerAction, onRegisterLights, onColliders = null, gameData, onStarPickup, onZoneBuilt, updatables = null }) {
  const built = new Map(); // zoneId -> zone record
  const inflight = new Map(); // zoneId -> Promise<rec>（并发进入同一区域时复用同一构建）
  const zoneObjs = new Map(); // zoneId -> coralObjects[] (兼容 setCoralVisible)

  function track(arr, obj) {
    scene.add(obj);
    arr.push(obj);
    return obj;
  }

  function registerLights(root) {
    if (typeof onRegisterLights === 'function') onRegisterLights(root);
  }

  // 收集本区域所有碰撞体并注入玩家步行碰撞
  function collectColliders(rec) {
    const list = [];
    const push = (o) => {
      if (!o) return;
      const arr = o.userData?.colliders;
      if (Array.isArray(arr)) for (const c of arr) list.push(c);
      const single = o.userData?.collider;
      if (single) list.push(single);
    };
    push(rec.paths);
    push(rec.plaza);
    push(rec.palms);
    push(rec.stalls);
    push(rec.lamps);
    push(rec.arch);
    push(rec.entranceComplex?.group);
    push(rec.guides);
    push(rec.benches);
    push(rec.lighthouse);
    push(rec.rides?.wheel);
    push(rec.rides?.coaster);
    push(rec.rides?.carousel);
    push(rec.rides?.pendulum);
    push(rec.rides?.ship);
    push(rec.meadowProps);
    rec.colliders = list;
    return list;
  }

  /**
   * 构建（或返回已构建的）区域。
   * @param {string} zoneId
   * @param {(progress:number, label:string)=>void} [onStep]
   */
  async function loadZone(zoneId, onStep) {
    if (!ZONE_BY_ID[zoneId]) throw new Error(`unknown zone: ${zoneId}`);
    if (built.has(zoneId)) return built.get(zoneId);
    if (inflight.has(zoneId)) return inflight.get(zoneId);
    const job = _buildZone(zoneId, onStep).finally(() => inflight.delete(zoneId));
    inflight.set(zoneId, job);
    return job;
  }

  async function _buildZone(zoneId, onStep) {

    const rec = {
      id: zoneId,
      objects: [],
      updatables: [],
      rides: {},
      crowd: null,
      stars: null,
      markers: [],
      inter: null,
      entranceComplex: null,
      sunChase: null,
    };
    zoneObjs.set(zoneId, rec.objects);
    const upd = (fn) => { rec.updatables.push(fn); if (updatables) updatables.push(fn); };
    let stepNo = 0;
    const step = async (p) => {
      if (onStep) onStep(p, stepNo++);
      await nextFrame();
    };

    // 1) 小径 / 广场
    await step(0.08, '铺设小径与广场');
    {
      const paths = createPaths({ zone: zoneId });
      track(rec.objects, paths);
      rec.paths = paths;
      if (zoneId === 'plaza') {
        const plaza = createPlaza();
        track(rec.objects, plaza);
        rec.plaza = plaza;
        const fountain = plaza.getObjectByName('fountain');
        if (fountain && fountain.userData.update) upd((t) => fountain.userData.update(t));
      }
    }

    // 2) 植被
    await step(0.22, '种下棕榈与花丛');
    {
      const palms = createPalms({ zone: zoneId });
      track(rec.objects, palms);
      rec.palms = palms;
      if (palms.userData.updateWind) upd((t) => palms.userData.updateWind(t));
      rec.palms = palms;
      rec.palmSpots = palms.userData.palmSpots || [];
      const shrubs = createShrubsAndRocks({ zone: zoneId });
      track(rec.objects, shrubs);
    }

    // 3) 摊位 / 灯光 / 拱门 / 导览
    await step(0.36, '搭建建筑与导览');
    {
      const stalls = createStalls({ zone: zoneId });
      if (stalls.children.length) {
        track(rec.objects, stalls);
        rec.stalls = stalls;
        upd((t) => {
          for (const s of stalls.userData.stalls) {
            if (s.userData.pennant) {
              s.userData.pennant.rotation.y = Math.sin(t * 2.2 + (s.position.x + s.position.z) * 0.7) * 0.35;
            }
          }
        });
      }
      const lamps = createLamps({ zone: zoneId });
      if (lamps.group.children.length) {
        track(rec.objects, lamps.group);
        rec.lamps = lamps.group;
      }
      if (zoneId === 'plaza') {
        const stringLights = createStringLights(lamps.rimSpots);
        track(rec.objects, stringLights);
        const benches = createBenchesAndPlanters({ zone: zoneId });
        track(rec.objects, benches);
        rec.benches = benches;
      }
      if (zoneId === 'arrival') {
        const arch = createEntranceArch({ zone: zoneId });
        if (arch.children.length) { track(rec.objects, arch); rec.arch = arch; }
        const ec = createEntranceComplex({ zone: zoneId });
        rec.entranceComplex = ec;
        if (ec.group?.children?.length) track(rec.objects, ec.group);
        upd((t, dt) => ec.update(t, dt));
      }
      if (zoneId === 'harbor') {
        const pier = createPier({ zone: zoneId });
        if (pier.children.length) track(rec.objects, pier);
      }
      const guides = createGuideSetup({ zone: zoneId });
      rec.guides = guides;
      if (guides.children.length) track(rec.objects, guides);
      const balloons = createBalloons({ zone: zoneId });
      if (balloons.children.length) {
        track(rec.objects, balloons);
        upd((t) => {
          for (const b of balloons.userData.balloons) {
            const d = b.userData;
            b.position.y = d.baseY + Math.sin(t * 0.9 + d.phase) * 0.22;
            b.position.x = d.baseX + Math.sin(t * 0.55 + d.phase * 1.3) * d.drift * 0.5;
            b.rotation.z = Math.sin(t * 0.8 + d.phase) * 0.09;
            b.rotation.x = Math.cos(t * 0.7 + d.phase * 0.6) * 0.06;
          }
        });
      }
      const meadowProps = createMeadowProps({ zone: zoneId });
      if (meadowProps.children.length) {
        track(rec.objects, meadowProps);
        rec.meadowProps = meadowProps;
        upd((t, dt) => meadowProps.userData.update(t, dt));
      }
      if (zoneId === 'lighthouse') {
        const lighthouse = createLighthouse({ zone: zoneId });
        if (lighthouse.children.length) {
          track(rec.objects, lighthouse);
          rec.lighthouse = lighthouse;
          const beacon = lighthouse.userData.beacon;
          if (beacon) {
            upd((t) => {
              const { glassMat, light, core } = beacon;
              const pulse = 0.65 + 0.35 * Math.sin(t * 1.8);
              glassMat.emissiveIntensity = 1.4 + pulse * 0.9;
              light.intensity = 18 + pulse * 12;
              if (core) { core.rotation.y = t * 1.4; core.scale.setScalar(1 + pulse * 0.08); }
            });
          }
        }
      }
      const wildlife = createWildlife({ zone: zoneId });
      if (wildlife.group.children.length) {
        track(rec.objects, wildlife.group);
        upd((t, dt) => wildlife.update(t, dt));
      }
    }

    // 4) 游乐设施
    await step(0.52, '点亮游乐设施');
    {
      if (zoneId === 'wheel') {
        const wheel = createFerrisWheel();
        track(rec.objects, wheel);
        upd((t, dt) => wheel.userData.update(t, dt));
        rec.rides.wheel = wheel;
      }
      if (zoneId === 'coaster') {
        const coaster = createCoaster();
        track(rec.objects, coaster);
        upd((t, dt) => coaster.userData.update(t, dt));
        rec.rides.coaster = coaster;
      }
      if (zoneId === 'harbor') {
        const race = createJetSkiRace();
        track(rec.objects, race.group);
        rec.rides.jetski = race;
      }
      if (zoneId === 'carousel') {
        const carousel = createCarousel();
        track(rec.objects, carousel);
        upd((t, dt) => carousel.userData.update(t, dt));
        rec.rides.carousel = carousel;
      }
      if (zoneId === 'pendulum') {
        const pendulum = createPendulum();
        track(rec.objects, pendulum);
        upd((t, dt) => pendulum.userData.update(t, dt));
        rec.rides.pendulum = pendulum;
      }
      if (zoneId === 'ship') {
        const pirateShip = createPirateShip();
        track(rec.objects, pirateShip);
        upd((t, dt) => pirateShip.userData.update(t, dt));
        rec.rides.ship = pirateShip;
      }
      if (zoneId === 'east') {
        const sunChase = createSunChase();
        sunChase.setDisplay(false);
        track(rec.objects, sunChase.group);
        upd((t, dt) => sunChase.update(t, dt));
        rec.sunChase = sunChase;
        rec.rides.sunwake = sunChase;
      }
    }

    // 5) 互动圆牌 + 海星 + 游客
    await step(0.72, '迎接游客与互动点');
    {
      // 先汇总本区域建筑/道具碰撞体，供游客避障与玩家碰撞共用
      collectColliders(rec);
      const islandInter = createIslandInteractables(scene, world, onMarkerAction, { zone: zoneId, inter: sharedInter });
      rec.inter = islandInter;
      rec.markers = islandInter.markers;
      rec.updateInter = (t, dt, pos) => islandInter.update(t, dt, pos);
      // 互动圆牌立柱也加入碰撞（细柱，不挡触发范围）
      for (const m of islandInter.markers || []) {
        rec.colliders.push({ t: 'c', x: m.position.x, z: m.position.z, r: 0.16 });
      }
      if (typeof onColliders === 'function') onColliders(rec.id, rec.colliders);

      const stars = createCollectibles(scene, (gameData && gameData.collected) || [], onStarPickup, { zone: zoneId });
      rec.stars = stars;
      if (stars.items.length === 0) {
        // 该区没有海星：不保留空组
        scene.remove(stars.group);
        rec.stars = null;
      } else {
        rec.objects.push(stars.group);
      }

      const crowd = createCrowd({ zone: zoneId });
      crowd.userData.setColliders?.(rec.colliders);
      const hasPeople = crowd.children.length > 0 && crowd.userData.count > 0;
      rec.crowd = hasPeople ? crowd : null;
      if (hasPeople) {
        track(rec.objects, crowd);
        upd((t, dt) => crowd.userData.update(t, dt));
      }
    }

    await step(0.9, '校准光照与阴影');
    for (const o of rec.objects) registerLights(o);

    built.set(zoneId, rec);
    if (typeof onZoneBuilt === 'function') onZoneBuilt(rec);
    return rec;
  }

  /**
   * 一次性构建全部未构建区域（启动时调用，之后各区域常驻场景）。
   * @param {(info:{id:string, completed:number, total:number})=>void} [onProgress]
   */
  async function loadAll(onProgress) {
    const total = ZONE_IDS.length;
    for (const id of ZONE_IDS) {
      if (!built.has(id)) await loadZone(id);
      if (onProgress) onProgress({ id, completed: built.size, total });
    }
    return [...built.values()];
  }

  /** 已加载区域列表 */
  function loadedIds() { return [...built.keys()]; }
  function isLoaded(zoneId) { return built.has(zoneId); }
  function get(zoneId) { return built.get(zoneId) || null; }
  function allLoaded() { return ZONE_IDS.every((id) => built.has(id)); }

  /** 设置某区域的可见性（用于跳岛时隐藏/恢复珊瑚湾） */
  function setZoneVisible(zoneId, v) {
    const rec = built.get(zoneId);
    if (!rec) return;
    for (const o of rec.objects) o.visible = v;
    if (rec.crowd) rec.crowd.userData.playerActive = !!v && false;
    if (rec.inter) rec.inter.setVisible(!!v);
  }
  function setAllVisible(v) {
    for (const id of built.keys()) setZoneVisible(id, v);
  }

  return {
    loadZone, loadAll, loadedIds, isLoaded, get, allLoaded,
    records() { return [...built.values()]; },
    setZoneVisible, setAllVisible,
    objectsOf: (zoneId) => zoneObjs.get(zoneId) || [],
    // 汇总
    get coralObjects() {
      const all = [];
      for (const arr of zoneObjs.values()) all.push(...arr);
      return all;
    },
    get updatables() {
      const all = [];
      for (const rec of built.values()) all.push(...rec.updatables);
      return all;
    },
    zoneOfProject,
  };
}
