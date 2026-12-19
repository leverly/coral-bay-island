import * as THREE from 'three';
import { applySurface } from '../shared/core/realMaterials.js';
import { getSharedNoise } from '../shared/core/noiseTexture.js';
import { createRng, smoothstep } from '../shared/core/rng.js';
import { createAirspace } from './airspace.js';
import { createFleet } from './fleet.js';
import { ISLES } from './geography.js';
import { Skin } from './aircraft.js';

// Props are modelled Y-up, viewed from +Z. One rotation takes them into
// gameplay space: +X right, -Z up, +Y towards the viewer.
function layer(scene, name) {
  const group = new THREE.Group();
  group.name = name;
  group.rotation.x = -Math.PI / 2;
  group.position.y = -124;
  group.visible = false;
  scene.add(group);
  return group;
}

// Translucent local phenomena only. Depth test stays on so the pilot, missiles
// and tracers are never painted over, even if the pilot is inside the ash.
function veil(group, time, w, h, x, y, z, fragment) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.ShaderMaterial({
    uniforms: { uTime:time, uNoise:{ value:getSharedNoise() } },
    transparent:true, depthWrite:false,
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv;
      uniform sampler2D uNoise;
      uniform float uTime;
      void main(){
        ${fragment}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.set(x,y,z);
  mesh.renderOrder = -30;
  group.add(mesh);
  return mesh;
}

function ashCloud(group,time) {
  veil(group,time,450,280,0,65,0, /* glsl */ `
    vec2 p = 2.*vUv-1.;
    vec2 uv = vUv * vec2(1.38,.93);
    vec3 a = texture2D(uNoise,uv*.77-vec2(.023,.012)*uTime).rgb-.5;
    vec4 b = texture2D(uNoise,uv*1.34+a.rg*.09-vec2(.041,.022)*uTime);
    float r = length(p);
    float billow = .65*a.r+.29*a.g+.35*(b.r-.5)+.11*(b.g-.5);
    float mask = 1.-smoothstep(.79,1.,r+.16*billow);
    float edge = smoothstep(.63,.98,r+.32*billow);
    float alpha = mask * clamp(.61+billow*.35,.32,.74);
    vec3 ash = mix(vec3(.023,.018,.029),vec3(.29,.22,.21),clamp(.38+billow+p.y*.22,0.,1.));
    ash += vec3(.38,.19,.081)*edge*(.86+p.y*.62);
    ash += vec3(1.7,.24,.023)*smoothstep(.83,.97,b.a)*max(0.,.23-p.y);
    gl_FragColor = vec4(ash,alpha);
  `).name = '翡翠 · 火山灰盲区';
}

function windLane(group,time) {
  veil(group,time,1170,150,-35,190,0, /* glsl */ `
    vec2 p = vUv;
    float mask = smoothstep(0.,.046,min(p.x,1.-p.x))*smoothstep(0.,.074,min(p.y,1.-p.y));
    float rim = smoothstep(.35,.47,abs(p.y-.5));
    float bend = .014*sin(p.x*22.-uTime*3.7)+.01*sin(p.x*35.-uTime*5.2+p.y*9.);
    vec2 stream = vec2(p.x-.24*uTime,p.y+bend);
    vec3 n = texture2D(uNoise,stream*vec2(1.2,3.7)).rgb;
    float ribbon = smoothstep(.49,.8,n.g)*smoothstep(.53,.74,n.r);
    // Short, bright leading ends with longer tails streaming to the left.
    float lane = stream.y*19.;
    float seed = fract(sin(floor(lane)*47.09)*134.3);
    float phase = fract(p.x*3.8 - uTime*(.82+seed*.61)+seed*19.);
    float line = 1.-smoothstep(.014,.16,abs(fract(lane)-.5));
    float streak = line*smoothstep(.44,.98,phase)*(1.-smoothstep(.97,1.,phase));
    float alpha = mask * (.10+.12*rim+.32*ribbon+.58*streak);
    gl_FragColor = vec4(mix(vec3(.038,.54,.88),vec3(.96,2.2,2.3),streak+ribbon*.53+rim*.19),alpha);
  `).name = '星梦 · 向东风廊';
}

function passengerHull() {
  const batch = new Skin();
  const white=0xfff5d9, navy=0x103350, red=0xeb501d, glass=0x0a3449;
  const stations = [[-49,7],[-40,10],[-16,10.5],[19,10],[38,6],[49,.3]];
  const ring = (y,s) => [...stations,...stations.slice().reverse().map(([x,r])=>[x,-r])]
    .map(([x,r])=>[x*s,y+Math.max(0,x-24)*.12,r*s]);
  const belts = [[-13,.88,navy],[-11,.91,red],[-5,.98,navy],[-3,.99,0x06abc1],[-1,1,white]];
  for (let i=1;i<belts.length;i++) batch.join(ring(...belts[i-1]),ring(...belts[i]),belts[i][2]);
  batch.face(white,...ring(-1,1));
  // Recessed saloon windows, continuous passenger balconies and bridge visor.
  for (let i=0;i<2;i++) {
    const base = -1+i*7, span = 75-i*9;
    batch.box(white,-4,base+3.5,0,span,7,17);
    batch.box(white,-4,base+7,0,span+3,1.2,20);
    batch.box(glass,-4,base+4,8.6,span-2,3.4,.45);
    for (let x=-span/2;x<span/2;x+=5) batch.box(white,x-4,base+4,8.96,.84,4,.4);
    batch.box(i?red:navy,-4,base+1,8.9,span,.94,.7);
  }
  batch.box(white,16,15,0,21,4,14);
  batch.box(glass,16,17,0,23,4,15);
  batch.box(white,16,19.5,0,25,1.4,16);
  batch.rod(navy,[13,20,0],[13,29,0],.85,.49);
  batch.box(white,13,27,0,8,1,2);
  batch.rod(red,[-18,13,0],[-21,23,0],5.3,4.5);
  batch.rod(navy,[-21,23,0],[-21.5,25,0],4.6,4.6);
  for (let i=0;i<3;i++) {
    batch.box(red,-31+i*12,8,10.2,9,2.8,2.8);
    batch.box(white,-31+i*12,9.5,10.2,8,.7,2.5);
  }
  for (let i=0;i<13;i++) batch.box(0x637783,-38+i*6,-7,10,.84,1.4,1);
  return batch.geometry();
}

function harbor(group,time) {
  const hull = passengerHull();
  const boats = Array.from({length:3},(_,i)=>{
    const boat = new THREE.Group();
    boat.name = `珊瑚湾 · 客渡 ${i+1}`;
    const paint = new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:.58 });
    boat.add(new THREE.Mesh(hull,paint));
    veil(boat,time,194,19,-46,-13,-14, /* glsl */ `
      vec2 p = vec2(vUv.x,abs(vUv.y-.5)*2.);
      float n = texture2D(uNoise,vec2(p.x*.82+uTime*.22,p.y*.23)).g;
      float foam = (1.-smoothstep(.11,.96,p.y+n*.28))*smoothstep(0.,.53,p.x)*(1.-smoothstep(.94,1.,p.x));
      gl_FragColor = vec4(mix(vec3(.047,.34,.41),vec3(1.3,1.63,1.8),n),foam*.89);
    `);
    group.add(boat);
    return { boat,paint };
  });
  const buoy = new Skin();
  buoy.rod(0x135753,[0,0,0],[0,6,0],14,11);
  for (let i=0;i<5;i++) buoy.rod(i%2?0xfdf4d2:0x008968,[0,6+i*9,0],[0,15+i*9,0],8-i,7-i);
  buoy.box(0x214554,0,52,0,16,3,14);
  buoy.rod(0x54ffb4,[0,53,0],[0,61,0],5);
  buoy.rod(0x155847,[0,61,0],[0,67,0],8,1);
  const beacon = new THREE.Mesh(buoy.geometry(), new THREE.MeshStandardMaterial({vertexColors:true}));
  beacon.position.set(700,-433,-27);
  beacon.name = '珊瑚湾 · 出口航标';
  group.add(beacon);
  veil(group,time,70,70,700,-376,-16, /* glsl */ `
    float r=length(2.*vUv-1.);
    float pulse=.48+.52*pow(.5+.5*cos(5.*uTime),4.);
    gl_FragColor=vec4(.07,3.6,1.34,pulse*exp(-r*4.3));
  `).material.blending = THREE.AdditiveBlending;
  return ferries => {
    boats.forEach(({boat,paint},i)=>{
      const f = ferries?.[i];
      boat.visible = !!f && f.hp>0;
      if (!boat.visible) return;
      boat.position.set(f.x,-f.z,0);
      boat.rotation.z = .013*Math.sin(time.value*2.4+i) + (f.hp===1 ? -.05 : 0);
      paint.emissive.setRGB((f.flash||0)*2,.01,0);
    });
  };
}

