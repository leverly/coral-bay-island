/* ================================================================== */
/*  首页入口浮层：五岛世界                                             */
/*  - 居中的玻璃浮层卡片（不再把五座岛平铺成海图），背景极光 + 星尘粒子  */
/*  - 浮层内是紧凑的五岛圆徽选择器、选中岛详情与启程按钮                 */
/*  - 只负责展示与回调 onEnter(id)；岛屿的按需加载由 main 驱动           */
/* ================================================================== */

import { ISLANDS, ISLAND_BY_ID, islandProgress } from '../world/registry.js';

const CSS = `
.ih{position:fixed;inset:0;z-index:60;display:grid;place-items:center;overflow:hidden;
  background:radial-gradient(120% 90% at 50% 16%,#0d2f4a 0%,#071a2e 46%,#030b16 100%);
  color:#eff9ff;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  opacity:0;pointer-events:none;transition:opacity .45s ease;--c:#ff6b5e;--accent:#ffd166}
.ih.is-open{opacity:1;pointer-events:auto}
.ih__bg{position:absolute;inset:0;pointer-events:none;filter:blur(70px);opacity:.9}
.ih__bg i{position:absolute;border-radius:50%;mix-blend-mode:screen;animation:ih-drift 16s ease-in-out infinite alternate}
.ih__bg i:nth-child(1){width:46vmax;height:46vmax;left:-12vmax;top:-14vmax;
  background:radial-gradient(circle,rgba(24,182,232,.34),transparent 65%)}
.ih__bg i:nth-child(2){width:42vmax;height:42vmax;right:-14vmax;bottom:-18vmax;animation-duration:20s;animation-delay:-6s;
  background:radial-gradient(circle,rgba(155,107,255,.3),transparent 65%)}
.ih__bg i:nth-child(3){width:34vmax;height:34vmax;left:52%;top:54%;animation-duration:13s;animation-delay:-3s;
  background:radial-gradient(circle,color-mix(in srgb,var(--c) 48%,transparent),transparent 65%)}
@keyframes ih-drift{0%{transform:translate3d(-3%,-2%,0) scale(1)}100%{transform:translate3d(4%,5%,0) scale(1.12)}}
.ih__grid{position:absolute;inset:0;pointer-events:none;opacity:.5;
  background-image:linear-gradient(rgba(127,244,255,.055) 1px,transparent 1px),
    linear-gradient(90deg,rgba(127,244,255,.055) 1px,transparent 1px);
  background-size:58px 58px;
  -webkit-mask-image:radial-gradient(closest-side at 50% 50%,#000 35%,transparent 88%);
  mask-image:radial-gradient(closest-side at 50% 50%,#000 35%,transparent 88%)}
.ih__fx{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
.ih__orbit{position:absolute;left:50%;top:50%;width:min(820px,150vmin);aspect-ratio:1/1;transform:translate(-50%,-50%);
  pointer-events:none;z-index:1;transition:opacity .6s ease}
.ih__orbit::before,.ih__orbit::after{content:"";position:absolute;border-radius:50%}
.ih__orbit::before{inset:0;border:1px solid rgba(127,244,255,.12);
  box-shadow:inset 0 0 80px rgba(127,244,255,.05)}
.ih__orbit::after{inset:11%;border:1px dashed rgba(127,244,255,.14);animation:ih-spin 52s linear infinite}
.ih__orbit i{position:absolute;inset:-11%;border-radius:50%;animation:ih-spin 34s linear infinite}
.ih__orbit i::before{content:"";position:absolute;left:50%;top:0;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;
  background:#7ff4ff;box-shadow:0 0 12px rgba(127,244,255,.9)}
.ih__orbit i:nth-child(2){inset:11%;animation:ih-spin 24s linear infinite reverse}
.ih__orbit i:nth-child(2)::before{width:5px;height:5px;margin:-2.5px 0 0 -2.5px;
  background:color-mix(in srgb,var(--c) 70%,#fff);box-shadow:0 0 12px color-mix(in srgb,var(--c) 80%,transparent)}
@keyframes ih-spin{to{transform:rotate(360deg)}}
.ih__card{position:relative;z-index:2;width:min(552px,calc(100vw - 28px));padding:22px 24px 20px;border-radius:26px;
  background:linear-gradient(160deg,rgba(16,40,66,.72),rgba(4,13,26,.86) 62%);
  border:1px solid rgba(255,255,255,.1);
  box-shadow:0 40px 100px rgba(0,0,0,.66),inset 0 1px 0 rgba(255,255,255,.12),
    inset 0 -58px 110px -66px color-mix(in srgb,var(--c) 82%,transparent),
    0 0 90px -34px color-mix(in srgb,var(--c) 60%,transparent);
  backdrop-filter:blur(22px) saturate(1.3);-webkit-backdrop-filter:blur(22px) saturate(1.3);
  opacity:0;transform:perspective(1200px) translateY(var(--ty,26px)) scale(var(--sc,.96))
    rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));
  transition:opacity .5s ease,transform .65s cubic-bezier(.16,1,.3,1),box-shadow .45s ease}
.ih.is-open .ih__card{opacity:1;--ty:0px;--sc:1}
.ih__card::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.2px;pointer-events:none;
  background:linear-gradient(140deg,color-mix(in srgb,var(--c) 76%,#fff),rgba(127,244,255,.22) 26%,transparent 46%,transparent 62%,color-mix(in srgb,var(--c) 86%,transparent));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;mask-composite:exclude}
.ih__card::after{content:"";position:absolute;inset:-1px;border-radius:inherit;pointer-events:none;
  background:linear-gradient(115deg,transparent 32%,rgba(255,255,255,.09) 46%,transparent 58%);
  background-size:260% 100%;animation:ih-glass 9s ease-in-out infinite}
@keyframes ih-glass{0%{background-position:130% 0}55%,100%{background-position:-90% 0}}
.ih__head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.ih__kicker{display:inline-block;font-size:9.5px;font-weight:800;letter-spacing:.32em;color:#7ff4ff;opacity:.82}
.ih__title{margin:5px 0 0;font-size:28px;font-weight:900;letter-spacing:.14em;line-height:1.1;
  text-shadow:0 4px 24px rgba(0,0,0,.5),0 0 26px rgba(127,244,255,.16)}
.ih__stats{display:flex;flex-direction:column;gap:5px;align-items:flex-end;padding-top:2px}
.ih__stat{display:flex;align-items:baseline;gap:6px;font-size:10px;letter-spacing:.14em;color:rgba(196,234,255,.52);white-space:nowrap}
.ih__stat b{font-size:16px;font-weight:900;letter-spacing:.02em;color:#eafcff;font-variant-numeric:tabular-nums}
.ih__stat b.is-gold{color:#ffd97a}
.ih__dock{display:flex;justify-content:space-between;gap:4px;margin-top:16px;padding:0 2px}
.ih__dock .ih-isle{position:relative}
.ih-isle::after{content:"";position:absolute;left:26%;right:26%;bottom:-4px;height:2px;border-radius:2px;
  background:linear-gradient(90deg,transparent,var(--c),transparent);opacity:0;transform:scaleX(.4);
  transition:opacity .25s ease,transform .3s cubic-bezier(.2,.9,.3,1.3)}
.ih-isle.is-active::after{opacity:1;transform:scaleX(1);box-shadow:0 0 12px 2px color-mix(in srgb,var(--c) 70%,transparent)}
.ih-isle{appearance:none;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;outline:none;
  flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:7px;padding:4px 0 2px;
  -webkit-tap-highlight-color:transparent}
.ih-isle__badge{position:relative;width:54px;height:54px;border-radius:50%;display:grid;place-items:center;font-size:25px;
  background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.42),var(--c) 58%,color-mix(in srgb,var(--c) 52%,#000) 100%);
  box-shadow:0 10px 20px -8px rgba(0,0,0,.75),inset 0 0 0 1.5px rgba(255,255,255,.34);
  filter:saturate(.72) brightness(.82);
  transition:transform .26s cubic-bezier(.2,.9,.3,1.3),box-shadow .26s ease,filter .26s ease}
.ih-isle:hover .ih-isle__badge{filter:none;transform:translateY(-2px)}
.ih-isle.is-active .ih-isle__badge{filter:none;transform:translateY(-3px) scale(1.12);
  box-shadow:0 14px 26px -8px rgba(0,0,0,.75),inset 0 0 0 1.5px rgba(255,255,255,.62),
    0 0 28px 2px color-mix(in srgb,var(--c) 74%,transparent)}
.ih-isle.is-active .ih-isle__badge::after{content:"";position:absolute;inset:-7px;border-radius:50%;
  border:1.5px dashed color-mix(in srgb,var(--c) 74%,#fff);opacity:.8;animation:ih-spin 16s linear infinite}
.ih-isle:focus-visible .ih-isle__badge{box-shadow:0 0 0 2px #04121f,0 0 0 4px #7ff4ff,0 0 28px 2px color-mix(in srgb,var(--c) 70%,transparent)}
.ih-isle__dot{position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;
  background:linear-gradient(135deg,#ffe08a,#ffc14d);box-shadow:0 0 0 2px #08192b,0 0 10px rgba(255,209,102,.9)}
.ih-isle__name{font-size:12px;font-weight:800;letter-spacing:.05em;line-height:1.1;white-space:nowrap;
  color:rgba(206,236,255,.58);transition:color .2s,text-shadow .2s}
.ih-isle.is-active .ih-isle__name{color:#fff;text-shadow:0 0 14px color-mix(in srgb,var(--c) 82%,transparent)}
.ih__detail{position:relative;margin-top:14px;padding-top:14px;border-top:1px solid rgba(127,244,255,.12)}
.ih__detail.is-swap{animation:ih-swap .34s cubic-bezier(.2,.9,.3,1)}
@keyframes ih-swap{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
.ih__meta{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:18px}
.ih__theme{font-size:10.5px;font-weight:800;letter-spacing:.22em;color:color-mix(in srgb,var(--c) 50%,#d9f6ff)}
.ih__here{font-size:9.5px;font-weight:900;letter-spacing:.12em;color:#221503;padding:2px 9px;border-radius:999px;
  background:linear-gradient(135deg,#ffe08a,#ffc14d);box-shadow:0 4px 12px -4px rgba(255,193,77,.7)}
.ih__name{margin:5px 0 0;font-size:26px;font-weight:900;letter-spacing:.1em;line-height:1.15;color:#f6fdff;
  text-shadow:0 0 24px color-mix(in srgb,var(--c) 55%,transparent)}
.ih__tagline{margin:6px 0 0;font-size:13px;font-weight:700;letter-spacing:.04em;line-height:1.55;color:#ffe9c2}
.ih__chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.ih__chip{font-size:10.5px;font-weight:700;letter-spacing:.03em;padding:3px 9px;border-radius:999px;white-space:nowrap;
  background:rgba(127,244,255,.08);border:1px solid rgba(127,244,255,.2);color:#d6f4ff}
.ih__chip--hot{background:color-mix(in srgb,var(--c) 18%,transparent);
  border-color:color-mix(in srgb,var(--c) 48%,transparent);color:#ffe9b0}
.ih__footrow{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:14px}
.ih__prog{display:flex;flex-direction:column;gap:6px;min-width:0}
.ih__progtext{font-size:11px;letter-spacing:.06em;color:rgba(204,236,255,.66);white-space:nowrap}
.ih__progtext b{color:#fff;font-size:12.5px}
.ih__track{width:150px;max-width:38vw;height:4px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.ih__track i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--c),var(--accent));
  transition:width .45s cubic-bezier(.2,.8,.2,1)}
.ih__enter{position:relative;overflow:hidden;border:0;cursor:pointer;border-radius:999px;padding:12px 26px;
  font:inherit;font-size:13.5px;font-weight:900;letter-spacing:.14em;color:#fff;white-space:nowrap;
  background:linear-gradient(135deg,color-mix(in srgb,var(--c) 92%,#000),color-mix(in srgb,var(--accent) 70%,#000));
  text-shadow:0 1px 6px rgba(0,0,0,.5);
  box-shadow:0 12px 28px -10px color-mix(in srgb,var(--c) 88%,transparent),inset 0 1px 0 rgba(255,255,255,.3);
  transition:transform .18s ease,filter .18s ease,box-shadow .3s ease}
.ih__enter:hover{transform:translateY(-1px);filter:brightness(1.13)}
.ih__enter:active{transform:translateY(1px) scale(.985)}
.ih__enter:focus-visible{outline:2px solid #7ff4ff;outline-offset:3px}
.ih__enter::after{content:"";position:absolute;top:-25%;bottom:-25%;left:-45%;width:36%;pointer-events:none;
  background:linear-gradient(100deg,transparent,rgba(255,255,255,.5),transparent);transform:skewX(-22deg);
  animation:ih-sheen 2.9s ease-in-out infinite}
@keyframes ih-sheen{0%,52%{left:-45%}100%{left:118%}}
.ih__flight{display:flex;align-items:center;gap:12px;min-height:52px;margin-top:17px;padding:7px 14px;border:1px solid #9ccbe850;border-radius:13px;background:linear-gradient(110deg,#37678952,#14354b22);text-decoration:none;color:#e5f6ff;font-size:14px;letter-spacing:.1em}
.ih__flight svg{width:33px;fill:#abe2f5;transform:rotate(28deg)}
.ih__flight span{margin-left:auto;font-size:11px;letter-spacing:.06em;color:#bcddeb}
.ih__flight:hover,.ih__flight:focus-visible{background:#24567899;border-color:#86eaff}
@media(max-height:600px){.ih__card{max-height:94dvh;overflow:auto}.ih__flight{margin-top:8px;min-height:44px}}
.ih__hint{position:absolute;left:0;right:0;bottom:18px;z-index:2;text-align:center;pointer-events:none;
  font-size:10.5px;letter-spacing:.22em;color:rgba(190,230,255,.42)}
.ih__hint b{color:rgba(255,225,168,.78);font-weight:800}
body.home-open .points-chip,body.home-open .zone-badge,body.home-open .touch-ui,
body.home-open .ticket-toast,body.home-open .ticket-ui__hint{opacity:0!important;pointer-events:none!important}
@media(max-width:600px){
  .ih__hint{font-size:9px;letter-spacing:.12em;bottom:14px;opacity:.8}
  .ih__card{padding:18px 16px 16px;border-radius:22px}
  .ih__kicker{font-size:8.5px;letter-spacing:.2em}
  .ih__title{font-size:24px}
  .ih-isle__badge{width:46px;height:46px;font-size:21px}
  .ih-isle__name{font-size:11px}
  .ih__meta{flex-wrap:wrap;row-gap:3px}
  .ih__theme{font-size:9.5px;letter-spacing:.16em}
  .ih__here{font-size:9px;padding:2px 8px}
  .ih__name{font-size:22px}
  .ih__tagline{font-size:12px}
  .ih__enter{padding:10px 20px;font-size:12.5px}
  .ih__track{width:104px}
}
@media(max-height:640px){
  .ih__card{padding:16px 18px 14px}
  .ih__dock{margin-top:10px}
  .ih__detail{margin-top:10px;padding-top:10px}
  .ih__tagline{margin-top:4px}
  .ih__chips{margin-top:8px}
  .ih__footrow{margin-top:10px}
  .ih__hint{display:none}
}
@media(prefers-reduced-motion:reduce){
  .ih *{animation:none!important}
  .ih,.ih__card{transition:none!important}
}
`;

