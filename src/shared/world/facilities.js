import * as THREE from 'three';
import { applySurface } from '../core/realMaterials.js';
import { M, bakeStatic, hipRoofGeometry, addRoofDetails } from '../island-kit/kit.js';

/* ================================================================== */
/*  五岛通用服务设施：酒店 + 能量补给亭。设施不参与项目完成度统计。          */
/* ================================================================== */

export const FACILITY_SPOTS = {
  coral: {
    hotel: { x: -5.45, z: -2.5 },
    energy: { x: 5.4, z: 8.85 },
  },
  emerald: {
    hotel: { x: 28, z: 9 },
    energy: { x: 27, z: 15 },
  },
  cloudveil: {
    hotel: { x: -10, z: 51 },
    energy: { x: 8, z: 50 },
  },
  dream: {
    hotel: { x: -8, z: 43 },
    energy: { x: 8, z: 43 },
  },
  neon: {
    // 西侧步道北面的平台，留出环道、站台和临街塔楼的通行空间。
    hotel: { x: -31.2, z: -7.7 },
    energy: { x: -31.6, z: -2.75 },
  },
};

const STYLES = {
  coral: { wall: '#d5a66f', roof: '#8c513b', trim: '#ffe1a4', accent: '#2c9a8d', glow: '#ffd17c', sign: '#8e4d3b' },
  emerald: { wall: '#806045', roof: '#4c3422', trim: '#f2d18e', accent: '#4d9c68', glow: '#ffd17c', sign: '#2f5d3a' },
  cloudveil: { wall: '#e5e0d5', roof: '#a13f41', trim: '#f6d27d', accent: '#b75a67', glow: '#ffd38e', sign: '#7d2834' },
  dream: { wall: '#8d83b8', roof: '#3a356b', trim: '#f5c8ff', accent: '#8e70ed', glow: '#f4c8ff', sign: '#413787' },
  neon: { wall: '#223858', roof: '#111c37', trim: '#7fe7ff', accent: '#22c8d8', glow: '#8aefff', sign: '#163d72' },
};

function makeLamp(group, style, x, y, z, size = 0.14) {
  const material = new THREE.MeshStandardMaterial({
    color: style.glow, emissive: style.glow, emissiveIntensity: 1.8, roughness: 0.35,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), material);
  bulb.position.set(x, y, z);
  group.add(bulb);
  const light = new THREE.PointLight(style.glow, 0.65, 8, 2);
  light.position.set(x, y + 0.04, z);
  group.add(light);
  return { bulb, light };
}

