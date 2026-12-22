import * as THREE from 'three';
import { LAYOUT } from '../islands/coral/layout.js';
import { createRng, smoothstep } from '../shared/core/rng.js';
import {
  ISLES, SEGMENTS, SCALE, heightField, groundHeight, coasterRail,
  WHEEL, BEACON, PAGODA, KEEP, RING, TOWERS,
} from './geography.js';

const N = SEGMENTS + 1, TAU = Math.PI * 2;
const white = 0xfff5db, red = 0xe64f2f, steel = 0x425766, gold = 0xffbf44;
const palettes = {
  coral: [0x628c3a, 0x335e31, 0x8e775e], emerald: [0x477735, 0x174a2b, 0x544d49],
  cloudveil: [0x749343, 0x345638, 0x84776b], dream: [0x748472, 0x414574, 0x89839c],
  neon: [0x778592, 0x3b515e, 0x616876],
};

function landscape(island, index, atlas, material) {
  const { half, step, id } = island, field = heightField(island);
  const geo = new THREE.PlaneGeometry(half * 2, half * 2, SEGMENTS, SEGMENTS);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  geo.setAttribute('color', colors);
  for (let i = 0; i < field.length; i++) {
    pos.setY(i, field[i]);
    atlas[index * N * N + i] = Math.round(255 * smoothstep(0, 45, -field[i]) ** .5);
  }
  geo.computeVertexNormals();
  const [sunny, shaded, stone] = palettes[id].map(value => new THREE.Color(value));
  const sand = new THREE.Color(0xe6cc9c), c = new THREE.Color(), turf = new THREE.Color();
  const random = createRng(index + 37);
  for (let i = 0; i < field.length; i++) {
    const h = field[i];
    if (h < -2) continue;
    const x = pos.getX(i), z = pos.getZ(i), ny = geo.attributes.normal.getY(i);
    const moisture = .48 + .22 * Math.cos(z * .018 + Math.sin(x * .021))
      + .16 * Math.sin(x * .043 + z * .014) + .25 * (random() - .5);
    const bare = Math.max(smoothstep(.9, .59, ny), smoothstep(266, 350, h + moisture * 54));
    turf.copy(sunny).lerp(shaded, moisture);
    c.copy(sand).multiplyScalar(.62 + .38 * smoothstep(0, 4, h));
    c.lerp(turf, smoothstep(5, 14, h + 4 * (moisture - .5))).lerp(stone, bare);
    c.multiplyScalar(.87 + random() * .23);
    if (id === 'emerald') {
      // Basalt lip and a hot, broken core down in the existing caldera.
      const d = Math.hypot(x, z + 9 * SCALE) + 18 * (moisture - .5);
      c.multiplyScalar(.36 + .64 * smoothstep(75, 155, d));
      const heat = (1 - smoothstep(30, 70, d)) * (.54 + .84 * random());
      c.r += heat * 2.4;
      c.g += heat * heat * .32;
      c.b += heat * .012;
    }
    colors.setXYZ(i, c.r, c.g, c.b);
  }
  // Retain the original diagonal but skip drawing the ocean floor.
  const indices = geo.index.array;
  let count = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], d = indices[i + 2];
    if (Math.max(field[a], field[b], field[d]) <= 0) continue;
    indices[count++] = a; indices[count++] = b; indices[count++] = d;
  }
  geo.setDrawRange(0, count);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `${id} · terrain`;
  // Paint paths and soft contact shadows directly into the static ground. No shadow maps.
  function stamp(x, z, radius, opacity, pigment = 0x0e1923) {
    const u = (x + half) / step, v = (z + half) / step, r = radius / step;
    for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(SEGMENTS, v + r); j++) {
      for (let k = Math.max(0, Math.ceil(u - r)); k <= Math.min(SEGMENTS, u + r); k++) {
        const f = 1 - ((u - k) ** 2 + (v - j) ** 2) / (r * r);
        if (f <= 0) continue;
        const i = j * N + k;
        c.fromBufferAttribute(colors, i).lerp(turf.setHex(pigment), f * opacity);
        colors.setXYZ(i, c.r, c.g, c.b);
      }
    }
  }
  return { mesh, stamp };
}

