import * as T from 'three';
import { bakeStatic, cylBetween } from '../../../shared/island-kit/kit.js';
import { loft } from '../../../shared/island-kit/loft.js';
import { applySurface } from '../../../shared/core/realMaterials.js';

const V = T.Vector3;
function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

// 船舷防擦条以水线两侧的同一组横断面为准。艏部上翘，尾部让出喷水推进器。
export function fairing(parent, paint, trim, rubber) {
  const boat = new T.Group();
  const alloy = new T.MeshStandardMaterial({ color: '#bdc8ca', metalness: .72, roughness: .31 });
  const line = [[-1.48,.22,.35],[-1.38,.22,.5],[-1.09,.21,.56],[-.46,.21,.57],
    [.32,.23,.57],[.87,.296,.52],[1.27,.37,.4],[1.61,.445,.21],[1.8,.49,.065]];
  part(boat, loft(line.map(([z,y,w])=>[z,y-.135,w*.955,.19]), .82), rubber);
  part(boat, loft(line.map(([z,y,w])=>[z,y+.044,w,.112]), .53), paint);
  part(boat, loft(line.map(([z,y,w])=>[z,y-.022,w+.013,.035]), .44), trim);
  part(boat, loft([[-1.16,.405,.21,.09],[-.88,.451,.312,.17],[-.31,.47,.286,.16],
    [.18,.49,.22,.15],[.54,.48,.37,.2],[.86,.53,.426,.233],[1.27,.54,.32,.17],[1.64,.522,.096,.049]]), paint);
  part(boat, loft([[-1.17,.643,.126,.045],[-1,.689,.254,.108],[-.79,.703,.274,.1],
    [-.51,.663,.234,.119],[-.22,.644,.19,.102],[.12,.67,.172,.09],[.37,.686,.115,.038]]), rubber);
  part(boat, loft([[.36,.634,.17,.076],[.62,.745,.29,.16],[.8,.805,.303,.16],
    [.96,.77,.272,.117],[1.36,.65,.063,.032]]), trim);
  part(boat, loft([[.61,.85,.21,.118],[.72,.889,.26,.126],[.94,.831,.244,.1],[1.1,.78,.118,.05]]), rubber);
  for (const s of [-1,1]) {
    part(boat, loft([[-1.32,.34,.085,.02],[-.83,.346,.135,.026],[.2,.36,.136,.022],[.51,.398,.086,.03]]), rubber, s*.407);
    for (let j=0;j<5;j++) {
      part(boat, new T.BoxGeometry(.04,.106,.033), rubber, s*(.414-.009*j),.52+j*.008,.87+.048*j).rotation.x=.52;
    }
    part(boat, loft([[-1.38,.324,.06,.042],[-1.25,.398,.092,.067],[-.86,.439,.057,.046],
      [-.59,.358,.039,.016]]), paint, s*.437);
    const edge = new T.CatmullRomCurve3([new V(s*.52,.32,.35),new V(s*.507,.409,.79),new V(s*.377,.486,1.27),new V(s*.15,.55,1.66)]);
    part(boat,new T.TubeGeometry(edge,14,.028,6),rubber);
    boat.add(cylBetween(new V(s*.235,.58,-1.1),new V(s*.245,.68,-1.29),.025,.035,alloy));
  }
  boat.add(cylBetween(new V(-.245,.68,-1.29),new V(.245,.68,-1.29),.031,.031,alloy));
  for(const [r,d,z,m] of [[.154,.25,-1.48,rubber],[.147,.054,-1.604,alloy],[.112,.07,-1.61,rubber]]) {
    part(boat,new T.CylinderGeometry(r,r,d,16),m,0,.147,z).rotation.x=Math.PI/2;
  }
  for(const [r,z] of [[.104,-1.642],[.072,-1.65]]) {
    part(boat,new T.TorusGeometry(r,.009,5,16),alloy,0,.147,z);
  }
  bakeStatic(boat);
  parent.add(boat);
}

// 坐姿的髋、膝、肩、肘和握把按艇身坐标布置，切到第一人称时整组隐藏。
export function pilot(rider, paint, trim, black) {
  const neoprene = applySurface(new T.MeshStandardMaterial({ color:'#172737', roughness:.83 }), 'fabric', {strength:.42});
  const visor = new T.MeshStandardMaterial({color:'#113450',metalness:.53,roughness:.095,envMapIntensity:2});
  const pad = (m,x,y,z,w,h,d) => part(rider,new T.SphereGeometry(1,12,8),m,x,y,z).scale.set(w,h,d);
  const limb = (m,a,b,r1,r2) => rider.add(cylBetween(new V(...a),new V(...b),r2,r1,m,9));
  pad(neoprene,0,.841,-.198,.21,.143,.19);
  // 救生背心含收腰、领口、腰带和反光带。
  const chest = (m,rows) => part(rider,loft(rows,.76,16).rotateX(-Math.PI/2),m);
  chest(paint,[[.82,.17,.157,.113],[.909,.13,.187,.15],[1.14,-.006,.22,.147],
    [1.28,-.076,.237,.132],[1.341,-.107,.163,.103]]);
  for (const y of [.93,1.05,1.213]) {
    const w=.187+(y-.9)*.153;
    chest(y>1.2?trim:neoprene,[y-.021,y+.021].map(h=>[h,.13-(h-.909)*.56,w+.008,.157]));
  }
  limb(neoprene,[0,1.28,.09],[0,1.456,.174],.106,.087);
  for(const s of [-1,1]){
    const hip=[s*.13,.84,-.212], knee=[s*.296,.676,.237], foot=[s*.36,.434,-.065];
    limb(neoprene,hip,knee,.123,.091);
    pad(neoprene,...knee,.092,.097,.086);
    limb(neoprene,knee,foot,.083,.052);
    pad(black,s*.36,.423,.005,.078,.065,.168);
    pad(trim,s*.36,.393,.012,.08,.021,.162);
    const shoulder=[s*.211,1.254,.076], elbow=[s*.332,1.048,.335], grip=[s*.431,1.036,.72];
    pad(trim,...shoulder,.083,.084,.086);
    limb(trim,shoulder,elbow,.081,.056);
    pad(neoprene,...elbow,.057,.06,.064);
    limb(neoprene,elbow,grip,.063,.044);
    pad(black,...grip,.079,.079,.084);
    limb(trim,[s*.41,1.039,.624],[s*.418,1.037,.657],.057,.055);
    limb(neoprene,[s*.106,1.04,-.092],[s*.14,1.302,-.031],.028,.028);
  }
  pad(paint,0,1.53,.212,.172,.188,.181);
  pad(black,0,1.478,.245,.173,.122,.18);
  pad(visor,0,1.54,.284,.171,.091,.155);
  pad(paint,0,1.438,.31,.143,.046,.116);
  for(const s of [-1,1]) pad(trim,s*.17,1.533,.235,.013,.035,.035);
  bakeStatic(rider);
}
