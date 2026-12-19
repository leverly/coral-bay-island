import { FIELD, MISSIONS, clamp, distance, toward, angleDiff, emit, fire, wind, rock, obscured,
  setupMission, missionStep, moveEnemy, moveShots, hurt } from './battle.js';

export const STEP=1/60;
export const ROLL_TIME=.48;
export const LOCK_TIME=.55;
export const ROLL_COST=.32;
export function createBattle(sector=0,score=0) {
  const s={phase:'active',time:0,sector,id:0,score,startScore:score,kills:0,combo:0,bestCombo:0,comboTime:0,
    perfects:0,progress:0,nextPatrol:6,mission:MISSIONS[sector],events:[],shots:[],enemies:[],ferries:[],gates:[],
    player:{id:0,kind:'player',x:-620,z:sector===3?-180:-60,r:24,angle:Math.PI/2,vx:224,vz:0,turn:0,
      hp:100,maxHp:100,boost:1,burning:false,braking:false,roll:0,rollCd:0,perfect:false,counter:0,
      invulnerable:1.4,flash:0,gunCd:0,missileCd:0,edge:false},target:null,lock:0,missileQueue:0,rollQueue:0};
  setupMission(s);
  return s;
}

function steer(s,input) {
  const p=s.player,dt=STEP;
  if(input.roll)s.rollQueue=.15;
  if(s.rollQueue>0 && p.rollCd<=0 && p.boost>=ROLL_COST){
    p.roll=ROLL_TIME;p.rollCd=.89;p.boost-=ROLL_COST;p.perfect=false;p.invulnerable=Math.max(p.invulnerable,ROLL_TIME);
    s.rollQueue=0;emit(s,'roll',p);
  }
  s.rollQueue=Math.max(0,s.rollQueue-dt);
  const wasBurning=p.burning;
  p.burning=!!input.burn && p.boost>(wasBurning?0:.15) && !p.roll;
  if(p.burning&&!wasBurning)emit(s,'boost',p);
  p.braking=!!input.brake && !p.burning;
  p.boost=clamp(p.boost+dt*(p.burning?-.34:p.roll?0:.21),0,1);
  let desired=p.angle;
  if(input.x||input.z)desired=Math.atan2(input.x||0,-(input.z||0));
  else if(input.aim && distance(p,input.aim)>45)desired=toward(p,input.aim);
  // 在边界内预留掉头半径；回到场内即把控制权交还，不让飞机贴边悬停。
  const outX=Math.abs(p.x)>FIELD.x-126 && p.x*Math.sin(desired)>0;
  const outZ=Math.abs(p.z)>FIELD.z-101 && -p.z*Math.cos(desired)>0;
  p.edge=outX||outZ;
  if(p.edge)desired=Math.atan2(outX?-Math.sign(p.x):Math.sin(desired),outZ?Math.sign(p.z):Math.cos(desired));
  const slip=s.sector===3&&wind(p);
  const rate=p.roll?9.6:p.edge?6.5:p.braking?6.8:p.burning||slip?3.25:4.75;
  const error=angleDiff(desired,p.angle);
  p.turn=clamp(error*2,-1,1);
  p.angle=angleDiff(p.angle+clamp(error,-dt*rate,dt*rate),0);
  const speed=p.burning?425:p.braking?137:p.roll?285:226;
  const response=1-Math.exp(-dt*(p.roll?5.3:p.braking?11:7.4));
  p.vx+=(Math.sin(p.angle)*speed+(slip?135:0)-p.vx)*response;
  p.vz+=(-Math.cos(p.angle)*speed-p.vz)*response;
  p.x+=p.vx*dt;p.z+=p.vz*dt;
  if(Math.abs(p.x)>FIELD.x){p.x=Math.sign(p.x)*FIELD.x;p.vx=-Math.sign(p.x)*90;}
  if(Math.abs(p.z)>FIELD.z){p.z=Math.sign(p.z)*FIELD.z;p.vz=-Math.sign(p.z)*90;}
  if(s.sector===2 && rock(p) && !p.roll) {
    const left=p.x<0;
    p.z=left?35:145;p.vz=-145;p.angle=0;
    hurt(s,13,'碰撞峡壁');
  }
}

function weapons(s,input) {
  const p=s.player;
  let best=null,high=Infinity;
  for(const e of s.enemies){
    const d=distance(e,p), error=Math.abs(angleDiff(toward(p,e),p.angle));
    if(!e.hp || e.evade>0 || d>970 || error>0.39+Math.atan2(e.r,d) || obscured(s,p,e))continue;
    const score=error*520+d*.25-(e===s.target?90:0)-(e.role==='raider'?55:0);
    if(score<high){best=e;high=score;}
  }
  if(s.target!==best)s.lock=0;
  s.target=best;
  if(best && s.lock<1) {
    s.lock=Math.min(1,s.lock+STEP/(p.counter ? .12 : LOCK_TIME));
    if(s.lock===1)emit(s,'lock',best);
  }
  if(input.gun && !p.gunCd) {
    let a=p.angle;
    if(best){
      const lead=distance(p,best)/1130;
      const intercept=toward(p,{x:best.x+best.vx*lead,z:best.z+best.vz*lead});
      a+=clamp(angleDiff(intercept,a),-.31,.31);
    }
    for(const side of [-1,1])fire(s,p,a,'gun',1130,p.counter?14:8,5,.94,null,side*7);
    emit(s,'gun',{...p,angle:a});p.gunCd=.092;
  }
  if(input.missile)s.missileQueue=.2;
  if(s.missileQueue>0 && best && s.lock>=1 && !p.missileCd) {
    const count=p.counter?4:2;
    for(let i=0;i<count;i++)fire(s,p,p.angle+(i-(count-1)/2)*.33,'missile',710,39,9,2.35,best);
    s.missileQueue=s.lock=0;p.missileCd=1.35;emit(s,'missile',p);
  }
  s.missileQueue=Math.max(0,s.missileQueue-STEP);
}

export function tick(s,input={}) {
  if(s.phase!=='active')return;
  s.time+=STEP;
  const p=s.player;
  for(const key of ['roll','rollCd','gunCd','missileCd','counter','flash','invulnerable'])p[key]=Math.max(0,p[key]-STEP);
  s.comboTime=Math.max(0,s.comboTime-STEP);if(!s.comboTime)s.combo=0;
  steer(s,input);
  if(s.phase!=='active')return;
  missionStep(s,STEP);
  if(s.phase!=='active')return;
  for(const e of s.enemies){
    moveEnemy(s,e,STEP);
    if(e.hp>0 && distance(p,e)<(p.r+e.r)*.76)hurt(s,12,'空中相撞');
  }
  if(s.phase!=='active')return;
  weapons(s,input);moveShots(s,STEP);
  s.enemies=s.enemies.filter(e=>e.hp>0);
  if(!s.target?.hp){s.lock=0;s.target=null;}
}
