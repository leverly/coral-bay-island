import { ISLANDS, ISLAND_BY_ID, islandProgress, projectBearing } from '../shared/world/registry.js';
import { TUNNEL_STOPS, getTunnelRoute } from './routes.js';

/* ================================================================== */
/*  世界星图浮层：北侧「世界地图」展示五岛布局与主题，选岛后乘海底隧道      */
/*  - 由海底隧道站按 E 打开（也可以按 M 打开世界星图）                    */
/*  - 选择目标岛 → 回调 onTravel(targetId)                               */
/* ================================================================== */

const CSS = `
.starmap{position:fixed;inset:0;z-index:38;display:grid;place-items:center;pointer-events:none;opacity:0;transition:opacity .22s;
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif}
.starmap.is-open{opacity:1;pointer-events:auto}
.starmap__dim{position:absolute;inset:0;background:radial-gradient(circle at 50% 40%,rgba(10,30,54,.5),rgba(3,10,24,.8))}
.starmap__card{position:relative;width:min(1120px,calc(100vw - 26px));max-height:calc(100vh - 26px);display:flex;flex-direction:column;
  background:linear-gradient(165deg,#081a30 0%,#0d2944 55%,#123a56 100%);color:#e8f6ff;border-radius:14px;overflow:hidden;
  box-shadow:0 28px 80px rgba(0,0,0,.6),inset 0 0 0 2px rgba(90,220,250,.28);transform:translateY(10px);transition:transform .22s}
.starmap.is-open .starmap__card{transform:none}
.starmap__head{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 20px 12px;border-bottom:1px solid rgba(90,220,250,.2)}
.starmap__title b{font-size:20px;letter-spacing:.16em;font-weight:800}
.starmap__title span{display:block;font-size:10px;letter-spacing:.26em;opacity:.55;margin-top:3px}
.starmap__stats{display:flex;gap:8px;flex-wrap:wrap}
.starmap__pill{font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:rgba(90,220,250,.1);border:1px solid rgba(90,220,250,.3);white-space:nowrap}
.starmap__pill b{color:#7ff4ff}
.starmap__close{appearance:none;border:1px solid rgba(127,244,255,.4);background:rgba(8,24,42,.8);color:#d8f8ff;font:inherit;font-size:12px;font-weight:700;
  letter-spacing:.08em;padding:8px 16px;border-radius:999px;cursor:pointer}
.starmap__body{display:flex;min-height:0;flex:1}
.starmap__mapwrap{position:relative;flex:1 1 60%;min-width:0;padding:12px 8px 12px 16px;display:flex;align-items:center}
.starmap__canvas{width:100%;height:auto;max-height:calc(100vh - 150px);aspect-ratio:16/10;border-radius:10px;display:block;cursor:pointer;
  box-shadow:inset 0 0 0 1.5px rgba(90,220,250,.3),0 4px 16px rgba(0,0,0,.35);background:#061424}
.starmap__side{flex:0 0 350px;max-width:40%;display:flex;flex-direction:column;min-height:0;padding:12px 14px 12px 8px;gap:8px}
.starmap__sidehead{font-size:10.5px;font-weight:800;letter-spacing:.16em;opacity:.6;padding:2px 4px 2px}
.starmap__list{display:flex;flex-direction:column;gap:8px;overflow-y:auto;padding-right:4px;min-height:0}
.starmap__list::-webkit-scrollbar{width:6px}
.starmap__list::-webkit-scrollbar-thumb{background:rgba(90,220,250,.3);border-radius:3px}
.isle-card{display:grid;grid-template-columns:42px 1fr auto;gap:10px;align-items:center;text-align:left;width:100%;
  border:1.5px solid rgba(90,220,250,.22);background:rgba(12,36,58,.72);border-radius:10px;padding:10px 12px;color:#e8f6ff;font:inherit;cursor:pointer;
  transition:background .15s,border-color .15s,transform .15s}
.isle-card:hover{background:rgba(20,58,88,.9);border-color:rgba(127,244,255,.6)}
.isle-card.is-current{border-color:rgba(255,214,140,.7);background:rgba(40,44,40,.6)}
.isle-card.is-picked{border-color:#7ff4ff;background:rgba(24,74,104,.95);transform:translateX(-2px)}
.isle-card.is-locked{opacity:.55}
.isle-card__ico{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:19px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.25)}
.isle-card__name{font-size:14px;font-weight:800;letter-spacing:.06em;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.isle-card__name em{font-style:normal;font-size:10px;font-weight:800;color:#7ff4ff;border:1px solid rgba(127,244,255,.4);padding:1px 6px;border-radius:999px}
.isle-card__theme{font-size:10.5px;letter-spacing:.08em;opacity:.62;margin-top:2px;text-transform:uppercase}
.isle-card__desc{font-size:11px;line-height:1.45;opacity:.8;margin-top:4px}
.isle-card__bar{height:4px;border-radius:2px;background:rgba(255,255,255,.12);margin-top:6px;overflow:hidden}
.isle-card__bar i{display:block;height:100%;border-radius:2px}
.isle-card__act{font-size:11px;font-weight:800;letter-spacing:.06em;white-space:nowrap;opacity:.85;text-align:right}
.isle-card.is-picked .isle-card__act{color:#7ff4ff}
.starmap__detail{border-top:1px solid rgba(90,220,250,.2);padding:10px 20px 12px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.starmap__guide{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 20px;margin-top:7px}
.starmap__place{display:flex;align-items:baseline;gap:6px;justify-content:space-between;white-space:nowrap;min-width:0}
.starmap__place b{font-size:12px;overflow:hidden;text-overflow:ellipsis}
.starmap__place small{font-size:11px;color:#a7d8e6;font-variant-numeric:tabular-nums}
.starmap__place.is-done b{color:#87dfbd}
.starmap__detailname{font-size:13.5px;font-weight:800;letter-spacing:.08em}
.starmap__detaildesc{font-size:11px;opacity:.72;line-height:1.5;max-width:70%}
.starmap__go{appearance:none;border:0;border-radius:999px;padding:11px 26px;font:inherit;font-size:13px;font-weight:800;letter-spacing:.1em;cursor:pointer;
  background:linear-gradient(135deg,#7ff4ff,#36d8f0);color:#04202e;box-shadow:0 8px 20px rgba(54,216,240,.35)}
.starmap__go:disabled{opacity:.4;cursor:not-allowed;box-shadow:none}
@media(max-width:780px),(max-height:560px){
  .starmap__body{flex-direction:column;overflow-y:auto}
  .starmap__mapwrap{flex:none;padding:10px 10px 4px}
  .starmap__canvas{max-height:44vh}
  .starmap__side{flex:none;max-width:none;padding:6px 10px 10px}
  .starmap__list{overflow:visible}
  .starmap__head{padding:10px 12px;flex-wrap:wrap;gap:8px}
  .starmap__title b{font-size:16px}
  .starmap__detaildesc{max-width:100%;width:100%}
  .starmap__guide{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 14px}
  .starmap__detail{padding:8px 12px;gap:8px}
  .starmap__go{width:100%}
}
@media(max-height:460px){
  .starmap__guide{grid-template-columns:repeat(3,minmax(0,1fr))}
  .starmap__detail{max-height:38vh;overflow-y:auto}
}
body.starmap-open .touch-ui{opacity:.2;pointer-events:none}
body.starmap-open .points-chip{opacity:0;pointer-events:none}
@media(prefers-reduced-motion:reduce){.starmap,.starmap__card{transition:none}}
`;

