import { FIELD, ash, distance } from './battle.js';

const cyan='#8ffff0',gold='#ffd271',red='#ff6955',ice='#e4faff';
const names={hangar:'机库',cannon:'主炮',engine:'引擎',core:'核心'};
export function createHud() {
  const glass=document.createElement('canvas');
  glass.className='battle-glass';document.body.appendChild(glass);
  const c=glass.getContext('2d');
  let w,h,camera,scale,small;
  const scores=[];
  function resize() {
    const ratio=Math.min(2,devicePixelRatio);
    w=innerWidth;h=innerHeight;small=w<720||h<500;
    glass.width=w*ratio;glass.height=h*ratio;c.setTransform(ratio,0,0,ratio,0,0);
  }
  const screen=(p)=>[w*.5+(p.x-camera.position.x)*scale,h*.5+(p.z-camera.position.z)*scale];
  function line(x,y,u,v,color,width=1.5) {
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function ring(x,y,r,color,width=1.6,start=0,end=2*Math.PI) {
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,start,end);c.stroke();
  }
  function text(msg,x,y,color=ice,size=12) {
    c.textAlign='center';c.textBaseline='middle';c.font=`bold ${size}px Menlo,'PingFang SC',sans-serif`;
    c.lineWidth=3;c.strokeStyle='#06111beb';c.strokeText(msg,x,y);c.fillStyle=color;c.fillText(msg,x,y);
  }
  function badge(body,color,label='') {
    const [x,y]=screen(body);
    if(x>22 && x<w-22 && y>50 && y<h-48)return false;
    const a=Math.atan2(y-h/2,x-w/2);
    const k=Math.min((w/2-19)/Math.max(.1,Math.abs(x-w/2)),(h/2-60)/Math.max(.1,Math.abs(y-h/2)));
    const px=w/2+(x-w/2)*k, py=h/2+(y-h/2)*k;
    c.save();c.translate(px,py);c.rotate(a);c.fillStyle=color;
    c.beginPath();c.moveTo(9,0);c.lineTo(-6,-6);c.lineTo(-3,0);c.lineTo(-6,6);c.closePath();c.fill();c.restore();
    if(label)text(label,px-26*Math.cos(a),py-19*Math.sin(a),color,10);
    return true;
  }
  function radar(s,touch) {
    const rw=small?94:144,rh=rw*.48;
    c.save();c.translate(15,touch?(w<660?101:84):h-rh-70);
    c.fillStyle='#041624bc';c.fillRect(0,0,rw,rh);c.strokeStyle='#a3efff66';c.lineWidth=1;c.strokeRect(0,0,rw,rh);
    function pip(o,color,r){
      c.fillStyle=color;c.beginPath();c.arc(rw*(.5+o.x/(FIELD.x*2)),rh*(.5+o.z/(FIELD.z*2)),r,0,Math.PI*2);c.fill();
    }
    for(const b of s.ferries)if(b.hp&&!b.safe)pip(b,cyan,2.5);
    for(const e of s.enemies)pip(e,e.role==='fighter'?red:gold,e.role==='fighter'?2:3.2);
    if(s.gates[s.progress])pip(s.gates[s.progress],gold,3);
    pip(s.player,'white',4);c.restore();
  }
  function draw(s,cam,pointer,touch) {
    camera=cam;scale=h/(camera.top-camera.bottom);c.clearRect(0,0,w,h);
    const p=s.player;
    c.save();c.shadowBlur=3;c.shadowColor='#00172acc';c.lineJoin='round';
    for(const boat of s.ferries) {
      if(!boat.hp||boat.safe)continue;
      if(badge(boat,cyan))continue;
      const [x,y]=screen(boat);
      for(let i=0;i<2;i++){c.fillStyle=i<boat.hp?cyan:'#201e26';c.fillRect(x-16+i*17,y-23,14,4);}
    }
    const gate=s.gates[s.progress];
    if(gate&&!badge(gate,gold,'风门')) {
      const [x,y]=screen(gate);ring(x,y,104*scale,gold,2.5);text(`风门 ${s.progress+1}`,x,y-104*scale-13,gold);
    }
    for(const e of s.enemies) {
      const priority=e.role!=='fighter';
      const col=priority?gold:red;
      const [x,y]=screen(e),r=Math.max(10,e.r*scale*1.25);
      if(e.warning>0) {
        c.setLineDash([7,5]);
        if(e.role==='raider') {
          const [bx,by]=screen(e.boat);line(x,y,bx,by,red,2.5);
          ring(bx,by,21,red,2,-Math.PI/2,Math.PI*(1.5-2*e.warning/2.55));
        } else if(e.kind==='core')ring(x,y,r+16,red,2);
        else {
          const n=e.kind==='cannon'?5:e.kind==='sniper'||e.role==='ace'?1:2;
          for(let i=0;i<n;i++) {
            const a=e.attackAngle+(i-(n-1)/2)*(n===5 ? .16:.11);
            const length=Math.min(650,distance(p,e)+92)*scale;
            line(x,y,x+length*Math.sin(a),y-length*Math.cos(a),'#ff6144bf');
          }
        }
        c.setLineDash([]);
      }
      if(badge(e,col,priority?'◆':''))continue;
      if(e.evade>0)ring(x,y,r+9,ice,2);
      if (e===s.target) {
        const locked=s.lock>=1;
        ring(x,y,r+4,'#05152299',3);
        ring(x,y,r+4,locked?gold:cyan,2.7,-Math.PI/2,-Math.PI/2+Math.PI*2*s.lock);
        if (locked)text(p.missileCd?'装填':touch?'发射':'E 发射',x,y+r+16,gold,12);
      } else if(priority){
        c.strokeStyle=col;c.lineWidth=1.6;
        for(let i=0;i<4;i++)ring(x,y,r+3,col,1.8,i*Math.PI/2+.4,i*Math.PI/2+1.16);
      } else text('▾',x,y-r-7,red,14);
      if(priority || e.hp<e.maxHp){
        c.fillStyle='#131c28';c.fillRect(x-r,y-r-10,2*r,4);c.fillStyle=col;c.fillRect(x-r,y-r-10,2*r*e.hp/e.maxHp,4);
      }
      if(priority)text(names[e.kind]||({raider:'截击',courier:'信标',ace:'王牌'})[e.role],x,y-r-21,col,small?10:12);
    }
    for(const b of s.shots) {
      if(b.kind==='rocket')badge(b,red,'!');
      if(b.kind==='bomb'){const [x,y]=screen(b);ring(x,y,11,red,2);text('!',x,y-18,red);}
    }
    if(p.hp) {
      const [x,y]=screen(p),r=Math.max(17,p.r*scale*1.6);
      const col=p.counter?gold:cyan;
      const a=p.angle-Math.PI/2;
      for(const offset of [-.075,.075])line(x+Math.cos(a)*(r+20),y+Math.sin(a)*(r+20),x+Math.cos(a+offset)*(r+9),y+Math.sin(a+offset)*(r+9),col,2);
      ring(x,y,r,'#031926aa',3,.17*Math.PI,.83*Math.PI);
      ring(x,y,r,col,2.5,.17*Math.PI,(.17+.66*p.boost)*Math.PI);
      if(p.roll>0)ring(x,y,r+5,col,2);
      const label=p.counter?'反击强化':s.sector===1&&ash(p)?'灰云 · 失锁':p.edge?'回转':s.time<2?'海隼':'';
      if(label)text(label,x,y+r+12,col,11);
    }
    if(pointer)ring(pointer.x,pointer.y,11,ice);
    for(let i=scores.length-1;i>=0;i--) {
      const f=scores[i],age=s.time-f.time;
      if(age>.65){scores.splice(i,1);continue;}
      const [x,y]=screen(f);c.globalAlpha=1-age/.65;text(`+${f.gain}`,x,y-24-age*61,gold,16);c.globalAlpha=1;
    }
    c.restore();
    if(p.flash&&!s.reduced){
      const v=c.createRadialGradient(w/2,h/2,h*.28,w/2,h/2,Math.hypot(w,h)*.52);
      v.addColorStop(0,'transparent');v.addColorStop(1,`rgba(232,43,16,${p.flash*2.6})`);c.fillStyle=v;c.fillRect(0,0,w,h);
    }
    radar(s,touch);
  }
  return {resize,draw,score(event,time){scores.push({...event,time});},reset(){scores.length=0;}};
}
