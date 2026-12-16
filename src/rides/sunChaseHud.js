import { SUN } from './sunChaseSim.js';

/* ================================================================== */
/*  逐晖航线 HUD / 结算卡（自包含 DOM，不改 index.html）                  */
/* ================================================================== */

const CSS = `
/* 逐晖航线 HUD：与设置面板 / 圆牌一致的复古票券风（奶油纸底 + 珊瑚红 + 墨棕） */
.sun-hud{position:fixed;top:16px;left:16px;z-index:18;width:250px;padding:13px 15px 11px;border-radius:5px;
  background:linear-gradient(180deg,rgba(255,246,223,.94),rgba(250,232,198,.94));border:1.5px solid rgba(150,96,52,.6);
  box-shadow:0 10px 26px rgba(28,14,4,.32),inset 0 0 0 1px rgba(255,255,255,.55);color:#3a2618;
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;font-size:12px;
  transform:rotate(-0.6deg) translateY(-8px);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;user-select:none}
.sun-hud.is-show{opacity:1;transform:rotate(-0.6deg)}
.sun-hud__row{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.sun-hud__title{font-size:11px;font-weight:800;letter-spacing:.14em;color:#a2411f}
.sun-hud__score{font-size:27px;font-weight:900;color:#c6431f;font-variant-numeric:tabular-nums;line-height:1.1;letter-spacing:-.01em}
.sun-hud__combo{font-size:11.5px;font-weight:800;color:#0f7f78;padding:1px 7px;border-radius:999px;border:1px solid rgba(15,127,120,.4);background:rgba(46,196,182,.14)}
.sun-hud__combo.is-hot{color:#b04410;border-color:rgba(200,90,30,.45);background:rgba(255,190,90,.3)}
.sun-hud__grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}
.sun-hud__cell{padding:5px 6px;border-radius:4px;background:rgba(120,78,42,.09);border:1px dashed rgba(140,90,50,.35);text-align:center;line-height:1.3}
.sun-hud__cell b{display:block;font-size:14px;font-weight:800;font-variant-numeric:tabular-nums;color:#3a2618}
.sun-hud__cell span{font-size:9.5px;opacity:.66;letter-spacing:.06em}
.sun-hud__bars{display:grid;gap:6px;margin-top:9px}
.sun-hud__bar{height:8px;border-radius:999px;background:rgba(120,78,42,.18);overflow:hidden}
.sun-hud__bar i{display:block;height:100%;width:0;border-radius:999px;transition:width .1s linear}
.sun-hud__bar--energy i{background:linear-gradient(90deg,#22a6b0,#62dcd2)}
.sun-hud__bar--energy.is-boost i{background:linear-gradient(90deg,#f0a63c,#ffe27a)}
.sun-hud__bar--energy.is-lock i{background:linear-gradient(90deg,#8a5a4a,#c98a6a)}
.sun-hud__hull{display:flex;gap:5px;margin-top:7px;align-items:center}
.sun-hud__hull b{width:18px;height:8px;border-radius:3px;background:#1c8f86;box-shadow:0 0 0 1px rgba(255,255,255,.4) inset}
.sun-hud__hull b.is-off{background:rgba(120,78,42,.2);box-shadow:none}
.sun-hud__hull span{margin-left:auto;font-size:10px;opacity:.62;letter-spacing:.06em}
.sun-hud__keys{margin:9px 0 0;font-size:10px;line-height:1.55;opacity:.7;letter-spacing:.02em}
.sun-float{position:fixed;left:50%;top:34%;transform:translate(-50%,0);z-index:17;pointer-events:none;
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-weight:900;font-size:24px;
  letter-spacing:.06em;color:#fff3da;text-shadow:0 2px 0 rgba(90,40,10,.7),0 4px 14px rgba(20,8,0,.45);opacity:0;transition:opacity .14s;white-space:nowrap}
.sun-float.is-show{opacity:1}
.sun-flash{position:fixed;inset:0;z-index:15;pointer-events:none;opacity:0;transition:opacity .12s;
  background:radial-gradient(circle at 50% 50%,transparent 42%,rgba(230,90,60,.42) 100%)}
.sun-card{position:fixed;inset:0;z-index:26;display:grid;place-items:center;background:rgba(24,14,6,.44);
  backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);opacity:0;pointer-events:none;transition:opacity .35s;
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}
.sun-card.is-show{opacity:1;pointer-events:auto}
.sun-card__box{position:relative;width:min(392px,calc(100vw - 40px));padding:24px 24px 20px;border-radius:6px;text-align:center;
  background:linear-gradient(180deg,#fff6df,#ffeccd);border:2px solid rgba(160,104,58,.55);
  box-shadow:0 24px 60px rgba(20,10,2,.5),inset 0 0 0 2px rgba(255,255,255,.5);color:#3a2618;
  transform:translateY(14px) rotate(-0.5deg) scale(.96);transition:transform .35s}
.sun-card__box::before,.sun-card__box::after{content:"";position:absolute;top:50%;width:20px;height:20px;margin-top:-10px;border-radius:50%;background:rgba(30,16,6,.82);box-shadow:inset 0 0 0 2px rgba(180,120,70,.4)}
.sun-card__box::before{left:-11px}.sun-card__box::after{right:-11px}
.sun-card.is-show .sun-card__box{transform:translateY(0) rotate(-0.5deg)}
.sun-card__box h3{margin:0;font-size:27px;font-weight:900;letter-spacing:.1em;color:#c6431f}
.sun-card__box p{margin:8px 0 14px;font-size:12.5px;letter-spacing:.05em;opacity:.82}
.sun-card__grid{display:grid;grid-template-columns:repeat(2,1fr);gap:7px;margin-bottom:16px}
.sun-card__grid div{padding:8px 10px;border-radius:4px;background:rgba(120,78,42,.09);border:1px dashed rgba(140,90,50,.34);font-size:12px;text-align:left;
  display:flex;justify-content:space-between;align-items:baseline;color:#5a3d26}
.sun-card__grid b{font-size:16px;font-weight:800;color:#3a2618;font-variant-numeric:tabular-nums}
.sun-card__actions{display:flex;justify-content:center;gap:10px}
.sun-card__actions button{appearance:none;border:1.5px solid rgba(120,76,42,.5);background:rgba(255,255,255,.55);
  color:#4a3020;font:inherit;font-size:13px;font-weight:800;padding:9px 18px;border-radius:999px;cursor:pointer;letter-spacing:.04em}
.sun-card__actions button.primary{background:linear-gradient(135deg,#ff8a5b,#ef5a3c);color:#fff8e7;border-color:transparent;box-shadow:0 6px 16px rgba(239,90,60,.4)}
.sun-toast{position:fixed;left:50%;top:74px;transform:translate(-50%,-10px);z-index:27;max-width:min(660px,calc(100vw - 40px));
  padding:10px 20px;border-radius:999px;background:rgba(40,24,12,.88);border:1px solid rgba(255,214,140,.55);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-size:12.5px;font-weight:700;letter-spacing:.05em;text-align:center;
  color:#ffe9bd;opacity:0;pointer-events:none;transition:opacity .3s,transform .3s}
.sun-toast.is-show{opacity:1;transform:translate(-50%,0)}
@media(max-width:820px){.sun-hud{left:10px;top:10px;width:210px;padding:9px 11px 8px}.sun-hud__score{font-size:21px}.sun-float{font-size:19px}}
`;

