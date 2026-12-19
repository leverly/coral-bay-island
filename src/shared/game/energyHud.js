/* ================================================================== */
/*  体力角标：五格行走能量，保持轻量且不遮挡第一人称视野                   */
/* ================================================================== */

const CSS = `
.energy-chip{position:fixed;top:56px;left:16px;z-index:18;display:flex;align-items:center;gap:8px;
  padding:7px 11px 7px 9px;border-radius:999px;background:rgba(32,22,14,.72);
  border:1.5px solid rgba(156,235,177,.5);box-shadow:0 6px 18px rgba(8,4,0,.32),inset 0 0 0 1px rgba(255,255,255,.08);
  color:#e5ffeb;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  font-size:11px;font-weight:800;letter-spacing:.08em;line-height:1;opacity:0;
  transform:translateX(-10px);pointer-events:none;transition:opacity .35s,transform .35s,background .2s,border-color .2s}
.energy-chip.is-show{opacity:1;transform:none}
.energy-chip__icon{font-size:13px;line-height:1}
.energy-chip__bars{display:flex;gap:3px;align-items:center}
.energy-chip__bar{width:13px;height:7px;border-radius:999px;background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);transition:background .2s,box-shadow .2s,opacity .2s}
.energy-chip__bar.is-on{background:linear-gradient(90deg,#9affb2,#43d889);box-shadow:0 0 8px rgba(88,234,147,.38),inset 0 0 0 1px rgba(255,255,255,.3)}
.energy-chip__count{font-size:11px;color:#bfffc9;min-width:2.5ch;font-variant-numeric:tabular-nums}
.energy-chip.is-low{border-color:rgba(255,205,111,.72);color:#ffe7ad}
.energy-chip.is-low .energy-chip__bar.is-on{background:linear-gradient(90deg,#ffd166,#f59e0b);box-shadow:0 0 8px rgba(255,180,70,.36)}
.energy-chip.is-empty{border-color:rgba(255,145,125,.74);background:rgba(92,28,24,.82);color:#ffd1c6}
.energy-chip.is-empty .energy-chip__count{color:#ffb3a8}
.energy-chip.is-warn{animation:energy-pulse .55s ease}
@keyframes energy-pulse{0%,100%{transform:none}45%{transform:scale(1.07)} }
@media(max-width:640px){.energy-chip{top:48px;left:8px;padding:6px 9px 6px 7px}.energy-chip__bar{width:11px;height:6px}}
body.home-open .energy-chip{opacity:0;pointer-events:none}
`;

export function createEnergyHud() {
  if (!document.getElementById('energy-ui-css')) {
    const style = document.createElement('style');
    style.id = 'energy-ui-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const el = document.createElement('div');
  el.className = 'energy-chip';
  el.setAttribute('aria-label', '行走体力');
  el.innerHTML = `
    <span class="energy-chip__icon" aria-hidden="true">⚡</span>
    <span class="energy-chip__bars" aria-hidden="true">
      ${Array.from({ length: 5 }, () => '<i class="energy-chip__bar"></i>').join('')}
    </span>
    <b class="energy-chip__count" data-energy>5/5</b>
  `;
  document.body.appendChild(el);
  const bars = [...el.querySelectorAll('.energy-chip__bar')];
  const count = el.querySelector('[data-energy]');
  let warnTimer = 0;

  function set(value, max = 5) {
    const energy = Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));
    bars.forEach((bar, i) => bar.classList.toggle('is-on', i < energy));
    count.textContent = `${energy}/${max}`;
    el.classList.toggle('is-low', energy > 0 && energy <= 1);
    el.classList.toggle('is-empty', energy <= 0);
  }
  function show(value = true) { el.classList.toggle('is-show', !!value); }
  function warn() {
    el.classList.remove('is-warn');
    void el.offsetWidth;
    el.classList.add('is-warn');
    clearTimeout(warnTimer);
    warnTimer = setTimeout(() => el.classList.remove('is-warn'), 700);
  }

  return { element: el, set, show, warn };
}
