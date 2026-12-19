import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, tick, STEP } from '../src/flight/sim.js';
import { damageEnemy, distance, moveShots, obscured, fire, crosses, wind } from '../src/flight/battle.js';

function run(s,seconds,input={}) {
  for(let n=0;n<Math.round(seconds/STEP) && s.phase==='active';n++) {
    tick(s,typeof input==='function'?input(s):input);
    assert.ok(Number.isFinite(s.player.x+s.player.z+s.player.angle));
  }
}
function intercept(s) {
  const targets=[...s.enemies].sort((a,b)=>Number(a.role==='fighter')-Number(b.role==='fighter')
    ||distance(s.player,a)-distance(s.player,b));
  return {gun:true,aim:s.gates[s.progress]||targets[0],missile:s.lock===1};
}

test('持续前进、弧形掉头、翻滚时保留惯性及加力消耗',()=>{
  const s=createBattle(),p=s.player;
  run(s,.5);assert.ok(p.x>-530 && p.vx>200);
  const x=p.x;
  run(s,.12,{x:-1});assert.ok(p.x>x && p.vx>0 && Math.abs(p.vz)>20);
  run(s,.49,{x:-1,roll:true});assert.ok(p.vx<0 && p.rollCd>0);
  assert.equal(s.events.filter(e=>e.kind==='roll').length,1);
  assert.equal(s.perfects,0);assert.equal(p.counter,0);
  const energy=p.boost;run(s,.28,{burn:true});assert.ok(p.boost<energy && p.burning);
});

test('擦弹须在有效时机真正穿过攻击，每次翻滚仅奖励一次',()=>{
  const s=createBattle(),p=s.player;
  p.invulnerable=0;tick(s,{roll:true});run(s,.1);
  const before=p.boost;
  const shot=()=>fire(s,{x:p.x-1,z:p.z,r:0},Math.PI/2,'bullet',400,9,8,2);
  shot();shot();moveShots(s,STEP);
  assert.equal(p.hp,100);assert.equal(s.perfects,1);assert.ok(p.counter>1&&p.boost>before);
  run(s,.5);shot();moveShots(s,STEP);assert.equal(p.hp,91);
  assert.ok(crosses({x:0,z:-50,vx:0,vz:9000,r:3},STEP,{x:0,z:0,r:10}));
});

test('射界外不自动转身，未锁定不能发射，正前方稳定锁定后可发射',()=>{
  const s=createBattle(),p=s.player;
  s.enemies=s.enemies.slice(0,1);const e=s.enemies[0];
  e.x=p.x-240;run(s,.3,{gun:true,missile:true});
  assert.equal(s.lock,0);assert.ok(s.shots.every(b=>b.kind==='gun'&&b.vx>0));
  s.shots=[];e.x=p.x+720;e.z=p.z;e.angle=-Math.PI/2;
  run(s,.6);assert.equal(s.lock,1);tick(s,{missile:true});
  assert.equal(s.shots.filter(b=>b.kind==='missile').length,2);assert.equal(s.lock,0);
});

test('珊瑚湾：杀光首批敌机还需护航；失去两船判负；固定绕圈不能代替拦截',()=>{
  const s=createBattle();for(const e of s.enemies)damageEnemy(s,e,500);
  run(s,2);assert.equal(s.phase,'active');
  const idle=createBattle();run(idle,60);assert.equal(idle.phase,'lost');assert.equal(idle.cause,'两艘渡轮沉没');
  const circle=createBattle();run(circle,55,b=>({gun:true,x:Math.cos(b.time*1.18),z:Math.sin(b.time*1.18)}));
  assert.ok(circle.kills>0);assert.equal(circle.phase,'lost');
});

test('翡翠灰云阻断双向追踪；云阙石柱挡炮火；星梦顺风加速',()=>{
  const a={x:-400,z:-65}, b={x:400,z:-65};
  const ash=createBattle(1);assert.ok(obscured(ash,a,b)&&obscured(ash,b,a));
  fire(ash,{...a,r:2},Math.PI/2,'rocket',300,15,9,3,{...b,hp:100});
  moveShots(ash,STEP);assert.equal(ash.shots[0].target,null);
  const canyon=createBattle(2);assert.ok(!obscured(canyon,a,b));
  assert.ok(obscured(canyon,{x:-400,z:220},{x:50,z:220}));
  fire(canyon,{x:-310,z:200,r:0},Math.PI/2,'gun',1050,5,4,1);moveShots(canyon,STEP);assert.equal(canyon.shots.length,0);
  const sky=createBattle(3);run(sky,.35);assert.ok(wind(sky.player)&&sky.player.vx>320);
});

test('旗舰可选择拆除顺序，核心必须击破两处外部系统才会出现',()=>{
  for (const order of [['engine','hangar'],['cannon','engine'],['hangar','cannon']]) {
    const s=createBattle(4);
    for(const key of order) {
      assert.ok(!s.enemies.some(e=>e.kind==='core'));
      damageEnemy(s,s.enemies.find(e=>e.kind===key),999);tick(s);
    }
    assert.ok(s.boss.enraged);
    damageEnemy(s,s.enemies.find(e=>e.kind==='core'),999);tick(s);assert.equal(s.phase,'won');
    const retry=createBattle(4);assert.ok(!retry.boss.enraged && retry.enemies.filter(e=>e.role==='module').length===3);
  }
});

for(let sector=0;sector<5;sector++) test(`第 ${sector+1} 关：按任务选目标可以获胜，重试不重复计分`,()=>{
  const s=createBattle(sector,700);run(s,80,intercept);
  assert.equal(s.phase,'won',s.cause);assert.ok(s.score>700);
  if(sector===0)assert.ok(s.ferries.filter(f=>f.safe).length>=2);
  const score=s.score;tick(s,intercept(s));assert.equal(s.score,score);
  const retry=createBattle(sector,s.startScore);assert.equal(retry.score,700);assert.equal(retry.player.hp,100);
});
