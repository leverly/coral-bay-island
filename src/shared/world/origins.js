import * as THREE from 'three';

/* ================================================================== */
/*  五岛世界坐标原点：各岛在主场景中的偏移（单位：米）                  */
/*  - 珊瑚湾位于世界原点；其余四岛平移到远处海域，互不重叠              */
/* ================================================================== */

const _v = new THREE.Vector3();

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

export function toLocal(islandId, x, z) {
  const o = ISLAND_ORIGIN[islandId] || ISLAND_ORIGIN.coral;
  return { x: x - o.x, z: z - o.z };
}