export function createStarMap({ getState, getCurrentIsland, getLocalGuide, onTravel, onClose } = {}) {
  if (!document.getElementById('starmap-css')) {
    const st = document.createElement('style');
    st.id = 'starmap-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'starmap';
  root.innerHTML = `
    <div class="starmap__dim" data-close></div>
    <div class="starmap__card">
      <div class="starmap__head">
        <div class="starmap__title"><b>五岛世界 · 星图</b><span>ARCHIPELAGO OF FIVE WORLDS</span></div>
        <div class="starmap__stats" data-stats></div>
        <button class="starmap__close" type="button" data-close>关闭 M</button>
      </div>
      <div class="starmap__body">
        <div class="starmap__mapwrap">
          <canvas class="starmap__canvas" width="960" height="600" data-canvas></canvas>
        </div>
        <div class="starmap__side">
          <div class="starmap__sidehead">五岛导览 · 选择目的地乘海底隧道前往</div>
          <div class="starmap__list" data-list></div>
        </div>
      </div>
      <div class="starmap__detail">
        <div class="starmap__detaildesc" data-detail>选择一座海岛，查看主题与体验项目。</div>
        <button class="starmap__go" type="button" data-go disabled>乘隧道前往</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);
  const canvas = root.querySelector('[data-canvas]');
  const ctx = canvas.getContext('2d');
  const listEl = root.querySelector('[data-list]');
  const statsEl = root.querySelector('[data-stats]');
  const detailEl = root.querySelector('[data-detail]');
  const goBtn = root.querySelector('[data-go]');

  let openState = false;
  let picked = null;
  let hovered = null;
  let changeHandler = null;
  let raf = 0;
  let animT = 0;
  const W = 960, H = 600;

  // 五岛在地图上的布局（与 registry.map 对齐）
  const nodes = ISLANDS.map((isl) => ({
    ...isl,
    px: isl.map.x * W,
    py: isl.map.y * H,
  }));

  function hitTest(px, py) {
    let best = null, bd = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(px - n.px, py - n.py);
      if (d < 58 && d < bd) { best = n; bd = d; }
    }
    return best;
  }

  function draw(animT = 0) {
    const G = getState?.() || {};
    const current = getCurrentIsland?.() || 'coral';
    ctx.clearRect(0, 0, W, H);
    // 深海背景 + 星云
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.46, 60, W * 0.5, H * 0.46, W * 0.72);
    bg.addColorStop(0, '#134058');
    bg.addColorStop(0.55, '#0a2238');
    bg.addColorStop(1, '#04101f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // 经纬网 + 等深环
    ctx.strokeStyle = 'rgba(90,220,250,0.10)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // 海流曲线（岛间连线）
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const isRoute = picked && ((picked.id === a.id && current === b.id) || (picked.id === b.id && current === a.id));
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.quadraticCurveTo((a.px + b.px) / 2 + Math.sin(i + j) * 26, (a.py + b.py) / 2 - 20, b.px, b.py);
        ctx.strokeStyle = isRoute ? 'rgba(127,244,255,0.75)' : 'rgba(90,220,250,0.14)';
        ctx.lineWidth = isRoute ? 2.5 : 1;
        ctx.setLineDash(isRoute ? [8, 6] : []);
        ctx.lineDashOffset = -animT * 26;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // 岛屿节点
    for (const n of nodes) {
      const isCur = n.id === current;
      const isPicked = picked?.id === n.id;
      const isHover = hovered?.id === n.id;
      const prog = islandProgress(n.id, G);
      const ratio = prog.total ? prog.done / prog.total : 0;
      // 光晕
      const rad = 46 + (isCur ? 4 : 0) + Math.sin(animT * 2 + n.px) * 1.5;
      const halo = ctx.createRadialGradient(n.px, n.py, 8, n.px, n.py, rad);
      halo.addColorStop(0, n.color + 'cc');
      halo.addColorStop(0.55, n.color + '44');
      halo.addColorStop(1, n.color + '00');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(n.px, n.py, rad, 0, Math.PI * 2); ctx.fill();
      // 岛体剪影（按主题略作差异化）
      ctx.save();
      ctx.translate(n.px, n.py);
      ctx.fillStyle = n.color;
      ctx.beginPath();
      if (n.id === 'neon') { ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.arc(0, 0, 12, 0, Math.PI * 2, true); }
      else if (n.id === 'dream') {
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; const px = Math.cos(a) * 24, py = Math.sin(a) * 24; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
        ctx.closePath();
      } else {
        for (let k = 0; k <= 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const r = 24 + 3 * Math.sin(a * 3 + n.px) + 2 * Math.cos(a * 5);
          const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.86;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
      }
      ctx.fill();
      ctx.lineWidth = isPicked || isHover ? 3 : 2;
      ctx.strokeStyle = isPicked ? '#ffffff' : (isCur ? '#ffd166' : 'rgba(255,255,255,0.55)');
      ctx.stroke();
      // 中心图标
      ctx.font = '26px "Apple Color Emoji","PingFang SC",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(n.icon, 0, 2);
      // 完成进度弧
      if (prog.total) {
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.strokeStyle = '#7ff4ff'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke();
      }
      ctx.restore();
      // 名称与主题
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f2fbff';
      ctx.font = 'bold 16px "PingFang SC","Hiragino Sans GB",sans-serif';
      ctx.fillText(n.name, n.px, n.py + 50);
      ctx.fillStyle = 'rgba(200,240,255,0.66)';
      ctx.font = '11px "PingFang SC","Hiragino Sans GB",sans-serif';
      ctx.fillText(n.theme, n.px, n.py + 68);
      if (isCur) {
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 11px "PingFang SC","Hiragino Sans GB",sans-serif';
        ctx.fillText('● 当前所在', n.px, n.py - 44);
      }
    }
    // 图例
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(200,240,255,0.6)';
    ctx.font = '11px "PingFang SC","Hiragino Sans GB",sans-serif';
    ctx.fillText('◎ 选择目标岛屿 · 海底隧道星图将带你前往任意一座海岛', 22, H - 22);
  }

  function renderList() {
    const G = getState?.() || {};
    const current = getCurrentIsland?.() || 'coral';
    listEl.innerHTML = nodes.map((n) => {
      const prog = islandProgress(n.id, G);
      const ratio = prog.total ? Math.round(prog.done / prog.total * 100) : 0;
      const isCur = n.id === current;
      const isPicked = picked?.id === n.id;
      return `<button class="isle-card ${isCur ? 'is-current' : ''} ${isPicked ? 'is-picked' : ''}" type="button" data-isle="${n.id}">
        <span class="isle-card__ico" style="background:${n.color}">${n.icon}</span>
        <span>
          <span class="isle-card__name">${n.name}${isCur ? '<em>当前</em>' : ''}</span>
          <span class="isle-card__theme">${n.en} · ${n.theme}</span>
          <span class="isle-card__desc">${n.tagline}</span>
          <span class="isle-card__bar"><i style="width:${ratio}%;background:${n.color}"></i></span>
        </span>
        <span class="isle-card__act">${prog.done}/${prog.total}<br>${isCur ? '本岛' : '前往'}</span>
      </button>`;
    }).join('');
    listEl.querySelectorAll('[data-isle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.isle;
        picked = nodes.find((n) => n.id === id) || null;
        syncDetail();
        renderList();
        draw(animT);
      });
      btn.addEventListener('mouseenter', () => { hovered = nodes.find((n) => n.id === btn.dataset.isle) || null; draw(animT); });
      btn.addEventListener('mouseleave', () => { hovered = null; draw(animT); });
    });
  }

  function syncDetail() {
    const current = getCurrentIsland?.() || 'coral';
    const G = getState?.() || {};
    if (!picked) {
      detailEl.textContent = '选择一座海岛，查看主题与体验项目。';
      goBtn.disabled = true;
      goBtn.textContent = '乘隧道前往';
      return;
    }
    const isCur = picked.id === current;
    const guide = isCur && getLocalGuide?.();
    const prog = islandProgress(picked.id, G);
    goBtn.hidden = isCur && !!guide?.points.length;
    detailEl.style.maxWidth = goBtn.hidden ? '100%' : '';
    detailEl.style.flexGrow = goBtn.hidden ? '1' : '';
    if (isCur) {
      if (guide?.points.length) {
        const places = guide.points.map(p => {
          const done = G.world?.projects?.[p.key];
          return `<span class="starmap__place${done ? ' is-done' : ''}"><b>${done ? '✓ ' : ''}${p.name}</b><small>${projectBearing(guide.player, p)}</small></span>`;
        });
        detailEl.innerHTML = `<b>${picked.name} · ${prog.done}/${prog.total}</b>　面向当前视角 · 直线距离<div class="starmap__guide">${places.join('')}</div>`;
      } else detailEl.innerHTML = `<b>${picked.name}</b> · ${picked.theme} —— ${picked.description}`;
      goBtn.disabled = true;
      goBtn.textContent = '已在当前海岛';
    } else {
      const route = getTunnelRoute(current, picked.id);
      detailEl.innerHTML = `<b>${picked.name}</b> · ${picked.theme} —— ${picked.description}<br>海底隧道 ${route ? `${route.distanceM} m · 下潜 ${route.depthM} m` : ''} · 已体验 ${prog.done}/${prog.total}`;
      goBtn.disabled = false;
      goBtn.textContent = `乘隧道前往 ${picked.name}`;
    }
  }

  function renderStats() {
    const G = getState?.() || {};
    let done = 0, total = 0;
    for (const n of nodes) { const p = islandProgress(n.id, G); done += p.done; total += p.total; }
    statsEl.innerHTML = `
      <span class="starmap__pill">已探索岛屿 <b>${Object.keys(G.world?.visited || { coral: true }).length}</b>/5</span>
      <span class="starmap__pill">项目完成 <b>${done}</b>/${total}</span>
      <span class="starmap__pill">点数 <b>${Math.round(G.points || 0)}</b></span>`;
  }

  function refresh() {
    if (!openState) return;
    renderStats();
    renderList();
    syncDetail();
    draw(animT);
  }

  function tick(now) {
    if (!openState) return;
    animT = now / 1000;
    draw(animT);
    raf = requestAnimationFrame(tick);
  }
  function open() {
    if (openState) return;
    openState = true;
    root.classList.add('is-open');
    document.body.classList.add('starmap-open');
    picked = nodes.find(n => n.id === getCurrentIsland?.()) || null;
    refresh();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
    changeHandler?.(true);
  }
  function close() {
    if (!openState) return;
    openState = false;
    root.classList.remove('is-open');
    document.body.classList.remove('starmap-open');
    cancelAnimationFrame(raf); raf = 0;
    changeHandler?.(false);
    onClose?.();
  }
  function toggle() { if (openState) close(); else open(); }

  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', close));
  goBtn.addEventListener('click', () => {
    if (!picked) return;
    const target = picked.id;
    const current = getCurrentIsland?.() || 'coral';
    if (target === current) return;
    close();
    onTravel?.(target);
  });
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const hit = hitTest(px, py);
    if (hit) {
      picked = hit;
      syncDetail();
      renderList();
      draw(animT);
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const hit = hitTest(px, py);
    const next = hit ? hit.id : null;
    if ((hovered?.id || null) !== next) {
      hovered = hit;
      canvas.style.cursor = hit ? 'pointer' : 'default';
      draw(animT);
    }
  });

  return {
    element: root, open, close, toggle, refresh,
    isOpen: () => openState,
    set onVisibilityChange(fn) { changeHandler = fn; },
    selectIsland(id) { picked = nodes.find((n) => n.id === id) || null; syncDetail(); renderList(); draw(animT); },
    get picked() { return picked?.id || null; },
    _nodes: nodes,
  };
}
