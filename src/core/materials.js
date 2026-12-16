import * as THREE from 'three';

const toonCache = new Map();

/**
 * 卡通风格的 PBR 材质：高粗糙度、无金属感，配合半球光呈现柔和明快的玩具质感。
 */
/* ---------- 程序化细节贴图（一次生成，跨材质共享） ---------- */

const detailCache = new Map();

/** 木纹贴图：纵向纹理 + 节疤 + 做旧明暗；返回 CanvasTexture（可平铺） */
export function woodTexture(base = '#b07a4e', dark = '#7a4d2c', { w = 256, h = 256, grain = 1 } = {}) {
  const key = `wood|${base}|${dark}|${w}|${h}|${grain}`;
  if (detailCache.has(key)) return detailCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // 纵向木纹（多次正弦+抖动）
  const bc = new THREE.Color(base), dc = new THREE.Color(dark);
  for (let x = 0; x < w; x++) {
    const t = 0.5 + 0.25 * Math.sin(x * 0.17 * grain + Math.sin(x * 0.05) * 2.2) + 0.25 * Math.sin(x * 0.41 * grain + 1.3);
    const a = Math.max(0, Math.min(0.5, t * 0.34));
    ctx.fillStyle = `rgba(${Math.round(dc.r * 255)},${Math.round(dc.g * 255)},${Math.round(dc.b * 255)},${a.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }
  // 横向短纹与节疤
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    ctx.strokeStyle = `rgba(60,36,18,${0.08 + Math.random() * 0.12})`;
    ctx.lineWidth = 0.6 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 6, y + (Math.random() - 0.5) * 8, x + 14, y + (Math.random() - 0.5) * 10, x + 22 + Math.random() * 20, y + (Math.random() - 0.5) * 12);
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 3 + Math.random() * 5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
    g.addColorStop(0, 'rgba(58,34,16,0.5)');
    g.addColorStop(1, 'rgba(58,34,16,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, r * 2.2, r * 1.3, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // 细颗粒噪点
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,210,0.05)' : 'rgba(60,36,18,0.06)';
    ctx.fillRect(x, y, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  detailCache.set(key, tex);
  return tex;
}

/** 帆布/布面贴图：细织纹 + 斑点 + 轻微色差；用于帐篷与遮阳篷 */
export function fabricTexture(base = '#f6e2b3', { w = 256, h = 256, seed = 3 } = {}) {
  const key = `fabric|${base}|${w}|${h}|${seed}`;
  if (detailCache.has(key)) return detailCache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // 经纬织纹
  for (let i = 0; i < w; i += 2) {
    ctx.fillStyle = `rgba(0,0,0,${0.025 + 0.02 * Math.sin(i * 0.5)})`;
    ctx.fillRect(i, 0, 1, h);
  }
  for (let i = 0; i < h; i += 2) {
    ctx.fillStyle = `rgba(255,255,255,${0.03 + 0.02 * Math.sin(i * 0.4)})`;
    ctx.fillRect(0, i, w, 1);
  }
  // 大块明暗色差（模拟风晒/布面起伏）
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 18 + Math.random() * 56;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = (i * 37 + seed) % 3 !== 0;
    g.addColorStop(0, dark ? 'rgba(60,40,20,0.07)' : 'rgba(255,250,235,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 斑点
  for (let i = 0; i < 1100; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,240,0.05)' : 'rgba(80,55,30,0.06)';
    ctx.fillRect(x, y, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  detailCache.set(key, tex);
  return tex;
}

/** 给现有颜色贴图叠加做旧（用于条纹布/屋顶等已有贴图） */
export function weatheredTexture(tex, { warm = 0.08, dark = 0.07 } = {}) {
  const key = `weathered|${tex.uuid}|${warm}|${dark}`;
  if (detailCache.has(key)) return detailCache.get(key);
  try {
    const src = tex.image;
    const w = src.width, h = src.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(src, 0, 0);
    // 布面竖直褶皱阴影
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * w, bw = 8 + Math.random() * 26;
      const g = ctx.createLinearGradient(x, 0, x + bw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, `rgba(60,34,14,${dark})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, bw, h);
    }
    // 底边积灰/日晒渐变
    const g2 = ctx.createLinearGradient(0, 0, 0, h);
    g2.addColorStop(0, 'rgba(255,240,215,0.05)');
    g2.addColorStop(0.7, 'rgba(0,0,0,0)');
    g2.addColorStop(1, `rgba(70,40,18,${warm})`);
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
    // 散点
    for (let i = 0; i < (w * h) / 220; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,232,0.05)' : 'rgba(70,42,20,0.06)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
    const out = new THREE.CanvasTexture(c);
    out.colorSpace = THREE.SRGBColorSpace;
    out.wrapS = tex.wrapS; out.wrapT = tex.wrapT;
    out.repeat.copy(tex.repeat);
    out.anisotropy = 4;
    out.needsUpdate = true;
    detailCache.set(key, out);
    return out;
  } catch {
    return tex;
  }
}

