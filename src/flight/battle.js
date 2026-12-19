// X 向右，Z 向下。模拟、瞄准和场景统一使用同一张侧视航图。
export const FIELD = { x:950, z:440 };
export const MISSIONS = [
  ['最后一班渡轮','护送至少两艘渡轮驶过航标，截击橙色攻击机'],
  ['火山盲区','击落两架信标机，灰云会切断追踪'],
  ['双峰回声','击落峡谷王牌，翻滚可穿越岩柱'],
  ['逐风飞越','穿越三道风门，再拦截领航机'],
  ['环礁决战','击破任意两个部件，再攻击核心'],
];
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const toward=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
export const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export const ash=p=>(p.x/225)**2+((p.z+65)/140)**2<1;
export const wind=p=>p.x>-620 && p.x<550 && p.z>-265 && p.z<-115;
export const rock=p=>(p.z>=40 && p.x>=-305 && p.x<=-190)||(p.z>=150 && p.x>=175 && p.x<=285);
export const emit=(s,kind,{x,z,angle=0,r=22},extra={})=>s.events.push({kind,x,z,angle,r,...extra});
export function obscured(s,a,b) {
  if(s.sector===1){
    const dx=(b.x-a.x)/225,dz=(b.z-a.z)/140;
    const t=clamp(-(a.x/225*dx+(a.z+65)/140*dz)/(dx*dx+dz*dz||1),0,1);
    return ash({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
  }
  if(s.sector!==2)return false;
  for(const [l,r,h] of [[-305,-190,40],[175,285,150]]){
    if(Math.max(a.x,b.x)<l||Math.min(a.x,b.x)>r)continue;
    if(a.x===b.x)return Math.max(a.z,b.z)>=h;
    const y=x=>a.z+(b.z-a.z)*clamp((x-a.x)/(b.x-a.x),0,1);
    if(Math.max(y(l),y(r))>=h)return true;
  }
  return false;
}

const specs={dart:[42,19],sniper:[62,22],guard:[90,28],hangar:[258,34],cannon:[240,31],engine:[198,32],core:[490,43]};
function spawn(s,kind,x,z,role='fighter',extra={}) {
  const hp=role==='ace'?390:role==='courier'?165:specs[kind][0];
  const e={id:++s.id,kind,x,z,role,hp,maxHp:hp,r:specs[kind][1],angle:toward({x,z},s.player),
    vx:0,vz:0,flash:0,age:0,warning:0,cooldown:1.25+(s.id%4)*.46,pass:0,escape:0,...extra};
  s.enemies.push(e);return e;
}
export function fire(s,from,a,kind,speed,damage,r,life,target=null,offset=0) {
  const dx=Math.sin(a),dz=-Math.cos(a);
  s.shots.push({id:++s.id,kind,x:from.x+dx*from.r-dz*offset,z:from.z+dz*from.r+dx*offset,
    angle:a,vx:dx*speed,vz:dz*speed,speed,damage,life,r,target});
}

function launchRaid(s) {
  const n=s.raid++;
  const boats=s.ferries.filter(f=>f.hp && !f.safe);
  if(!boats.length)return;
  const f=boats[n%boats.length];
  const side=n%2===0?1:-1;
  spawn(s,'guard',side*860,-220+90*(n%3),'raider',{boat:f,cooldown:0});
  emit(s,'raid',f);
}
export function setupMission(s) {
  const fighter=(x,z,kind='dart')=>spawn(s,kind,x,z);
  if(s.sector===0) {
    s.ferries=[-400,-600,-800].map(x=>({x,z:409,hp:2,safe:false,flash:0}));
    s.raid=0;s.nextRaid=5.5;
    fighter(-90,-60);fighter(370,-195);fighter(715,170,'sniper');
    launchRaid(s);
  } else if(s.sector===1) {
    spawn(s,'guard',-40,-265,'courier');s.secondSignal=0;
    fighter(410,-30);fighter(-780,170);fighter(860,-240,'sniper');
  } else if(s.sector===2) {
    spawn(s,'sniper',560,240,'ace');fighter(820,45);fighter(-40,-330);fighter(-750,200);
  } else if(s.sector===3) {
    s.gates=[{x:-330,z:-185},{x:390,z:-190},{x:710,z:110}];
    fighter(0,0);fighter(740,-260,'sniper');fighter(280,220);
  } else {
    s.boss={x:290,z:-225,hp:490,maxHp:490,enraged:false,flash:0,r:160};
    for(const [kind,dx,dz] of [['hangar',64,52],['cannon',-121,-40],['engine',158,-20]])
      spawn(s,kind,s.boss.x+dx,s.boss.z+dz,'module',{dx,dz,angle:-Math.PI/2});
    fighter(-90,110);fighter(800,200);
  }
  emit(s,'engage',s.player);
}

export function end(s,phase,cause) {
  if(s.phase!=='active')return;
  s.phase=phase;s.cause=cause;
  if(phase==='won') {s.score+=1000+Math.round(s.player.hp)*5;emit(s,'win',s.player);}
}
function ferryHit(s,f) {
  if(!f.hp||f.safe)return;
  f.hp--;f.flash=.35;emit(s,f.hp?'damage':'splash',f);
  if(s.ferries.filter(b=>!b.hp).length>=2)end(s,'lost','两艘渡轮沉没');
}
export function missionStep(s,dt) {
  const {player:p,time:t}=s;
  if(s.sector===0) {
    for(const f of s.ferries) {
      if(!f.hp)continue;
      f.x+=dt*32; f.flash=Math.max(0,f.flash-dt);
      if(f.x>=700&&!f.safe){f.safe=true;emit(s,'safe',f);}
    }
    s.progress=s.ferries.filter(f=>f.safe).length;
    if(s.progress>=2)end(s,'won','渡轮安全抵达');
    if(t>s.nextRaid){launchRaid(s);s.nextRaid+=s.raid<4?5:4;}
  } else if(s.sector===1) {
    if(s.progress===1 && !s.secondSignal)s.secondSignal=t+1.6;
    if(s.secondSignal>0 && t>=s.secondSignal){
      spawn(s,'guard',p.x>0?-780:780,220,'courier');s.secondSignal=-1;emit(s,'signal',p);
    }
    if(s.progress===2)end(s,'won','信标截获');
    else if(t>=38)end(s,'lost','信标机逃离火山');
  } else if(s.sector===2) {
    if(s.progress)end(s,'won','峡谷王牌已击落');
  } else if(s.sector===3) {
    const gate=s.gates[s.progress];
    if(gate && distance(p,gate)<104) {
      s.progress++;p.boost=1;emit(s,'gate',gate);
      if(s.progress===3)spawn(s,'guard',-770,-180,'ace');
    }
    if(s.progress===4)end(s,'won','领航机已拦截');
    else if(t>=52)end(s,'lost','已错过风廊拦截窗口');
  } else {
    const boss=s.boss;
    if(!boss.hp){end(s,'won','旗舰坠毁 · 五岛解围');return;}
    const engine=s.enemies.some(e=>e.kind==='engine');
    boss.x-=Math.sin(t*.65)*dt*(engine?236:48);boss.z=-225+Math.sin(t*.85)*87;
    boss.flash=Math.max(0,boss.flash-dt);
    if(s.progress>=2&&!boss.enraged){
      boss.enraged=true;spawn(s,'core',boss.x,boss.z,'module',{dx:0,dz:0,angle:0});emit(s,'rage',boss);
    }
  }
  // 清掉全部护卫并不能跳过目标。增援数量封顶，避免堆积成无法辨认的弹幕。
  if(t>=s.nextPatrol && s.sector!==4){
    s.nextPatrol=t+6.5;
    if(s.enemies.filter(e=>e.role==='fighter').length<3){
      const side=p.x<0?1:-1;
      spawn(s,'dart',side*890,-275);spawn(s,'sniper',-side*830,105);
    }
  }
}

export function damageEnemy(s,e,amount) {
  if(!e.hp||e.evade>0)return;
  const before=e.hp;
  e.hp=Math.max(0,e.hp-amount);e.flash=.09;
  // 王牌受创会翻滚换侧。云阙沿山脊上方越峰，再绕入另一侧低空。
  if(e.hp && e.role==='ace' && [.67,.33].some(k=>before>e.maxHp*k && e.hp<=e.maxHp*k)) {
    e.evade=.58;e.crossing=3.6;e.flank=e.x>0?-1:1;
    e.warning=0;e.cooldown=1.1;
    emit(s,'breakaway',e);
  }
  if(e.kind==='core'){
    s.boss.hp=e.hp;s.boss.flash=.13;
    if(before>e.maxHp/2 && e.hp<=e.maxHp/2 && e.hp>0){
      e.cooldown=0;e.warning=.55;e.attackAngle=toward(e,s.player);
      emit(s,'overload',e);
    }
  }
  if(e.hp){emit(s,'hit',e);return;}
  if(e.role==='module'||e.role==='ace'||e.role==='courier')s.progress++;
  if(e.role==='raider')emit(s,'intercept',e);
  s.kills++;s.combo=s.comboTime>0?s.combo+1:1;s.comboTime=4.4;
  s.bestCombo=Math.max(s.combo,s.bestCombo);
  const gain=(e.role==='fighter'?100:300)*Math.min(s.combo,6);
  s.score+=gain;emit(s,'explosion',e,{gain});
  if(e.role==='module'&&e.kind!=='core')emit(s,'break',e,{part:e.kind});
  if(e.kind==='core')emit(s,'explosion',s.boss);
  if(s.kills%4===0)s.player.hp=Math.min(100,s.player.hp+12);
}
export function hurt(s,damage,reason) {
  const p=s.player;
  if(p.invulnerable>0||!p.hp)return;
  p.hp=Math.max(0,p.hp-damage);p.flash=.21;p.invulnerable=.8;s.comboTime=s.combo=0;
  emit(s,'damage',p);
  if(!p.hp){emit(s,'explosion',p);end(s,'lost',reason);}
}
function moveTo(e,a,speed,dt,rate=3) {
  e.angle+=clamp(angleDiff(a,e.angle),-rate*dt,rate*dt);
  e.vx=Math.sin(e.angle)*speed;e.vz=-Math.cos(e.angle)*speed;
  e.x+=e.vx*dt;e.z+=e.vz*dt;
}
function raider(s,e,dt) {
  const f=e.boat;
  if(e.pass || !f.hp || f.safe) {
    e.pass=1;moveTo(e,e.x<0?-1:1,280,dt);
    if(Math.abs(e.x)>960||e.z< -455)e.hp=0;
    return;
  }
  const mark={x:f.x+84,z:180};
  if(distance(e,mark)>76 && !e.warning)moveTo(e,toward(e,mark),190,dt);
  else {
    if(!e.warning){e.warning=2.55;e.vx=e.vz=0;}
    e.attackAngle=toward(e,f);e.warning-=dt;
    if(e.warning<=0){fire(s,e,e.attackAngle,'bomb',192,1,12,4,f);e.pass=1;}
  }
}
export function moveEnemy(s,e,dt) {
  if(!e.hp)return;
  e.age+=dt;e.flash=Math.max(0,e.flash-dt);e.cooldown-=dt;
  e.evade=Math.max(0,(e.evade||0)-dt);
  if(e.role==='raider'){raider(s,e,dt);return;}
  const p=s.player, module=e.role==='module';
  if(module) {
    e.x=s.boss.x+e.dx;e.z=s.boss.z+e.dz;
    if(e.kind==='engine')return;
    if(e.kind==='hangar') {
      if(e.cooldown<=0 && s.enemies.length<7){spawn(s,'dart',e.x,e.z+45);e.cooldown=5;}
      return;
    }
  } else {
    const d=distance(e,p), a=toward(e,p);
    if(d<200 && e.escape<=0){e.escape=1.55;e.pass++;e.exitAngle=e.angle+(e.id%2?1:-1)*0.65;}
    e.escape-=dt;
    let desired=e.escape>0?e.exitAngle:a+0.23*Math.sin(e.age*2+e.id);
    if(e.role==='courier'||e.role==='ace'){
      const t=e.age*(e.role==='ace'?1.05:.76)+e.id*2;
      desired=toward(e,{x:665*Math.sin(t),z:260*Math.cos(t*1.5)-65});
      if (e.role==='ace' && e.flash>0 && e.escape<=0) {
        e.exitAngle=e.angle+Math.PI*.5*(e.id%2?1:-1);e.escape=1.1;
      }
      if(e.role==='ace'&&e.escape>0)desired=e.exitAngle;
    }
    if(e.crossing>0){
      e.crossing-=dt;
      const high=s.sector===2 && e.x*e.flank<360;
      desired=toward(e,{x:high?e.flank*430:e.flank*690,z:high?-165:258});
      if(e.x*e.flank>510 && e.z>130)e.crossing=0;
    }
    if(Math.abs(e.x)>810||Math.abs(e.z)>340)desired=toward(e,{x:0,z:-100});
    if(s.sector===2 && rock({x:e.x+e.vx*.42,z:e.z+e.vz*.42}))desired=0;
    moveTo(e,desired,e.crossing>0?382:e.role==='ace'?268:e.kind==='guard'?154:e.escape>0?258:208,dt,e.crossing>0?6:2.9);
    e.x=clamp(e.x,-940,940);e.z=clamp(e.z,-430,365);
    if(s.sector===2&&rock(e)){e.z=e.x<0?34:144;e.angle=0;}
  }
  const blocked=obscured(s,e,p);
  if(e.warning>0) {
    e.warning-=dt;
    if(e.warning>0)return;
    e.cooldown=e.kind==='core'?1.32:module?2.2:e.role==='ace'?1.7:2.9;
    if(blocked)return;
    if(e.kind==='core') {
      e.pass++;
      const spokes=e.hp<e.maxHp/2?22:16;
      for(let j=0;j<spokes;j++)fire(s,e,e.attackAngle+(j+e.pass%2*.5)*Math.PI*2/spokes,'bullet',208,10,9,5);
      if(e.hp<e.maxHp/2)fire(s,e,e.attackAngle,'rocket',342,14,11,4,p);
    } else if(e.kind==='cannon') {
      for(let j=-2;j<=2;j++)fire(s,e,e.attackAngle+j*.16,'heavy',340,14,12,4);
    } else if(e.kind==='sniper'||e.role==='ace') fire(s,e,e.attackAngle,'rocket',326,16,10,4.2,p);
    else for(const offset of [-.055,.055])fire(s,e,e.attackAngle+offset,'bullet',405,9,8,3.6);
  } else if(e.cooldown<=0&&!blocked&&distance(e,p)<1050) {
    e.warning=module ? .9 : .62;e.attackAngle=toward(e,p);
  }
}

// 对本步线段做最近点检测，精准翻滚与伤害共用同一个碰撞判断。
export function crosses(b,dt,target) {
  const dx=target.x-b.x,dz=target.z-b.z;
  const u=clamp((dx*b.vx+dz*b.vz)/(b.vx*b.vx+b.vz*b.vz||1),0,dt);
  return (dx-u*b.vx)**2+(dz-u*b.vz)**2<=(target.r+b.r)**2;
}
export function moveShots(s,dt) {
  const p=s.player;
  for(const b of s.shots) {
    if(b.life<=0)continue;
    b.life-=dt;
    if(b.target && (b.target.hp<=0 || b.target.evade>0 || (s.sector===1 && obscured(s,b,b.target))))b.target=null;
    if(b.target) {
      const rate=b.kind==='missile'?6:b.kind==='bomb'?4:.95;
      b.angle+=clamp(angleDiff(toward(b,b.target),b.angle),-rate*dt,rate*dt);
      b.vx=b.speed*Math.sin(b.angle);b.vz=-b.speed*Math.cos(b.angle);
    }
    if(s.sector===2&&rock({x:b.x+b.vx*dt,z:b.z+b.vz*dt})){b.life=0;continue;}
    if(b.kind==='gun'||b.kind==='missile') {
      for(const obj of s.shots) {
        if(obj.life>0 && (obj.kind==='bomb'||obj.kind==='rocket') && crosses(b,dt,obj)) {
          obj.life=b.life=0;emit(s,'intercept',obj);emit(s,'explosion',obj);s.score+=75;break;
        }
      }
      if(b.life>0)for(const e of s.enemies) {
        if(e.hp&&!(e.evade>0)&&crosses(b,dt,e)){damageEnemy(s,e,b.damage);b.life=0;break;}
      }
    } else if(b.kind==='bomb') {
      if(b.target && b.z>=b.target.z-8){ferryHit(s,b.target);b.life=0;}
    } else if(crosses(b,dt,p)) {
      if(p.roll>0.09 && p.roll<0.46 && !p.perfect) {
        p.perfect=true;p.counter=1.6;p.boost=Math.min(1,p.boost+.42);p.rollCd=.28;
        s.perfects++;s.score+=150;emit(s,'perfect',p);
      } else if(!p.roll) hurt(s,b.damage,b.kind==='rocket'?'追踪弹命中':'机体受损');
      b.life=0;
    }
    b.x+=b.vx*dt;b.z+=b.vz*dt;
  }
  s.shots=s.shots.filter(b=>b.life>0 && Math.abs(b.x)<1070 && Math.abs(b.z)<485);
}