// Batch by shape within each island so that an entire island can be culled behind the pilot.
function kit(group, forms, material, ground, stamp) {
  const batches = new Map(), pose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  function part(form, color, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(form)) batches.set(form, []);
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    if (typeof rotation === 'number') pose.rotation.set(0, rotation, 0);
    else pose.quaternion.setFromUnitVectors(up, rotation);
    pose.updateMatrix();
    batches.get(form).push([pose.matrix.clone(), color]);
  }
  function pillar(x, z, bottom, top, r, color, form = 'post') {
    part(form, color, x, (bottom + top) / 2, z, r, top - bottom, r);
  }
  function beam(a, b, r, color) {
    const dir = new THREE.Vector3().subVectors(b, a);
    part('post', color, (a.x+b.x)/2, (a.y+b.y)/2, (a.z+b.z)/2, r, dir.length(), r, dir.normalize());
  }
  function flush() {
    const color = new THREE.Color();
    for (const [name, batch] of batches) {
      const mesh = new THREE.InstancedMesh(forms[name], material, batch.length);
      mesh.name = `${group.name} · ${name}`;
      batch.forEach(([matrix, tint], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.set(tint));
      });
      group.add(mesh);
    }
  }
  return { part, pillar, beam, flush, ground, stamp };
}

// Ridges occupy real depth planes behind each island. A low central saddle
// leaves the landmark silhouetted; the seeded folds continue around wide views.
function headlands(group, index) {
  const vertices = [], colors = [], faces = [];
  const random = createRng(815 + index), karst = index === 2;
  const stone = new THREE.Color([0x376963, 0x654e44, 0x407377, 0x625879, 0x364564][index]);
  const tone = new THREE.Color();
  const layers = [[-8200, 15500, 2460], [-4750, 10600, 1540], [-2450, 8100, 765]];
  for (const [z, span, rise] of layers) {
    const phase = random() * TAU;
    const start = vertices.length / 3;
    for (let i = 0; i <= 384; i++) {
      const t = i / 192 - 1, u = t * 28 + phase;
      const ridge = .44 + .19 * Math.sin(u) + .18 * Math.sin(2.61*u+.42) + .09 * Math.sin(6.8*u);
      const valley = smoothstep(.018,.29, Math.abs(t + .05*Math.sin(phase)));
      const peak = karst ? .14 + .76 * smoothstep(.43,.66,ridge) : ridge;
      const h = rise * ((peak + random.range(-.042, .051)) * (.35 + .65*valley) - .058);
      for (let j = 0; j <= 8; j++) {
        const v = j / 8;
        const fold = Math.sin(3.2*u+v*3)*.09 + Math.cos(13*u-v)*.045 + random.range(-.042,.042);
        vertices.push(t*span, h*v-28+fold*rise*v, z + rise*(.48*(1-v)+fold));
        tone.copy(stone).multiplyScalar(.47 + .58*v + fold + random()*.22);
        colors.push(tone.r,tone.g,tone.b);
        const k = start + i*9 + j;
        if (i && j) faces.push(k-10,k-1,k,k-10,k,k-9);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const mountains = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide }));
  mountains.name = 'Outer ranges';
  group.add(mountains);
}