function crag(group,left,right,top,material) {
  const random = createRng(570+top), height = 455-top, w = right-left;
  // A near-rectangular cliff with vertically jointed rock, moss and ledges.
  // Its rim follows the obstruction, including the surface the pilot rolls over.
  const geo = new THREE.PlaneGeometry(w,height,32,56), pos=geo.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
  const color = new THREE.Color(), moss = new THREE.Color(0x6a9238);
  for (let i=0;i<pos.count;i++) {
    const u = i%33 / 32, v = Math.floor(i/33)/56;
    const x = (u-.5)*w, y = height*(.5-v);
    const seam = Math.abs(Math.cos(x*.21+v*2.5+Math.sin(y*.052)*.36));
    const edge = Math.pow(Math.abs(u*2-1),5);
    const shelf = Math.sin(y*.12+x*.03)+Math.sin(y*.18+x*.06);
    const depth = seam*6 + 3*shelf + random.range(-2,2) - 29*edge - 14*Math.exp(-v*65);
    pos.setXYZ(i, x-Math.sign(x)*edge*random.range(0,3.5),y-(1-v)*random.range(0,3),depth);
    color.set(0x78736a).lerp(moss,1-smoothstep(.015,.067,v+seam*.029-.011*shelf));
    color.multiplyScalar((.5+.42*seam+.07*shelf+random()*.24)*(1-.55*v));
    colors.setXYZ(i,color.r,color.g,color.b);
  }
  geo.setAttribute('color',colors);
  geo.computeVertexNormals();
  const cliff = new THREE.Mesh(geo,material);
  cliff.position.set((left+right)*.5,-(455+top)*.5,0);
  cliff.name = `云阙 · 岩柱 ${left}`;
  group.add(cliff);
}

