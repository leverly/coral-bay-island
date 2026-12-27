/* ================================================================== */
/*  点数角标：右上角极简点数显示（不干扰沉浸视野）                        */
/* ================================================================== */

const CSS = `
.points-chip{position:fixed;top:16px;right:16px;z-index:18;display:flex;align-items:center;gap:7px;
  padding:7px 14px 7px 10px;border-radius:4px;background:rgba(32,22,14,.72);
  border:1.5px solid rgba(255,214,140,.55);
  box-shadow:0 6px 18px rgba(8,4,0,.35),inset 0 0 0 1px rgba(255,240,200,.12);
  color:#ffe8b8;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  font-size:12.5px;font-weight:700;letter-spacing:.08em;line-height:1;transform:rotate(-1.4deg);
  opacity:0;transform:translateY(-8px) rotate(-1.4deg);pointer-events:none;transition:opacity .35s,transform .35s,background .2s}
.points-chip.is-show{opacity:1;transform:rotate(-1.4deg)}
.points-chip__icon{width:15px;height:15px;border-radius:50%;display:inline-block;
  background:radial-gradient(circle at 35% 30%, #fff3b0, #ffd166 45%, #e09b1e 100%);
  box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.4)}
.points-chip b{font-size:17px;font-weight:800;color:#ffd97a;font-variant-numeric:tabular-nums;min-width:2ch;text-align:right;letter-spacing:.02em}
.points-chip__ticket{display:none;font-size:13px;margin-left:2px}
.points-chip.has-ticket .points-chip__ticket{display:inline}
.points-chip.is-fail{background:rgba(120,28,28,.86);border-color:rgba(255,150,130,.6);color:#ffd6cf;animation:points-shake .38s}
.points-chip.is-fail b{color:#ffb3a8}
.points-chip.is-gain{transform:scale(1.08) rotate(-1.4deg)}
@keyframes points-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(5px)}60%{transform:translateX(-4px)}80%{transform:translateX(3px)}}
@media(max-width:820px){.points-chip{top:10px;right:10px;padding:7px 12px 7px 10px}.points-chip b{font-size:16px}}
.points-chip button{display:none}
body.mode-walk:not(.starmap-open) .points-chip.is-show button{
  display:grid;place-items:center;pointer-events:auto;cursor:pointer;
  width:36px;height:30px;margin:-6px -7px -6px 0;border:0;border-left:1px solid #ffda844d;
  color:inherit;background:none;touch-action:manipulation}
body.mode-walk .points-chip.is-show button:hover{color:#fff}
@media(pointer:coarse){
  body.mode-walk:not(.starmap-open) .points-chip.is-show button{width:44px;height:44px}
}
`;

export function createPointsHud(onMap, onSettings) {
  if (!document.getElementById('points-ui-css')) {
    const st = document.createElement('style');
    st.id = 'points-ui-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'points-chip';
  el.innerHTML = `
    <span class="points-chip__icon"></span>
    <b data-points>0</b>
    <span>点</span>
    <span class="points-chip__ticket" title="已购票">🎫</span>
    <button type="button" class="points-chip__settings" aria-label="音乐与设置" title="音乐与设置（P）">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M8 5.5 21 3v14h-2V7.5l-9 1.8V19H8Z"/>
        <ellipse cx="6.5" cy="19" rx="3.5" ry="2.8"/><ellipse cx="17.5" cy="17" rx="3.5" ry="2.8"/>
      </svg>
    </button>
    <button type="button" class="points-chip__map" aria-label="打开星图和本岛导览" title="星图与切换海岛（M）">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/><path d="M16.6 7.4 14 14l-6.6 2.6L10 10Z"/><path d="m10 10 4 4"/>
      </svg>
    </button>
  `;
  if (onMap) el.querySelector('.points-chip__map').addEventListener('click', onMap);
  if (onSettings) el.querySelector('.points-chip__settings').addEventListener('click', onSettings);
  document.body.appendChild(el);
  const num = el.querySelector('[data-points]');
  let failTimer = 0;
  let gainTimer = 0;

  function set(points, hasTicket = false) {
    num.textContent = String(Math.max(0, Math.round(points || 0)));
    el.classList.toggle('has-ticket', !!hasTicket);
  }
  function show(v = true) {
    el.classList.toggle('is-show', !!v);
  }
  function flashFail() {
    el.classList.remove('is-fail');
    // 强制重启动画
    void el.offsetWidth;
    el.classList.add('is-fail');
    clearTimeout(failTimer);
    failTimer = setTimeout(() => el.classList.remove('is-fail'), 620);
  }
  function pulseGain() {
    el.classList.add('is-gain');
    clearTimeout(gainTimer);
    gainTimer = setTimeout(() => el.classList.remove('is-gain'), 220);
  }

  return { element: el, set, show, flashFail, pulseGain };
}