function volcano(group, noise, time) {
  // Grow a folded basalt shield out of the existing northern volcanic shoulder.
  const geo = new THREE.PlaneGeometry(1, 1, 144, 34);
  const p = geo.attributes.position, colors = new THREE.BufferAttribute(new Float32Array(p.count*3), 3);
  const random = createRng(486), color = new THREE.Color();
  const hot = new THREE.Color(6.2,.68,.016), moss = new THREE.Color(0x26502c);
  for (let i = 0; i < p.count; i++) {
    const a = i % 145 * TAU / 144, t = Math.floor(i/145) / 34;
    const b = a + .045*Math.sin(t*17+a*6) + .02*Math.sin(t*31+a*15);
    const fault = Math.sin(b*11) + .57*Math.sin(b*24+.3) + .24*Math.sin(b*47);
    const r = (119 + 881*t**1.47) * (1 + .087*fault + .052*Math.cos(a*3));
    const h = 838*(1-t) + fault*(11+18*t) + 21*Math.cos(a*5) + random.range(-8,8);
    p.setXYZ(i, r*Math.cos(a), h, r*Math.sin(a));
    const lava = (1 - smoothstep(.14,.58,t)) * Math.max(i<145 ? .74 : 0, smoothstep(1.09,1.48,-fault));
    color.set(0x493835).lerp(moss, smoothstep(.38,.76,t));
    color.multiplyScalar(.62 + .22*fault + .4*random()).lerp(hot,lava);
    colors.setXYZ(i,color.r,color.g,color.b);
  }
  geo.setAttribute('color',colors);
  geo.computeVertexNormals();
  const basalt = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide }));
  basalt.name = '翡翠 · 玄武岩熔流';
  basalt.position.set(96,0,-576);
  group.add(basalt);
  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1340, 1060), new THREE.ShaderMaterial({
    uniforms: { uNoise: { value:noise }, uTime:time }, transparent:true, depthWrite:false,
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime;
      void main(){
        vec2 uv=vUv-vec2(.35, .09);
        vec3 n=texture2D(uNoise,uv*1.3-vec2(.016,.055)*uTime).rgb-.5;
        float w=.068+max(0.,uv.y)*.42;
        float d=abs(uv.x-uv.y*.35+n.r*w*.79+n.g*w*.29)/w;
        float alpha=(1.-smoothstep(.35,1.22,d+n.b*.44))*smoothstep(0.,.1,vUv.y)*(1.-smoothstep(.15,.87,uv.y));
        vec3 col=mix(vec3(.093,.071,.069),vec3(.42,.31,.26),clamp(.46+n.r+n.g*.42,0.,1.));
        col+=vec3(2.8,.41,.021)*exp(-abs(uv.y)*13.)*(1.-smoothstep(0.,1.,d));
        gl_FragColor=vec4(col,alpha*.76*smoothstep(0.,.1,min(vUv.x,1.-vUv.x)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  smoke.position.set(297,1274,-576);
  smoke.name = '火口热羽流';
  group.add(smoke);
}

function park({ part, pillar, beam, ground, stamp }) {
  for (const path of [LAYOUT.mainPath, ...Object.values(LAYOUT.paths)]) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [dx, dz] = path[i];
      const steps = Math.ceil(Math.hypot(dx - x, dz - z) * 2);
      for (let j = 0; j < steps; j++) stamp((x + (dx - x) * j / steps) * SCALE,
        (z + (dz - z) * j / steps) * SCALE, 29, .75, 0xdcc28d);
    }
  }
  stamp(0, 204, 154, .98, 0xe4c68e);
  for (const [i, stall] of LAYOUT.stalls.entries()) {
    const x = stall.x * SCALE, z = stall.z * SCALE, h = ground(x, z);
    pillar(x, z, h - 4, h + 23, 22, white);
    pillar(x, z, h + 23, h + 48, 32, [red, gold, 0x28a997, 0x3f78ca][i % 4], 'roof');
    stamp(x + 13, z - 5, 48, .6);
  }
  const { x, z, y, r } = WHEEL;
  for (const sign of [-1, 1]) {
    for (const side of [-1, 1]) {
      const foot = new THREE.Vector3(x + sign * 91, 8, z + side * 51);
      beam(foot, new THREE.Vector3(x, y, z + side * 24), 10, white);
    }
  }
  const hub = new THREE.Vector3(x, y, z);
  part('crown', gold, x, y, z, 28, 28, 26);
  const point = (i, radius, depth) => new THREE.Vector3(
    x + radius * Math.cos(i * TAU / 48), y + radius * Math.sin(i * TAU / 48), z + depth);
  for (let i = 0; i < 48; i++) {
    beam(point(i, r, 0), point(i + 1, r, 0), 6, white);
    beam(point(i, r - 20, 0), point(i + 1, r - 20, 0), 3, red);
    if (i % 2) continue;
    const p = point(i, r, 0);
    beam(hub, p, 2.6, white);
    part('box', [red, 0x168fbb, gold, 0x37b89a][i / 2 % 4], p.x, p.y - 7, z, 25, 24, 34);
    part('box', white, p.x, p.y + 5, z, 27, 5, 36);
    stamp(p.x + p.y * .52, z - p.y * .34, 33, .46);
  }
  const track = coasterRail();
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i], b = track[i + 1];
    beam(a, b, 9, red);
    if (i % 4 === 0) {
      pillar(a.x, a.z, ground(a.x, a.z) - 5, a.y, 5, white);
      stamp(a.x + a.y * .5, a.z - a.y * .3, 32, .34);
    }
    if (i % 2 === 0) part('box', gold, a.x, a.y + 6, a.z, 26, 4, 5, Math.atan2(b.x-a.x,b.z-a.z));
  }
  const bx = BEACON.x, bz = BEACON.z;
  for (let i = 0; i < 5; i++) pillar(bx, bz, i * 25, i * 25 + 25, 23 - i * 2, i % 2 ? red : white);
  pillar(bx, bz, 125, 137, 15, 0x294c65);
  pillar(bx, bz, 137, BEACON.top, 21, red, 'roof');

  // A timber jetty running along the sunlit side of the lagoon.
  part('box', 0x966038, 238, 17, 910, 1040, 12, 60);
  for (let i = 0; i < 22; i++) pillar(-270 + 48*i, 934, -3, 20, 4, 0x634736);
  for (let i = 0; i < 7; i++) {
    const dx = -221 + 150*i;
    part('box',white,dx,43,910,92,42,72);
    part('box',0x214554,dx,45,947,89,21,3);
    for (const offset of [-42,-14,14,42]) pillar(dx+offset,950,22,66,3,white);
    pillar(dx,910,64,99,79,i%3 ? 0xb24129 : 0x23a09e,'roof');
  }
  const random = createRng(107);
  for (let i = 0; i < 48; i++) {
    const dx = random.range(-1200,930), dz = random.range(520,850), base = ground(dx,dz);
    if (base < 1) continue;
    const top = new THREE.Vector3(dx+random.range(-19,19),base+random.range(51,106),dz);
    beam(new THREE.Vector3(dx,base-5,dz),top,4,0x66452a);
    for (let j=0;j<7;j++) {
      const a = j*TAU/7, mid = top.clone().add(new THREE.Vector3(14*Math.sin(a),14,14*Math.cos(a)));
      const tip = top.clone().add(new THREE.Vector3(36*Math.sin(a),random.range(-20,10),36*Math.cos(a)));
      beam(top,mid,6,0x365727);
      beam(mid,tip,5,0x608335);
    }
  }
}

