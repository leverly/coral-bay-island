/* ================================================================== */
/*  首页岛屿地图：五岛世界入口                                         */
/*  - 全屏海图 + 五座可点击海岛；悬停/聚焦预览岛屿详情，点击直接进入   */
/*  - 只负责展示与回调 onEnter(id)；岛屿的按需加载由 main 驱动         */
/* ================================================================== */

import { ISLANDS, ISLAND_BY_ID, islandProgress } from '../world/registry.js';

const CSS = `
.ih{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;overflow:hidden;
  background:radial-gradient(circle at 50% 42%,#0f3d5a 0%,#08243b 52%,#04121f 100%);
  color:#eff9ff;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  opacity:0;pointer-events:none;transition:opacity .4s ease}
.ih.is-open{opacity:1;pointer-events:auto}
.ih__sea{position:absolute;inset:0;width:100%;height:100%;display:block}
.ih__head{position:relative;z-index:2;display:flex;align-items:flex-start;justify-content:space-between;gap:18px;
  padding:26px 34px 0;pointer-events:none}
.ih__brand{pointer-events:auto}
.ih__kicker{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.34em;color:#7ff4ff;opacity:.86}
.ih__brand h1{margin:6px 0 4px;font-size:clamp(28px,4vw,46px);font-weight:900;letter-spacing:.14em;
  text-shadow:0 6px 26px rgba(0,0,0,.55),0 0 22px rgba(127,244,255,.18)}
.ih__brand p{margin:0;font-size:12.5px;letter-spacing:.14em;color:rgba(214,244,255,.72)}
.ih__meta{display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:auto}
.ih__pill{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;
  background:rgba(6,26,44,.66);border:1px solid rgba(127,244,255,.26);backdrop-filter:blur(8px);
  font-size:12px;font-weight:700;letter-spacing:.08em;color:#cfeeff;white-space:nowrap}
.ih__pill b{color:#ffd97a;font-size:14px;font-variant-numeric:tabular-nums}
.ih__map{position:relative;z-index:2;flex:1 1 auto;min-height:0;margin:0 10px}
.ih-isle{position:absolute;left:var(--x);top:var(--y);transform:translate(-50%,-50%) scale(1);
  display:flex;flex-direction:column;align-items:center;gap:4px;width:clamp(118px,15vw,170px);
  padding:6px 4px 4px;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;
  transition:transform .22s cubic-bezier(.2,.9,.3,1.2);outline:none}
.ih-isle:hover,.ih-isle:focus-visible{transform:translate(-50%,-50%) scale(1.08);z-index:4}
.ih-isle__badge{position:relative;width:clamp(54px,7vw,76px);height:clamp(54px,7vw,76px);border-radius:50%;
  display:grid;place-items:center;font-size:clamp(25px,3.2vw,34px);
  background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.42),var(--c) 46%,rgba(0,0,0,.35) 100%);
  border:2px solid rgba(255,255,255,.62);
  box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 26px color-mix(in srgb,var(--c) 62%, transparent),
    inset 0 0 0 3px rgba(255,255,255,.16);
  transition:box-shadow .22s,border-color .22s}
.ih-isle:hover .ih-isle__badge,.ih-isle:focus-visible .ih-isle__badge{border-color:#fff;
  box-shadow:0 12px 34px rgba(0,0,0,.5),0 0 40px color-mix(in srgb,var(--c) 85%, transparent),
    inset 0 0 0 3px rgba(255,255,255,.28)}
.ih-isle__badge::after{content:"";position:absolute;inset:-9px;border-radius:50%;
  border:1.5px dashed color-mix(in srgb,var(--c) 70%, #fff);opacity:.55;animation:ih-spin 26s linear infinite}
@keyframes ih-spin{to{transform:rotate(360deg)}}
.ih-isle__name{display:flex;align-items:center;gap:5px;margin-top:2px;padding:3px 11px;border-radius:999px;
  background:rgba(4,20,34,.76);border:1px solid rgba(160,228,255,.24);
  font-size:clamp(12px,1.15vw,14.5px);font-weight:900;letter-spacing:.1em;white-space:nowrap;
  text-shadow:0 2px 6px rgba(0,0,0,.6)}
.ih-isle__name em{font-style:normal;font-size:9px;font-weight:800;letter-spacing:.08em;color:#ffd166;
  border:1px solid rgba(255,209,102,.5);border-radius:999px;padding:1px 5px}
.ih-isle__tag{font-size:10px;letter-spacing:.14em;color:rgba(205,238,255,.7);white-space:nowrap;
  text-shadow:0 1px 5px rgba(0,0,0,.7)}
.ih-isle__prog{width:62%;height:3px;border-radius:2px;background:rgba(255,255,255,.16);overflow:hidden;margin-top:1px}
.ih-isle__prog i{display:block;height:100%;border-radius:2px;background:var(--c)}
.ih__panel{position:absolute;left:34px;bottom:56px;z-index:3;width:min(380px,calc(100vw - 68px));
  padding:18px 20px 16px;border-radius:12px;
  background:linear-gradient(165deg,rgba(8,30,50,.88),rgba(5,18,32,.9));
  border:1.5px solid rgba(127,244,255,.26);
  box-shadow:0 18px 48px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.05);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  transition:border-color .22s}
.ih__panelhead{display:flex;align-items:center;gap:10px}
.ih__panelico{width:44px;height:44px;flex:0 0 44px;border-radius:50%;display:grid;place-items:center;font-size:22px;
  background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.4),var(--c) 60%,rgba(0,0,0,.3));
  box-shadow:inset 0 0 0 2px rgba(255,255,255,.28)}
.ih__panelname{font-size:19px;font-weight:900;letter-spacing:.1em;line-height:1.2}
.ih__panelmeta{font-size:10px;letter-spacing:.14em;color:rgba(196,234,255,.66);margin-top:3px}
.ih__tagline{margin:10px 0 6px;font-size:12.5px;line-height:1.55;color:#ffe8b8;font-weight:700;letter-spacing:.04em}
.ih__desc{margin:0;font-size:11.5px;line-height:1.65;color:rgba(218,242,255,.78);letter-spacing:.02em}
.ih__chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}
.ih__chip{font-size:10.5px;font-weight:700;letter-spacing:.04em;padding:3px 8px;border-radius:999px;
  background:rgba(127,244,255,.1);border:1px solid rgba(127,244,255,.26);color:#d8f8ff;white-space:nowrap}
.ih__chip--hot{background:rgba(255,209,102,.12);border-color:rgba(255,209,102,.38);color:#ffe6a8}
.ih__panelrow{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:13px;
  padding-top:11px;border-top:1px dashed rgba(127,244,255,.22)}
.ih__progtext{font-size:11px;letter-spacing:.06em;color:rgba(214,244,255,.76)}
.ih__progtext b{color:#7ff4ff;font-size:13px}
.ih__enter{appearance:none;border:0;border-radius:999px;padding:10px 22px;cursor:pointer;
  font:inherit;font-size:12.5px;font-weight:900;letter-spacing:.12em;
  background:linear-gradient(135deg,#ffd166,#ff9a4d);color:#2a1400;
  box-shadow:0 8px 22px rgba(255,154,77,.35);transition:transform .15s,filter .15s}
.ih__enter:hover{transform:translateY(-1px);filter:brightness(1.06)}
.ih__enter:active{transform:translateY(1px)}
.ih__enter[disabled]{opacity:.5;cursor:default}
.ih__foot{position:relative;z-index:2;display:flex;justify-content:space-between;gap:16px;
  padding:0 34px 20px;font-size:11px;letter-spacing:.08em;color:rgba(200,236,255,.55);pointer-events:none}
.ih__foot b{color:rgba(255,225,168,.85);font-weight:700}
body.home-open .points-chip,body.home-open .zone-badge,body.home-open .touch-ui,
body.home-open .ticket-toast,body.home-open .ticket-ui__hint{opacity:0!important;pointer-events:none!important}
@media(max-width:820px){
  .ih__map{margin:0 6px 150px}
  .ih__head{padding:16px 16px 0}
  .ih__brand h1{font-size:26px}
  .ih__brand p{font-size:11px;letter-spacing:.08em}
  .ih__pill{padding:5px 10px;font-size:10.5px}
  .ih-isle{width:98px}
  .ih-isle__tag{display:none}
  .ih__panel{left:12px;right:12px;bottom:44px;width:auto;padding:12px 14px 11px}
  .ih__desc{display:none}
  .ih__chips{margin-top:7px}
  .ih__tagline{margin:6px 0 2px;font-size:11.5px}
  .ih__foot{padding:0 16px 10px;font-size:9.5px}
  .ih__foot span:last-child{display:none}
}
@media(max-height:620px){
  .ih__head{padding-top:12px}
  .ih__brand h1{font-size:24px;margin:3px 0 2px}
  .ih__panel{bottom:36px;padding:11px 14px 10px}
  .ih__desc{display:none}
  .ih__tagline{margin:5px 0 0;font-size:11px}
  .ih__chips{margin-top:6px}
  .ih__panelrow{margin-top:8px;padding-top:7px}
  .ih-isle__tag{display:none}
  .ih-isle__badge{width:50px;height:50px;font-size:24px}
}
@media (prefers-reduced-motion:reduce){
  .ih,.ih-isle{transition:none}
  .ih-isle__badge::after{animation:none}
}
`;

