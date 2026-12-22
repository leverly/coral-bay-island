import { ISLANDS, ISLAND_BY_ID, islandProgress } from '../world/registry.js';
import './islandHome.css';

const pitches = {
  coral: '驾摩托艇冲出浪墙，再坐上过山车俯瞰整座海湾。',
  emerald: '穿过雨林吊桥，从瀑布顶端一路绳降到翡翠深潭。',
  cloudveil: '摇橹穿过两岸灯火，登上云阁，挑战峡谷走钢丝。',
  dream: '踏上星桥，穿过王城，乘浮鲸飞向双月。',
  neon: '驾驶翼艇穿越六道光环，在西岸发射火箭。',
};

export function createIslandHome({ getState, getCurrent, onEnter } = {}) {
  const root = document.createElement('div');
  root.className = 'ih';
  root.inert = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '五岛世界 · 选择海岛');
  root.innerHTML = `
    <div class="ih-art" aria-hidden="true">
      ${ISLANDS.map(({id}, i) => `<img src="./home/${id}.webp" alt="" fetchpriority="${i ? 'low' : 'high'}">`).join('')}
    </div>
    <header>
      <svg viewBox="0 0 66 52" aria-hidden="true" fill="currentColor">
        <circle cx="50" cy="12" r="9" fill="var(--gold)"/>
        <path d="M2 35 32 3 45 26 52 19 64 34 50 30 44 34 31 16 32 25 27 23 18 32Z M1 40Q17 29 37 36T66 36Q56 49 32 42T1 40 M10 46Q22 41 36 47L49 49Q34 53 25 49Z"/>
      </svg>
      <h1>五岛世界<small>FIVE ISLES</small></h1>
      <div class="ih-stats">已探索 <b data-visited></b> / 5　<span>◆</span> <b data-points></b> 点</div>
    </header>
    <main>
      <section aria-live="polite">
        <strong></strong><h2 data-pname></h2>
        <p></p><div class="ih-progress" data-pprog></div>
      </section>
      <div class="ih-actions">
        <button data-enter>即刻启程 <svg viewBox="0 0 30 20" fill="none" stroke="currentColor" stroke-width="3"><path d="M1 10H27M18 2l9 8-9 8"/></svg></button>
        <a href="?flight=1" data-flight>
          <svg viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><path d="M18 1l2.2 6 .9 7L34 24v3l-12.5-3-1 5 5 3v2L18 33l-7.5 1v-2l5-3-1-5L2 27v-3l12.9-10 .9-7Z"/></svg>
          掠海长空 <small>空战</small>
        </a>
      </div>
    </main>
    <footer>
      <div class="ih-nav">选择海岛 <i></i><span>1 – 5　切换　　 ENTER　启程</span>
        <button aria-label="上一座岛">‹</button><button aria-label="下一座岛">›</button>
      </div>
      <nav aria-label="直接进入海岛">
        ${ISLANDS.map(({id,name},i) => `
          <button class="ih-isle" data-isle="${id}" aria-label="进入${name}">
            <img src="./home/${id}.webp" alt="">
            <small>0${i+1}</small><em hidden>所在岛</em><b>${name}</b>
          </button>`).join('')}
      </nav>
    </footer>`;
  document.body.appendChild(root);
  const find = selector => root.querySelector(selector);
  const cards = [...root.querySelectorAll('[data-isle]')];
  const art = [...root.querySelectorAll('.ih-art img')];
  let activeId = 'coral';
  let openState = false;
  let entering = false;

  function refresh() {
    const state = getState?.() || {};
    const island = ISLAND_BY_ID[activeId];
    const {done, total} = islandProgress(activeId, state);
    const sport = island.sport;
    const current = getCurrent?.();
    find('[data-visited]').textContent = ISLANDS.filter(i => state.world?.visited?.[i.id]).length;
    find('[data-points]').textContent = Math.round(state.points || 0);
    find('strong').textContent = island.en;
    find('h2').textContent = island.name;
    root.classList.toggle('ih-long', island.name.length > 4);
    find('p').textContent = pitches[activeId];
    const price = sport && (state.world?.unlocked?.[sport.key] ? '免费重玩' : `${sport.cost} 点解锁`);
    find('[data-pprog]').textContent = `项目进度  ${done} / ${total}　·　${sport ? sport.name + '　' + price : '环岛竞速　3 圈挑战'}`;
    find('[data-enter]').setAttribute('aria-label', '即刻启程，进入' + island.name);
    cards.forEach((card, i) => {
      const selected = card.dataset.isle === activeId;
      card.classList.toggle('is-active', selected);
      card.setAttribute('aria-current', String(selected));
      card.querySelector('em').hidden = card.dataset.isle !== current;
      art[i].classList.toggle('is-active', selected);
    });
  }

  function select(id) {
    if (!ISLAND_BY_ID[id] || activeId === id || entering) return;
    activeId = id;
    refresh();
  }

  function cycle(step) {
    const index = ISLANDS.findIndex(i => i.id === activeId);
    select(ISLANDS[(index + step + ISLANDS.length) % ISLANDS.length].id);
  }

  function enter() {
    if (!openState || entering) return;
    entering = true;
    onEnter?.(activeId);
  }

  cards.forEach(card => {
    const activate = () => select(card.dataset.isle);
    card.onpointerenter = e => { if (e.pointerType === 'mouse') activate(); };
    card.onfocus = activate;
    card.onclick = () => { activate(); enter(); };
  });
  find('[data-enter]').onclick = enter;
  root.querySelectorAll('.ih-nav button').forEach((btn,i) => {
    btn.onclick = () => cycle(i ? 1 : -1);
  });
  window.addEventListener('keydown', e => {
    if (!openState || entering || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[1-5]$/.test(e.key)) select(ISLANDS[Number(e.key)-1].id);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') cycle(e.key === 'ArrowLeft' ? -1 : 1);
    else if (e.key === 'Enter' && !document.activeElement?.closest('a,.ih-nav button')) enter();
    else return;
    e.preventDefault();
  });

  function show() {
    if (openState) return;
    openState = true;
    entering = false;
    activeId = ISLAND_BY_ID[getCurrent?.()]?.id || 'coral';
    refresh();
    root.inert = false;
    root.classList.add('is-open');
    document.body.classList.add('home-open');
  }

  function hide() {
    openState = false;
    root.inert = true;
    root.classList.remove('is-open');
    document.body.classList.remove('home-open');
  }

  return {
    element: root, show, hide, refresh, select,
    resetEnter() { entering = false; },
    isOpen: () => openState,
    get selected() { return activeId; },
  };
}
