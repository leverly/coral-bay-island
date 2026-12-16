import * as THREE from 'three';

const texCache = new Map();

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 圆形站牌（双面），用于园区里的可交互点 */
export function makeSignTexture({ bg = '#ff6b5e', fg = '#fff8ea', border = '#fff8ea', title, sub = '', icon = '', w = 256, h = 256 }) {
  const key = [bg, fg, border, title, sub, icon, w, h].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  // 圆底
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w / 2 - 6, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = border;
  ctx.stroke();
  // 内圈
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w / 2 - 20, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (icon) {
    ctx.font = `bold ${Math.round(h * 0.36)}px "PingFang SC", "Apple Color Emoji", sans-serif`;
    ctx.fillStyle = fg;
    ctx.fillText(icon, w / 2, h * 0.34);
  }
  // 圆牌内可用弦宽：距圆心纵向偏移 dy 处的水平弦长（留出安全边距）
  const innerR = w / 2 - 22;
  const chordW = (y) => {
    const dy = Math.abs(y - h / 2);
    if (dy >= innerR) return 0;
    return 2 * Math.sqrt(innerR * innerR - dy * dy) - 14;
  };
  let titleFs = Math.round(h * 0.17);
  const titleY = icon ? h * 0.66 : sub ? h * 0.44 : h * 0.52;
  ctx.font = `bold ${titleFs}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  while (titleFs > 14 && ctx.measureText(title).width > chordW(titleY)) {
    titleFs -= 1;
    ctx.font = `bold ${titleFs}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  }
  ctx.fillStyle = fg;
  ctx.fillText(title, w / 2, titleY);
  if (sub) {
    const subY = icon ? h * 0.805 : h * 0.68;
    let fs = Math.round(h * 0.09);
    let maxW = chordW(subY);
    ctx.font = `600 ${fs}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
    // 文字过长时自动缩小，保证在圆牌内完整显示（受该高度处的圆内弦宽限制）
    while (fs > 10 && ctx.measureText(sub).width > maxW) {
      fs -= 1;
      ctx.font = `600 ${fs}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
    }
    ctx.fillStyle = fg;
    ctx.globalAlpha = 0.9;
    ctx.fillText(sub, w / 2, subY);
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** 提示条贴图（用于站在旁边时的需求提示，可选） */
export function makeHintTexture(text, bg = 'rgba(16,44,68,0.86)', fg = '#fff8ea', w = 512, h = 96) {
  const key = `hint|${text}|${bg}|${fg}|${w}|${h}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  roundRect(ctx, 6, 6, w - 12, h - 12, 34);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();
  ctx.font = 'bold 40px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}
