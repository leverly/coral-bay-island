import './flight.css';
import { ROLL_COST } from './sim.js';
import { ISLES } from './geography.js';

const skills = {
  roll: ['空格','翻滚','M4 14 12 5l8 9-8-4z M5 20l7-4 7 4'],
  missile: ['E','导弹','M5 15 14 6l6-2-2 6-9 9-1-3z M5 19l-2 2 M13 8l3 3'],
  burn: ['Shift','加力','M12 2 6 13h5l-1 9 8-13h-5z'],
};
const keys = { Space:'roll', KeyE:'missile', KeyK:'missile', KeyP:'pause', Escape:'pause', KeyR:'retry', KeyM:'audio', KeyH:'help' };
const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
const btn = (action,text) => `<button type="button" data-action="${action}">${text}</button>`;
const tally = n => String(n).padStart(2,'0');
const goals = [s=>`渡轮过港 ${s.progress}/2`,s=>`信标 ${s.progress}/2 · ${Math.ceil(38-s.time)}s`,
  s=>`峡谷王牌 ${Math.ceil((s.enemies.find(e=>e.role==='ace')?.hp||0)/3.9)}%`,
  s=>`${s.progress<3?`风门 ${s.progress}/3`:'击破领航机'} · ${Math.ceil(52-s.time)}s`,
  s=>s.boss.enraged?`核心 ${Math.ceil(s.boss.hp/s.boss.maxHp*100)}%`:`摧毁部件 ${s.progress}/2`];

