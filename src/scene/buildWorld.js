import { createTerrain } from '../world/terrain.js';
import { createSky } from '../world/sky.js';
import { createWater } from '../world/water.js';

/**
 * 组装珊瑚湾共享底座（地形 / 天空 / 海面）：
 *  - 具体的小径、植被、建筑、游乐设施、游客、导览与海星由 zoneLoader 按区域
 *    首次进入时懒加载并挂到场景；四座主题岛也各自在远处原点按需构建。
 */
export function buildWorld(scene) {
  const updatables = [];
  const coralObjects = [];
  const add = (obj) => {
    scene.add(obj);
    coralObjects.push(obj);
    return obj;
  };

  // ---- 地形 / 天空 / 海（共享底座，全岛常驻）----
  const terrain = createTerrain();
  add(terrain.mesh);

  const sky = createSky();
  add(sky.mesh);

  const water = createWater();
  add(water.mesh);
  // 五岛世界：海面扩展到约 10km，覆盖远处四座新岛
  water.mesh.scale.set(14, 1, 14);

  return {
    coralObjects,
    updatables,
    terrain,
    sky,
    water,
    scene,
  };
}
