import * as THREE from 'three';
import { ISLAND_R, TAU } from '../config.js';
import { smoothstep } from '../core/rng.js';

/**
 * 岛屿轮廓（极坐标半径函数）—— 带海湾与岬角的不规则海岛。
 * 所有地形、沙滩、植被布置都以它为准。
 */
export function coastRadius(theta) {
  // 北侧（theta≈-1.75）有一块伸入海中的岬角，作为新游乐区
  // 整体基准半径 40（原 27）→ 陆地面积约扩大一倍，为后续新增游乐项目留出空地；
  // 北岬的额外凸起由 16 收到 13，避免岬角被同比例拉得太长。
  const dN = Math.atan2(Math.sin(theta + 1.75), Math.cos(theta + 1.75));
  const northCape = 13.0 * Math.exp(-(dN * dN) / (0.55 * 0.55));
  return (
    40.0 +
    4.6 * Math.sin(3 * theta + 0.4) +
    2.8 * Math.cos(5 * theta - 0.8) +
    1.8 * Math.sin(7 * theta + 1.2) +
    0.9 * Math.cos(2 * theta - 0.3) +
    northCape
  );
}

/** 海岸线修正项（含小海湾起伏），terrain 与 water 着色器共用 */
export function coastEdge(x, z) {
  return coastRadius(Math.atan2(z, x)) + 0.8 * Math.sin(x * 0.55 + z * 0.35);
}

/** 主山丘（过山车盘踞的北侧小丘） */
export const HILL = { x: 14.0, z: -3.5, h: 6.4, r: 8.8 };

/** 园区台地高度 */
const PLATEAU = 1.05;

export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const edge = coastEdge(x, z);
  const t = r / edge;

  const plateau = smoothstep(1.0, 0.6, t);
  const base = PLATEAU * plateau;

  const dHill = Math.hypot(x - HILL.x, z - HILL.z);
  const hill = HILL.h * smoothstep(HILL.r, 0.0, dHill) * smoothstep(1.04, 0.72, t);

  // 沙滩缓坡入海
  const beach = -0.46 * smoothstep(0.95, 1.3, t);
  // 浅滩泄湖 → 深海
  const seaFloor = -3.6 * smoothstep(1.12, 2.1, t);

  // 台地上的轻微起伏（幅度很小，不影响建筑与轨道）
  const ripple = 0.045 * Math.sin(x * 0.33 + 1.0) * Math.cos(z * 0.29 - 0.5) * plateau;
  return base + hill + beach + seaFloor + ripple;
}

/** 地面法线（解析求导） */
export function normalAt(x, z) {
  const e = 0.35;
  const hL = heightAt(x - e, z);
  const hR = heightAt(x + e, z);
  const hD = heightAt(x, z - e);
  const hU = heightAt(x, z + e);
  return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
}

/** 归一化到海岸的距离（<1 在岛上） */
export function radialT(x, z) {
  return Math.hypot(x, z) / coastEdge(x, z);
}

/**
 * 地形网格 + 程序化地表着色：
 * 沙滩 → 草地（带斑块）→ 湿沙 → 浅滩泄湖青色 → 水下深处
 */
export function createTerrain() {
  const SIZE = 160;
  const SEG = 320; // 0.5m 一格
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);

  // 地表颜色贴图
  const TEX = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = TEX;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(TEX, TEX);
  const data = img.data;

  for (let py = 0; py < TEX; py++) {
    for (let px = 0; px < TEX; px++) {
      const x = ((px + 0.5) / TEX - 0.5) * SIZE;
      const z = ((py + 0.5) / TEX - 0.5) * SIZE;
      const h = heightAt(x, z);
      const rt = radialT(x, z);

      // 基础：沙滩
      let R = 247, G = 229, B = 184;

      // 草地（台地内部，带噪声斑块）
      const grassMask = smoothstep(0.80, 0.62, rt) * smoothstep(0.785, 0.83, h);
      const patch = 0.5 + 0.5 * Math.sin(x * 0.42 + Math.sin(z * 0.31) * 2.1) * Math.cos(z * 0.37 - x * 0.11);
      const patch2 = 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.9);
      const gAmt = Math.min(1, grassMask * (0.86 + 0.22 * patch));
      const gR = 118 + 26 * patch + 10 * patch2;
      const gG = 206 + 20 * patch - 8 * patch2;
      const gB = 92 + 18 * patch;
      R += (gR - R) * gAmt;
      G += (gG - G) * gAmt;
      B += (gB - B) * gAmt;

      // 湿沙（靠近水线颜色更深）
      const wet = smoothstep(0.34, 0.06, h) * smoothstep(-0.2, 0.06, h);
      R += (214 - R) * wet * 0.55;
      G += (190 - G) * wet * 0.55;
      B += (146 - B) * wet * 0.55;

      // 海底：越深越蓝
      const deepT = smoothstep(-0.1, -2.8, h);
      R += (34 - R) * deepT;
      G += (126 - G) * deepT;
      B += (168 - B) * deepT;

      // 颗粒噪点
      const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      const grain = (n - Math.floor(n) - 0.5) * 9;
      R += grain;
      G += grain;
      B += grain;

      const i = (py * TEX + px) * 4;
      data[i] = Math.max(0, Math.min(255, R));
      data[i + 1] = Math.max(0, Math.min(255, G));
      data[i + 2] = Math.max(0, Math.min(255, B));
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.96,
    metalness: 0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  return { mesh, map };
}

export { ISLAND_R, TAU };
