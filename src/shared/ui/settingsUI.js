/* ================================================================== */
/*  设置面板（复古游乐园票券风）：                                      */
/*  时段切换 / 画质 / 音量 / 鼠标灵敏度 / 重置存档                       */
/*  - 默认隐藏，按 P 打开，Esc 关闭；URL ?time= 仍可直接指定时段         */
/* ================================================================== */

const CSS = `
.ticket-ui{position:fixed;inset:0;z-index:40;display:grid;place-items:center;pointer-events:none;opacity:0;transition:opacity .22s}
.ticket-ui.is-open{opacity:1;pointer-events:auto}
.ticket-ui__dim{position:absolute;inset:0;background:radial-gradient(circle at 50% 40%,rgba(20,40,64,.34),rgba(6,18,34,.62))}
.ticket-ui__card{position:relative;box-sizing:border-box;width:min(430px,calc(100vw - 36px));padding:26px 26px 22px;
  background:linear-gradient(180deg,#fff6df 0%,#ffeccd 100%);color:#3a2618;
  border-radius:6px;box-shadow:0 24px 60px rgba(4,14,28,.5),inset 0 0 0 2px rgba(180,120,70,.35);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  transform:translateY(10px) rotate(-0.4deg);transition:transform .22s}
.ticket-ui.is-open .ticket-ui__card{transform:translateY(0) rotate(-0.4deg)}
.ticket-ui__card::before,.ticket-ui__card::after{content:"";position:absolute;top:50%;width:22px;height:22px;margin-top:-11px;border-radius:50%;background:rgba(6,18,34,.82);box-shadow:inset 0 0 0 2px rgba(180,120,70,.35)}
.ticket-ui__card::before{left:-11px}
.ticket-ui__card::after{right:-11px}
.ticket-ui__head{display:flex;align-items:baseline;justify-content:space-between;border-bottom:2px dashed rgba(140,90,50,.45);padding-bottom:10px;margin-bottom:14px}
.ticket-ui__head b{font-size:20px;letter-spacing:.14em;font-weight:800}
.ticket-ui__head span{font-size:11px;letter-spacing:.16em;opacity:.62;text-transform:uppercase}
.ticket-ui__row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:9px 0}
.ticket-ui__row label{font-size:13px;font-weight:700;letter-spacing:.06em}
.ticket-ui__seg{display:flex;gap:6px}
.ticket-ui__seg button{appearance:none;border:1.5px solid rgba(120,76,42,.5);background:rgba(255,255,255,.5);color:#4a3020;
  font:inherit;font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;cursor:pointer;letter-spacing:.04em;transition:all .15s}
.ticket-ui__seg button.is-on{background:linear-gradient(135deg,#ff8a5b,#f05a3d);color:#fff8e7;border-color:transparent;box-shadow:0 4px 12px rgba(240,90,61,.4)}
.ticket-ui__range{display:flex;align-items:center;gap:10px;min-width:190px}
.ticket-ui__range input{flex:1;accent-color:#f05a3d}
.ticket-ui__range input:disabled{opacity:.45}
@media(max-height:450px){.ticket-ui__card{max-height:94dvh;overflow-y:auto;padding:12px 20px}
  .ticket-ui__row{padding:4px 0}.ticket-ui__head{margin-bottom:4px}.ticket-ui__foot{margin-top:4px}}
@media(max-width:380px){.ticket-ui__card{padding:18px 14px}.ticket-ui__range{min-width:0;flex:1}.ticket-ui__range input{min-width:0}}
.ticket-ui__range output{min-width:38px;text-align:right;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}
.ticket-ui__foot{display:flex;justify-content:space-between;align-items:center;margin-top:16px;border-top:2px dashed rgba(140,90,50,.45);padding-top:14px}
.ticket-ui__keys{font-size:10.5px;letter-spacing:.06em;opacity:.62;line-height:1.6}
.ticket-ui__close{appearance:none;border:0;background:#3a2618;color:#fff3da;font:inherit;font-size:12.5px;font-weight:700;letter-spacing:.08em;padding:9px 20px;border-radius:999px;cursor:pointer}
.ticket-ui__hint{position:fixed;right:16px;bottom:16px;z-index:17;padding:6px 12px;border-radius:999px;
  background:rgba(20,38,58,.55);color:#fff4dd;border:1px solid rgba(255,255,255,.22);backdrop-filter:blur(10px);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-size:11px;letter-spacing:.06em;
  opacity:0;transition:opacity .5s;pointer-events:none}
.ticket-ui__hint.is-show{opacity:.85}
.ticket-toast{position:fixed;left:50%;bottom:60px;transform:translate(-50%,8px);z-index:39;padding:9px 22px;border-radius:999px;
  background:rgba(14,32,52,.82);color:#ffe9bd;border:1px solid rgba(255,220,160,.4);backdrop-filter:blur(10px);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;font-size:12.5px;letter-spacing:.1em;
  opacity:0;transition:opacity .25s,transform .25s;pointer-events:none;white-space:nowrap}
.ticket-toast{max-width:min(88vw,680px);width:max-content;box-sizing:border-box;text-align:center;line-height:1.5;white-space:normal}
@media (pointer:coarse){.mode-riding .ticket-toast{bottom:auto;top:calc(50px + env(safe-area-inset-top));font-size:12px;padding:7px 13px}}
.ride-gauge{position:fixed;left:50%;top:calc(17px + env(safe-area-inset-top));transform:translateX(-50%);z-index:38;
  background:#0a253ada;color:#fff5d9;border:1px solid #ffe8b06b;box-shadow:0 3px 14px #06172e22;
  border-radius:16px;padding:6px 14px;font:600 13px/1.25 "PingFang SC",sans-serif;font-variant-numeric:tabular-nums;white-space:pre;pointer-events:none}
@media(max-width:650px){.ride-gauge{top:calc(76px + env(safe-area-inset-top));font-size:11px;padding:5px 9px;max-width:92vw;box-sizing:border-box;white-space:normal;text-align:center}
  .mode-riding .ticket-toast{top:calc(111px + env(safe-area-inset-top));bottom:auto}}
.ticket-toast.is-show{opacity:1;transform:translate(-50%,0)}
@media (prefers-reduced-motion: reduce){.ticket-ui,.ticket-ui__card{transition:none}}
`;

