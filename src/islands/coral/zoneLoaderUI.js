/* ================================================================== */
/*  加载进度条 + 区域角标                                               */
/*  - 加载画面仅保留居中进度条与百分比，保持克制                       */
/*  - 接口：createZoneLoaderUI() / createZoneBadge()                   */
/* ================================================================== */

const LOAD_CSS = `
.zload{position:fixed;inset:0;z-index:34;display:grid;place-items:center;pointer-events:none;
  background:radial-gradient(circle at 50% 42%,rgba(20,74,110,.5),rgba(6,24,44,.9) 78%);
  opacity:0;transition:opacity .28s ease;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif}
.zload.is-on{opacity:1;pointer-events:auto}
.zload.is-quick{pointer-events:none}
.zload__inner{width:min(340px,68vw);display:flex;flex-direction:column;gap:10px}
.zload__label{font-size:13px;font-weight:800;letter-spacing:.16em;text-align:center;color:#fff3dc;
  text-shadow:0 2px 10px rgba(0,0,0,.45)}
.zload__sections{display:flex;justify-content:center;gap:14px;flex-wrap:wrap}
.zload__sec{font-size:11px;letter-spacing:.08em;color:rgba(255,240,210,.45);font-weight:700}
.zload__sec.is-on{color:#ffd166}
.zload__sec.is-done{color:rgba(255,240,210,.82)}
.zload__sec.is-done::before{content:"✓ "}
.zload__bar{height:4px;border-radius:999px;background:rgba(255,255,255,.16);overflow:hidden}
.zload__bar i{display:block;height:100%;width:0;border-radius:999px;
  background:linear-gradient(90deg,#ffd166,#ff8a5b);transition:width .22s ease}
.zload__pct{font-size:11px;letter-spacing:.12em;text-align:center;color:rgba(255,240,210,.72);font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.zload,.zload__bar i{transition:none}}
`;

const BADGE_CSS = `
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
@media (max-width:640px){.zone-badge{top:8px;left:8px;padding:5px 10px 5px 5px;font-size:11px}}
`;

const CSS = LOAD_CSS + BADGE_CSS;
const STEPS = [];

function injectCSS() {
  if (document.getElementById('zload-css')) return;
  const st = document.createElement('style');
  st.id = 'zload-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

export function createZoneLoaderUI() {
  injectCSS();
  const root = document.createElement('div');
  root.className = 'zload';
  root.innerHTML = `
    <div class="zload__inner" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
      <div class="zload__label" data-label></div>
      <div class="zload__sections" data-sections></div>
      <div class="zload__bar"><i data-bar></i></div>
      <div class="zload__pct"><span data-pct>0</span>%</div>
    </div>
  `;
  document.body.appendChild(root);
  const barEl = root.querySelector('[data-bar]');
  const pctEl = root.querySelector('[data-pct]');
  const inner = root.querySelector('.zload__inner');
  const labelEl = root.querySelector('[data-label]');
  const sectionsEl = root.querySelector('[data-sections]');

  let shown = false;
  let currentId = null;
  let minTimer = 0;
  let closeTimer = 0;
  let lastPct = 0;

  /** 开始/更新一次加载动效：zone 仅用于记录当前加载对象；sections 为分阶段名称 */
  function begin(zone, { quick = false, label = '', sections = null } = {}) {
    clearTimeout(closeTimer);
    clearTimeout(minTimer);
    currentId = zone?.id || 'world';
    const labelText = label || zone?.label || '';
    labelEl.textContent = labelText;
    labelEl.style.display = labelText ? '' : 'none';
    const secs = Array.isArray(sections) ? sections : [];
    sectionsEl.innerHTML = secs.map((t) => `<span class="zload__sec">${t}</span>`).join('');
    sectionsEl.style.display = secs.length ? '' : 'none';
    lastPct = 0;
    setProgress(0);
    shown = true;
    root.classList.toggle('is-quick', !!quick);
    root.classList.add('is-on');
  }

  function setSection(index) {
    const nodes = [...sectionsEl.children];
    nodes.forEach((el, i) => {
      el.classList.toggle('is-done', i < index);
      el.classList.toggle('is-on', i === index);
    });
  }

  function setProgress(p) {
    const pct = Math.max(0, Math.min(1, Number(p) || 0));
    lastPct = pct;
    const pctInt = Math.round(pct * 100);
    barEl.style.width = `${pctInt}%`;
    pctEl.textContent = String(pctInt);
    inner.setAttribute('aria-valuenow', String(pctInt));
  }

  /** 结束动效：补满进度并短暂停留后淡出 */
  function end({ holdMs = 260 } = {}) {
    if (!shown) return Promise.resolve();
    return new Promise((resolve) => {
      setProgress(1);
      const finish = () => {
        root.classList.remove('is-on');
        shown = false;
        currentId = null;
        closeTimer = setTimeout(resolve, 300);
      };
      minTimer = setTimeout(finish, holdMs);
    });
  }

  /** 快速掠过（兼容旧接口）：短暂显示后自动收起 */
  function pulse(zone, { holdMs = 620 } = {}) {
    begin(zone, { quick: true });
    setProgress(0.72);
    setTimeout(() => {
      setProgress(1);
      root.classList.remove('is-on');
      shown = false;
      currentId = null;
    }, holdMs);
  }
  function isShown() { return shown; }
  function currentZone() { return currentId; }

  return {
    element: root,
    begin, setProgress, setSection, end, pulse, isShown, currentZone,
    steps: STEPS,
    get progress() { return lastPct; },
  };
}

/* ---- 当前区域角标（左上角，进入/切换区域时更新） ---- */
export function createZoneBadge() {
  injectCSS();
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
    set(zone, { index = 1, total = 13, show = true, pulse = true } = {}) {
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
