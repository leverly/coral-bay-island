import { profile } from '../core/profiles.js';
import { batchModels } from './library.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/rng.js';

/* ================================================================== */
/*  四岛共用的造景工具库：材质缓存、程序化贴图、几何构件、静态合并        */
/*  - 目标：让四座主题岛拥有与珊瑚湾同档次的贴图/细节/层次感              */
/* ================================================================== */

const matCache = new Map();

/** 缓存版标准材质（同一颜色与参数复用同一个材质，便于静态合并） */
export function M(color, opts = {}) {
  const hasMap = opts.map || opts.emissiveMap || opts.alphaMap || opts.normalMap || opts.bumpMap;
  if (hasMap) return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...opts });
  const key = `${color}|${JSON.stringify(opts)}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...opts });
  matCache.set(key, m);
  return m;
}

/** 独立材质（需要单独做动画/发光脉冲时使用） */
export function uniqueMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts });
}

/* ------------------------------------------------------------------ */
/*  程序化 Canvas 贴图                                                 */
/* ------------------------------------------------------------------ */

const texCache = new Map();

export function canvasTex(key, w, h, draw, { repeat = null, srgb = true, aniso = 4 } = {}) {
  if (key && texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  if (key) texCache.set(key, t);
  return t;
}

const hash2 = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** 青瓦/琉璃瓦屋面贴图：竖向瓦垄 + 横向叠瓦 */
export function roofTileTexture(key = 'tile', {
  base = '#3d4756', light = '#66758a', dark = '#202833', accent = null, cols = 16, rows = 10,
} = {}) {
  return canvasTex(`roof|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const cw = w / cols;
    for (let cx = 0; cx < cols; cx++) {
      const g = ctx.createLinearGradient(cx * cw, 0, (cx + 1) * cw, 0);
      g.addColorStop(0, dark);
      g.addColorStop(0.28, light);
      g.addColorStop(0.55, base);
      g.addColorStop(0.85, dark);
      g.addColorStop(1, base);
      ctx.fillStyle = g;
      ctx.fillRect(cx * cw, 0, cw + 1, h);
      // 筒瓦高光
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(cx * cw + cw * 0.26, 0, cw * 0.12, h);
    }
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, y + rh * 0.82, w, rh * 0.18);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(0, y, w, rh * 0.12);
      // 每行瓦片的错缝阴影
      for (let cx = 0; cx < cols; cx++) {
        const ox = (r % 2) * cw * 0.5;
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(cx * cw + ox, y + rh * 0.86, cw * 0.46, rh * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 颗粒与斑驳
    for (let i = 0; i < 1400; i++) {
      const x = hash2(i, 3) * w, y = hash2(i, 9) * h;
      ctx.fillStyle = hash2(i, 5) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 1 + hash2(i, 7) * 1.5, 1 + hash2(i, 11) * 1.5);
    }
    if (accent) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, accent);
      g.addColorStop(0.08, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }, { repeat: [1, 1] });
}

/** 粉墙/夯土墙：底色 + 水渍 + 斑驳 + 细裂纹 */
export function plasterTexture(key = 'plaster', { base = '#f1e7d2', stain = '#c8ae86', crack = '#8f7a5c' } = {}) {
  return canvasTex(`plaster|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = hash2(i, 1) * w, y = hash2(i, 2) * h, r = 30 + hash2(i, 3) * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(150,120,80,${0.04 + hash2(i, 4) * 0.09})`);
      g.addColorStop(1, 'rgba(150,120,80,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // 自上而下的雨渍
    for (let i = 0; i < 16; i++) {
      const x = hash2(i, 7) * w;
      const len = 60 + hash2(i, 8) * 220;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, 'rgba(110,90,60,0.10)');
      g.addColorStop(1, 'rgba(110,90,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + hash2(i, 9) * 5, len);
    }
    // 细裂纹
    ctx.strokeStyle = crack;
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 12; i++) {
      let x = hash2(i, 21) * w, y = hash2(i, 22) * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (hash2(i * 7 + k, 3) - 0.5) * 34;
        y += hash2(i * 5 + k, 4) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 底部返潮
    const g = ctx.createLinearGradient(0, h * 0.65, 0, h);
    g.addColorStop(0, 'rgba(90,80,55,0)');
    g.addColorStop(1, 'rgba(90,80,55,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 草筋肌理
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = hash2(i, 31) > 0.5 ? 'rgba(255,250,235,0.06)' : 'rgba(120,95,60,0.06)';
      ctx.fillRect(hash2(i, 32) * w, hash2(i, 33) * h, 1 + hash2(i, 34) * 2, 1);
    }
  });
}