export function createControls(canvas,command,unlock) {
  const ui=document.createElement('div');
  ui.className='sortie';
  const touch=matchMedia('(pointer:coarse)').matches;
  ui.innerHTML=`<header class="battle-top">
    <div class="battle-name"><strong></strong><span></span></div>
    <div class="battle-score"><b></b><span></span></div>
    <nav>${btn('audio','音效')}${btn('help','操作')}${btn('pause','暂停')}<a href="./">返岛</a></nav>
  </header>
  <div class="battle-health"><b>海隼</b><span><i></i></span><em></em></div>
  <div class="battle-stick"><i></i></div>
  <div class="battle-keys">${Object.entries(skills).map(([action,[key,label,path]])=>
    `<button data-skill="${action}">${icon(path)}<b>${label}</b><kbd>${key}</kbd><small></small></button>`).join('')}
    <button class="battle-fire">开火</button></div>
  <div class="battle-hint"></div>
  <div class="battle-overlay" hidden><section></section></div>`;
  document.body.appendChild(ui);
  const find=selector=>ui.querySelector(selector);
  const hint=find('.battle-hint'), overlay=find('.battle-overlay'), stick=find('.battle-stick');
  const buttons=Array.from(ui.querySelectorAll('[data-skill]'));
  const down=new Set(), queued=new Set();
  let fireId=null, moveId=null, burnId=null, ax=0, az=0, tap=false, aim=null, until=0;
  function center() {
    moveId=null; ax=az=0; stick.firstChild.style.transform='';
  }
  function reset() {
    down.clear(); queued.clear(); center(); burnId=fireId=null; tap=false; aim=null;
    find('.battle-fire').classList.remove('on');
  }
  function pulse(action) {
    if (action in skills) queued.add(action);
    else command(action);
  }
  window.addEventListener('keydown',e=>{
    if (e.metaKey||e.ctrlKey||e.altKey) return;
    const k=e.code;
    if (!(keys[k]||['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyJ','ShiftLeft','ShiftRight','KeyQ','Enter'].includes(k))) return;
    if (k==='Enter' && e.target.closest('a,button')) return;
    e.preventDefault(); if(e.repeat)return;
    unlock();
    if (keys[k]) pulse(keys[k]);
    else if (k==='Enter') command('enter');
    else { down.add(k); if(k==='KeyJ') tap=true; }
  });
  window.addEventListener('keyup',e=>down.delete(e.code));
  window.addEventListener('blur',()=>{reset();command('blur');});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){reset();command('blur');}});
  ui.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');
    if(b) { b.blur(); command(b.dataset.action); }
  });
  window.addEventListener('pointerdown',unlock,{passive:true});
  for(const b of buttons) {
    if(b.dataset.skill==='burn') {
      bind(b,e=>{burnId=e.pointerId;},null,e=>{if(burnId===e.pointerId)burnId=null;});
      continue;
    }
    b.addEventListener('pointerdown',e=>{ e.preventDefault(); queued.add(b.dataset.skill); });
    b.addEventListener('click',e=>{ if(!e.detail && e.pointerType!=='touch') queued.add(b.dataset.skill); });
  }
  function bind(el,start,move,release) {
    el.addEventListener('pointerdown',e=>{
      if(start(e)===false) return;
      el.setPointerCapture(e.pointerId); move?.(e); e.preventDefault();
    });
    if(move) el.addEventListener('pointermove',move);
    for(const name of ['lostpointercapture','pointercancel','pointerup']) el.addEventListener(name,release);
  }
  bind(stick,e=>{if(moveId!==null)return false; moveId=e.pointerId;},e=>{
    if(moveId!==e.pointerId)return;
    const b=stick.getBoundingClientRect(), r=b.width*0.34;
    const x=e.clientX-b.left-b.width/2, z=e.clientY-b.top-b.height/2;
    const len=Math.hypot(x,z), k=Math.max(0,Math.min(1,(len/r-0.09)/0.91))/Math.max(1,len);
    ax=x*k;az=z*k;stick.firstChild.style.transform=`translate(${ax*r}px,${az*r}px)`;
  },e=>{if(moveId===e.pointerId)center();});
  const fire=find('.battle-fire');
  bind(fire,e=>{fireId=e.pointerId; tap=true; fire.classList.add('on');},null,e=>{
    if(e.pointerId===fireId){fireId=null;fire.classList.remove('on');}
  });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('mousedown',e=>{if(e.button===2)queued.add('missile');});
  bind(canvas,e=>{
    if(e.button!==0 || !overlay.hidden) return false;
    fireId=e.pointerId; tap=true;
  },e=>{
    if(fireId===e.pointerId) aim={x:e.clientX,y:e.clientY};
  },e=>{if(fireId===e.pointerId){fireId=null;aim=null;}});
  canvas.addEventListener('pointerleave',()=>{if(fireId===null)aim=null;});
  function sample(unproject) {
    const held=(a,b)=>down.has(a)||down.has(b);
    const input={x:ax||held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),
      z:az||held('KeyS','ArrowDown')-held('KeyW','ArrowUp'),
      gun:tap||fireId!==null||down.has('KeyJ'),aim:aim?unproject(aim):null,
      roll:queued.has('roll'),missile:queued.has('missile'),burn:burnId!==null||held('ShiftLeft','ShiftRight'),
      brake:down.has('KeyQ')||(moveId!==null&&Math.hypot(ax,az)<.5)};
    tap=false;queued.clear();return input;
  }
  function notify(text,seconds=2.2) {
    hint.textContent=text; until=performance.now()+seconds*1000;
  }
  function modal(type,s,record) {
    reset(); overlay.hidden=!type;
    if(!type)return;
    const finished=type==='won'||type==='lost';
    const title=finished?s.cause:type==='help'?'飞行与反击':'战斗暂停';
    const help=touch?'左摇杆指向航向，轻推急转。按住开火向前扫射，或直接在目标处按住拖动。':'WASD / 方向键指向航向，J 开火；或按住鼠标左键引导机头并开火。Shift 加力，Q 减速急转。';
    const retry=btn('retry','重试本关');
    const proceed=s.sector===4?btn('campaign','再战五岛'):btn('next',`下一站 · ${ISLES[s.sector+1].name}`);
    overlay.firstElementChild.innerHTML=`<small>${ISLES[s.sector].name}　/　${tally(s.sector+1)} · ${s.mission[0]}</small><h2>${title}</h2>
      <p>${s.mission[1]}</p>
      ${finished?`<strong>${s.score.toLocaleString()} 分</strong><p>击破 ${s.kills}　完美翻滚 ${s.perfects}　纪录 ${record.toLocaleString()}</p>`:
        `<p>${help}</p><p>机头对准敌人，锁定环合拢时${touch?'点导弹':'按 E / 右键发射'}。${touch?'点翻滚':'空格翻滚'}躲弹，同时指向反方向快速回身。擦过攻击会触发慢镜、返还能量并强化反击。</p>`}
      <footer>${finished?type==='won'?proceed+retry:retry:btn('pause','继续战斗')+retry}${btn('motion',s.reduced?'开启震动':'减少震动')}<a href="./">返回五岛</a></footer>`;
  }
  function sync(s,muted) {
    const set=(q,text)=>{const n=find(q);if(n.textContent!==text)n.textContent=text;};
    set('.battle-name strong',ISLES[s.sector].name);
    set('.battle-name span',goals[s.sector](s));
    set('.battle-score b',String(s.score).padStart(6,'0'));
    set('.battle-score span',s.combo>1?`${s.combo} 连击 ×${Math.min(6,s.combo)}`:`击破 ${s.kills}`);
    set('.battle-health em',`${s.player.hp}%`);
    set('[data-action=audio]',muted?'静音':'音效');
    find('.battle-health i').style.width=`${s.player.hp}%`;
    ui.classList.toggle('critical',s.player.hp<=30);
    for (const b of buttons) {
      const key=b.dataset.skill,p=s.player;
      const cd=key==='burn'?0:key==='roll'?Math.max(p.rollCd,(ROLL_COST-p.boost)/.21):p.missileCd;
      const ready=key==='burn'?p.boost:key==='roll'?Math.max(0,1-cd/.89):cd?0:s.lock;
      b.classList.toggle('charging',cd>0);
      b.classList.toggle('on',key==='missile'?s.lock>=1&&!cd:key==='burn'?p.burning:p.roll>0);
      b.style.setProperty('--ready',`${ready*100}%`);
      const text=cd>0?cd.toFixed(1):'';
      if(b.lastElementChild.textContent!==text)b.lastElementChild.textContent=text;
    }
    hint.hidden=performance.now()>until || !overlay.hidden;
  }
  return { touch, reset, sample, sync, modal, notify, pointer:()=>aim };
}
