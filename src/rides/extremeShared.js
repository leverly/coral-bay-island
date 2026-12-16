/* ================================================================== */
/*  四岛主题极限运动的 3D 场景元素（共享几何/材质/光影）                  */
/*  统一由各运动控制器从 sim 状态映射到相机与场景动画                    */
/* ================================================================== */
import * as THREE from 'three';
import { islandHeightAt } from '../world/islands/fields.js';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

export const SHARED_ASSETS = {
  clock: new THREE.Clock(),
};

export function disposeAssets() {
  for (const k of Object.keys(SHARED_ASSETS)) if (SHARED_ASSETS[k]?.dispose) SHARED_ASSETS[k].dispose();
}

/** 沿一组点构造带下垂的曲线（用于飞索与翼行轨迹） */
export function makeRouteCurve(points, closed = false, tension = 0.5) {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', tension);
}

/** 通用：沿弧长参数取曲线上的一点与切线 */
export function routePose(curve, u) {
  const uu = ((u % 1) + 1) % 1;
  const p = curve.getPointAt(uu);
  const t = curve.getTangentAt(uu).normalize();
  return { p, t };
}

/** 四岛世界坐标(局部) → 主场景世界坐标的偏移容器 */
export const ISLAND_ORIGIN = {
  coral: new THREE.Vector3(0, 0, 0),
  emerald: new THREE.Vector3(260, 0, -40),
  cloudveil: new THREE.Vector3(-250, 0, -180),
  dream: new THREE.Vector3(240, 0, -260),
  neon: new THREE.Vector3(300, 0, 200),
};

export function toWorld(islandId, x, y, z, out = _v) {
  const o = ISLAND_ORIGIN[islandId] || ISLAND_ORIGIN.coral;
  return out.set(o.x + x, o.y + y, o.z + z);
}

export function heightFor(islandId, x, z) {
  return islandHeightAt(islandId, x, z);
}