/** 石砖/石砌墙基：错缝石块 + 青苔 */
export function stoneBrickTexture(key = 'stone', {
  base = [176, 168, 152], mortar = '#6f6a5e', moss = 0, rows = 7, cols = 4,
} = {}) {
  return canvasTex(`stonebrick|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, w, h);
    const rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw * 0.5;
      for (let c = -1; c < cols + 1; c++) {
        const x = c * cw + off + 3, y = r * rh + 3;
        const bw = cw - 6, bh = rh - 6;
        const v = (hash2(r * 13 + c, 5) - 0.5) * 38;
        const br = Math.max(0, Math.min(255, base[0] + v));
        const bg = Math.max(0, Math.min(255, base[1] + v));
        const bb = Math.max(0, Math.min(255, base[2] + v * 0.8));
        ctx.fillStyle = `rgb(${Math.round(br)},${Math.round(bg)},${Math.round(bb)})`;
        ctx.beginPath();
        const rr = 6;
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + bw, y, x + bw, y + bh, rr);
        ctx.arcTo(x + bw, y + bh, x, y + bh, rr);
        ctx.arcTo(x, y + bh, x, y, rr);
        ctx.arcTo(x, y, x + bw, y, rr);
        ctx.closePath();
        ctx.fill();
        // 顶部高光 + 底部阴影，做出凹凸
        ctx.fillStyle = 'rgba(255,255,255,0.13)';
        ctx.fillRect(x + 3, y + 2, bw - 6, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + 3, y + bh - 5, bw - 6, 4);
        // 石面斑点
        for (let k = 0; k < 12; k++) {
          ctx.fillStyle = hash2(r * 31 + c * 7 + k, 11) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.10)';
          ctx.fillRect(x + hash2(k, r + c) * bw, y + hash2(k + 3, r) * bh, 2, 2);
        }
      }
    }
    if (moss > 0) {
      for (let i = 0; i < 60 * moss; i++) {
        const x = hash2(i, 41) * w, y = h * 0.35 + hash2(i, 42) * h * 0.65;
        const r = 8 + hash2(i, 43) * 30;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(74,116,58,0.42)');
        g.addColorStop(1, 'rgba(74,116,58,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  });
}

/** 茅草/芦苇屋顶 */
export function thatchTexture(key = 'thatch', { base = '#a58a52', dark = '#5f4a26', light = '#cdb276' } = {}) {
  return canvasTex(`thatch|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 横向铺层
    for (let r = 0; r < 10; r++) {
      const y = (r / 10) * h;
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = 'rgba(255,250,230,0.10)';
      ctx.fillRect(0, y + 4, w, 8);
    }
    // 草束纹理（短竖线）
    for (let i = 0; i < 2600; i++) {
      const x = hash2(i, 51) * w, y = hash2(i, 52) * h;
      const len = 8 + hash2(i, 53) * 26;
      const dx = (hash2(i, 54) - 0.5) * 6;
      ctx.strokeStyle = hash2(i, 55) > 0.5 ? dark : light;
      ctx.globalAlpha = 0.16 + hash2(i, 56) * 0.26;
      ctx.lineWidth = 1 + hash2(i, 57) * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

/** 夯土/泥路/沙地小径贴图 */
export function groundPathTexture(key, { base = '#c8a878', dark = '#8e6e44', light = '#e6cfa0', stone = 0 } = {}) {
  return canvasTex(`gpath|${key}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = hash2(i, 61) * w, y = hash2(i, 62) * h;
      ctx.fillStyle = hash2(i, 63) > 0.5 ? dark : light;
      ctx.globalAlpha = 0.12 + hash2(i, 64) * 0.22;
      const s = 1 + hash2(i, 65) * 4;
      ctx.beginPath();
      ctx.ellipse(x, y, s, s * 0.6, hash2(i, 66) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (stone > 0) {
      for (let i = 0; i < stone; i++) {
        const x = hash2(i, 71) * w, y = hash2(i, 72) * h;
        const r = 12 + hash2(i, 73) * 20;
        ctx.fillStyle = `rgba(${200 + Math.round(hash2(i, 74) * 30)},${195 + Math.round(hash2(i, 75) * 25)},${180 + Math.round(hash2(i, 76) * 20)},0.9)`;
        ctx.strokeStyle = 'rgba(60,50,40,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.72, hash2(i, 77) * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }, { repeat: [1, 1] });
}

/** 石板小径贴图（对角错缝石板 + 缝隙青苔） */
export function pavingTexture(key = 'paving', {
  base = [208, 188, 152], joint = '#7b6a4e', moss = 0,
} = {}) {
  return canvasTex(`paving|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, w, h);
    const rows = 4, cols = 4;
    const rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw * 0.5;
      for (let c = -1; c < cols + 1; c++) {
        const x = c * cw + off + 4, y = r * rh + 4;
        const bw = cw - 8, bh = rh - 8;
        const v = (hash2(r * 7 + c, 81) - 0.5) * 26;
        ctx.fillStyle = `rgb(${Math.round(base[0] + v)},${Math.round(base[1] + v)},${Math.round(base[2] + v * 0.85)})`;
        ctx.beginPath();
        ctx.roundRect?.(x, y, bw, bh, 8);
        if (!ctx.roundRect) ctx.rect(x, y, bw, bh);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 4, y + 3, bw - 8, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(x + 4, y + bh - 5, bw - 8, 4);
        for (let k = 0; k < 10; k++) {
          ctx.fillStyle = hash2(k, r + c * 3) > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
          ctx.fillRect(x + hash2(k, r + 2) * bw, y + hash2(k + 4, c + 1) * bh, 2, 2);
        }
      }
    }
    if (moss > 0) {
      for (let i = 0; i < 36 * moss; i++) {
        const x = hash2(i, 91) * w, y = hash2(i, 92) * h, r = 6 + hash2(i, 93) * 22;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(70,120,64,0.4)');
        g.addColorStop(1, 'rgba(70,120,64,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  }, { repeat: [1, 1] });
}

/** 木板/地板贴图（带缝与钉眼），供栈道、甲板、平台使用 */
export function plankTexture(key, { base = '#b08052', dark = '#6f4726', light = '#d2a26e', planks = 6, vertical = false } = {}) {
  return canvasTex(`plank|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, w, h);
    const n = planks;
    if (vertical) {
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = (hash2(i, 13) - 0.5) * 30;
        ctx.fillStyle = `rgb(${base[1] === undefined ? 170 : 0},0,0)`; // noop guard
        ctx.fillStyle = shade(base, v);
        ctx.fillRect(i * bw + 2, 0, bw - 4, h);
        // 木纹
        for (let k = 0; k < 26; k++) {
          ctx.strokeStyle = hash2(i * 9 + k, 3) > 0.5 ? dark : light;
          ctx.globalAlpha = 0.16 + hash2(k, i) * 0.2;
          ctx.lineWidth = 1 + hash2(k, i + 2) * 1.5;
          ctx.beginPath();
          const xx = i * bw + 6 + hash2(k, i + 5) * (bw - 12);
          ctx.moveTo(xx, hash2(k, i + 7) * h * 0.3);
          ctx.bezierCurveTo(xx + 4, h * 0.4, xx - 4, h * 0.6, xx + (hash2(k, i + 9) - 0.5) * 8, h);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // 钉眼
        ctx.fillStyle = 'rgba(50,32,18,0.55)';
        ctx.beginPath(); ctx.arc(i * bw + bw / 2, 18, 2.4, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(i * bw + bw / 2, h - 18, 2.4, 0, 7); ctx.fill();
      }
    } else {
      const bh = h / n;
      for (let i = 0; i < n; i++) {
        const v = (hash2(i, 17) - 0.5) * 28;
        ctx.fillStyle = shade(base, v);
        ctx.fillRect(0, i * bh + 2, w, bh - 4);
        for (let k = 0; k < 24; k++) {
          ctx.strokeStyle = hash2(i * 5 + k, 4) > 0.5 ? dark : light;
          ctx.globalAlpha = 0.15 + hash2(k, i + 1) * 0.2;
          ctx.lineWidth = 1 + hash2(k, i + 6) * 1.5;
          ctx.beginPath();
          const yy = i * bh + 5 + hash2(k, i + 8) * (bh - 10);
          ctx.moveTo(hash2(k, i + 3) * w * 0.3, yy);
          ctx.bezierCurveTo(w * 0.4, yy + 3, w * 0.6, yy - 3, w, yy + (hash2(k, i + 10) - 0.5) * 6);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(50,32,18,0.5)';
        ctx.beginPath(); ctx.arc(18, i * bh + bh / 2, 2.2, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(w - 18, i * bh + bh / 2, 2.2, 0, 7); ctx.fill();
      }
    }
  }, { repeat: [1, 1] });
}
function shade(hex, delta) {
  const c = new THREE.Color(hex);
  const r = Math.max(0, Math.min(255, Math.round((c.r * 255) + delta)));
  const g = Math.max(0, Math.min(255, Math.round((c.g * 255) + delta)));
  const b = Math.max(0, Math.min(255, Math.round((c.b * 255) + delta)));
  return `rgb(${r},${g},${b})`;
}

/** 霓虹城市楼体立面：深色墙 + 发光窗格 */
export function neonFacadeTexture(key = 'a', {
  base = '#0e1c30', line = '#1d3d5e', lit = ['#7ff4ff', '#ff6ad8', '#ffe08a', '#8f9cff'], density = 0.55, cols = 6, rows = 10,
} = {}) {
  return canvasTex(`neonfac|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 竖向结构线
    ctx.fillStyle = line;
    for (let c = 0; c < cols; c++) {
      ctx.fillRect((c / cols) * w, 0, 3, h);
    }
    const cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const on = hash2(r * 17 + c, 101) < density;
        const x = c * cw + cw * 0.2, y = r * rh + rh * 0.22, ww = cw * 0.6, hh = rh * 0.52;
        if (on) {
          const col = lit[Math.floor(hash2(r * 5 + c, 103) * lit.length)];
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.72 + hash2(r + c, 107) * 0.28;
          ctx.fillRect(x, y, ww, hh);
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(x, y + hh * 0.5, ww, 2);
        } else {
          ctx.fillStyle = 'rgba(120,190,230,0.10)';
          ctx.fillRect(x, y, ww, hh);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, r * rh, w, 2);
    }
    // 霓虹边线
    ctx.fillStyle = 'rgba(127,244,255,0.5)';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillStyle = 'rgba(255,106,216,0.35)';
    ctx.fillRect(0, h - 4, w, 4);
  });
}

/** 霓虹地面/甲板贴图：深色金属面板 + 发光网格与走线 */
export function neonPanelTexture(key = 'a', {
  base = '#16253a', line = '#2b4a68', glow = '#28dcf0', glow2 = '#ff54d4', grid = 8,
} = {}) {
  return canvasTex(`neonpanel|${key}`, 512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 面板明暗
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,0.07)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.05)');
    g.addColorStop(1, 'rgba(255,255,255,0.04)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const step = w / grid;
    for (let i = 0; i <= grid; i++) {
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(40,220,240,0.65)' : 'rgba(43,74,104,0.8)';
      ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.4;
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(w, i * step); ctx.stroke();
    }
    // 发光节点与折线走线
    for (let i = 0; i < 22; i++) {
      const x = hash2(i, 121) * w, y = hash2(i, 122) * h;
      ctx.fillStyle = i % 3 === 0 ? glow2 : glow;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.globalAlpha = 1;
    }
    // 铆钉
    for (let gx = 0; gx < grid; gx++) {
      for (let gy = 0; gy < grid; gy++) {
        ctx.fillStyle = 'rgba(140,200,230,0.25)';
        ctx.beginPath();
        ctx.arc((gx + 0.5) * step, (gy + 0.5) * step, 2, 0, 7);
        ctx.fill();
      }
    }
  }, { repeat: [1, 1] });
}

/** 岩石贴图：层理 + 裂隙 + 苔痕（避免大色斑） */
export function rockTexture(key = 'rock', { base = '#7f8580', dark = '#4c524f', light = '#b0b5ac', moss = 0 } = {}) {
  return canvasTex(`rock|${key}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 层理
    for (let i = 0; i < 18; i++) {
      const y = (i / 18) * h + hash2(i, 201) * 8;
      ctx.strokeStyle = i % 2 ? dark : light;
      ctx.globalAlpha = 0.18 + hash2(i, 202) * 0.22;
      ctx.lineWidth = 1 + hash2(i, 203) * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (hash2(i, 204) - 0.5) * 22, w * 0.7, y + (hash2(i, 205) - 0.5) * 22, w, y + (hash2(i, 206) - 0.5) * 14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 裂隙
    ctx.strokeStyle = dark;
    ctx.globalAlpha = 0.45;
    for (let i = 0; i < 9; i++) {
      let x = hash2(i, 211) * w, y = hash2(i, 212) * h;
      ctx.lineWidth = 1 + hash2(i, 213) * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (hash2(i * 3 + k, 214) - 0.5) * 36;
        y += 12 + hash2(i * 5 + k, 215) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 颗粒
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = hash2(i, 221) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(hash2(i, 222) * w, hash2(i, 223) * h, 1 + hash2(i, 224) * 2, 1 + hash2(i, 225) * 2);
    }
    if (moss > 0) {
      for (let i = 0; i < 22 * moss; i++) {
        const x = hash2(i, 231) * w, y = h * 0.3 + hash2(i, 232) * h * 0.7, r = 10 + hash2(i, 233) * 26;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(76,120,64,0.42)');
        g.addColorStop(1, 'rgba(76,120,64,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  }, { repeat: [1, 1] });
}

/** 树皮贴图（竖向裂纹） */
export function barkTexture(key = 'bark', { base = '#6f5238', dark = '#3d2a1a', light = '#9a7752' } = {}) {
  return canvasTex(`bark|${key}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = hash2(i, 131) * w;
      ctx.strokeStyle = i % 2 ? dark : light;
      ctx.globalAlpha = 0.2 + hash2(i, 132) * 0.35;
      ctx.lineWidth = 1 + hash2(i, 133) * 4;
      ctx.beginPath();
      ctx.moveTo(x + hash2(i, 134) * 14, 0);
      ctx.bezierCurveTo(x + (hash2(i, 135) - 0.5) * 30, h * 0.35, x + (hash2(i, 136) - 0.5) * 30, h * 0.7, x + (hash2(i, 137) - 0.5) * 20, h);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 横向短裂纹
    for (let i = 0; i < 50; i++) {
      const x = hash2(i, 141) * w, y = hash2(i, 142) * h;
      ctx.fillStyle = 'rgba(20,12,6,0.4)';
      ctx.fillRect(x, y, 8 + hash2(i, 143) * 24, 2);
    }
  }, { repeat: [1, 1] });
}

