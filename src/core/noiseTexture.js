import * as THREE from 'three';

/* ================================================================== */
/*  共享程序化噪声纹理（一次生成，天空 / 海面 / 后期共用）               */
/*  R: 大尺度云层 fbm     G: 中尺度细节 fbm                              */
/*  B: 高频碎波 fbm       A: 随机颗粒/闪光                               */
/*  用周期性值噪声 + 五次平滑插值，纹理无缝且过渡柔和                     */
/* ================================================================== */

let cached = null;

function hash2(ix, iy, seed) {
  let h = ix * 374761393 + iy * 668265263 + seed * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}

function periodicNoise(u, v, freq, seed) {
  const x = u * freq, y = v * freq;
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  // 五次平滑，避免双线性插值在放大时出现菱形折痕
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const p = (((freq % 256) + 256) % 256) || 1;
  const x0 = ((ix % p) + p) % p, x1 = (x0 + 1) % p;
  const y0 = ((iy % p) + p) % p, y1 = (y0 + 1) % p;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function tileFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0, amp = 0.5, freq = baseFreq, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, freq, seed + o * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function getSharedNoise() {
  if (cached) return cached;
  const SIZE = 512;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE;
      const r = Math.min(1, Math.max(0, (tileFbm(u, v, 3, 5, 11) - 0.5) * 1.9 + 0.5));
      const g = Math.min(1, Math.max(0, (tileFbm(u, v, 6, 4, 37) - 0.5) * 1.9 + 0.5));
      const b = Math.min(1, Math.max(0, (tileFbm(u, v, 12, 3, 73) - 0.5) * 1.9 + 0.5));
      const a = hash2(x, y, 5);
      const i = (y * SIZE + x) * 4;
      data[i] = Math.round(r * 255);
      data[i + 1] = Math.round(g * 255);
      data[i + 2] = Math.round(b * 255);
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cached = tex;
  return tex;
}
