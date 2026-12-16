/* ================================================================== */
/*  区域过渡动效（统一珊瑚湾票券风）                                      */
/*  - 覆盖全屏的柔和海雾遮罩 + 同心波纹圆环 + 旋转小太阳 + 票券式        */
/*    区域标题卡（图标 / 区域名 / 英文副标 / 分步骤进度条）               */
/*  - 保留票券风动效组件供过渡场景复用；启动时全岛一次性构建              */
/*  - 纯 DOM + CSS 动画，无外部资源；接口：createZoneLoaderUI()            */
/* ================================================================== */

const CSS = `
.zload{position:fixed;inset:0;z-index:34;display:grid;place-items:center;pointer-events:none;
  background:radial-gradient(circle at 50% 42%,rgba(20,74,110,.46),rgba(6,24,44,.86) 78%);
  opacity:0;transition:opacity .28s ease;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif}
.zload.is-on{opacity:1;pointer-events:auto}
.zload.is-quick{pointer-events:none}
.zload__ripple{position:absolute;left:50%;top:44%;width:10px;height:10px;pointer-events:none}
.zload__ripple i{position:absolute;left:0;top:0;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;
  border:2px solid rgba(255,222,150,.62);opacity:0;animation:zload-ripple 2.6s cubic-bezier(.2,.7,.2,1) infinite}
.zload__ripple i:nth-child(2){animation-delay:.8s}
.zload__ripple i:nth-child(3){animation-delay:1.6s}
@keyframes zload-ripple{0%{transform:scale(.18);opacity:.85}70%{opacity:.16}100%{transform:scale(2.6);opacity:0}}
.zload__seaglass{position:absolute;left:50%;top:44%;width:210px;height:210px;transform:translate(-50%,-50%);pointer-events:none;opacity:.55}
.zload__seaglass::before,.zload__seaglass::after{content:"";position:absolute;border-radius:50%;border:1px dashed rgba(255,240,205,.4)}
.zload__seaglass::before{inset:0;animation:zload-spin 16s linear infinite}
.zload__seaglass::after{inset:26px;border-style:solid;border-color:rgba(127,246,255,.28);animation:zload-spin 9s linear infinite reverse}
@keyframes zload-spin{to{transform:rotate(360deg)}}
.zload__card{position:relative;width:min(388px,calc(100vw - 48px));padding:23px 24px 19px;border-radius:6px;
  background:linear-gradient(180deg,#fff7e6 0%,#f8e8c6 100%);color:#3a2618;
  border:2px solid rgba(160,104,58,.55);
  box-shadow:0 26px 64px rgba(4,14,28,.55),inset 0 0 0 2px rgba(255,255,255,.5);
  transform:translateY(14px) rotate(-0.5deg) scale(.96);opacity:0;transition:transform .32s cubic-bezier(.2,.9,.3,1.1),opacity .26s}
.zload.is-on .zload__card{transform:translateY(0) rotate(-0.5deg) scale(1);opacity:1}
.zload__card::before,.zload__card::after{content:"";position:absolute;top:50%;width:20px;height:20px;margin-top:-10px;
  border-radius:50%;background:rgba(8,24,42,.86);box-shadow:inset 0 0 0 2px rgba(180,120,70,.4)}
.zload__card::before{left:-11px}
.zload__card::after{right:-11px}
.zload__head{display:flex;align-items:center;gap:12px;border-bottom:2px dashed rgba(140,90,50,.4);padding-bottom:11px;margin-bottom:13px}
.zload__ico{width:52px;height:52px;flex:0 0 52px;border-radius:50%;display:grid;place-items:center;font-size:25px;color:#fff;
  box-shadow:inset 0 0 0 3px rgba(255,255,255,.45),0 6px 14px rgba(60,30,8,.22);position:relative}
.zload__ico::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px solid rgba(255,210,120,.55);
  border-top-color:transparent;animation:zload-spin 1.6s linear infinite}
.zload__titles{min-width:0}
.zload__kicker{font-size:10px;font-weight:800;letter-spacing:.2em;color:#a2411f;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.zload__name{font-size:23px;font-weight:900;letter-spacing:.08em;line-height:1.22}
.zload__card p{margin:0 0 12px;font-size:12px;letter-spacing:.04em;line-height:1.5;opacity:.78}
.zload__steps{display:grid;gap:6px;margin-bottom:13px}
.zload__step{display:flex;align-items:center;gap:8px;font-size:11.5px;font-weight:700;letter-spacing:.05em;color:rgba(74,48,28,.45);transition:color .2s}
.zload__step i{width:14px;height:14px;border-radius:50%;border:2px solid rgba(140,90,50,.35);flex:0 0 14px;position:relative;box-sizing:border-box}
.zload__step.is-on{color:#3a2618}
.zload__step.is-on i{border-color:#ff8a5b;background:#ffd166;box-shadow:0 0 0 3px rgba(255,180,90,.28)}
.zload__step.is-done i{border-color:#2f8f6a;background:#2f8f6a}
.zload__step.is-done i::after{content:"";position:absolute;left:3px;top:0px;width:4px;height:7px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(42deg)}
.zload__bar{height:9px;border-radius:999px;background:rgba(120,78,42,.18);overflow:hidden;box-shadow:inset 0 1px 2px rgba(60,30,8,.18)}
.zload__bar i{display:block;height:100%;width:0;border-radius:999px;
  background:linear-gradient(90deg,#ffd166,#ff8a5b 55%,#ff6b5e);transition:width .22s ease;position:relative}
.zload__bar i::after{content:"";position:absolute;inset:0;border-radius:999px;
  background:linear-gradient(110deg,transparent 20%,rgba(255,255,255,.55) 42%,transparent 64%);
  background-size:200% 100%;animation:zload-sheen 1.15s linear infinite}
@keyframes zload-sheen{to{background-position:-200% 0}}
.zload__foot{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:10px;letter-spacing:.08em;opacity:.62}
.zload__badge{display:inline-flex;align-items:center;gap:5px;font-weight:700}
.zload__badge b{color:#c6431f;font-size:12px}
.zone-badge{position:fixed;top:16px;left:16px;z-index:18;display:flex;align-items:center;gap:8px;
  padding:6px 13px 6px 7px;border-radius:999px;background:rgba(32,22,14,.72);
  border:1.5px solid rgba(255,214,140,.5);box-shadow:0 6px 18px rgba(8,4,0,.32);
  color:#ffe8b8;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  font-size:12.5px;font-weight:800;letter-spacing:.06em;line-height:1;
  opacity:0;transform:translateX(-10px);pointer-events:none;transition:opacity .35s,transform .35s,background .2s}
.zone-badge.is-show{opacity:1;transform:none}
.zone-badge.is-pulse{animation:zone-badge-pop .5s cubic-bezier(.2,.9,.3,1.3)}
@keyframes zone-badge-pop{0%{transform:scale(.9)}55%{transform:scale(1.08)}100%{transform:scale(1)}}
.zone-badge__ico{width:23px;height:23px;border-radius:50%;display:grid;place-items:center;font-size:12px;color:#fff;
  box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.4)}
.zone-badge__count{font-size:10.5px;font-weight:700;opacity:.72;margin-left:3px;letter-spacing:.04em}
@media (max-width:640px){.zload__card{padding:18px 18px 15px}.zload__name{font-size:20px}.zload__ico{width:44px;height:44px;flex-basis:44px;font-size:21px}
  .zone-badge{top:8px;left:8px;padding:5px 10px 5px 5px;font-size:11px}}
@media (prefers-reduced-motion:reduce){
  .zload,.zload__card,.zload__bar i{transition:none}
  .zload__ripple i,.zload__seaglass::before,.zload__seaglass::after,.zload__ico::after,.zload__bar i::after{animation:none}
}
`;