function rgbOf(hex) {
  const h = String(hex || '#7ff4ff').replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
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
    <div class="ih__bg" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="ih__grid" aria-hidden="true"></div>
    <canvas class="ih__fx" data-fx></canvas>
    <div class="ih__orbit" aria-hidden="true"><i></i><i></i></div>
    <main class="ih__card" data-card>
      <header class="ih__head">
        <div>
          <span class="ih__kicker">ARCHIPELAGO OF FIVE WORLDS</span>
          <h1 class="ih__title">五岛世界</h1>
        </div>
        <div class="ih__stats">
          <span class="ih__stat">已探索 <b data-visited>1</b><span>/ 5</span></span>
          <span class="ih__stat">点数 <b class="is-gold" data-points>0</b></span>
        </div>
      </header>
      <div class="ih__dock" role="group" aria-label="选择海岛">
        ${ISLANDS.map((isl, i) => `
          <button class="ih-isle" type="button" data-isle="${isl.id}" style="--c:${isl.color}"
            aria-label="进入${isl.name}">
            <span class="ih-isle__badge">${isl.icon}<i class="ih-isle__dot" data-cur hidden></i></span>
            <span class="ih-isle__name">${isl.name}</span>
          </button>`).join('')}
      </div>
      <section class="ih__detail" data-detail>
        <div class="ih__meta">
          <span class="ih__theme" data-pmeta>CORAL BAY · 热带游乐场</span>
          <span class="ih__here" data-here hidden>当前所在</span>
        </div>
        <h2 class="ih__name" data-pname>珊瑚湾</h2>
        <p class="ih__tagline" data-ptagline></p>
        <div class="ih__chips" data-pchips></div>
        <div class="ih__footrow">
          <div class="ih__prog">
            <span class="ih__progtext" data-pprog></span>
            <span class="ih__track"><i data-progbar></i></span>
          </div>
          <button class="ih__enter" type="button" data-enter>进入珊瑚湾</button>
        </div>
      </section>
      <a class="ih__flight" href="?flight=1" data-flight>
        <svg viewBox="0 0 36 36" aria-hidden="true"><path d="M18 1l2.2 6 .9 7L34 24v3l-12.5-3-1 5 5 3v2L18 33l-7.5 1v-2l5-3-1-5L2 27v-3l12.9-10 .9-7Z"/></svg>
        <b>掠海长空</b><span>五岛空战 · 迎击旗舰　↗</span>
      </a>
    </main>
    <div class="ih__hint">点击海岛 · 即刻启程 · <b>1–5</b> 切换 / <b>Enter</b> 启程</div>
  `;
  document.body.appendChild(root);

  const cardEl = root.querySelector('[data-card]');
  const canvas = root.querySelector('[data-fx]');
  const ctx = canvas.getContext('2d');
  const detailEl = root.querySelector('[data-detail]');
  const pMeta = root.querySelector('[data-pmeta]');
  const pHere = root.querySelector('[data-here]');
  const pName = root.querySelector('[data-pname]');
  const pTag = root.querySelector('[data-ptagline]');
  const pChips = root.querySelector('[data-pchips]');
  const pProg = root.querySelector('[data-pprog]');
  const progBar = root.querySelector('[data-progbar]');
  const enterBtn = root.querySelector('[data-enter]');
  const visitedEl = root.querySelector('[data-visited]');
  const pointsEl = root.querySelector('[data-points]');
  const buttons = [...root.querySelectorAll('[data-isle]')];

  let openState = false;
  let activeId = 'coral';
  let renderedId = null;
  let raf = 0;
  let lastFx = 0;
  let enteredId = null;

  function state() { return getState?.() || {}; }
  function progressOf(id) { return islandProgress(id, state()); }

  function syncMeta() {
    const G = state();
    const cur = getCurrent?.() || null;
    for (const btn of buttons) {
      const isl = ISLAND_BY_ID[btn.dataset.isle];
      if (!isl) continue;
      const dot = btn.querySelector('[data-cur]');
      if (dot) dot.hidden = cur !== isl.id;
    }
    const visited = ISLANDS.filter((i) => G?.world?.visited?.[i.id]).length || 0;
    if (visitedEl) visitedEl.textContent = String(visited);
    if (pointsEl) pointsEl.textContent = String(Math.round(G?.points || 0));
  }

  function renderDetail(animate = true) {
    const isl = ISLAND_BY_ID[activeId] || ISLANDS[0];
    if (!isl) return;
    const pr = progressOf(isl.id);
    const cur = getCurrent?.() || null;
    const stops = isl.zones.flatMap(zone => zone.projects).filter(p => p.landmark);
    const highlights = new Set([...stops.map(p => p.name), ...isl.highlights]);
    highlights.delete(isl.sport?.name);
    const chips = [...highlights].slice(0, 4).map(h => `<span class="ih__chip">${h}</span>`);
    if (isl.sport) {
      const price = state().world?.unlocked?.[isl.sport.key] ? '免费重玩' : `解锁 ${isl.sport.cost} 点`;
      chips.push(`<span class="ih__chip ih__chip--hot">${isl.sport.icon} ${isl.sport.name} · ${price}</span>`);
    }
    root.style.setProperty('--c', isl.color);
    root.style.setProperty('--accent', isl.accent || '#ffd166');
    pMeta.textContent = `${isl.en} · ${isl.theme}`;
    pName.textContent = isl.name;
    pHere.hidden = cur !== isl.id;
    pTag.textContent = isl.tagline || '';
    pChips.innerHTML = chips.join('');
    pProg.innerHTML = pr.total
      ? `项目进度 <b>${pr.done}</b> / ${pr.total}`
      : '自由探索 · 6 座设施与 12 颗海星';
    progBar.style.width = `${pr.total ? Math.round(pr.done / pr.total * 100) : 0}%`;
    enterBtn.textContent = `进入${isl.name} →`;
    for (const btn of buttons) btn.classList.toggle('is-active', btn.dataset.isle === isl.id);
    if (animate && renderedId !== isl.id) {
      detailEl.classList.remove('is-swap');
      void detailEl.offsetWidth;
      detailEl.classList.add('is-swap');
    }
    renderedId = isl.id;
  }

  function setActive(id) {
    if (!ISLAND_BY_ID[id] || id === activeId) return;
    activeId = id;
    renderDetail(true);
  }

  function enter(id) {
    if (enteredId || !ISLAND_BY_ID[id]) return;
    enteredId = id;
    onEnter?.(id);
  }

  for (const btn of buttons) {
    const id = btn.dataset.isle;
    btn.addEventListener('mouseenter', () => setActive(id));
    btn.addEventListener('focus', () => setActive(id));
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      setActive(id);
      enter(id);
    });
  }
  enterBtn.addEventListener('click', () => enter(activeId));

  // 键盘：1–5 直接选岛，←/→ 轮换，Enter 启程（首页模式下 main 的全局键位会直接返回）
  window.addEventListener('keydown', (e) => {
    if (!openState || enteredId) return;
    if (/^[1-5]$/.test(e.key)) {
      const isl = ISLANDS[Number(e.key) - 1];
      if (isl) { setActive(isl.id); e.preventDefault(); }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const idx = Math.max(0, ISLANDS.findIndex((i) => i.id === activeId));
      const step = e.key === 'ArrowRight' ? 1 : -1;
      setActive(ISLANDS[(idx + step + ISLANDS.length) % ISLANDS.length].id);
      e.preventDefault();
    } else if (e.key === 'Enter') {
      if (document.activeElement === enterBtn || document.activeElement?.hasAttribute('data-flight')) return;
      enter(activeId);
      e.preventDefault();
    }
  });

  // 桌面端轻微视差：卡片随指针倾斜，离开复位
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  root.addEventListener('pointermove', (e) => {
    if (reducedMotion || e.pointerType !== 'mouse') return;
    const dx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
    const dy = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    root.style.setProperty('--ry', `${(dx * 5).toFixed(2)}deg`);
    root.style.setProperty('--rx', `${(-dy * 4).toFixed(2)}deg`);
  });
  root.addEventListener('pointerleave', () => {
    root.style.setProperty('--ry', '0deg');
    root.style.setProperty('--rx', '0deg');
  });

  // ---- 星尘粒子 ----
  let W = 0, H = 0, DPR = 1;
  let particles = [];
  let shoot = null;
  let nextShoot = 1.2;
  function resize() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function spawnParticle(rand = false) {
    return {
      x: Math.random(),
      y: rand ? Math.random() : 1.04,
      r: 0.6 + Math.random() * 1.7,
      v: 0.01 + Math.random() * 0.03,
      drift: (Math.random() - 0.5) * 0.014,
      phase: Math.random() * Math.PI * 2,
      tw: 0.5 + Math.random() * 1.6,
      hue: Math.random(),
    };
  }
  function initParticles() {
    const n = W < 640 ? 34 : 58;
    particles = Array.from({ length: n }, () => spawnParticle(true));
  }
  function drawFx(now) {
    if (!openState) return;
    if (W === 0) resize();
    const t = now / 1000;
    const dt = Math.min(0.05, lastFx ? (now - lastFx) / 1000 : 0.016);
    lastFx = now;
    ctx.clearRect(0, 0, W, H);

    const active = ISLAND_BY_ID[activeId]?.color || '#7ff4ff';
    const ac = rgbOf(active);
    for (const p of particles) {
      p.y -= p.v * dt;
      p.x += p.drift * dt + Math.sin(t * 0.5 + p.phase) * 0.0003;
      if (p.y < -0.04) { Object.assign(p, spawnParticle()); p.y = 1.04; }
      if (p.x < -0.02) p.x = 1.02; else if (p.x > 1.02) p.x = -0.02;
      const a = 0.16 + 0.64 * (0.5 + 0.5 * Math.sin(t * p.tw + p.phase));
      const [r, g, b] = p.hue < 0.52 ? [170, 240, 255] : p.hue < 0.78 ? [255, 222, 160] : ac;
      const x = p.x * W, y = p.y * H;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${r},${g},${b},${(a * 0.12).toFixed(3)})`;
      ctx.arc(x, y, p.r * 3.2, 0, 6.2832);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
      ctx.arc(x, y, p.r, 0, 6.2832);
      ctx.fill();
    }

    // 偶尔划过一颗流星
    if (!shoot && t > nextShoot) {
      shoot = { x: Math.random() * 0.55 + 0.2, y: Math.random() * 0.28 + 0.06, vx: 0.5, vy: 0.26, t: 0, dur: 0.95 };
      nextShoot = t + 3.6 + Math.random() * 3.2;
    }
    if (shoot) {
      shoot.t += dt;
      const k = shoot.t / shoot.dur;
      if (k >= 1) {
        shoot = null;
      } else {
        const headX = (shoot.x + shoot.vx * shoot.t) * W;
        const headY = (shoot.y + shoot.vy * shoot.t) * H;
        const tailX = (shoot.x + shoot.vx * (shoot.t - 0.24)) * W;
        const tailY = (shoot.y + shoot.vy * (shoot.t - 0.24)) * H;
        const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
        const alpha = Math.sin(Math.PI * k);
        grad.addColorStop(0, 'rgba(180,240,255,0)');
        grad.addColorStop(1, `rgba(220,250,255,${(alpha * 0.85).toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX, headY);
        ctx.stroke();
      }
    }
    raf = requestAnimationFrame(drawFx);
  }

  window.addEventListener('resize', () => { if (openState) resize(); });

  function show() {
    if (openState) return;
    openState = true;
    root.inert = false;
    enteredId = null;
    root.classList.add('is-open');
    document.body.classList.add('home-open');
    const cur = getCurrent?.() || null;
    activeId = (cur && ISLAND_BY_ID[cur]) ? cur : 'coral';
    renderedId = null;
    root.style.setProperty('--rx', '0deg');
    root.style.setProperty('--ry', '0deg');
    syncMeta();
    renderDetail(false);
    resize();
    initParticles();
    lastFx = 0;
    nextShoot = (performance.now() / 1000) + 1.2;
    shoot = null;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(drawFx);
  }

  function hide() {
    if (!openState) return;
    openState = false;
    root.inert = true;
    root.classList.remove('is-open');
    document.body.classList.remove('home-open');
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function refresh() {
    if (!openState) return;
    syncMeta();
    renderDetail(false);
  }

  function resetEnter() { enteredId = null; }

  return {
    element: root,
    show, hide, refresh, resetEnter,
    isOpen: () => openState,
    select(id) { if (ISLAND_BY_ID[id]) { activeId = id; renderDetail(true); } },
    get selected() { return activeId; },
  };
}
