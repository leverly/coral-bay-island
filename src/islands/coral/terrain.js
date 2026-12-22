import * as THREE from 'three';
import { ISLAND_R, TAU } from '../../config.js';
import { smoothstep } from '../../shared/core/rng.js';
import { addGroundDetail } from '../../shared/core/surfaceDetail.js';

/**
 * 岛屿轮廓（极坐标半径函数）—— 带海湾与岬角的不规则海岛。
 * 所有地形、沙滩、植被布置都以它为准。
 */
// 可漫步大草坪与北岬外扩（让游客有更多开阔草地自由探索）
// [角度, 宽度, 突出量]，与 water.js 的 coastEdge 保持一致
export const EXPAND_LOBES = [
  [2.85, 0.70, 20.0],   // 西南大草坪
  [3.55, 0.60, 18.0],   // 正西大草坪
  [-0.85, 0.62, 20.0],  // 东北大草甸
];

function lobe(th, c, w) {
  const d = Math.atan2(Math.sin(th - c), Math.cos(th - c));
  return Math.exp(-(d * d) / (w * w));
}

export function coastRadius(theta) {
  // 北侧（theta≈-1.75）有一块伸入海中的岬角，作为新游乐区
  // 整体基准半径 40，并在西南 / 正西 / 东北叠加大草坪轮廓，扩大可行走陆地
  const dN = Math.atan2(Math.sin(theta + 1.75), Math.cos(theta + 1.75));
  const northCape = 13.0 * Math.exp(-(dN * dN) / (0.55 * 0.55));
  let expand = 0;
  for (const [c, w, amp] of EXPAND_LOBES) expand += amp * lobe(theta, c, w);
  return (
    40.0 +
    4.6 * Math.sin(3 * theta + 0.4) +
    2.8 * Math.cos(5 * theta - 0.8) +
    1.8 * Math.sin(7 * theta + 1.2) +
    0.9 * Math.cos(2 * theta - 0.3) +
    northCape +
    expand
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
  // 岸线以内的行走高度不变。近岸按实际米数下潜，宽阔岬角的低潮也能容下艇底。
  const seaFloor = -0.96 * smoothstep(0, 1.5, r - edge) - 2.64 * smoothstep(1.12, 2.1, t);

  // 五岛世界：在原点外的远处海域整体下沉为深海，避免珊瑚湾地形覆盖远处岛屿
  const farSea = smoothstep(94.0, 136.0, r);
  if (farSea > 0) {
    return (base + beach + seaFloor) * (1 - farSea) + (-6.0) * farSea;
  }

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
  const SIZE = 200;
  const SEG = 400; // 0.5m 一格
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
      let R = 224, G = 207, B = 175;

      // 草地（台地内部，多尺度噪声斑块 + 干/湿色差 + 小花/落叶点缀）
      const grassMask = smoothstep(0.80, 0.62, rt) * smoothstep(0.785, 0.83, h);
      const patch = 0.5 + 0.5 * Math.sin(x * 0.42 + Math.sin(z * 0.31) * 2.1) * Math.cos(z * 0.37 - x * 0.11);
      const patch2 = 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.9);
      // 大尺度湿度/修剪条带 + 细碎草叶噪点（打破纯色草坪）
      const swath = 0.5 + 0.5 * Math.sin((x * 0.6 + z * 0.35) * 0.9 + Math.sin(z * 0.5) * 1.2);
      const blade = 0.5 + 0.5 * Math.sin(x * 7.3 + Math.sin(z * 5.1) * 1.7) * Math.cos(z * 6.7 - x * 0.9);
      const gAmt = Math.min(1, grassMask * (0.88 + 0.20 * patch));
      const dry = 0.5 + 0.5 * Math.sin(x * 0.19 + 1.4) * Math.cos(z * 0.23 - 0.7);
      const gR = 88 + 25 * patch + 12 * patch2 + 16 * swath + 8 * blade + 14 * dry;
      const gG = 140 + 22 * patch - 8 * patch2 + 10 * swath + 7 * blade - 10 * dry;
      const gB = 66 + 16 * patch + 6 * swath + 4 * blade - 4 * dry;
      R += (gR - R) * gAmt;
      G += (gG - G) * gAmt;
      B += (gB - B) * gAmt;

      // 沙滩：风纹起伏 + 零星贝壳/脚印斑点
      const ripple = 0.5 + 0.5 * Math.sin(x * 1.7 + Math.sin(z * 0.3) * 2.4 + z * 0.25);
      const speck = Math.sin(x * 9.1 + z * 4.3) * Math.sin(z * 8.7 - x * 2.1);
      const sandK = 1 - grassMask;
      R += (-10 + 12 * ripple + 8 * speck * 0.4) * sandK;
      G += (-9 + 11 * ripple + 8 * speck * 0.4) * sandK;
      B += (-8 + 9 * ripple + 7 * speck * 0.4) * sandK;
      // 湿沙（靠近水线颜色更深，带不规则水渍边缘）
      const wetJitter = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 1.6);
      const wet = smoothstep(0.36 + 0.06 * wetJitter, 0.05, h) * smoothstep(-0.22, 0.05, h);
      R += (206 - R) * wet * 0.62;
      G += (180 - G) * wet * 0.62;
      B += (138 - B) * wet * 0.62;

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
  addGroundDetail(mat, geo);

  return { mesh, map };
}

export { ISLAND_R, TAU };