/* ------------------------------------------------------------------ */
/*  几何构件                                                        */
/* ------------------------------------------------------------------ */

/** 沿两点放一根圆木/梁（用于树干、竹竿、拉索、栏杆） */
export function cylBetween(a, b, rTop, rBottom, material, seg = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, seg, 1);
  const meshObj = new THREE.Mesh(geo, material);
  meshObj.position.copy(a).addScaledVector(dir, 0.5);
  meshObj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  meshObj.castShadow = true;
  return meshObj;
}

/** 悬垂绳索 / 钢缆：a、b 两点间带垂度的样条管 */
export function ropeBetween(a, b, sag, radius, material, seg = 20, radial = 5) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const k = i / seg;
    const p = new THREE.Vector3().lerpVectors(a, b, k);
    p.y -= Math.sin(k * Math.PI) * sag;
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const meshObj = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, radial, false), material);
  return { mesh: meshObj, curve };
}

/**
 * 一坡共用一张索引网格。内外两圈顶点按俯视逆时针排列，从正面左角开始。
 * tilePitch 为檐口瓦距；每垄四段横截面，脊线共用两坡的端点，不另铺管线。
 * 瓦当与檐底分开法线，檐底只保留每垄两端，避免把筒瓦细分复制到背面。
 */
function pitchedRoof(inner, outer, height, {
  curve = 1.45, upturn = 0.45, segU = 14, segV = 8, thickness = 0.115, tilePitch = 0,
}) {
  const positions = [], uvs = [], indices = [];
  const vertex = (x, y, z, u, v) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  const section = tilePitch ? [0, 0.28, 0.5, 0.72] : [0];
  for (let f = 0; f < outer.length; f++) {
    const next = (f + 1) % outer.length;
    const [ax, az] = outer[f], [bx, bz] = outer[next];
    const [cx, cz] = inner[f], [dx, dz] = inner[next];
    const length = Math.hypot(bx - ax, bz - az);
    const ridgeLength = Math.hypot(dx - cx, dz - cz);
    const count = tilePitch ? Math.max(3, Math.round(length / tilePitch)) : segU;
    const stride = section.length, n = count * stride;
    const rows = Math.max(3, Math.round(Math.hypot(height, (ax + bx - cx - dx) / 2, (az + bz - cz - dz) / 2) / 0.22));
    function point(i, v, underside = false, cap = false) {
      const u = (Math.floor(i / stride) + section[i % stride]) / count;
      const x = THREE.MathUtils.lerp(cx + (dx - cx) * u, ax + (bx - ax) * u, v);
      const z = THREE.MathUtils.lerp(cz + (dz - cz) * u, az + (bz - az) * u, v);
      const corner = Math.abs(2 * u - 1) ** 3;
      let y = height * (1 - v) ** curve + upturn * v ** 2.8 * corner;
      if (underside) y -= thickness;
      else if (tilePitch) {
        if (i === 0 || i === n) y += 0.105 * v;
        else if (i % stride === 2) y += 0.048 * THREE.MathUtils.lerp(ridgeLength / length, 1, v);
      }
      // 贴图每幅 16 垄、10 行；高光对齐筒瓦顶部，檐下不再重复叠瓦。
      const texV = cap ? (underside ? 0.02 : 0.085) : underside ? 0.08 - v * 0.05 : 1 - v * rows / 10;
      return vertex(x, y, z, (u * count - 0.22) / 16, texV);
    }
    function surface(under, steps, step) {
      let prev;
      for (let j = 0; j <= steps; j++) {
        const row = [];
        for (let i = 0; i <= n; i += step) {
          const k = i / step;
          row.push(!ridgeLength && !j && !i ? null : point(i, j / steps, under));
          if (!i || !j) continue;
          const a = prev[k - 1], b = prev[k], c = row[k - 1], d = row[k];
          if (ridgeLength || j > 1) indices.push(a, under ? b : c, under ? c : b);
          indices.push(b, under ? d : c, under ? c : d);
        }
        prev = row;
      }
    }
    surface(false, segV, 1);
    surface(true, Math.min(height > 1.4 ? 4 : 2, segV), stride);
    // 瓦当从左右两个底角分别封到瓦峰，翘角再陡也不翻面。
    for (let i = 0; i < n; i += stride) {
      const left = point(i, 1, true, true), right = point(i + stride, 1, true, true);
      const mid = Math.floor(stride / 2);
      let prev = point(i, 1, false, true);
      for (let j = 0; j <= stride; j++) {
        if (j) {
          const top = point(i + j, 1, false, true);
          indices.push(j <= mid ? left : right, top, prev);
          prev = top;
        }
        if (j === mid) indices.push(left, right, prev);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** 四坡庑殿顶，原点在檐口平面中心。 */
export function hipRoofGeometry(width, depth, height, options = {}) {
  const w = width / 2, d = depth / 2, r = w * (options.ridgeRatio ?? 0.42);
  return pitchedRoof([[-r, 0], [r, 0], [r, 0], [-r, 0]],
    [[-w, d], [w, d], [w, -d], [-w, -d]], height, options);
}

/** 八角攒尖顶或腰檐；内圈埋入上层塔身，正面朝 +Z。半径量到角柱。 */
export function octagonalRoofGeometry(radius, innerRadius, height, options = {}) {
  const ring = (r) => Array.from({ length: 8 }, (_, i) => {
    const a = (i - 0.5) * Math.PI / 4;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  return pitchedRoof(ring(innerRadius), ring(radius), height, options);
}

/** 正脊压瓦与两端上弯的短吻。 */
export function addRoofDetails(group, width, depth, height, material, { ridgeRatio = 0.42, finial = null } = {}) {
  const rw = width / 2 * ridgeRatio;
  const scale = Math.min(1, depth / 2);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(rw * 2 + 0.15, 0.15 * scale, 0.21 * scale), material);
  ridge.position.y = height + 0.045 * scale;
  group.add(ridge);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * scale, 0.075 * scale, rw * 2 + 0.22, 8), material);
  crown.rotation.z = Math.PI / 2;
  crown.position.y = height + 0.12 * scale;
  group.add(crown);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.34, 0.18), material);
    end.scale.setScalar(scale);
    end.position.set(s * (rw + 0.09 * scale), height + 0.16 * scale, 0);
    end.rotation.z = -s * 0.45;
    group.add(end);
  }
  if (finial) {
    const f = new THREE.Mesh(finial.geo || new THREE.SphereGeometry(0.24, 10, 8), finial.mat || material);
    f.position.y = height + (finial.lift ?? 0.55);
    group.add(f);
  }
}

