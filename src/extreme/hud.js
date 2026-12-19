/* ================================================================== */
/*  四岛主题极限运动 HUD（自包含 DOM，风格与园区票券风 UI 一致）           */
/*   - 顶部：标题 + 进度 + 分数/连击/状态条                               */
/*   - 底部提示：按键操作说明                                            */
/*   - 结算卡：成功/失败 + 数据 + 再来一局/返回岛屿                       */
/* ================================================================== */

const CSS = `
.xhud{position:fixed;inset:0;z-index:26;pointer-events:none;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;color:#fff7e8;opacity:0;transition:opacity .25s}
.xhud.is-show{opacity:1}
.xhud__top{position:absolute;top:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;
  padding:9px 18px;border-radius:999px;background:rgba(24,18,12,.72);border:1.5px solid rgba(255,214,140,.5);
  box-shadow:0 8px 24px rgba(0,0,0,.35);backdrop-filter:blur(8px);white-space:nowrap}
.xhud__title{font-size:14px;font-weight:800;letter-spacing:.12em}
.xhud__title small{display:block;font-size:9px;letter-spacing:.22em;opacity:.6;margin-top:2px;font-weight:700}
.xhud__stat{display:flex;flex-direction:column;align-items:center;min-width:64px}
.xhud__stat b{font-size:17px;font-weight:800;color:#ffd97a;font-variant-numeric:tabular-nums;line-height:1.1}
.xhud__stat span{font-size:9.5px;letter-spacing:.12em;opacity:.7;margin-top:2px}
.xhud__meters{position:absolute;top:84px;left:50%;transform:translateX(-50%);display:flex;gap:10px}
.xhud__meter{width:150px;padding:6px 10px;border-radius:8px;background:rgba(24,18,12,.62);border:1px solid rgba(255,214,140,.35)}
.xhud__meter label{display:flex;justify-content:space-between;font-size:10px;font-weight:700;letter-spacing:.1em;opacity:.85;margin-bottom:4px}
.xhud__bar{height:6px;border-radius:3px;background:rgba(255,255,255,.16);overflow:hidden}
.xhud__bar i{display:block;height:100%;width:50%;background:linear-gradient(90deg,#ffd166,#ff8a5b);border-radius:3px;transition:width .08s linear}
.xhud__bar.is-cool i{background:linear-gradient(90deg,#7ff4ff,#36d8f0)}
.xhud__hint{position:absolute;bottom:26px;left:50%;transform:translateX(-50%);font-size:11.5px;letter-spacing:.1em;
  padding:7px 16px;border-radius:999px;background:rgba(24,18,12,.65);border:1px solid rgba(255,214,140,.3);white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
.xhud__toast{position:absolute;top:34%;left:50%;transform:translate(-50%,-50%);font-size:15px;font-weight:800;letter-spacing:.12em;
  color:#fff8e6;text-shadow:0 2px 18px rgba(0,0,0,.7);opacity:0;transition:opacity .2s,transform .2s}
.xhud__toast.is-show{opacity:1;transform:translate(-50%,-50%) scale(1.06)}
.xhud__float{position:absolute;pointer-events:none;font-size:20px;font-weight:900;color:#ffe6a8;text-shadow:0 2px 10px rgba(0,0,0,.75);
  animation:xhud-float .9s ease-out forwards}
@keyframes xhud-float{0%{opacity:1;transform:translate(-50%,-50%) scale(.9)}100%{opacity:0;transform:translate(-50%,-130%) scale(1.15)}}
.xhud__card{position:absolute;left:50%;top:50%;transform:translate(-50%,-46%) scale(.96);width:min(430px,calc(100vw - 32px));
  background:linear-gradient(180deg,#fff6df,#ffeccd);color:#3a2618;border-radius:12px;padding:22px 24px 18px;
  box-shadow:0 26px 70px rgba(0,0,0,.55),inset 0 0 0 2px rgba(180,120,70,.35);pointer-events:none;opacity:0;transition:opacity .2s,transform .2s}
.xhud__card.is-show{opacity:1;transform:translate(-50%,-50%) scale(1);pointer-events:auto}
.xhud__card h3{margin:0 0 4px;font-size:20px;letter-spacing:.1em}
.xhud__card .sub{font-size:11px;letter-spacing:.16em;opacity:.6;margin-bottom:14px}
.xhud__rows{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
.xhud__row{background:rgba(58,38,24,.06);border:1px solid rgba(120,80,44,.18);border-radius:8px;padding:8px 10px}
.xhud__row span{display:block;font-size:10px;letter-spacing:.1em;opacity:.62}
.xhud__row b{font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
.xhud__acts{display:flex;gap:10px}
.xhud__acts button{flex:1;appearance:none;border:0;border-radius:999px;padding:10px 12px;font:inherit;font-size:12.5px;font-weight:800;letter-spacing:.06em;cursor:pointer}
.xhud__btn-main{background:linear-gradient(135deg,#ff8a5b,#f05a3d);color:#fff8e7;box-shadow:0 6px 16px rgba(240,90,61,.35)}
.xhud__btn-sub{background:rgba(58,38,24,.12);color:#3a2618}
.xhud__flash{position:absolute;inset:0;background:rgba(255,60,40,.28);opacity:0;transition:opacity .12s}
.xhud__flash.is-on{opacity:1}
@media(max-width:700px){
  .xhud__top{gap:8px;padding:7px 12px;top:10px}
  .xhud__title{font-size:12px}
  .xhud__stat{min-width:48px}
  .xhud__stat b{font-size:14px}
  .xhud__meter{width:110px}
  .xhud__hint{font-size:10px;bottom:18px}
}
`;