// The walkable footprint stays inside the original collider. Eaves are above eye level.
function workshop(group, style, island) {
  const city = island === 'neon', court = island === 'cloudveil', dream = island === 'dream';
  const finish = (color, scan, roughness, metalness = 0) => applySurface(
    new THREE.MeshStandardMaterial({ color, roughness, metalness }), scan,
    { repeat: [1.42, 1.18], strength: scan === 'metal' ? .35 : .68 });
  const wall = finish(style.wall, city ? 'metal' : island === 'emerald' ? 'wood' : 'rock', city ? .37 : .81);
  const frame = finish(style.sign, city ? 'metal' : 'wood', .59);
  const trim = finish(style.trim, 'metal', .36, .48);
  const roof = finish(style.roof, city ? 'metal' : 'rock', city ? .39 : .7, city ? .53 : .09);
  const paint = finish(style.accent, 'metal', .48, .23);
  const light = M(style.glow, { emissive: style.glow, emissiveIntensity: city ? .48 : .34, roughness: .26 });
  const floor = finish('#767369', 'stone', .84);
  const solid = (m, geo, x, y, z) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    group.add(o);
    return o;
  };
  const block = (m, x, y, z, w, h, d) => solid(m, new THREE.BoxGeometry(w, h, d), x, y, z);
  function canopy(w, d, y, h) {
    block(frame, 0, y-.072, 0, w-.08, .14, d-.08);
    if (city) {
      block(trim,0,y,0,w,.085,d);
      block(roof,0,y+.15,0,w-.03,.26,d-.04);
      block(light,0,y+.11,0,w,.039,d);
      for (const x of [-1,1]) block(paint,x*w*.38,y+.28,0,.14,.23,d*.92);
      return;
    }
    if (island === 'emerald' || island === 'coral') {
      // 森林小屋使用坡屋面和叠瓦。海湾的浅坡屋面包含带百叶的三角山墙。
      const angle = Math.atan2(h,w*.5);
      const run = Math.hypot(h,w*.5);
      const gable = new THREE.Shape();
      gable.moveTo(-w/2,0);
      gable.lineTo(0,h);
      gable.lineTo(w/2,0);
      gable.closePath();
      solid(wall, new THREE.ExtrudeGeometry(gable,{ depth:d-.4,bevelEnabled:false }),0,y,.2-d/2);
      for (const side of [-1,1]) {
        const slope = new THREE.Group();
        group.add(slope);
        slope.rotation.z = -side * angle;
        slope.position.set(side*w/4,y+h*.5,0);
        const rows = Math.ceil(run/.214);
        for (let j=0; j<rows; j++) {
          const panel = new THREE.Mesh(new THREE.BoxGeometry(run/rows+.052,.075,d),
            island==='coral' && j%3===1 ? frame : roof);
          panel.position.set(side*(-run/2 + (j+.5)*run/rows),.048,0);
          panel.rotation.z = -.128*side;
          slope.add(panel);
        }
        for (const z of [-1,1]) {
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(run+.213,.15,.128),island==='coral'?trim:frame);
          fascia.position.z = z*d/2;
          slope.add(fascia);
        }
      }
      block(paint,0,y+h+.054,0,.153,.131,d+.184);
      for(let i=0;i<4;i++) block(frame,0,y+h*(.19+.1*i),d/2-.182,w*(.252-i*.029),.056,.156);
      return;
    }
    const props = { upturn: court ? .36 : dream ? .14 : .018, curve: court ? 1.68 : 1.23,
      ridgeRatio: dream ? .14 : .55, tilePitch: .156, segV: 5 };
    solid(roof, hipRoofGeometry(w,d,h,props),0,y,0);
    const ridge = new THREE.Group();
    ridge.position.y = y;
    if (court) addRoofDetails(ridge,w,d,h,frame,props);
    if (dream) {
      solid(trim,new THREE.TorusGeometry(.211,.021,6,18),0,y+h+.17,0);
      solid(light,new THREE.OctahedronGeometry(.145),0,y+h+.174,0);
    }
    group.add(ridge);
    if (dream) {
      for (const s of [-1,1]) {
        const x = w * .345 * s;
        solid(frame,new THREE.CylinderGeometry(.195,.242,.8,12),x,y+.42,0);
        solid(roof,new THREE.ConeGeometry(.34,.93,12),x,y+1.24,0);
        solid(light,new THREE.OctahedronGeometry(.089),x,y+1.78,0);
      }
    }
  }
  function window(x, y, z, w, h) {
    block(frame,x,y,z,w+.14,h+.16,.14);
    block(light,x,y,z+.073,w,h,.022);
    for (const s of [-1,1]) {
      block(trim,x+s*w*.5,y,z+.086,.043,h+.09,.048);
      block(trim,x,y+s*h*.5,z+.086,w+.12,.044,.057);
    }
    for (let j=-1;j<=1;j++) block(frame,x+w*j*.24,y,z+.096,.024,h,.038);
    block(frame,x,y+h*.206,z+.094,w,.041,.047);
    block(paint,x,y-h*.5-.042,z+.067,w+.21,.082,.246);
  }
  return { wall, frame, trim, roof, paint, light, floor, solid, block, canopy, window };
}