export function createSettingsUI({ atmosphere, onVolume, onSensitivity, onQuality, onMusic } = {}) {
  if (!document.getElementById('ticket-ui-css')) {
    const st = document.createElement('style');
    st.id = 'ticket-ui-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  const root = document.createElement('div');
  root.className = 'ticket-ui';
  root.innerHTML = `
    <div class="ticket-ui__dim"></div>
    <div class="ticket-ui__card" role="dialog" aria-label="设置">
      <div class="ticket-ui__head"><b>五岛世界 · 设置</b><span>Five Isles</span></div>
      <div class="ticket-ui__row">
        <label>画质</label>
        <div class="ticket-ui__seg" data-quality>
          <button data-q="high">高</button>
          <button data-q="low">流畅</button>
        </div>
      </div>
      <div class="ticket-ui__row">
        <label>背景音乐</label>
        <div class="ticket-ui__seg" data-music>
          <button data-m="on" class="is-on">开</button>
          <button data-m="off">关</button>
        </div>
      </div>
      <div class="ticket-ui__row">
        <label>音乐音量</label>
        <div class="ticket-ui__range">
          <input type="range" min="0" max="100" value="85" data-music-volume aria-label="音乐音量">
          <output data-music-volume-out>85</output>
        </div>
      </div>
      <div class="ticket-ui__row">
        <label>总音量</label>
        <div class="ticket-ui__range">
          <input type="range" min="0" max="100" value="80" data-volume aria-label="总音量">
          <output data-volume-out>80</output>
        </div>
      </div>
      <div class="ticket-ui__row">
        <label>鼠标灵敏度</label>
        <div class="ticket-ui__range">
          <input type="range" min="40" max="180" value="100" data-sens aria-label="鼠标灵敏度">
          <output data-sens-out>1.0×</output>
        </div>
      </div>
      <div class="ticket-ui__foot">
        <div class="ticket-ui__keys">P 设置 · M 星图换岛<br>Esc 释放鼠标 · R 结束骑乘</div>
        <button class="ticket-ui__close" data-close>继续游玩</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const toast = document.createElement('div');
  toast.className = 'ticket-toast';
  document.body.appendChild(toast);
  const gauge = document.createElement('div');
  gauge.className = 'ride-gauge';
  gauge.hidden = true;
  document.body.appendChild(gauge);
  function setGauge(value='') {
    if(gauge.textContent===value) return;
    gauge.textContent = value;
    gauge.hidden = !value;
  }
  let toastTimer = 0;
  function showToast(msg, ms = 1800) {
    toast.textContent = msg;
    toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-show'), ms);
  }

  const musicBtns = [...root.querySelectorAll('[data-music] button')];
  const musicVolume = root.querySelector('[data-music-volume]');
  const musicOut = root.querySelector('[data-music-volume-out]');
  const qualBtns = [...root.querySelectorAll('[data-quality] button')];
  const vol = root.querySelector('[data-volume]');
  const volOut = root.querySelector('[data-volume-out]');
  const sens = root.querySelector('[data-sens]');
  const sensOut = root.querySelector('[data-sens-out]');

  function syncTime() {}
  function open() {
    root.classList.add('is-open');
    showHint(false);
  }
  function close() { root.classList.remove('is-open'); }
  function toggle() { if (root.classList.contains('is-open')) close(); else open(); }
  function isOpen() { return root.classList.contains('is-open'); }

  function syncMusic(on) {
    musicBtns.forEach(b => b.classList.toggle('is-on', (b.dataset.m === 'on') === on));
    musicVolume.disabled = !on;
    musicOut.textContent = musicVolume.value;
    onMusic?.(on, Number(musicVolume.value) / 100);
  }
  musicBtns.forEach((b) => b.addEventListener('click', () => {
    const on = b.dataset.m === 'on';
    syncMusic(on);
    try { localStorage.setItem('coral-bay-music', on ? '1' : '0'); } catch { /* ignore */ }
  }));
  musicVolume.addEventListener('input', () => {
    syncMusic(!musicVolume.disabled);
    try { localStorage.setItem('coral-bay-music-volume', musicVolume.value); } catch { /* ignore */ }
  });
  qualBtns.forEach((b) => b.addEventListener('click', () => {
    qualBtns.forEach((x) => x.classList.toggle('is-on', x === b));
    onQuality?.(b.dataset.q);
  }));
  qualBtns[0].classList.add('is-on');
  vol.addEventListener('input', () => {
    volOut.textContent = vol.value;
    const v = +vol.value / 100;
    onVolume?.(v);
    try { localStorage.setItem('coral-bay-volume', String(v)); } catch { /* ignore */ }
  });
  sens.addEventListener('input', () => {
    const v = +sens.value / 100;
    sensOut.textContent = `${v.toFixed(1)}×`;
    onSensitivity?.(v);
    try { localStorage.setItem('coral-bay-sens', String(v)); } catch { /* ignore */ }
  });
  root.querySelector('[data-close]').addEventListener('click', close);
  root.querySelector('.ticket-ui__dim').addEventListener('click', close);

  // 恢复上次设置。首次进入也让实际音量与面板读数一致。
  let musicEnabled = true;
  try {
    const v = parseFloat(localStorage.getItem('coral-bay-volume'));
    if (!Number.isNaN(v)) vol.value = String(Math.round(v * 100));
    musicEnabled = localStorage.getItem('coral-bay-music') !== '0';
    const saved = localStorage.getItem('coral-bay-music-volume');
    if (saved !== null && Number.isFinite(Number(saved))) musicVolume.value = saved;
    const s = parseFloat(localStorage.getItem('coral-bay-sens'));
    if (!Number.isNaN(s)) { sens.value = String(Math.round(s * 100)); sensOut.textContent = `${s.toFixed(1)}×`; onSensitivity?.(s); }
  } catch { /* ignore */ }
  volOut.textContent = vol.value;
  onVolume?.(Number(vol.value) / 100);
  syncMusic(musicEnabled);

  // 角落小提示（教一次按键，几秒后淡出）
  const hint = document.createElement('div');
  hint.className = 'ticket-ui__hint';
  hint.textContent = 'P 设置';
  document.body.appendChild(hint);
  function showHint(v = true) { hint.classList.toggle('is-show', !!v); }
  setTimeout(() => showHint(true), 12000);
  setTimeout(() => showHint(false), 19000);

  return { element: root, open, close, toggle, isOpen, showToast, setGauge, syncTime, showHint };
}