function temple({ pillar, stamp, beam }) {
  const { x, z, y, top } = PAGODA;
  pillar(x, z, 104, y, 103, 0xb9ad98);
  for (let i = 0; i < 7; i++) {
    const r = 86 - i * 7, base = y + i * 37;
    pillar(x, z, base, base + 24, r * .65, 0xad4023);
    pillar(x, z, base + 6, base + 19, r * .67, 0x512924);
    pillar(x, z, base + 19, base + 23, r, gold);
    pillar(x, z, base + 23, base + 44, r, 0x23454b, 'roof');
    for (let j = 0; j < 8; j++) {
      const dx = Math.cos(j * TAU / 8), dz = Math.sin(j * TAU / 8);
      pillar(x + r * .63 * dx, z + r * .63 * dz, base, base + 20, 3, red);
      beam(new THREE.Vector3(x + r * .83 * dx, base + 23, z + r * .83 * dz),
        new THREE.Vector3(x + r * 1.08 * dx, base + 31, z + r * 1.08 * dz), 3, gold);
    }
  }
  pillar(x, z, y + 260, top, 9, gold, 'roof');
  stamp(x + 70, z - 47, 141, .62);
  // Red lacquer arch spanning the saddle below the temple.
  const arch = (i,dy) => new THREE.Vector3(i*24,159+dy-.62*i*i,286);
  for (let i=-14;i<14;i++) {
    beam(arch(i,0),arch(i+1,0),12,red);
    beam(arch(i,36),arch(i+1,36),4,red);
    beam(arch(i,9),arch(i,40),4,gold);
    if (i%4===0) {
      const post = arch(i,0);
      pillar(post.x,post.z,8,post.y-6,10,0x8d3929);
    }
  }
}

