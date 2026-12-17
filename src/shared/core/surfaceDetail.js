import * as THREE from 'three';
import { applyLandscape, applySurface } from './realMaterials.js';
import { getSharedNoise } from './noiseTexture.js';

let grainNormal;

// 从已有的周期噪声提取细碎凸起和砂砾，跨过纹理边界做中心差分，避免平铺接缝。
function getGrainNormal() {
  if (grainNormal) return grainNormal;
  const noise = getSharedNoise().image;
  const n = noise.width / 2;
  const pixels = new Uint8Array(n * n * 4);
  const height = (x, y) => {
    const i = (((y + n) % n) * noise.width + (x + n) % n) * 8;
    return noise.data[i + 2] + noise.data[i + 3] * 0.24;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (height(x - 1, y) - height(x + 1, y)) / 110;
      const dy = (height(x, y - 1) - height(x, y + 1)) / 110;
      const k = 127.5 / Math.sqrt(1 + dx * dx + dy * dy);
      const i = (y * n + x) * 4;
      pixels[i] = Math.round(127.5 + dx * k);
      pixels[i + 1] = Math.round(127.5 + dy * k);
      pixels[i + 2] = Math.round(127.5 + k);
      pixels[i + 3] = 255;
    }
  }
  grainNormal = new THREE.DataTexture(pixels, n, n);
  grainNormal.wrapS = grainNormal.wrapT = THREE.RepeatWrapping;
  grainNormal.magFilter = THREE.LinearFilter;
  grainNormal.minFilter = THREE.LinearMipmapLinearFilter;
  grainNormal.generateMipmaps = true;
  grainNormal.anisotropy = 4;
  grainNormal.needsUpdate = true;
  return grainNormal;
}

export function addGroundDetail(material, geo, island = 'coral') {
  // 法线只改变 UV 变换，共享同一份像素及 mip 链，不重复生成整岛大图。
  material.normalMap = getGrainNormal().clone();
  material.normalMap.repeat.setScalar(geo.parameters.width / 4.6);
  material.normalScale.setScalar(material.metalness > 0 ? 0.17 : 0.34);

  // 直接复用地形高度，不再调用高度场。湿沙更平滑，内陆保留原材质的漫反射。
  const n = geo.parameters.widthSegments + 1;
  const data = new Uint8Array(n * n * 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i);
    const dry = THREE.MathUtils.smoothstep(h, 0.02, 0.48);
    data[i * 4 + 1] = Math.round(255 * (0.52 + 0.48 * dry));
    data[i * 4 + 3] = 255;
  }
  const roughness = new THREE.DataTexture(data, n, n);
  roughness.flipY = true;
  roughness.repeat.setScalar((n - 1) / n);
  roughness.offset.setScalar(0.5 / n);
  roughness.minFilter = roughness.magFilter = THREE.LinearFilter;
  roughness.needsUpdate = true;
  material.roughnessMap = roughness;
  applyLandscape(material, geo, island);
}

export function addPavingDetail(material) {
  if (!material?.isMeshStandardMaterial || material.normalMap || material.bumpMap) return;
  material.normalMap = getGrainNormal();
  material.normalScale.setScalar(material.metalness > 0 ? 0.12 : 0.23);
  material.needsUpdate = true;
  const industrial = material.metalness > 0.2;
  applySurface(material, industrial ? 'metal' : 'paving', { repeat: [1, 2], strength: industrial ? 0.57 : 0.83 });
}