/** 多面凹凸岩石簇（一片乱石堆，合并成一个几何） */
export function rockClusterGeometry(rng, count = 5, spread = 1.2, baseSize = 0.7) {
  const geos = [];
  for (let i = 0; i < count; i++) {
    const s = baseSize * rng.range(0.5, 1.15);
    const g = new THREE.DodecahedronGeometry(s, 0);
    g.scale(rng.range(0.8, 1.4), rng.range(0.55, 1.0), rng.range(0.8, 1.3));
    const a = rng() * Math.PI * 2, r = rng() * spread;
    g.rotateX(rng() * 3); g.rotateY(rng() * 3); g.rotateZ(rng() * 3);
    g.translate(Math.cos(a) * r, s * rng.range(0.18, 0.45), Math.sin(a) * r);
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

/** 从数组端点生成 catmull 曲线管（藤蔓、电线、滑轨） */
export function tubeFromPoints(points, radius, material, seg = 24, radial = 6, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))), closed);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, radial, closed), material);
}

/* ------------------------------------------------------------------ */
/*  静态网格烘焙：按材质合并，减少 draw call（贴图/自发光均保留）        */
/* ------------------------------------------------------------------ */

export function bakeStatic(root, { except = [] } = {}) {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const skip = new Set(except);
  batchModels(root, skip);
  const buckets = new Map();
  const removal = [];
  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
    if (Array.isArray(obj.material)) return;
    let p = obj;
    while (p && p !== root) {
      if (skip.has(p) || p.userData?.noBake) return;
      p = p.parent;
    }
    if (obj.userData?.noBake) return;
    const material = obj.material;
    if (!material || !(material.isMeshStandardMaterial || material.isMeshBasicMaterial)) return;
    if (material.transparent) return;
    if (material.isShaderMaterial) return;
    let g = profile(obj).clone();
    try {
      const m4 = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
      g.applyMatrix4(m4);
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      for (const name of Object.keys(g.attributes)) {
        // 游客衣物等模型把颜料烘在顶点上，启用顶点色的材质必须保留对应属性。
        if (name === 'color' && material.vertexColors) continue;
        if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        const n = g.attributes.position.count;
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      }
      if (!g.attributes.position || !g.attributes.normal) return;
    } catch {
      return;
    }
    let arr = buckets.get(material);
    if (!arr) buckets.set(material, (arr = []));
    arr.push(g);
    removal.push(obj);
  });
  for (const o of removal) o.parent?.remove(o);
  const created = [];
  for (const [material, geos] of buckets) {
    let merged;
    if (geos.length === 1) merged = geos[0];
    else {
      merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
    }
    if (!merged) continue;
    const meshObj = new THREE.Mesh(merged, material);
    meshObj.castShadow = true;
    meshObj.receiveShadow = !material.emissive || material.emissiveIntensity < 1.2;
    root.add(meshObj);
    created.push(meshObj);
  }
  return created;
}

