import { ZONES, ZONE_BY_ID, isProjectDone, isZoneDone, zoneSummary } from '../world/zoneMap.js';
import { coastRadius } from '../world/terrain.js';
import { LAYOUT } from '../world/layout.js';

/* ================================================================== */
/*  珊瑚湾游览地图浮层（M 开关）：基于 zoneMap 的 11 个主题区域          */
/*  - 俯视小地图：海岸线 / 小径 / 区域圈 / 项目点 / 玩家位置              */
/*  - 侧栏：区域卡片（项目、票价、完成状态），点选高亮                    */
/* ================================================================== */

const CSS = `
.tourmap-fab{position:fixed;top:58px;right:16px;z-index:19;display:grid;place-items:center;width:36px;height:36px;
  padding:0;border-radius:50%;border:1.5px solid rgba(255,214,140,.55);
  background:rgba(32,22,14,.72);color:#ffe8b8;font:inherit;font-size:17px;line-height:1;
  box-shadow:0 6px 18px rgba(8,4,0,.35);cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
  opacity:0;transform:translateY(-8px);pointer-events:none;transition:opacity .35s,transform .35s,background .2s}
.tourmap-fab.is-show{opacity:1;transform:none;pointer-events:auto}
.tourmap-fab:hover{background:rgba(54,36,20,.88);transform:scale(1.06)}
.tourmap{position:fixed;inset:0;z-index:36;display:grid;place-items:center;pointer-events:none;opacity:0;transition:opacity .2s}
.tourmap.is-open{opacity:1;pointer-events:auto}
.tourmap__dim{position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,rgba(20,40,64,.36),rgba(6,18,34,.68))}
.tourmap__card{position:relative;display:flex;flex-direction:column;width:min(1060px,calc(100vw - 28px));max-height:calc(100vh - 28px);
  background:linear-gradient(180deg,#fff8e8 0%,#f6e7c8 100%);color:#3a2618;border-radius:10px;
  box-shadow:0 26px 70px rgba(4,14,28,.55),inset 0 0 0 2px rgba(180,120,70,.38);overflow:hidden;
  transform:translateY(12px) rotate(-0.25deg);transition:transform .2s}
.tourmap.is-open .tourmap__card{transform:translateY(0) rotate(-0.25deg)}
.tourmap__head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 18px 10px;
  border-bottom:2px dashed rgba(140,90,50,.4);background:rgba(255,246,222,.7)}
.tourmap__title{display:flex;align-items:baseline;gap:10px;white-space:nowrap}
.tourmap__title b{font-size:19px;font-weight:800;letter-spacing:.12em}
.tourmap__title span{font-size:11px;letter-spacing:.16em;opacity:.58}
.tourmap__stats{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.tourmap__pill{font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:999px;background:rgba(58,38,24,.08);
  border:1px solid rgba(120,80,44,.25);white-space:nowrap}
.tourmap__pill b{color:#c6431f}
.tourmap__close{appearance:none;border:0;background:#3a2618;color:#fff3da;font:inherit;font-size:12.5px;font-weight:700;
  letter-spacing:.08em;padding:8px 16px;border-radius:999px;cursor:pointer;white-space:nowrap}
.tourmap__body{display:flex;min-height:0;flex:1}
.tourmap__mapwrap{position:relative;flex:1 1 58%;min-width:0;padding:12px 8px 12px 14px;display:flex;align-items:center}
.tourmap__canvas{width:100%;height:auto;max-height:calc(100vh - 150px);aspect-ratio:1024/760;border-radius:6px;
  box-shadow:inset 0 0 0 2px rgba(140,90,50,.35),0 3px 10px rgba(60,36,12,.16);cursor:pointer;display:block;background:#bfe6e4}
.tourmap__side{flex:0 0 350px;max-width:42%;display:flex;flex-direction:column;min-height:0;padding:12px 14px 12px 8px}
.tourmap__sidetitle{font-size:11px;font-weight:800;letter-spacing:.14em;opacity:.62;padding:2px 4px 7px}
.tourmap__list{display:flex;flex-direction:column;gap:7px;overflow-y:auto;padding-right:4px;min-height:0}
.zone-card{display:grid;grid-template-columns:36px 1fr auto;gap:9px;align-items:center;text-align:left;width:100%;
  border:1.5px solid rgba(140,90,50,.24);background:rgba(255,252,244,.72);border-radius:8px;padding:8px 10px;
  color:inherit;font:inherit;cursor:pointer;transition:background .15s,border-color .15s}
.zone-card:hover{background:#fffdf6;border-color:rgba(180,110,60,.55)}
.zone-card.is-active{background:#fff9ea;border-color:#c6431f;box-shadow:0 0 0 2px rgba(198,67,31,.14)}
.zone-card.is-done{background:rgba(233,247,232,.82);border-color:rgba(58,138,86,.45)}
.zone-card__ico{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:17px;color:#fff}
.zone-card__name{font-size:13.5px;font-weight:800;line-height:1.25;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.zone-card__name em{font-style:normal;font-size:10px;font-weight:800;color:#2f7d4b;background:rgba(58,138,86,.14);padding:1px 6px;border-radius:999px}
.zone-card__hint{font-size:10.5px;opacity:.66;margin-top:2px;line-height:1.35}
.zone-card__items{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.zone-item{display:inline-flex;font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:5px;
  background:rgba(58,38,24,.07);border:1px solid rgba(120,80,44,.16)}
.zone-item.is-done{background:rgba(58,138,86,.15);border-color:rgba(58,138,86,.4);color:#22603a}
.zone-card__state{font-size:11px;font-weight:800;text-align:right;white-space:nowrap;opacity:.75}
.tourmap__foot{display:flex;justify-content:space-between;gap:10px;padding:8px 18px 10px;
  border-top:2px dashed rgba(140,90,50,.34);font-size:10.5px;opacity:.76}
@media(max-width:860px),(max-height:600px){
  .tourmap__body{flex-direction:column;overflow-y:auto}
  .tourmap__mapwrap{flex:none;padding:10px 10px 4px}
  .tourmap__canvas{max-height:50vh}
  .tourmap__side{flex:none;max-width:none;padding:6px 10px 10px}
  .tourmap__head{padding:10px 12px;gap:8px;flex-wrap:wrap}
  .tourmap__title b{font-size:16px}
  .tourmap__title span{display:none}
  .tourmap__foot{display:none}
  .tourmap-fab{top:48px;right:10px;width:34px;height:34px}
}
body.map-open .touch-ui{opacity:.22;pointer-events:none}
body.map-open .points-chip,body.map-open .tourmap-fab{opacity:0;pointer-events:none}
`;