export function createExtremeHud() {
  if (!document.getElementById('xhud-css')) {
    const st = document.createElement('style');
    st.id = 'xhud-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement('div');
  el.className = 'xhud';
  el.innerHTML = `
    <div class="xhud__flash" data-flash></div>
    <div class="xhud__top">
      <div class="xhud__title"><span data-title>极限挑战</span><small data-en>EXTREME</small></div>
      <div class="xhud__stat"><b data-score>0</b><span>得分</span></div>
      <div class="xhud__stat"><b data-time>0.0</b><span>用时</span></div>
      <div class="xhud__stat"><b data-extra>0</b><span data-extra-label>进度</span></div>
    </div>
    <div class="xhud__meters">
      <div class="xhud__meter"><label><span data-m1-label>状态</span><span data-m1-val>0%</span></label><div class="xhud__bar" data-m1-bar><i data-m1></i></div></div>
      <div class="xhud__meter"><label><span data-m2-label>连击</span><span data-m2-val>0</span></label><div class="xhud__bar is-cool" data-m2-bar><i data-m2></i></div></div>
    </div>
    <div class="xhud__hint" data-hint></div>
    <div class="xhud__toast" data-toast></div>
    <div class="xhud__card" data-card>
      <h3 data-card-title>挑战结算</h3>
      <div class="sub" data-card-sub>RESULT</div>
      <div class="xhud__rows" data-card-rows></div>
      <div class="xhud__acts">
        <button class="xhud__btn-sub" type="button" data-exit>返回海岛</button>
        <button class="xhud__btn-main" type="button" data-retry>免费再来一局</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const titleEl = $('[data-title]'), enEl = $('[data-en]'), scoreEl = $('[data-score]'), timeEl = $('[data-time]');
  const extraEl = $('[data-extra]'), extraLabel = $('[data-extra-label]');
  const m1Label = $('[data-m1-label]'), m1Val = $('[data-m1-val]'), m1Bar = $('[data-m1-bar]');
  const m2Label = $('[data-m2-label]'), m2Val = $('[data-m2-val]'), m2Bar = $('[data-m2-bar]');
  const m1El = m1Bar ? m1Bar.querySelector('i') : null;
  const m2El = m2Bar ? m2Bar.querySelector('i') : null;
  const hintEl = $('[data-hint]'), toastEl = $('[data-toast]'), card = $('[data-card]');
  const cardTitle = $('[data-card-title]'), cardSub = $('[data-card-sub]'), cardRows = $('[data-card-rows]');
  const flashEl = $('[data-flash]');
  let toastTimer = 0, flashTimer = 0;
  let onRetry = null, onExit = null;

  function configure(cfg) {
    el.classList.add('is-show');
    titleEl.textContent = cfg.title || '极限挑战';
    enEl.textContent = cfg.en || 'EXTREME';
    hintEl.textContent = cfg.hint || '';
    extraLabel.textContent = cfg.extraLabel || '进度';
    m1Label.textContent = cfg.m1Label || '状态';
    m2Label.textContent = cfg.m2Label || '连击';
    m2Bar.classList.toggle('is-cool', cfg.m2Cool !== false);
    card.classList.remove('is-show');
  }
  function update({ score, time, extra, m1: a, m1Text, m2, m2Text }) {
    if (score != null) scoreEl.textContent = Math.round(score) === score ? String(score) : score.toFixed(1);
    if (time != null) timeEl.textContent = Number(time).toFixed(1);
    if (extra != null) extraEl.textContent = typeof extra === 'number' ? (Math.abs(extra) >= 100 ? Math.round(extra) : extra.toFixed(0)) : String(extra);
    if (a != null && m1El) { const p = Math.max(0, Math.min(1, a)); m1El.style.width = `${(p * 100).toFixed(0)}%`; if (m1Val) m1Val.textContent = m1Text || `${Math.round(p * 100)}%`; }
    if (m2 != null && m2El) { const p = Math.max(0, Math.min(1, m2)); m2El.style.width = `${(p * 100).toFixed(0)}%`; if (m2Text != null) m2Val.textContent = String(m2Text); }
  }
  function showToast(msg, ms = 1400) {
    toastEl.textContent = msg; toastEl.classList.add('is-show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), ms);
  }
  function floatText(text, color = '#ffe6a8') {
    const f = document.createElement('div');
    f.className = 'xhud__float'; f.textContent = text; f.style.color = color;
    f.style.left = `${50 + (Math.random() - 0.5) * 16}%`; f.style.top = `${44 + (Math.random() - 0.5) * 8}%`;
    el.appendChild(f); setTimeout(() => f.remove(), 950);
  }
  function flashHit(on = true) {
    flashEl.classList.toggle('is-on', on);
    clearTimeout(flashTimer);
    if (on) flashTimer = setTimeout(() => flashEl.classList.remove('is-on'), 120);
  }
  function showCard(result, best, title, sub) {
    cardTitle.textContent = title || (result.success ? '挑战成功' : '挑战失败');
    cardSub.textContent = sub || 'RESULT';
    cardRows.innerHTML = (result.rows || []).map(([k, v]) => `<div class="xhud__row"><span>${k}</span><b>${v}</b></div>`).join('')
      + `<div class="xhud__row" style="grid-column:1/-1"><span>历史最佳</span><b>${best ?? result.score}</b></div>`;
    card.classList.add('is-show');
  }
  const retryBtn = $('[data-retry]'), exitBtn = $('[data-exit]');
  retryBtn.addEventListener('click', () => onRetry?.());
  exitBtn.addEventListener('click', () => onExit?.());
  return {
    element: el, configure, update, showToast, floatText, flashHit, showCard,
    hideCard() { card.classList.remove('is-show'); },
    hide() { el.classList.remove('is-show'); card.classList.remove('is-show'); },
    set onRetry(fn) { onRetry = fn; },
    set onExit(fn) { onExit = fn; },
  };
}
