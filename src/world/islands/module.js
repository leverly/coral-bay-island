import * as THREE from 'three';
import { createMarker, createInteractables } from '../../visitor/interactables.js';
import { heightAt } from '../terrain.js';
import { SHARED_ASSETS, disposeAssets } from '../../rides/extremeShared.js';
import { EXTREME_WORLDS } from '../../rides/extremeSims.js';
import { islandHeightAt } from './fields.js';

/* ================================================================== */
/*  单座主题岛的独立场景模块：区域构建 + 独立加载/卸载 + 交互标记        */
/*  - createIslandModule(builder) 返回可挂到主场景的 island 对象         */
/*  - 支持按需加载：built=false → ensureBuilt() 后才有 3D 模型           */
/*  - 也可在进入时预加载（main 在乘隧道时调用 preloadIsland）            */
/* ================================================================== */

const heightFns = {
  emerald: (x, z) => islandHeightAt('emerald', x, z),
  cloudveil: (x, z) => islandHeightAt('cloudveil', x, z),
  dream: (x, z) => islandHeightAt('dream', x, z),
  neon: (x, z) => islandHeightAt('neon', x, z),
};

export function createIslandModule(id, builder) {
  let built = null;
  let root = null;
  let inter = null;
  let markers = [];
  let group = null;

  function build() {
    if (built) return built;
    built = builder();
    root = new THREE.Group();
    root.name = `module-${id}`;
    group = built.root;
    root.add(group);
    // 交互标记（每个项目独立一个：体验/极限运动）
    inter = createInteractables();
    markers = [];
    const hFn = heightFns[id] || heightAt;
    for (const p of built.projects || []) {
      const y = hFn(p.x, p.z);
      const m = createMarker({
        key: p.key, x: p.x, z: p.z, y, height: 2.7, radius: p.radius || 2.6,
        bg: p.bg || '#2f8f8a', fg: p.fg || '#fff8ea', ring: p.ring || '#ffd166', icon: p.icon || '✦',
        title: p.name, sub: p.type === 'sport' ? `按 E 挑战 · ${p.cost || 0} 点` : `按 E 体验 · +${p.reward || 20} 点`,
        signScale: 1.0,
      });
      m.project = p;
      root.add(m.group);
      inter.add(m);
      markers.push(m);
    }
    return built;
  }

  return {
    id,
    get built() { return !!built; },
    get root() { return root; },
    get group() { return group; },
    get data() { return built; },
    get inter() { return inter; },
    get markers() { return markers; },
    build,
    addTo(parent) {
      build();
      if (!root.parent) parent.add(root);
      return root;
    },
    removeFrom() {
      if (root?.parent) root.parent.remove(root);
    },
    update(t, dt, playerPos = null) {
      if (!built) return;
      for (const fn of built.updatables || []) fn(t, dt);
      for (const m of markers) {
        m.update(t);
        if (playerPos && m.group.visible) m.trackPlayer(playerPos.x, playerPos.z, dt);
      }
    },
    dispose() {
      if (!built) return;
      if (root?.parent) root.parent.remove(root);
      root?.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material?.dispose?.();
        }
      });
      built = null; root = null; inter = null; markers = [];
    },
    // 删除区域渲染（区域按需释放时调用，不销毁模块数据）
    removeArea(areaId) {
      const a = areaMap.get(areaId);
      if (a?.obj?.parent) a.obj.parent.remove(a.obj);
    },
  };
}

// 占位：每个岛的独立区域对象另由 build 时挂在 group.userData.areas 中
const areaMap = new Map();

/** 四岛构建器映射（按需 import 由 loader 负责） */
export function registerIslandBuilders(builders) {
  return builders;
}

export { SHARED_ASSETS, disposeAssets };