function buildHotel(style, spot, heightAt, island) {
  const y = heightAt(spot.x, spot.z);
  const group = new THREE.Group();
  group.name = 'facility-hotel';
  group.position.set(spot.x,y,spot.z);
  const { block, solid, canopy, window, wall, frame, trim, paint, floor, light } = workshop(group,style,island);
  block(floor,0,-.045,0,4.41,.53,3.52);
  block(wall,0,1.488,-.18,3.83,2.53,2.85);
  block(frame,0,.408,-.18,3.89,.36,2.9);
  block(trim,0,.613,-.18,3.92,.068,2.94);
  canopy(4.48,3.67,2.822,island === 'emerald' ? 1.78 : 1.2);
  for (const side of [-1,1]) {
    const x = side*1.82;
    block(frame,x,1.491,1.48,.154,2.66,.155);
    for (const h of [.361,.699,2.354,2.546]) block(trim,x,h,1.48,.197,.081,.196);
    block(frame,x-side*.19,2.425,1.482,.104,.629,.125).rotation.z = side*.757;
    window(side*1.163,1.51,1.27,.823,1.25);
    block(frame,side*.263,1.234,1.257,.513,2.019,.113);
    block(paint,side*.264,1.46,1.327,.413,1.333,.054);
    for (const h of [.634,1.811]) block(trim,side*.264,h,1.359,.43,.047,.04);
    solid(trim,new THREE.TorusGeometry(.053,.013,5,12),side*.095,1.189,1.384);
    for (const z of [-1.47,-.3,.93]) block(frame,side*1.917,1.573,z,.12,2.316,.122);
    for (const z of [-.902,.334]) {
      block(frame,side*1.938,1.584,z,.116,1.336,.893);
      block(light,side*2.002,1.58,z,.017,1.18,.73);
      for (const dy of [-.52,0,.52]) block(paint,side*2.031,1.58+dy,z,.041,.065,.763);
      block(frame,side*2.033,1.584,z,.055,1.204,.06);
    }
  }
  for (const h of [2.31,2.57]) block(frame,0,h,1.31,3.79,.091,.137);
  for (let j=-9;j<=9;j++) block(trim,j*.191,2.44,1.317,.043,.225,.085);
  bakeStatic(group);
  for (const x of [-1.55,1.55]) makeLamp(group,style,x,2.242,1.49,.119);
  return { group, y, collider: { t: 'r', x: spot.x, z: spot.z, hx: 2.25, hz: 1.85, rot: 0 } };
}