function flotilla(world) {
  const formation = new THREE.Group(), root = new THREE.Group();
  const fleet = createFleet(root);
  // The carrier is only ~200 screen units long. Skip subpixel flight-deck detail.
  for (const part of root.children[0].children) {
    if (part.isInstancedMesh || part.name==='Flight deck markings') part.visible=false;
  }
  root.position.z = -6000;
  formation.add(root);
  formation.scale.setScalar(.46);
  formation.rotation.y = -Math.PI/2-.196;
  world.add(formation);
  return { formation, update:fleet.update };
}

export function createTheater(world,scene) {
  const airspace = createAirspace(world), fleet = flotilla(world);
  const time = { value:0 };
  const props = ISLES.slice(0,4).map(isle=>layer(scene,isle.name));
  const moveFerries = harbor(props[0],time);
  ashCloud(props[1],time);
  const rock = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.93, side:THREE.DoubleSide });
  applySurface(rock,'rock',{repeat:[1.4,4.5],strength:.78});
  crag(props[2],-305,-190,40,rock);
  crag(props[2],175,285,150,rock);
  windLane(props[3],time);

  function update(dt,s,camera,background) {
    time.value = s.time;
    const { sector,player } = s, isle = ISLES[sector];
    const width = camera.right-camera.left, height = camera.top-camera.bottom;
    const cx = camera.position.x, cz = camera.position.z;
    const low = THREE.MathUtils.clamp(player.z/440,-1,1);
    const range = [3700,3700,3680,3280,3420][sector];
    const focal = range*.595, eye = 179-43*low;
    // Off-axis projection keeps verticals straight. A point on the sea directly
    // below the combat plane projects to z=455 for every aspect and camera pan:
    // z = horizon + focal * (eye-worldY) / distanceFromEye.
    const horizon = 455-focal*eye/(range*.31);
    background.near = 5;
    background.far = 65000;
    background.zoom = 1;
    background.fov = THREE.MathUtils.radToDeg(2*Math.atan(height/(2*focal)));
    background.position.set(isle.x+.68*cx+.28*player.x,eye,isle.z+range-108*low);
    background.rotation.set(0,0,0);
    background.setViewOffset(width,height,0,cz-horizon,width,height);
    background.updateMatrixWorld();

    const ship = fleet.formation.position;
    ship.set(isle.x+343+85*Math.sin(s.time*.062),0,isle.z+range*.551);
    fleet.update(dt,s.time);
    airspace.update(dt,s.time,background,sector,ship);
    for (let i=0;i<props.length;i++) props[i].visible = i===sector;
    if (sector===0) moveFerries(s.ferries);
  }
  return { update };
}