function skyKeep({ pillar, stamp, part }) {
  const { x, z, r, y, top } = KEEP;
  // Satellite crags and a tilted, gilt orbital frame around the keep.
  for (const [dx,dy,dz,size] of [[-780,304,-431,138],[264,442,-268,86],[606,259,105,132],[-538,638,-261,47]]) {
    pillar(dx,dz,dy-size*1.45,dy,size,0x645577,'spire');
    pillar(dx,dz,dy,dy+12,size,0x74a987);
    for (let j=-2; j<=2; j++) {
      const w = size*(.34-.07*Math.abs(j));
      pillar(dx+size*j*.31,dz,dy+10,dy+10+4*w,w,j%2 ? 0xd3a4d6 : 0xf8cede,'roof');
    }
  }
  for (let j=0; j<100; j++) {
    const a = j*TAU/100;
    part('box',gold,x+Math.cos(a)*317,y+78+Math.cos(a)*78,z+Math.sin(a)*317,6,8,21,-a);
    if (j%10===0) part('crown',white,x+Math.cos(a)*317,y+78+Math.cos(a)*78,z+Math.sin(a)*317,12,22,12);
  }
  pillar(x, z, y - KEEP.depth, y - KEEP.rim, r, 0x6b6078, 'spire');
  pillar(x, z, y - KEEP.rim, y, r, 0x64885a);
  pillar(x, z, y, y + 78, 86, 0xe7cfa3);
  for (let i = 0; i <= 8; i++) {
    const dx = i ? 98 * Math.cos(i * TAU / 8) : 0, dz = i ? 98 * Math.sin(i * TAU / 8) : 0;
    const radius = i ? 24 : 40, high = i ? y + 142 + (i % 2) * 30 : top;
    pillar(x + dx, z + dz, y, high - radius * 2.4, radius, white);
    pillar(x + dx, z + dz, high - radius * 2.7, high - radius * 2.4, radius * 1.19, gold);
    pillar(x + dx, z + dz, high - radius * 2.4, high, radius * 1.24, 0x4a4b9b, 'roof');
    pillar(x + dx, z + dz, high - 18, high, 5, gold, 'roof');
  }
  stamp(x + 198, z - 130, 205, .75);
}

function atoll({ part, pillar, stamp }) {
  const { radius, y, width } = RING;
  const blue = new THREE.Color(.08,3.7,6), rose = new THREE.Color(6,.09,1.8);
  const random = createRng(538);
  for (let j=-10;j<=10;j++) {
    const x=j*78, z=random.range(-800,-490), h=random.range(175,416)+(j%6===0 ? 265 : 0);
    const tint = j%3 ? blue : rose;
    part('box',0x293756,x,h/2,z,68,h,81);
    part('box',0x40547b,x,h-28,z,76,48,88);
    part('box',tint,x,h-6,z,77,7,89);
    for (let k=0;k<3;k++) {
      part('box',tint,x-24+k*8,h/2,z+41,4,h-78,3);
      for (let row=30;row<h-59;row+=17) {
        if (random()<.35) continue;
        part('box',random()<.8 ? 0x81e7fc : gold,x+4+9*k,row,z+41,6,5,3);
      }
    }
    if (h>390) {
      pillar(x,z,h,h+84,6,steel,'roof');
      pillar(x,z,h+78,h+88,4,rose);
    }
  }
  for (let i = 0; i < 96; i++) {
    const a = i * TAU / 96, x = Math.cos(a), z = Math.sin(a);
    part('box', steel, radius * x, y - 5, radius * z, width, 12, 37, -a);
    for (const d of [-1, 1]) {
      const r = radius + d * (width / 2 - 2);
      part('box', d < 0 ? blue : rose, r * x, y + 5, r * z, 6, 10, 37, -a);
    }
    if (i % 3 === 0) pillar(radius * x, radius * z, 0, y, 11, 0xa8bec7);
    stamp(radius * x + 42, radius * z - 26, 50, .56);
  }
  for (const [i, { x, z, top }] of TOWERS.entries()) {
    const tint = i % 2 ? blue : rose;
    part('box', 0x304b62, x, top / 2, z, 60, top, 60);
    for (let h = 45; h < top; h += 22) part('box', 0x94c3d2, x, h, z, 62, 4, 62);
    part('box', tint, x, top - 5, z, 64, 10, 64);
    part('box', tint, x + 24, top / 2, z + 30, 8, top, 3);
    for (let j = 0; j < top; j += 24) stamp(x + j * .52, z - j * .34, 47, .43);
  }
}

