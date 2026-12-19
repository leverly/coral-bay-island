import { createIslandModule } from './islandModule.js';
import { createTunnelScenery, createStationGate, coralStationSpot, islandStationSpot } from '../../tunnel/scenery.js';
import { ISLAND_ORIGIN } from './origins.js';
import { createMarker } from './interactables.js';
import { createServiceFacilities } from './facilities.js';
import { islandHeightAt } from './fields.js';

const heightFns = {
  emerald: (x, z) => islandHeightAt('emerald', x, z),
  cloudveil: (x, z) => islandHeightAt('cloudveil', x, z),
  dream: (x, z) => islandHeightAt('dream', x, z),
  neon: (x, z) => islandHeightAt('neon', x, z),
};

/* ================================================================== */
/*  五岛世界的运行时管理：                                                    */
/*   - 珊瑚湾沿用主场景；四座新岛在启动时一次性全部构建并挂到各自原点        */
/*   - 非当前岛屿只切换可见性，不再在跳岛时临时构建                          */
/*   - 每条海底隧道站独立在五岛岸边                                          */
/* ================================================================== */

const nextFrame = () => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 0);
});

export function createWorldManager(scene, { builders, onTravelRequest, onFacilityAction, onRegisterLights } = {}) {
  const requestTravel = typeof onTravelRequest === 'function' ? onTravelRequest : () => {};
  const requestFacilityAction = typeof onFacilityAction === 'function' ? onFacilityAction : () => {};
  const islands = {};
  const stations = {};
  const tunnelScenery = createTunnelScenery();
  scene.add(tunnelScenery.group);

  // 珊瑚湾海底隧道站（入口拱门外西侧沙滩）
  {
    const s = coralStationSpot(0.05);
    const gate = createStationGate('coral', s.x, s.y, s.z, '#ffb347');
    gate.group.rotation.y = -0.4;
    scene.add(gate.group);
    stations.coral = { ...gate, x: s.x, y: s.y, z: s.z, marker: createStationMarker('coral', s.x, s.y, s.z, '#ffb347') };
    scene.add(stations.coral.marker.group);
  }

  // 四座新岛管理器（启动时由 buildAll 一次性全部构建）
  for (const id of Object.keys(builders)) {
    islands[id] = createIslandModule(id, builders[id]);
  }

  function createStationMarker(islandId, x, y, z, color) {
    const m = createMarker({
      key: `tunnel-${islandId}`, x, z, y, height: 2.9, radius: 4.3, signScale: 1.05,
      bg: '#0c2540', fg: '#d8f8ff', ring: color, icon: '🚇',
      title: '海底隧道', sub: '按 E 打开星图 · 跳岛',
    });
    m.stationIsland = islandId;
    return m;
  }

  function ensureIsland(id) {
    const mod = islands[id];
    if (!mod) return null;
    if (!mod.built) {
      mod.build();
      const data = mod.data;
      const o = ISLAND_ORIGIN[id];
      mod.root.position.copy(o);
      // 四座主题岛统一补齐酒店和能量补给站；服务点不计入 projects。
      const facilities = createServiceFacilities({
        islandId: id,
        parent: mod.root,
        heightAt: heightFns[id],
      });
      data.facilities = facilities;
      data.colliders = [...(data.colliders || []), ...facilities.colliders];
      for (const service of facilities.services) {
        const marker = createMarker(service);
        marker.facility = service.facility;
        marker.onUse = () => requestFacilityAction(service.key, service.facility, id);
        mod.root.add(marker.group);
        mod.inter.add(marker);
        mod.markers.push(marker);
      }
      onRegisterLights?.(facilities.group);
      scene.add(mod.root);
      // 海底隧道站
      const spot = islandStationSpot(id, data);
      const gate = createStationGate(id, spot.localX, spot.y, spot.localZ, data.env?.accent || '#36d8f0');
      mod.root.add(gate.group);
      const marker = createStationMarker(id, spot.localX, spot.y, spot.localZ, '#7ff4ff');
      marker.localStation = true;
      marker.onUse = () => requestTravel(id);
      marker.action = 'tunnel';
      mod.root.add(marker.group);
      mod.inter.add(marker);
      mod.markers.push(marker);
      stations[id] = { ...gate, x: spot.x, y: spot.y, z: spot.z, localX: spot.localX, localZ: spot.localZ, marker };
      mod.data._gate = gate;
      // 隧道站碰撞体并入岛屿障碍列表（局部坐标）
      const gateCols = [
        { t: 'c', x: spot.localX, z: spot.localZ, r: 3.35 },
      ];
      mod.data.colliders = [...(mod.data.colliders || []), ...gateCols];
      mod.data._stationLocal = { x: spot.localX, z: spot.localZ, y: spot.y };
    }
    return mod;
  }

  /** 启动时一次性构建全部主题岛（非当前岛保持隐藏，跳岛时只切显隐） */
  async function buildAll(onProgress) {
    const ids = Object.keys(islands);
    for (let i = 0; i < ids.length; i++) {
      const mod = ensureIsland(ids[i]);
      if (mod?.root) mod.root.visible = false;
      if (onProgress) onProgress({ id: ids[i], completed: i + 1, total: ids.length });
      if (i < ids.length - 1) await nextFrame();
    }
  }

  return {
    islands,
    stations,
    tunnelScenery,
    ensureIsland,
    buildAll,
    getIsland(id) { return islands[id] || null; },
    isBuilt(id) { return id === 'coral' || !!islands[id]?.built; },
    update(t, dt, activeIsland, playerPos) {
      // 主题岛的圆牌由各岛统一更新，潜航场景仅在隧道内更新。
      const station = stations[activeIsland];
      station?.update?.(t);
      if (activeIsland === 'coral' && station?.marker) {
        station.marker.group.visible = !!playerPos;
        if (playerPos) {
          station.marker.trackPlayer(playerPos.x, playerPos.z, dt);
          station.marker.update(t);
        }
      }
      if (activeIsland && activeIsland !== 'coral') {
        const mod = islands[activeIsland];
        if (mod?.built) {
          mod.update(t, dt, playerPos ? { x: playerPos.x - ISLAND_ORIGIN[activeIsland].x, z: playerPos.z - ISLAND_ORIGIN[activeIsland].z } : null);
        }
      }
    },
    /** 取当前岛上所有交互点（步行 update 时按岛切换） */
    getInteractables(activeIsland) {
      if (activeIsland === 'coral') return null; // 主岛由 visitor 的控制器负责
      return ensureIsland(activeIsland)?.inter || null;
    },
    disposeIsland(id) {
      if (islands[id]?.built) {
        islands[id].dispose();
        delete stations[id];
      }
    },
  };
}
