import { reflectCoast } from '../../shared/core/coastalLight.js';
import { buildBay } from './world/bay.js';
import { createTerrain } from './terrain.js';
import { createSky } from './world/sky.js';
import { createWater } from './world/water.js';

/**
 * 组装珊瑚湾共享底座（地形 / 天空 / 海面）：
 *  - 具体的小径、植被、建筑、游乐设施、游客、导览与海星由 zoneLoader 在启动时
 *    一次性构建并挂到场景；四座主题岛也由 worldManager 在启动时全部构建。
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
  reflectCoast(terrain.mesh);
  add(terrain.mesh);

  const sky = createSky();
  // 天空球只旋转、不产生平移视差，使日轮与后处理投影重合。
  sky.mesh.onBeforeRender = (_renderer, _scene, camera) => {
    sky.mesh.matrixWorld.copyPosition(camera.matrixWorld);
  };
  reflectCoast(sky.mesh);
  add(sky.mesh);

  const water = createWater();
  add(water.mesh);
  add(buildBay(updatables));

  return {
    coralObjects,
    updatables,
    terrain,
    sky,
    water,
    scene,
  };
}