function buildEnergyStation(style, spot, heightAt, island) {
  const y = heightAt(spot.x, spot.z);
  const group = new THREE.Group();
  group.name = 'facility-energy-station';
  group.position.set(spot.x,y,spot.z);
  const { block, solid, canopy, wall, frame, trim, paint, floor, light } = workshop(group,style,island);
  block(floor,0,-.061,0,2.66,.448,2.06);
  block(wall,0,.584,0,2.19,.855,1.55);
  block(frame,0,1.656,-.68,2.11,1.555,.171);
  block(paint,0,1.694,-.575,1.92,1.233,.076);
  block(trim,0,1.037,.132,2.368,.114,1.711);
  for (let j=-7;j<=7;j++) block(j%2 ? paint : frame,j*.144,.556,.784,.135,.815,.065);
  for (const s of [-1,1]) {
    block(frame,s*1.047,1.61,.664,.108,1.658,.108);
    for (const h of [1.128,2.115]) block(trim,s*1.047,h,.664,.13,.062,.13);
  }
  canopy(2.77,2.15,2.443,.68);
  const cordial = ['#b64228','#f39731','#8eb73d'].map(color => M(color,{roughness:.47}));
  const label = M('#f5deae',{roughness:.75});
  for (let j=-4;j<=4;j++) {
    block(j%2 ? trim : paint,j*.281,2.234,.912,.273,.286,.046);
    for (let k=0;k<2;k++) {
      const h = k ? 1.526 : 1.061, x = j*.192, size = .211+.021*((j+4+k)%3);
      const fruit = cordial[Math.floor((j+4)/3)];
      solid(fruit,new THREE.CylinderGeometry(.068,.073,size,12),x,h+size*.5,-.368);
      solid(label,new THREE.CylinderGeometry(.072,.075,.096,12),x,h+size*.49,-.368);
      solid(trim,new THREE.CylinderGeometry(.046,.07,.044,12),x,h+size+.022,-.368);
      solid(frame,new THREE.CylinderGeometry(.048,.048,.044,12),x,h+size+.063,-.368);
    }
  }
  for (const h of [1.489,1.919]) block(frame,0,h,-.399,1.926,.075,.39);
  for (let i=-1;i<=1;i++) {
    block(frame,i*.439,1.124,.573,.405,.074,.337);
    for (let j=-1;j<=1;j++) {
      const x = i*.439+j*.131;
      solid(cordial[i+1],new THREE.SphereGeometry(.067,10,7),x,1.227,.61);
      solid(cordial[2],new THREE.SphereGeometry(.035,7,4),x+.018,1.294,.615)
        .scale.set(1,.31,.54);
    }
  }
  bakeStatic(group);
  for (const x of [-.811,.811]) makeLamp(group,style,x,2.091,.451,.094);
  return { group, y, collider: { t: 'r', x: spot.x, z: spot.z, hx: 1.45, hz: 1.15, rot: 0 } };
}

function serviceMarker(service, heightAt) {
  const markerX = service.type === 'hotel' ? service.x + 2.55 : service.x + 1.9;
  const markerZ = service.type === 'hotel' ? service.z + 2.25 : service.z + 1.75;
  return {
    key: service.type === 'hotel' ? 'hotel' : 'energy-shop',
    facility: service.type,
    x: markerX,
    z: markerZ,
    y: heightAt(markerX, markerZ),
    radius: service.type === 'hotel' ? 2.6 : 2.35,
    height: 2.55,
    signScale: 0.98,
    bg: service.bg,
    fg: service.fg,
    ring: service.ring,
    icon: service.type === 'hotel' ? '🛏️' : '🍙',
    title: service.type === 'hotel' ? '海岛酒店' : '能量补给站',
    sub: service.type === 'hotel' ? '雨林休憩屋 · 仅供观景' : '20 点 · 按 E 补充体力',
  };
}

/**
 * 创建一座岛的服务建筑。parent 可是 scene（珊瑚湾）或岛屿 root（主题岛）。
 */
export function createServiceFacilities({ islandId, parent, heightAt, includeHotel = true, includeEnergy = true } = {}) {
  const id = islandId || 'coral';
  const spots = FACILITY_SPOTS[id] || FACILITY_SPOTS.coral;
  const style = STYLES[id] || STYLES.coral;
  const group = new THREE.Group();
  group.name = `service-facilities-${id}`;
  const colliders = [];
  const services = [];
  const built = [];

  if (includeHotel) {
    const hotel = buildHotel(style, spots.hotel, heightAt, id);
    group.add(hotel.group); colliders.push(hotel.collider); built.push(hotel);
    services.push(serviceMarker({ type: 'hotel', ...spots.hotel, bg: style.sign, fg: '#fff4dc', ring: style.trim }, heightAt));
  }
  if (includeEnergy) {
    const energy = buildEnergyStation(style, spots.energy, heightAt, id);
    group.add(energy.group); colliders.push(energy.collider); built.push(energy);
    services.push(serviceMarker({ type: 'energy', ...spots.energy, bg: style.accent, fg: '#f3ffff', ring: style.trim }, heightAt));
  }

  group.traverse((obj) => {
    if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; }
  });
  parent?.add(group);
  return { group, services, colliders, built, spots, style };
}