export function toon(color, opts = {}) {
  const key = `${color}|${opts.roughness ?? 0.78}|${opts.metalness ?? 0}|${opts.flatShading ? 1 : 0}|${opts.emissive ?? ''}`;
  if (!opts.unique && toonCache.has(key)) return toonCache.get(key);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0,
    flatShading: !!opts.flatShading,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
  });
  if (!opts.unique) toonCache.set(key, mat);
  return mat;
}

export function soft(color, roughness = 0.92, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
}

export function glow(color, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({
    color: '#fff7dd',
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.4,
    metalness: 0,
  });
}

/** 生成带文字的 CanvasTexture（用于招牌） */
export function textTexture(text, { bg = '#ff6b5e', fg = '#fff8e7', w = 512, h = 128, font = 'bold 72px "PingFang SC", "Hiragino Sans GB", sans-serif', radius = 26, border = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  if (bg) {
    ctx.fillStyle = bg;
    roundRect(ctx, 4, 4, w - 8, h - 8, radius);
    ctx.fill();
    if (border) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = border;
      roundRect(ctx, 10, 10, w - 20, h - 20, radius - 6);
      ctx.stroke();
    }
  }
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.fillText(text, w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 条纹贴图 */
export function stripeTexture(colors, { stripes = 10, w = 256, h = 256, diagonal = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colors[0];
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = colors[1];
  const step = w / stripes;
  for (let i = 0; i < stripes; i += 2) {
    if (diagonal) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo((i + 1) * step, 0);
      ctx.lineTo((i + 2) * step, h);
      ctx.lineTo((i + 1) * step, h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(i * step, 0, step, h);
    }
  }
  // 条纹方向明暗 + 细颗粒，避免纯色平贴
  const vg = ctx.createLinearGradient(0, 0, 0, h);
  vg.addColorStop(0, 'rgba(255,245,220,0.08)');
  vg.addColorStop(0.6, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(60,36,16,0.12)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,232,0.05)' : 'rgba(70,42,20,0.05)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 圆锥屋顶贴图：纯色 */
export function coneTexture(color, { ribs = 12, w = 512, h = 256, stripe = null } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  if (stripe) {
    const sw = w / ribs;
    for (let i = 0; i < ribs; i += 2) {
      ctx.fillStyle = stripe;
      ctx.fillRect(i * sw, 0, sw, h);
    }
  }
  // 伞骨阴影
  const sw = w / ribs;
  ctx.strokeStyle = 'rgba(0,0,0,0.13)';
  ctx.lineWidth = Math.max(2, sw * 0.1);
  for (let i = 0; i <= ribs; i++) {
    ctx.beginPath();
    ctx.moveTo(i * sw, 0);
    ctx.lineTo(i * sw, h);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