export function createSunChaseHud({ onRetry, onExit } = {}) {
  if (!document.getElementById('sun-ui-css')) {
    const st = document.createElement('style');
    st.id = 'sun-ui-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  const hud = document.createElement('div');
  hud.className = 'sun-hud';
  hud.innerHTML = `
    <div class="sun-hud__row">
      <span class="sun-hud__title">🌅 逐晖航线 · SUNWAKE</span>
      <span class="sun-hud__combo" data-combo>×1</span>
    </div>
    <div class="sun-hud__row" style="margin-top:3px">
      <span class="sun-hud__score" data-score>0</span>
      <span style="font-size:10px;opacity:.7">最高 <b data-best>0</b></span>
    </div>
    <div class="sun-hud__grid">
      <div class="sun-hud__cell"><b data-lap>1 / 3</b><span>圈数</span></div>
      <div class="sun-hud__cell"><b data-gates>0 / 30</b><span>穿环</span></div>
      <div class="sun-hud__cell"><b data-cores>0 / 3</b><span>日核</span></div>
    </div>
    <div class="sun-hud__bars">
      <div class="sun-hud__bar sun-hud__bar--energy" data-energy-bar><i data-energy></i></div>
    </div>
    <div class="sun-hud__hull" data-hull><b></b><b></b><b></b><span>机体</span></div>
    <p class="sun-hud__keys">A/D 或 ←/→ 转向 · 按住 空格/Shift/左键 冲刺<br>穿青环蓄能 · 冲刺撞碎红礁 · 集日核 · R 返回海滩</p>
  `;
  document.body.appendChild(hud);

  const floatEl = document.createElement('div');
  floatEl.className = 'sun-float';
  document.body.appendChild(floatEl);

  const flashEl = document.createElement('div');
  flashEl.className = 'sun-flash';
  document.body.appendChild(flashEl);

  const toastEl = document.createElement('div');
  toastEl.className = 'sun-toast';
  document.body.appendChild(toastEl);

  const card = document.createElement('div');
  card.className = 'sun-card';
  card.innerHTML = `
    <div class="sun-card__box">
      <h3 data-title>航程完成</h3>
      <p data-sub></p>
      <div class="sun-card__grid">
        <div><span>总分</span><b data-total>0</b></div>
        <div><span>用时</span><b data-time>0s</b></div>
        <div><span>穿环</span><b data-gp>0 / 30</b></div>
        <div><span>最高连击</span><b data-mc>0</b></div>
        <div><span>日核</span><b data-cr>0 / 3</b></div>
        <div><span>最高分</span><b data-best2>0</b></div>
      </div>
      <div class="sun-card__actions">
        <button class="primary" data-retry>再来一局</button>
        <button data-exit>返回园区</button>
      </div>
    </div>
  `;
  document.body.appendChild(card);

  const $ = (sel, root = hud) => root.querySelector(sel);
  const els = {
    combo: $('[data-combo]'),
    score: $('[data-score]'),
    best: $('[data-best]'),
    lap: $('[data-lap]'),
    gates: $('[data-gates]'),
    cores: $('[data-cores]'),
    energyBar: $('[data-energy-bar]'),
    energy: $('[data-energy]'),
    hull: $('[data-hull]'),
    hullPips: [...hud.querySelectorAll('[data-hull] b')],
  };
  const cardEls = {
    title: $('[data-title]', card), sub: $('[data-sub]', card),
    total: $('[data-total]', card), time: $('[data-time]', card),
    gp: $('[data-gp]', card), mc: $('[data-mc]', card),
    cr: $('[data-cr]', card), best2: $('[data-best2]', card),
  };

  card.querySelector('[data-retry]').addEventListener('click', () => { hideCard(); onRetry?.(); });
  card.querySelector('[data-exit]').addEventListener('click', () => { hideCard(); onExit?.(); });

  let floatTimer = 0;
  let toastTimer = 0;

  function show() { hud.classList.add('is-show'); }
  function hide() { hud.classList.remove('is-show'); hideCard(); floatEl.classList.remove('is-show'); }

  function showToast(msg, ms = 3200) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), ms);
  }

  function floatText(text, color = '#fffbe6') {
    floatEl.textContent = text;
    floatEl.style.color = color;
    floatEl.classList.add('is-show');
    floatEl.style.transform = 'translate(-50%, -8px) scale(1.06)';
    clearTimeout(floatTimer);
    floatTimer = setTimeout(() => {
      floatEl.classList.remove('is-show');
      floatEl.style.transform = 'translate(-50%, 0) scale(1)';
    }, 900);
  }

  function flashHit(strength) {
    flashEl.style.opacity = String(Math.min(1, strength));
    requestAnimationFrame(() => requestAnimationFrame(() => { flashEl.style.opacity = '0'; }));
  }

  let sunCourseLen = 1;
  function setCourseLen(len) { sunCourseLen = Math.max(1, len || 1); }

  function update(state, best) {
    if (!state) return;
    els.score.textContent = Math.round(state.score).toLocaleString();
    els.combo.textContent = `×${(1 + Math.min(1.5, Math.max(0, state.combo - 1) * 0.1)).toFixed(1)}${state.combo > 1 ? ` 连击 ${state.combo}` : ''}`;
    els.combo.classList.toggle('is-hot', state.combo >= 3);
    els.best.textContent = Math.round(best || 0).toLocaleString();
    els.lap.textContent = `${Math.min(SUN.laps, Math.max(1, Math.floor(state.dist / sunCourseLen) + 1))} / ${SUN.laps}`;
    els.gates.textContent = `${state.gatesPassed} / ${state.gatesTotal}`;
    els.cores.textContent = `${state.cores} / ${SUN.laps}`;
    els.energy.style.width = `${Math.round((state.energy / SUN.energyMax) * 100)}%`;
    els.energyBar.classList.toggle('is-boost', !!state.boosting);
    els.energyBar.classList.toggle('is-lock', !!state.boostLocked);
    els.hullPips.forEach((p, i) => p.classList.toggle('is-off', i >= state.hull));
  }

  function showCard(result, best) {
    if (!result) return;
    const ok = result.success;
    cardEls.title.textContent = ok ? (result.cores >= SUN.laps ? '三日同辉' : '航程完成') : '信号中断';
    cardEls.sub.textContent = ok
      ? (result.bonus ? `集齐 3 枚日核 · 额外 +${SUN.allCoresBonus.toLocaleString()}` : `完成 ${SUN.laps} 圈逐晖航线`)
      : '机体耗尽，坠入浅滩';
    cardEls.total.textContent = Math.round(result.total).toLocaleString();
    cardEls.time.textContent = `${result.time.toFixed(1)} s`;
    cardEls.gp.textContent = `${result.gatesPassed} / ${result.gatesTotal}`;
    cardEls.mc.textContent = `×${result.maxCombo}`;
    cardEls.cr.textContent = `${result.cores} / ${SUN.laps}`;
    cardEls.best2.textContent = Math.round(best || result.total).toLocaleString();
    card.classList.add('is-show');
  }

  function hideCard() { card.classList.remove('is-show'); }

  return { element: hud, show, hide, update, showCard, hideCard, showToast, floatText, flashHit, setCourseLen };
}