// 首页海图布局（归一化 0..1，给左下详情面板与顶部标题让位）
const HOME_POS = {
  cloudveil: { x: 0.19, y: 0.34 },
  emerald: { x: 0.42, y: 0.66 },
  coral: { x: 0.54, y: 0.42 },
  dream: { x: 0.77, y: 0.24 },
  neon: { x: 0.86, y: 0.66 },
};

function normPos(isl) {
  const p = HOME_POS[isl?.id];
  if (p) return p;
  const mx = isl?.map?.x ?? 0.5, my = isl?.map?.y ?? 0.5;
  return { x: 0.08 + mx * 0.84, y: 0.10 + my * 0.80 };
}

export function createIslandHome({ getState, getCurrent, onEnter } = {}) {
  if (!document.getElementById('island-home-css')) {
    const st = document.createElement('style');
    st.id = 'island-home-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  const root = document.createElement('div');
  root.className = 'ih';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '五岛世界 · 选择海岛');
  root.innerHTML = `
    <canvas class="ih__sea" data-sea></canvas>
    <div class="ih__head">
      <div class="ih__brand">
        <span class="ih__kicker">ARCHIPELAGO OF FIVE WORLDS</span>
        <h1>五岛世界</h1>
        <p>选择一座海岛，即刻加载并登岛探索</p>
      </div>
      <div class="ih__meta">
        <span class="ih__pill">已探索 <b data-visited>1</b> / 5</span>
        <span class="ih__pill">点数 <b data-points>0</b></span>
      </div>
    </div>
    <div class="ih__map" data-map>
      ${ISLANDS.map((isl) => {
        const p = normPos(isl);
        return `<button class="ih-isle" type="button" data-isle="${isl.id}"
          style="--c:${isl.color};--x:${(p.x * 100).toFixed(2)}%;--y:${(p.y * 100).toFixed(2)}%"
          aria-label="进入${isl.name}">
          <span class="ih-isle__badge">${isl.icon}</span>
          <span class="ih-isle__name">${isl.name}<em data-cur hidden>所在</em></span>
          <span class="ih-isle__tag">${isl.theme} · ${isl.en}</span>
          <span class="ih-isle__prog"><i data-bar></i></span>
        </button>`;
      }).join('')}
    </div>
    <aside class="ih__panel" data-panel>
      <div class="ih__panelhead">
        <span class="ih__panelico" data-pico>🎡</span>
        <div>
          <div class="ih__panelname" data-pname>珊瑚湾</div>
          <div class="ih__panelmeta" data-pmeta>CORAL BAY · 热带游乐场</div>
        </div>
      </div>
      <p class="ih__tagline" data-ptagline></p>
      <p class="ih__desc" data-pdesc></p>
      <div class="ih__chips" data-pchips></div>
      <div class="ih__panelrow">
        <span class="ih__progtext" data-pprog></span>
        <button class="ih__enter" type="button" data-enter>进入珊瑚湾</button>
      </div>
    </aside>
    <div class="ih__foot">
      <span><b>点击岛屿</b> 直接加载进入</span>
      <span>岛内可乘海底隧道或按 <b>M</b> 打开星图换岛</span>
    </div>
  `;
  document.body.appendChild(root);

  const canvas = root.querySelector('[data-sea]');
  const ctx = canvas.getContext('2d');
  const panelEl = root.querySelector('[data-panel]');
  const pIco = root.querySelector('[data-pico]');
  const pName = root.querySelector('[data-pname]');
  const pMeta = root.querySelector('[data-pmeta]');
  const pTag = root.querySelector('[data-ptagline]');
  const pDesc = root.querySelector('[data-pdesc]');
  const pChips = root.querySelector('[data-pchips]');
  const pProg = root.querySelector('[data-pprog]');
  const enterBtn = root.querySelector('[data-enter]');
  const visitedEl = root.querySelector('[data-visited]');
  const pointsEl = root.querySelector('[data-points]');
  const mapEl = root.querySelector('[data-map]');
  const buttons = [...root.querySelectorAll('[data-isle]')];

  let openState = false;
  let previewId = 'coral';
  let selectedId = 'coral';
  let hoverId = null;
  let raf = 0;
  let t0 = performance.now();
  let enteredId = null;

  function state() { return getState?.() || {}; }
  function progressOf(id) { return islandProgress(id, state()); }

  function syncIslandMeta() {
    const G = state();
    const cur = getCurrent?.() || null;
    for (const btn of buttons) {
      const isl = ISLAND_BY_ID[btn.dataset.isle];
      if (!isl) continue;
      const pr = progressOf(isl.id);
      const pct = pr.total ? Math.round(pr.done / pr.total * 100) : 0;
      const bar = btn.querySelector('[data-bar]');
      if (bar) bar.style.width = `${pct}%`;
      const curBadge = btn.querySelector('[data-cur]');
      if (curBadge) curBadge.hidden = cur !== isl.id;
    }
    const visited = ISLANDS.filter((i) => G?.world?.visited?.[i.id]).length || 0;
    if (visitedEl) visitedEl.textContent = String(visited);
    if (pointsEl) pointsEl.textContent = String(Math.round(G?.points || 0));
  }

  function renderPanel() {
    const id = previewId || selectedId;
    const isl = ISLAND_BY_ID[id] || ISLANDS[0];
    if (!isl) return;
    const pr = progressOf(isl.id);
    const chips = [];
    for (const h of isl.highlights || []) {
      chips.push(`<span class="ih__chip${h === isl.sport?.name ? ' ih__chip--hot' : ''}">${h}</span>`);
    }
    if (isl.sport) chips.push(`<span class="ih__chip ih__chip--hot">${isl.sport.icon} ${isl.sport.name} · ${isl.sport.cost} 点</span>`);
    pIco.textContent = isl.icon;
    pIco.style.setProperty('--c', isl.color);
    panelEl.style.setProperty('--c', isl.color);
    pName.textContent = isl.name;
    pMeta.textContent = `${isl.en} · ${isl.theme}`;
    pTag.textContent = isl.tagline || '';
    pDesc.textContent = isl.description || '';
    pChips.innerHTML = chips.join('');
    pProg.innerHTML = pr.total
      ? `项目进度 <b>${pr.done}</b> / ${pr.total}`
      : '自由探索 · 6 座设施与 12 颗海星';
    enterBtn.textContent = `进入${isl.name}`;
    enterBtn.dataset.enterId = isl.id;
    enterBtn.style.background = `linear-gradient(135deg,${isl.color}, ${isl.accent || '#ffd166'})`;
    enterBtn.style.color = '#fffaf0';
    enterBtn.style.textShadow = '0 1px 4px rgba(0,0,0,.35)';
  }

  function setPreview(id) {
    if (!ISLAND_BY_ID[id]) return;
    previewId = id;
    renderPanel();
  }

  for (const btn of buttons) {
    const id = btn.dataset.isle;
    btn.addEventListener('mouseenter', () => { hoverId = id; setPreview(id); });
    btn.addEventListener('mouseleave', () => { hoverId = null; setPreview(selectedId); });
    btn.addEventListener('focus', () => { hoverId = id; setPreview(id); });
    btn.addEventListener('blur', () => { hoverId = null; setPreview(selectedId); });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (enteredId) return;
      enteredId = id;
      onEnter?.(id);
    });
  }
  enterBtn.addEventListener('click', () => {
    const id = enterBtn.dataset.enterId || previewId || selectedId;
    if (enteredId || !id) return;
    enteredId = id;
    onEnter?.(id);
  });

  // ---- 海图绘制 ----
  let W = 0, H = 0, DPR = 1;
  function resize() {
    const r = root.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = Math.max(1, r.height);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function nodeScreen(isl) {
    const mapRect = mapEl.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    const p = normPos(isl);
    return {
      x: (mapRect.left - rootRect.left) + p.x * mapRect.width,
      y: (mapRect.top - rootRect.top) + p.y * mapRect.height,
    };
  }

  function drawFrame(now) {
    if (!openState) return;
    if (W === 0 || H === 0) resize();
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);

    // 深海渐变
    const g = ctx.createRadialGradient(W * 0.5, H * 0.44, 40, W * 0.5, H * 0.44, Math.max(W, H) * 0.78);
    g.addColorStop(0, '#124a68');
    g.addColorStop(0.52, '#0a2c47');
    g.addColorStop(1, '#041220');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 缓慢流动的海浪纹理
    ctx.save();
    ctx.lineWidth = 1.2;
    for (let layer = 0; layer < 4; layer++) {
      ctx.beginPath();
      const yBase = H * (0.28 + layer * 0.17);
      const amp = 8 + layer * 3;
      const spd = 0.22 + layer * 0.07;
      for (let x = -20; x <= W + 20; x += 16) {
        const y = yBase + Math.sin(x * 0.011 + t * spd + layer * 1.7) * amp
          + Math.sin(x * 0.026 - t * spd * 0.7 + layer) * amp * 0.34;
        if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(127,224,255,${0.045 + layer * 0.012})`;
      ctx.stroke();
    }
    ctx.restore();

    // 经纬网格
    ctx.save();
    ctx.strokeStyle = 'rgba(127,244,255,0.055)';
    ctx.lineWidth = 1;
    const step = Math.max(64, Math.min(W, H) / 9);
    for (let x = (W % step) / 2; x <= W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = (H % step) / 2; y <= H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // 距离环
    const cx = W * 0.5, cy = H * 0.46;
    for (let r = 140; r < Math.max(W, H); r += 170) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.15, r * 0.72, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(127,244,255,0.045)';
      ctx.stroke();
    }
    ctx.restore();

    const pts = {};
    for (const isl of ISLANDS) pts[isl.id] = nodeScreen(isl);

    // 岛间航道（虚线流动）
    ctx.save();
    for (let i = 0; i < ISLANDS.length; i++) {
      for (let j = i + 1; j < ISLANDS.length; j++) {
        const a = ISLANDS[i], b = ISLANDS[j];
        const pa = pts[a.id], pb = pts[b.id];
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
        const dx = pb.x - pa.x, dy = pb.y - pa.y;
        const len = Math.hypot(dx, dy) || 1;
        const ctrlX = mx - dy / len * Math.min(70, len * 0.14);
        const ctrlY = my + dx / len * Math.min(70, len * 0.14);
        const highlight = (hoverId && (hoverId === a.id || hoverId === b.id));
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, pb.x, pb.y);
        ctx.lineWidth = highlight ? 2 : 1;
        ctx.setLineDash([highlight ? 9 : 5, highlight ? 7 : 9]);
        ctx.lineDashOffset = -t * (highlight ? 32 : 12);
        ctx.strokeStyle = highlight ? 'rgba(255,214,130,0.7)' : 'rgba(127,244,255,0.16)';
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();

    // 每座岛的礁盘水纹 + 光晕
    for (const isl of ISLANDS) {
      const p = pts[isl.id];
      const active = hoverId === isl.id || previewId === isl.id;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + p.x * 0.013);
      const rad = (active ? 96 : 78) + pulse * 7;
      const halo = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, rad);
      halo.addColorStop(0, hexA(isl.color, active ? 0.42 : 0.28));
      halo.addColorStop(0.55, hexA(isl.color, active ? 0.16 : 0.1));
      halo.addColorStop(1, hexA(isl.color, 0));
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();

      // 礁盘等深环
      for (let k = 0; k < 2; k++) {
        const rr = (active ? 56 : 48) + k * 15 + pulse * 2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, rr * 1.18, rr * 0.82, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexA(isl.color, (active ? 0.32 : 0.16) - k * 0.06);
        ctx.lineWidth = k === 0 ? 1.6 : 1;
        ctx.setLineDash(k === 0 ? [] : [3, 6]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // 罗盘玫瑰（右下角）
    drawCompass(W - 78, H - 96, 42, t);

    // 角落暗角
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,8,18,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    raf = requestAnimationFrame(drawFrame);
  }

  function drawCompass(x, y, r, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(180,235,255,0.4)';
    ctx.fillStyle = 'rgba(220,246,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(180,235,255,0.18)'; ctx.stroke();
    // 星芒
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 - Math.PI / 2;
      const long = i % 2 === 0 ? r * 0.82 : r * 0.52;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * long, Math.sin(a) * long);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * r * 0.2, Math.sin(a + Math.PI / 4) * r * 0.2);
      ctx.lineTo(Math.cos(a - Math.PI / 4) * r * 0.2, Math.sin(a - Math.PI / 4) * r * 0.2);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? 'rgba(255,214,130,0.85)' : 'rgba(180,235,255,0.34)';
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,228,170,0.9)';
    ctx.font = 'bold 11px "PingFang SC",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -r - 12 + Math.sin(t * 1.5) * 0.5);
    ctx.restore();
  }

  function hexA(hex, a) {
    const h = String(hex || '#7ff4ff').replace('#', '');
    const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return `rgba(${r},${g},${b},${a})`;
  }

  function onResize() { if (openState) resize(); }
  window.addEventListener('resize', onResize);

  function show() {
    if (openState) return;
    openState = true;
    enteredId = null;
    root.classList.add('is-open');
    document.body.classList.add('home-open');
    const cur = getCurrent?.();
    const G = state();
    selectedId = (cur && ISLAND_BY_ID[cur]) ? cur : (getState?.()?.world?.current && ISLAND_BY_ID[G.world.current] ? G.world.current : 'coral');
    previewId = selectedId;
    syncIslandMeta();
    renderPanel();
    resize();
    t0 = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(drawFrame);
  }

  function hide() {
    if (!openState) return;
    openState = false;
    root.classList.remove('is-open');
    document.body.classList.remove('home-open');
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function refresh() {
    if (!openState) return;
    syncIslandMeta();
    renderPanel();
  }

  function resetEnter() { enteredId = null; }

  return {
    element: root,
    show, hide, refresh, resetEnter,
    isOpen: () => openState,
    select(id) { if (ISLAND_BY_ID[id]) { selectedId = id; previewId = id; renderPanel(); } },
    get selected() { return selectedId; },
  };
}
