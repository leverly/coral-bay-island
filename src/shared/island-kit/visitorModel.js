import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft } from './loft.js';

// 正面 +Z，原点在鞋底。衣褶、腰带、鞋底和面部保留在顶点色，身体和四肢可分批实例化。
export const HIP = .735, SHOULDER = 1.224;
const ink = '#252333', ivory = '#f8edda';
export function visitorModel(style, shirt, skin, pants, accessory, heritage = false) {
  const hair = ['#3a241b', '#271e20', '#502d21', '#25212b', '#2c2221'][style % 5];
  const parts = [];
  function add(geo, color, x = 0, y = 0, z = 0) {
    const rgb = new T.Color(color);
    const normal = geo.attributes.normal;
    const data = new Float32Array(normal.count * 3);
    for (let i = 0; i < normal.count; i++) {
      const v = .88 + .14 * normal.getY(i);
      data.set([rgb.r*v, rgb.g*v, rgb.b*v], i*3);
    }
    geo.setAttribute('color', new T.BufferAttribute(data,3));
    parts.push(geo.translate(x,y,z));
  }
  function join() {
    const geo = mergeGeometries(parts);
    parts.length = 0;
    return geo;
  }
  const oval = (m,x,y,z,w,h,d,n=8) => add(new T.SphereGeometry(1,n,6).scale(w,h,d),m,x,y,z);
  const shape = (m,rows,n=10) => add(loft(rows,.83,n).rotateX(-Math.PI/2),m);
  const strip = (m,x,y,z,w,h,d,rot=0) => add(new T.BoxGeometry(w,h,d).rotateZ(rot),m,x,y,z);
  const slim = style % 2 === 0;
  shape(pants,[[.66,0,.14,.099],[.742,0,.168,.122],[.845,0,.14,.106]]);
  shape(shirt,[[heritage?.53:.775,0,heritage?.21:.166,heritage?.144:.126],
    [.815,0,.16,.12],[.92,0,slim?.127:.152,.102],[1.09,-.009,.171,.122],
    [1.216,0,.199,.108],[1.254,0,.185,.09],[1.29,0,.082,.075]]);
  shape(heritage?accessory:ivory,[[.812,0,.166,.124],[heritage?.897:.836,0,.154,.119]]);
  shape(skin,[[1.25,0,.064,.065],[1.38,-.01,.05,.049]],8);
  shape(ivory,[[1.268,0,.114,.087],[1.303,0,.081,.077]]);
  if (heritage) {
    strip(ivory,.004,1.144,.13,.032,.329,.012,-.51);
    strip(ivory,.045,1.206,.125,.025,.158,.012,.49);
  } else {
    strip(ivory,.087,1.139,.115,.066,.012,.014);
    if (style%3===0) strip(accessory,0,1.016,.123,.21,.026,.012);
  }
  // 下巴、颧骨、发际线分别塑形。发片压住后脑，发梢没有与头皮共面的区域。
  shape(skin,[[1.316,-.052,.052,.05],[1.358,-.023,.086,.096],
    [1.414,-.011,.112,.117],[1.493,0,.115,.119],[1.557,0,.083,.087]],12);
  for (const s of [-1,1]) {
    oval(skin,s*.108,1.407,0,.021,.032,.021,6);
    oval(ink,s*.046,1.436,.12,.011,.015,.009,6);
    strip(hair,s*.046,1.463,.115,.036,.007,.011,-s*.09);
  }
  oval(skin,0,1.406,.129,.016,.019,.016,6);
  strip('#9a5447',0,1.367,.121,.044,.007,.009);
  oval(hair,0,1.461,-.054,.124,.139,.099,12);
  add(new T.SphereGeometry(1,12,5,0,Math.PI*2,1.64).scale(.127,.124,.144).rotateX(-.23),hair,0,1.475,0);
  if (heritage || style===2) {
    oval(hair,0,heritage?1.576:1.375,-.111,.085,heritage?.086:.154,.083);
    if (heritage) strip(accessory,0,1.57,-.112,.25,.017,.02,.16);
  } else if (style!==3) {
    if (style===1) {
      oval(accessory,0,1.53,0,.141,.109,.152,12);
      oval(accessory,0,1.505,.143,.132,.014,.098,12);
    } else {
      shape('#e6c18d',[[1.488,0,.247,.262],[1.51,0,.244,.259],[1.53,0,.15,.158],
        [1.615,0,.133,.149],[1.644,0,.096,.12]],16);
      shape(accessory,[[1.53,0,.154,.162],[1.566,0,.147,.159]],16);
    }
  }
  if (!heritage && (style===1 || style===4)) {
    oval(accessory,0,1.035,-.138,.16,.207,.102);
    strip(pants,0,1.017,-.221,.202,.134,.04);
    strip(ivory,0,1.059,-.245,.192,.014,.014);
    for (const s of [-1,1]) strip(pants,s*.123,1.126,.092,.034,.294,.036,s*-.12);
  }
  const body = join();
  shape(pants,[[-.65,.02,.051,.051],[-.618,.02,.062,.059],[-.454,.021,.068,.071],
    [-.33,-.018,.061,.072],[-.12,0,.083,.096],[.019,0,.079,.092]],8);
  oval(ivory,0,-.676,.028,.066,.054,.121);
  strip(ink,0,-.721,.028,.121,.028,.209);
  strip(accessory,0,-.667,.096,.107,.018,.034);
  const leg = join();
  shape(skin,[[-.527,-.063,.028,.034],[-.416,-.029,.043,.046],[-.267,0,.045,.047],
    [-.102,0,.052,.059]],8);
  shape(shirt,[[heritage?-.443:-.191,0,heritage?.083:.066,heritage?.097:.069],
    [-.059,0,.072,.074],[.019,0,.058,.063],[.043,0,.035,.043]],8);
  oval(skin,0,-.546,.073,.037,.068,.041,6);
  return { body, leg, arm: join() };
}

// 站立姿势也供静态游客与售票员使用，肩髋原点与动态人群一致。
export function stand(model, material) {
  const group = new T.Group();
  group.add(new T.Mesh(model.body,material));
  const arms=[], legs=[];
  for(const s of [-1,1]){
    const arm=new T.Mesh(model.arm,material);
    arm.position.set(.191*s,SHOULDER,0);
    arm.rotation.z=s*.145;
    const leg=new T.Mesh(model.leg,material);
    leg.position.set(.083*s,HIP,0);
    arms.push(arm);
    legs.push(leg);
    group.add(arm,leg);
  }
  group.traverse(o=>{if(o.isMesh) o.castShadow=o.receiveShadow=true;});
  return { group, arms, legs };
}