function forest(island, { part, ground, stamp }, random) {
  const { id } = island;
  if (id === 'neon') return;
  const parkland = id === 'coral', jungle = id === 'emerald';
  const reach = parkland ? 1710 : jungle ? 2510 : id === 'cloudveil' ? 2130 : id === 'dream' ? 1930 : 997, clusters = jungle ? 440 : 345;
  const vegetation = id === 'dream' ? [0x49596a, 0x776688, 0xb88998] : [0x28522b, 0x477030, 0x608333];
  for (let i = 0; i < clusters; i++) {
    const cx = random.range(-reach, reach), cz = random.range(-reach, reach);
    if (parkland && Math.hypot(cx, cz) < 680) continue;
    if (id === 'dream' && Math.hypot(cx,cz) < 660) continue;
    if (id === 'cloudveil' && Math.hypot(cx, cz - PAGODA.z) < 150) continue;
    for (let j = 0; j < 9; j++) {
      const x = cx + random.range(-96, 96), z = cz + random.range(-96, 96);
      const h = ground(x, z);
      if (h < 9 || h > 280 || (jungle && h > 205 && random() < .72)) continue;
      const r = random.range(12, jungle ? 34 : 25), tall = id === 'cloudveil';
      const tint = random.pick(vegetation);
      part(tall ? 'pine' : 'crown', tint, x, h + 7, z, r, tall ? r * 2.9 : r * .87, r * .91, random() * TAU);
      stamp(x + r * .61, z - r * .35, r * 1.9, .62);
    }
  }
}

export function createScenery(scene, noise, time = { value:0 }) {
  const atlas = new Uint8Array(N * N * ISLES.length), islands = [];
  const forms = {
    box: new THREE.BoxGeometry(), crown: new THREE.IcosahedronGeometry(1, 0),
    post: new THREE.CylinderGeometry(1, 1, 1, 8), roof: new THREE.CylinderGeometry(.05, 1, 1, 8),
    spire: new THREE.CylinderGeometry(1, .09, 1, 9), pine: new THREE.ConeGeometry(1, 1, 6, 1, true),
  };
  const material = new THREE.MeshStandardMaterial({ roughness: .76 });
  const soil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 });
  soil.onBeforeCompile = shader => {
    shader.uniforms.uTerrainNoise = { value: noise };
    shader.vertexShader = 'varying vec3 vSite;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSite = position;');
    shader.fragmentShader = 'varying vec3 vSite; uniform sampler2D uTerrainNoise;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 plane = vSite.xz + vSite.y * vec2(.3, .55);
        vec3 grain = texture2D(uTerrainNoise, plane / 147.).rgb;
        vec3 patchColor = texture2D(uTerrainNoise, plane / 715.).rgb;
        diffuseColor.rgb *= .58 + .35*grain.b + .35*patchColor.g + .15*grain.g;`);
  };
  const features = { coral: park, cloudveil: temple, dream: skyKeep, neon: atoll };
  ISLES.forEach((island, index) => {
    const group = new THREE.Group();
    group.name = island.name;
    group.position.set(island.x, 0, island.z);
    const { mesh, stamp } = landscape(island, index, atlas, soil);
    group.add(mesh);
    const ground = (x, z) => groundHeight(island.x + x, island.z + z);
    const draw = kit(group, forms, material, ground, stamp);
    forest(island, draw, createRng(721 + index));
    features[island.id]?.(draw);
    draw.flush();
    headlands(group,index);
    if (island.id === 'emerald') volcano(group,noise,time);
    islands.push(group);
    scene.add(group);
  });
  const shelf = new THREE.DataTexture(atlas, N, N * ISLES.length, THREE.RedFormat);
  shelf.minFilter = shelf.magFilter = THREE.LinearFilter;
  shelf.needsUpdate = true;
  return { shelf,islands };
}
