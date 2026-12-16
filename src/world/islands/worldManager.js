import { createIslandModule } from './module.js';
import { createTunnelScenery, createStationGate, coralStationSpot, islandStationSpot } from '../../rides/tunnelScenery.js';
import { ISLAND_ORIGIN } from '../../rides/extremeShared.js';
import { LAYOUT } from '../layout.js';
import { heightAt } from '../terrain.js';
import { createMarker } from '../../visitor/interactables.js';

/* ================================================================== */
/*  五岛世界的运行时管理：                                                    */
/*   - 珊瑚湾沿用主场景；四座新岛按需构建并挂到主场景各自的原点              */
/*   - 新岛每个区域/项目是独立子组，进入时整岛完成加载                        */
/*   - 每条海底隧道站独立在五岛岸边                                          */
/* ================================================================== */

export function createWorldManager(scene, { builders, onTravelRequest } = {}) {
  const requestTravel = typeof onTravelRequest === 'function' ? onTravelRequest : () => {};
  const islands = {};
  const stations = {};
  const tunnelScenery = createTunnelScenery();
  scene.add(tunnelScenery.group);

  // 珊瑚湾海底隧道站（入口拱门外西侧沙滩）
  {
    const s = coralStationSpot();
    const gate = createStationGate('coral', s.x, s.y, s.z, '#ffb347');
    gate.group.rotation.y = -0.4;
    scene.add(gate.group);
    stations.coral = { ...gate, x: s.x, y: s.y, z: s.z, marker: createStationMarker('coral', s.x, s.y, s.z, '#ffb347') };
    scene.add(stations.coral.marker.group);
  }

  // 四座新岛管理器（初始未构建 = 进入时才构建，符合「进入时完成加载」）
  for (const id of Object.keys(builders)) {
    islands[id] = createIslandModule(id, builders[id]);
  }

  function createStationMarker(islandId, x, y, z, color) {
    const m = createMarker({
      key: `tunnel-${islandId}`, x, z, y, height: 2.9, radius: 3.2, signScale: 1.05,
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
      scene.add(mod.root);
      // 海底隧道站
      const spot = islandStationSpot(id, data);
      const gate = createStationGate(id, spot.localX, spot.y, spot.localZ, data.env?.accent || '#36d8f0');
      mod.root.add(gate.group);
      const marker = createStationMarker(id, spot.localX, spot.y, spot.localZ, '#7ff4ff');
      marker.localStation = true;
      marker.onUse = () => requestTravel(id);
      mod.root.add(marker.group);
      mod.inter.add(marker);
      mod.markers.push(marker);
      stations[id] = { ...gate, x: spot.x, y: spot.y, z: spot.z, localX: spot.localX, localZ: spot.localZ, marker };
      mod.data._gate = gate;
    }
    return mod;
  }

  return {
    islands,
    stations,
    tunnelScenery,
    ensureIsland,
    getIsland(id) { return islands[id] || null; },
    isBuilt(id) { return id === 'coral' || !!islands[id]?.built; },
    update(t, dt, activeIsland, playerPos) {
      // 隧道站动画
      for (const id of Object.keys(stations)) {
        const st = stations[id];
        st.update?.(t);
        st.marker?.update(t);
      }
      if (activeIsland && activeIsland !== 'coral') {
        const mod = islands[activeIsland];
        if (mod?.built) {
          mod.update(t, dt, playerPos ? { x: playerPos.x - ISLAND_ORIGIN[activeIsland].x, z: playerPos.z - ISLAND_ORIGIN[activeIsland].z } : null);
        }
      }
      for (const fn of tunnelScenery.updatables) fn(t, dt);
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