const STEPS = ['铺设小径与广场', '种下棕榈与花丛', '搭建建筑与导览', '点亮游乐设施', '迎接游客与互动点', '校准光照与阴影'];

export function createZoneLoaderUI() {
  if (!document.getElementById('zload-css')) {
    const st = document.createElement('style');
    st.id = 'zload-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'zload';
  root.innerHTML = `
    <div class="zload__seaglass"></div>
    <div class="zload__ripple"><i></i><i></i><i></i></div>
    <div class="zload__card" role="status" aria-live="polite">
      <div class="zload__head">
        <div class="zload__ico" data-ico>🎫</div>
        <div class="zload__titles">
          <div class="zload__kicker" data-kicker>ARRIVAL BEACH</div>
          <div class="zload__name" data-name>入口集散区</div>
        </div>
      </div>
      <p data-hint></p>
      <div class="zload__steps" data-steps></div>
      <div class="zload__bar"><i data-bar></i></div>
      <div class="zload__foot">
        <span class="zload__badge">珊瑚湾 · 全岛加载</span>
        <span><b data-pct>0</b>% · <span data-zone-count>1 / 11</span></span>
      </div>
    </div>
  `;
  document.body.appendChild(root);
  const ico = root.querySelector('[data-ico]');
  const kicker = root.querySelector('[data-kicker]');
  const nameEl = root.querySelector('[data-name]');
  const hintEl = root.querySelector('[data-hint]');
  const stepsEl = root.querySelector('[data-steps]');
  const barEl = root.querySelector('[data-bar]');
  const pctEl = root.querySelector('[data-pct]');
  const countEl = root.querySelector('[data-zone-count]');

  let shown = false;
  let currentId = null;
  let minTimer = 0;
  let closeTimer = 0;
  let doneResolve = null;
  let stepNodes = [];
  let currentSteps = STEPS;
  let lastPct = 0;
  let lastStep = -1;

  function setSteps(n, labels = STEPS) {
    stepsEl.innerHTML = Array.from({ length: n }, (_, i) => `<div class="zload__step"><i></i><span>${labels[i] || ''}</span></div>`).join('');
    stepNodes = [...stepsEl.querySelectorAll('.zload__step')];
  }

  /** 开始/更新一次加载动效：zone = ZONE_BY_ID 条目（或整体加载时的展示描述） */
  function begin(zone, { zoneCount = 1, total = 11, quick = false, steps = null } = {}) {
    clearTimeout(closeTimer);
    currentId = zone.id;
    ico.textContent = zone.icon || '✦';
    ico.style.background = `radial-gradient(circle at 34% 30%, ${zone.accentSoft || '#ffe6a8'}, ${zone.accent || '#ff8a5b'} 72%, #7a3a1c 100%)`;
    kicker.textContent = zone.kicker || '';
    nameEl.textContent = zone.name || '';
    hintEl.textContent = zone.hint || '';
    countEl.textContent = `${zoneCount} / ${total}`;
    barEl.style.background = `linear-gradient(90deg, ${zone.accent || '#ff8a5b'}, #ffd166)`;
    // 进度条本体色随区域变化但保持票券风
    barEl.parentElement.style.background = 'rgba(120,78,42,.18)';
    currentSteps = Array.isArray(steps) && steps.length ? steps : STEPS;
    setSteps(currentSteps.length, currentSteps);
    setProgress(0.04, -1);
    shown = true;
    root.classList.toggle('is-quick', !!quick);
    root.classList.add('is-on');
  }

  function setProgress(p, stepIdx = -1) {
    const pct = Math.max(0, Math.min(1, p));
    if (pct < lastPct) { // 允许重置
      lastPct = 0;
      lastStep = -1;
    }
    lastPct = Math.max(lastPct, pct);
    barEl.style.width = `${Math.round(lastPct * 100)}%`;
    pctEl.textContent = String(Math.round(lastPct * 100));
    if (typeof stepIdx === 'number' && stepIdx >= 0) {
      for (let i = 0; i < stepNodes.length; i++) {
        stepNodes[i].classList.toggle('is-done', i < stepIdx);
        stepNodes[i].classList.toggle('is-on', i === stepIdx);
      }
    }
  }

  /** 结束动效：等待最短展示时间后淡出 */
  function end({ holdMs = 260 } = {}) {
    if (!shown) return Promise.resolve();
    return new Promise((resolve) => {
      setProgress(1, currentSteps.length);
      for (const n of stepNodes) { n.classList.add('is-done'); n.classList.remove('is-on'); }
      const finish = () => {
        root.classList.remove('is-on');
        shown = false;
        currentId = null;
        closeTimer = setTimeout(() => { resolve(); }, 300);
      };
      clearTimeout(minTimer);
      minTimer = setTimeout(finish, holdMs);
    });
  }

  /** 快速掠过：区域切换时的统一短动效（不阻塞行走） */
  function pulse(zone, { zoneCount = 1, total = 11, holdMs = 620 } = {}) {
    begin(zone, { zoneCount, total, quick: true });
    setProgress(0.72, 3);
    for (let i = 0; i < stepNodes.length; i++) {
      stepNodes[i].classList.toggle('is-done', i < 4);
      stepNodes[i].classList.toggle('is-on', i === 4);
    }
    setTimeout(() => {
      setProgress(1, currentSteps.length);
      for (const n of stepNodes) { n.classList.add('is-done'); n.classList.remove('is-on'); }
      root.classList.remove('is-on');
      shown = false; currentId = null;
    }, holdMs);
  }
  function isShown() { return shown; }
  function currentZone() { return currentId; }

  return {
    element: root,
    begin, setProgress, end, pulse, isShown, currentZone,
    steps: STEPS,
    get progress() { return lastPct; },
  };
}

/* ---- 当前区域角标（左上角，进入/切换区域时更新） ---- */
export function createZoneBadge() {
  if (!document.getElementById('zload-css')) {
    const st = document.createElement('style');
    st.id = 'zload-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'zone-badge';
  el.innerHTML = `
    <span class="zone-badge__ico" data-ico>🎫</span>
    <span data-name>入口集散区</span>
    <span class="zone-badge__count" data-count></span>
  `;
  document.body.appendChild(el);
  const ico = el.querySelector('[data-ico]');
  const nameEl = el.querySelector('[data-name]');
  const countEl = el.querySelector('[data-count]');
  let pulseTimer = 0;
  return {
    element: el,
    set(zone, { index = 1, total = 11, show = true, pulse = true } = {}) {
      if (!zone) return;
      ico.textContent = zone.icon || '✦';
      ico.style.background = `radial-gradient(circle at 34% 30%, ${zone.accentSoft || '#ffe6a8'}, ${zone.accent || '#ff8a5b'} 72%, #7a3a1c 100%)`;
      nameEl.textContent = zone.name || '';
      countEl.textContent = `${index}/${total}`;
      el.classList.toggle('is-show', !!show);
      if (pulse) {
        el.classList.remove('is-pulse');
        void el.offsetWidth;
        el.classList.add('is-pulse');
        clearTimeout(pulseTimer);
        pulseTimer = setTimeout(() => el.classList.remove('is-pulse'), 560);
      }
    },
    hide() { el.classList.remove('is-show'); },
  };
}
