import { createIslandModule } from './islandModule.js';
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

// 珊瑚湾沿用主场景，主题岛首次进入时构建，之后复用。
const nextFrame = () => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 0);
});

export function createWorldManager(scene, { builders, onFacilityAction, onRegisterLights } = {}) {
  const requestFacilityAction = typeof onFacilityAction === 'function' ? onFacilityAction : () => {};
  const islands = {};
  for (const id of Object.keys(builders)) {
    islands[id] = createIslandModule(id, builders[id]);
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
    ensureIsland,
    buildAll,
    getIsland(id) { return islands[id] || null; },
    isBuilt(id) { return id === 'coral' || !!islands[id]?.built; },
    update(t, dt, activeIsland, playerPos) {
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
      }
    },
  };
}