const BOUNDS = { minX: -48, maxX: 50, minZ: -56, maxZ: 43 };

export function createTourMap({ getState, getPlayer, getZoneInfo } = {}) {
  if (!document.getElementById('tourmap-css')) {
    const st = document.createElement('style');
    st.id = 'tourmap-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const fab = document.createElement('button');
  fab.className = 'tourmap-fab';
  fab.type = 'button';
  fab.setAttribute('aria-label', '打开游览地图 (M)');
  fab.title = '游览地图 (M)';
  fab.innerHTML = `<span>🗺</span>`;
  document.body.appendChild(fab);

  const root = document.createElement('div');
  root.className = 'tourmap';
  root.innerHTML = `
    <div class="tourmap__dim" data-close></div>
    <div class="tourmap__card">
      <div class="tourmap__head">
        <div class="tourmap__title"><b>珊瑚湾 · 游览地图</b><span>TOUR MAP &amp; PROGRESS</span></div>
        <div class="tourmap__stats" data-stats></div>
        <button class="tourmap__close" type="button" data-close>关闭 Esc</button>
      </div>
      <div class="tourmap__body">
        <div class="tourmap__mapwrap">
          <canvas class="tourmap__canvas" width="1024" height="760" data-canvas></canvas>
        </div>
        <div class="tourmap__side">
          <div class="tourmap__sidetitle">分区导览 · 点选区域在地图上高亮</div>
          <div class="tourmap__list" data-list></div>
        </div>
      </div>
      <div class="tourmap__foot">
        <span>按 M 或 Esc 关闭地图 · 点击地图上的区域可高亮</span>
        <span>地图上的 ✓ 表示该项目已完成</span>
      </div>
    </div>
  `;
  document.body.appendChild(root);
  const canvas = root.querySelector('[data-canvas]');
  const ctx = canvas.getContext('2d');
  const statsEl = root.querySelector('[data-stats]');
  const listEl = root.querySelector('[data-list]');

  let openState = false;
  let activeZoneId = null;
  let changeHandler = null;
  let animT = 0, raf = 0, lastFrame = 0;
  let zoneCache = [];

  const W = 1024, H = 760;
  const S = Math.min((W - 40) / (BOUNDS.maxX - BOUNDS.minX), (H - 40) / (BOUNDS.maxZ - BOUNDS.minZ));
  const offsetX = (W - (BOUNDS.maxX - BOUNDS.minX) * S) / 2;
  const offsetY = (H - (BOUNDS.maxZ - BOUNDS.minZ) * S) / 2;
  const toX = (x) => offsetX + (x - BOUNDS.minX) * S;
  const toY = (z) => offsetY + (z - BOUNDS.minZ) * S;
  const fromX = (px) => BOUNDS.minX + (px - offsetX) / S;
  const fromZ = (py) => BOUNDS.minZ + (py - offsetY) / S;

  function renderList() {
    const G = getState?.() || {};
    listEl.innerHTML = ZONES.map((zn) => {
      const done = isZoneDone(zn, G);
      const active = zn.id === activeZoneId;
      const items = (zn.projects || []).map((p) => {
        const pd = isProjectDone(p.key, G);
        return `<span class="zone-item ${pd ? 'is-done' : ''}">${p.icon} ${p.name}${p.cost ? ` · ${p.cost}点` : ''}${pd ? ' ✓' : ''}</span>`;
      }).join('');
      return `<button class="zone-card ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}" type="button" data-zone="${zn.id}">
        <span class="zone-card__ico" style="background:${zn.accent}">${zn.icon}</span>
        <span>
          <span class="zone-card__name">${zn.name}${done ? '<em>已完成</em>' : ''}</span>
          <span class="zone-card__hint">${zn.hint}</span>
          <span class="zone-card__items">${items}</span>
        </span>
        <span class="zone-card__state">${done ? '✓ 完成' : (zn.projects?.length ? `未完成 ${zn.projects.filter((p) => isProjectDone(p.key, G)).length}/${zn.projects.length}` : '自由探索')}</span>
      </button>`;
    }).join('');
    listEl.querySelectorAll('[data-zone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.zone;
        activeZoneId = activeZoneId === id ? null : id;
        renderList(); drawMap(animT);
      });
    });
  }

  function drawMap(animT = 0) {
    const G = getState?.() || {};
    const player = getPlayer?.() || { x: 0, z: 0, yaw: 0 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const sea = ctx.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#b8e8ea'); sea.addColorStop(1, '#86cdd6');
    ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);

    // 岛屿轮廓
    ctx.beginPath();
    for (let i = 0; i <= 220; i++) {
      const th = (i / 220) * Math.PI * 2;
      const r = coastRadius(th);
      const X = toX(Math.cos(th) * r), Y = toY(Math.sin(th) * r);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.closePath(); ctx.fillStyle = '#f7dda9'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#eab878'; ctx.stroke();

    // 小径
    const drawPath = (pts, w = 6.5) => {
      ctx.beginPath();
      pts.forEach(([x, z], i) => { const X = toX(x), Y = toY(z); if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); });
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = w + 3; ctx.strokeStyle = '#d8b888'; ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = '#f6ead0'; ctx.stroke();
    };
    drawPath(LAYOUT.mainPath, 8);
    for (const k of Object.keys(LAYOUT.paths)) drawPath(LAYOUT.paths[k], 5);
    drawPath(LAYOUT.pier, 5);

    // 区域范围
    const zi = getZoneInfo ? (getZoneInfo() || {}) : {};
    for (const zn of ZONES) {
      const done = isZoneDone(zn, G);
      const isActive = zn.id === activeZoneId;
      const isHere = zn.id === zi.current;
      const isLoaded = zi.loaded ? zi.loaded.includes(zn.id) : false;
      const px = toX(zn.center.x), py = toY(zn.center.z);
      const rPx = Math.max(16, zn.radius * S);
      ctx.save();
      if (isActive) {
        ctx.beginPath(); ctx.arc(px, py, rPx + 4 + Math.sin(animT * 4) * 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(198,67,31,.9)'; ctx.lineWidth = 3; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(px, py, rPx, 0, Math.PI * 2);
      ctx.fillStyle = isHere ? 'rgba(255,209,102,.30)' : (done ? 'rgba(58,138,86,.18)' : 'rgba(255,255,255,.26)'); ctx.fill();
      ctx.lineWidth = isHere ? 4 : (isActive ? 3 : 2);
      ctx.strokeStyle = isHere ? '#c6431f' : (done ? 'rgba(47,125,75,.7)' : (isLoaded ? 'rgba(160,108,62,.85)' : 'rgba(160,108,62,.45)'));
      ctx.setLineDash((done || isHere || isLoaded) ? [] : [5, 4]); ctx.stroke(); ctx.setLineDash([]);
      if (isHere) {
        ctx.beginPath(); ctx.arc(px, py, rPx * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(198,67,31,.9)'; ctx.fill();
        ctx.fillStyle = '#fffaf0'; ctx.font = 'bold 10px "PingFang SC",sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('当前', px, py + 1);
      }
      if (!isLoaded && zi.loaded) {
        // 尚未加载的区域：淡色虚线，提示「进入时加载」
        ctx.font = 'bold 9px "PingFang SC",sans-serif';
        ctx.fillStyle = 'rgba(74,50,32,.55)';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText('待探索', px - rPx * 0.4, py - rPx * 0.86);
      }
      ctx.font = 'bold 12px "PingFang SC","Hiragino Sans GB",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,250,240,.94)';
      ctx.strokeText(zn.short, px, py + rPx * 0.62);
      ctx.fillStyle = done ? '#22603a' : '#4a3220';
      ctx.fillText(zn.short, px, py + rPx * 0.62);
      ctx.restore();
    }

    // 项目点
    for (const zn of ZONES) {
      for (const p of zn.projects || []) {
        const at = p.at || zn.center;
        const px = toX(at.x), py = toY(at.z);
        const done = isProjectDone(p.key, G);
        ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2);
        ctx.fillStyle = done ? '#2f7d4b' : zn.accent; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fffaf0'; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(done ? '✓' : '·', px, py + 1);
      }
    }

    // 玩家
    {
      const px = toX(player.x), py = toY(player.z);
      const yaw = Number(player.yaw) || 0;
      const ang = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.fillStyle = '#c6431f'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fffaf0'; ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(0, -4); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    ctx.lineWidth = 6; ctx.strokeStyle = '#b9793f'; ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,244,220,.7)'; ctx.strokeRect(9, 9, W - 18, H - 18);
  }

  function renderStats() {
    const G = getState?.() || {};
    const sum = zoneSummary(G);
    statsEl.innerHTML = `
      <span class="tourmap__pill">设施 <b>${sum.ridesDone}</b>/${sum.totalRides}</span>
      <span class="tourmap__pill">区域 <b>${sum.zonesDone}</b>/${sum.totalZones}</span>
      <span class="tourmap__pill">海星 <b>${(G.collected || []).length}</b>/12</span>
      ${G.ticket ? '<span class="tourmap__pill">🎫 已购票</span>' : '<span class="tourmap__pill">🎫 未购票</span>'}
      <span class="tourmap__pill">分区加载 <b>${(getZoneInfo ? (getZoneInfo()?.loaded || []).length : 0)}</b>/${ZONES.length}</span>`;
  }
  function refresh() {
    if (!openState) return;
    renderStats(); renderList(); drawMap(animT);
  }
  function tick(now) {
    if (!openState) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now; animT += dt;
    drawMap(animT);
    raf = requestAnimationFrame(tick);
  }
  function open() {
    if (openState) return;
    openState = true; root.classList.add('is-open');
    document.body.classList.add('map-open');
    refresh();
    lastFrame = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
    changeHandler?.(true);
  }
  function close() {
    if (!openState) return;
    openState = false; root.classList.remove('is-open');
    document.body.classList.remove('map-open');
    cancelAnimationFrame(raf); raf = 0;
    changeHandler?.(false);
  }
  function toggle() { if (openState) close(); else open(); }

  fab.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', close));
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const wx = fromX(((e.clientX - rect.left) / rect.width) * W);
    const wz = fromZ(((e.clientY - rect.top) / rect.height) * H);
    let best = null, bestD = Infinity;
    for (const zn of ZONES) {
      const d = Math.hypot(wx - zn.center.x, wz - zn.center.z);
      if (d < Math.max(zn.radius, 5) && d < bestD) { best = zn; bestD = d; }
    }
    activeZoneId = best ? (activeZoneId === best.id ? null : best.id) : null;
    renderList(); drawMap(animT);
  });

  return {
    element: root,
    open, close, toggle, refresh,
    isOpen: () => openState,
    setChromeVisible(v) { fab.classList.toggle('is-show', !!v); },
    set onVisibilityChange(fn) { changeHandler = fn; },
    get activeZoneId() { return activeZoneId; },
    setActiveZone(id) { activeZoneId = id; if (openState) refresh(); },
    _drawForTest: () => drawMap(animT),
  };
}

export { ZONE_BY_ID };
