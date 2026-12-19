/* ================================================================== */
/*  昼夜/酒店睡眠 HUD                                                     */
/* ================================================================== */

const CSS = `
.day-night-hud{position:fixed;left:50%;top:18px;z-index:24;transform:translate(-50%,-12px);display:flex;align-items:center;gap:9px;padding:8px 13px;border:1px solid rgba(170,220,255,.28);border-radius:999px;background:rgba(8,24,42,.72);box-shadow:0 8px 24px rgba(0,0,0,.22);backdrop-filter:blur(10px);color:#eaf8ff;font:700 12px/1.2 "PingFang SC","Hiragino Sans GB",sans-serif;letter-spacing:.08em;opacity:0;pointer-events:none;transition:opacity .28s,transform .28s}.day-night-hud.is-show{opacity:1;transform:translate(-50%,0)}.day-night-hud.is-night{border-color:rgba(255,197,112,.55);color:#ffe7bb}.day-night-hud.is-sleeping{border-color:rgba(157,224,255,.62);color:#d7f4ff}.day-night-hud__icon{font-size:16px}.day-night-hud__text{white-space:nowrap}
@media(max-width:600px){.day-night-hud{top:12px;font-size:11px;padding:7px 10px}}
`;

function ensureStyle() {
  if (document.getElementById('day-night-hud-style')) return;
  const style = document.createElement('style');
  style.id = 'day-night-hud-style';
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function createDayNightHud() {
  ensureStyle();
  const element = document.createElement('div');
  element.className = 'day-night-hud';
  element.innerHTML = '<span class="day-night-hud__icon"></span><span class="day-night-hud__text"></span>';
  document.body.appendChild(element);
  const icon = element.querySelector('.day-night-hud__icon');
  const text = element.querySelector('.day-night-hud__text');

  function set({ phase = 'day', remaining = 0 } = {}) {
    if (phase === 'sleeping') {
      element.className = 'day-night-hud is-show is-sleeping';
      icon.textContent = '🛏️';
      text.textContent = `酒店睡眠 · ${Math.ceil(remaining)} 秒后天亮`;
    } else if (phase === 'night') {
      element.className = 'day-night-hud is-show is-night';
      icon.textContent = '🌙';
      text.textContent = '夜间 · 请回酒店睡觉';
    } else {
      element.className = 'day-night-hud';
      icon.textContent = '☀️';
      text.textContent = `${Math.ceil(remaining)} 秒后入夜`;
    }
  }

  function show(visible = true) {
    element.classList.toggle('is-show', !!visible);
  }

  return { element, set, show };
}
