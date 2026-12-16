import * as THREE from 'three';

const toonCache = new Map();

/**
 * 卡通风格的 PBR 材质：高粗糙度、无金属感，配合半球光呈现柔和明快的玩具质感。
 */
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