/** 造一棵圆冠阔叶树（道具级，返回几何数组由调用方实体化或实例化） */
export function makeBlobCanopyGeo(rng, { trunkH = 4, trunkR = 0.24, blobs = 5, radius = 1.6, lean = 0 } = {}) {
  const geos = [];
  const trunk = new THREE.CylinderGeometry(trunkR * 0.62, trunkR, trunkH, 7, 2);
  trunk.translate(0, trunkH / 2, 0);
  geos.push(trunk);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + rng() * 0.7;
    const rr = i === 0 ? 0 : radius * rng.range(0.42, 0.7);
    const s = radius * (i === 0 ? 1 : rng.range(0.55, 0.85));
    const g = new THREE.IcosahedronGeometry(s, 1);
    g.scale(rng.range(0.9, 1.25), rng.range(0.68, 0.9), rng.range(0.9, 1.25));
    g.translate(Math.cos(a) * rr + lean, trunkH + (i === 0 ? radius * 0.35 : rng.range(0.1, radius * 0.55)), Math.sin(a) * rr);
    geos.push(g);
  }
  const merged = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  return merged;
}

/** 每帧更新的列表注入器（给 updatables 用） */
export function ticker(list) {
  return (t, dt) => { for (const fn of list) fn(t, dt); };
}

export { createRng };
