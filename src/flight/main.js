import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ISLES } from './geography.js';
import { createTheater } from './theater.js';
import { createSquadron } from './squadron.js';
import { createFlightSound } from './sound.js';
import { createControls } from './controls.js';
import { createEffects } from './effects.js';
import { createHud } from './hud.js';
import { createBattle, tick, STEP } from './sim.js';
import { clamp, distance } from './battle.js';

const canvas=document.getElementById('scene');
document.title='掠海长空 · 截潮行动';
document.body.className='flying';
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.autoClear=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const world=new THREE.Scene(),scene=new THREE.Scene();
const camera=new THREE.OrthographicCamera(-950,950,560,-560,1,5000);
camera.rotation.x=-Math.PI/2;
const background=new THREE.PerspectiveCamera(45,1,2,80000);
const theater=createTheater(world,scene),squad=createSquadron(scene),fx=createEffects(scene);
const sun=new THREE.DirectionalLight(0xfff3d7,3.25);
sun.position.set(-460,780,-630);
scene.add(sun,new THREE.HemisphereLight(0xd7f3ff,0x99b4d4,1.85));
if(renderer.extensions.has('EXT_color_buffer_float')) {
  const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(room,.08).texture;
  scene.environmentIntensity=.52;pmrem.dispose();room.dispose();
}
const hud=createHud(),sound=createFlightSound();
const controls=createControls(canvas,command,sound.unlock);
const pixelLimit=Math.min(devicePixelRatio,controls.touch?1.3:1.65);
let dpr=pixelLimit,modal='',muted=false,record=0,finished=0;
let last=0,remainder=0,elapsed=0,shake=0,samples=0,cost=0,slow=0;
let reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const storage='five-island-intercept-v1';
try { record=Number(localStorage.getItem(storage))||0; } catch { /* 隐私模式 */ }
let s=createBattle();s.reduced=reduced;
const center=new THREE.Vector3();
let height=1120;
function unproject({x,y}) {
  return {x:camera.position.x+(x/innerWidth-.5)*(camera.right-camera.left),
    z:camera.position.z+(y/innerHeight-.5)*height};
}
function resize() {
  renderer.setPixelRatio(dpr);renderer.setSize(innerWidth,innerHeight,false);
  background.aspect=innerWidth/innerHeight;background.updateProjectionMatrix();hud.resize();
}
function audio(dt) {
  const p=s.player;
  sound.update(dt,{speed:Math.hypot(p.vx,p.vz),throttle:p.braking ? .19:.58,boost:p.burning,gear:0,g:1,
    hp:p.hp,inside:false,paused:!!modal,lock:s.lock,warning:s.incoming?'incoming':'',phase:s.phase==='active'?'fly':s.phase});
}
function show(type) {
  modal=type;controls.modal(type,s,record);remainder=0;last=performance.now();audio(0);
}
function restart(sector,score=0) {
  s=createBattle(sector,score);s.reduced=reduced;
  finished=shake=slow=0;center.set(0,0,0);
  fx.clear();hud.reset();show('');positionCamera(0,true);
}
function command(action) {
  if(action==='audio'){muted=!muted;sound.setVolume(muted?0:.65);controls.sync(s,muted);return;}
  if(action==='motion'){s.reduced=reduced=!reduced;show(modal);return;}
  if(action==='enter' && modal)action=s.phase==='won'?'next':s.phase==='lost'?'retry':'pause';
  if(action==='next'&&s.phase==='won')return restart((s.sector+1)%ISLES.length,s.sector===4?0:s.score);
  if(action==='campaign')return restart(0);
  if(action==='retry')return restart(s.sector,s.startScore);
  if(s.phase!=='active')return;
  if(action==='blur'&&!modal)show('pause');
  if(action==='pause'||action==='help')show(modal?'':action);
}
function events() {
  for(const e of s.events) {
    if(e.kind==='engage')controls.notify(s.sector===0?(controls.touch?'拖动追击 · 拦截橙色敌机，保住两艘船':'按住左键追击 · 空格翻滚 · 保住两艘渡轮'):s.mission[1],5);
    else if(e.kind==='perfect') {slow=.29;shake=.32;controls.notify('极限擦弹 · 回身反击',1.35);}
    else if(e.kind==='overload')controls.notify('核心过载 · 注意追踪弹',1.5);
    else if(e.kind==='breakaway')controls.notify('王牌转向 · 切到前方拦截',1.25);
    else if(e.kind==='signal')controls.notify('第二架信标机出现',1.6);
    else if(e.kind==='rage')controls.notify('核心暴露 · 避开环形火力');
    else if(e.kind==='break')controls.notify({hangar:'机库摧毁 · 增援中断',engine:'推进器失效 · 旗舰减速',cannon:'主炮摧毁 · 扇形攻击停止'}[e.part]);
    else if(e.kind==='safe')controls.notify('渡轮已通过航标',1.4);
    else if(e.kind==='splash')controls.notify('渡轮沉没 · 截击橙色目标',1.8);
    else if(e.kind==='damage')shake=.88;
    else if(e.kind==='explosion'&&e.gain){
      hud.score(e,s.time);shake=Math.max(shake,e.r>30 ? .61:.25);
    }
    fx.burst({...e,reduced});sound.play(e.kind);
  }
  s.events.length=0;
}
function positionCamera(dt,snap=false) {
  const p=s.player,aspect=innerWidth/innerHeight;
  // 越接近交错点越要留出回身空间。让机头慢于速度变化带动构图，翻滚不带动地平线。
  const close=s.enemies.some(e=>distance(e,p)<280);
  const base=aspect<1?Math.min(1790,950/aspect):Math.max(1080,1480/aspect);
  const wanted=base*(reduced?1.06:close||p.burning||p.roll?1.1:1);
  height=snap?wanted:THREE.MathUtils.damp(height,wanted,3.1,dt);
  const width=height*aspect;
  const travel=clamp(1-width/3000,.25,.83);
  const lead=reduced ? .18:.56;
  const x=clamp(p.x*travel+p.vx*lead,-Math.max(0,1110-width*.42),Math.max(0,1110-width*.42));
  const z=p.z*.16+p.vz*.105;
  center.x=snap?x:THREE.MathUtils.damp(center.x,x,4.2,dt);
  center.z=snap?z:THREE.MathUtils.damp(center.z,z,3.2,dt);
  center.x=clamp(center.x,p.x-width*.36,p.x+width*.36);
  center.z=clamp(center.z,p.z-height*.34,p.z+height*.34);
  shake*=Math.exp(-dt*13);
  const kick=reduced?0:shake*7;
  camera.position.set(center.x+kick*Math.sin(elapsed*97),1500,center.z+kick*Math.cos(elapsed*74));
  camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function draw(dt) {
  positionCamera(dt);
  theater.update(dt,s,camera,background);
  squad.update(dt,s);fx.update(dt,s);
  renderer.clear();renderer.toneMappingExposure=.85;renderer.render(world,background);
  renderer.clearDepth();renderer.toneMappingExposure=1.16;renderer.render(scene,camera);
  hud.draw(s,camera,controls.pointer(),controls.touch);controls.sync(s,muted);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt=last?clamp((now-last)/1000,0,.12):STEP;
  last=now;
  if(modal||document.hidden)return;
  cost+=dt;
  if(++samples===36) {
    const next=clamp(dpr+(cost/samples>.032?-.2:cost/samples<.018 ? .1:0),.75,pixelLimit);
    if(next!==dpr){dpr=next;resize();}
    samples=cost=0;
  }
  elapsed+=dt;
  const slowDt=Math.min(dt,slow);slow-=slowDt;
  const simDt=dt-slowDt*(reduced ? .32:.65);
  remainder+=simDt;
  while(remainder>=STEP){tick(s,controls.sample(unproject));remainder-=STEP;}
  s.incoming=s.shots.some(b=>b.kind==='rocket'&&distance(s.player,b)<310);
  events();audio(dt);draw(simDt);
  if(s.phase!=='active'&&(finished+=dt)>.86){
    record=Math.max(record,s.score);
    try {localStorage.setItem(storage,String(record));}catch { /* 隐私模式 */ }
    show(s.phase);
  }
}
window.addEventListener('resize',()=>{resize();if(modal)draw(0);});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();command('blur');});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
window.addEventListener('pagehide',e=>{if(!e.persisted)sound.dispose();});
resize();positionCamera(0,true);events();draw(0);
document.getElementById('loading')?.remove();
requestAnimationFrame(frame);
window.__flight={snapshot:()=>({phase:s.phase,time:s.time,modal,sector:s.sector,kills:s.kills,score:s.score,
  player:{...s.player},enemies:s.enemies.map(({kind,role,x,z,hp})=>({kind,role,x,z,hp})),shots:s.shots.length,
  target:s.target?.id,progress:s.progress,lock:s.lock,ferries:s.ferries,gates:s.gates,perfects:s.perfects,reduced,dpr,
  screen:{x:camera.position.x,z:camera.position.z,height,width:camera.right-camera.left}})};
