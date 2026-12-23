import { epiphytes } from '../../shared/island-kit/epiphytes.js';
import { createRng } from '../../shared/core/rng.js';
import * as THREE from 'three';
import { bakeStatic, M } from '../../shared/island-kit/kit.js';
import { getSharedNoise } from '../../shared/core/noiseTexture.js';
import { CASTLE, LAKE, height } from './terrain.js';
import { part, box, glow, gold, slate, ice, ivory, warm } from './paths.js';
import { lancet } from './keep.js';
import { moonLake } from './experiences.js';

const tau = Math.PI * 2,
  V = THREE.Vector3;
const band = (g, m, x, y, z, r, w) => part(g, new THREE.TorusGeometry(r, w, 6, 48), m, x, y, z);
export function decorateSky({ root, rng, minerals, makeFloatingIsle, updatables }) {
  const dust = [],
    colors = [];
  for (const [x, y, z, r, color] of [
    [-98, 92, -171, 18, '#ffdfed'],
    [118, 89, -180, 12, '#b9faff'],
  ]) {
    const moon = new THREE.ShaderMaterial({
      uniforms: { cloud: { value: getSharedNoise() }, base: { value: new THREE.Color(color) } },
      vertexShader: `varying vec3 norm; varying vec2 st; void main(){
      norm=normalize(normalMatrix*normal); st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `uniform sampler2D cloud;uniform vec3 base;varying vec3 norm;varying vec2 st;
    void main(){
     vec3 n=normalize(norm);
     vec2 q=st*vec2(2.,1.);
     float bands=texture2D(cloud,q*vec2(.41,1.4)).g;
     float land=texture2D(cloud,q+bands*.06).r+.33*texture2D(cloud,q*3.).g;
     float sun=smoothstep(-.63,.84,dot(n,normalize(vec3(-.77,.56,.48))));
     vec3 c=base*(.56+sun*.72)*(.68+.49*land);
     c+=vec3(.38,.41,.62)*(pow(1.-abs(n.z),2.)+.07);
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
    });
    part(root, new THREE.SphereGeometry(r, 56, 36), moon, x, y, z);
    const haze = new THREE.ShaderMaterial({
      uniforms: { base: { value: new THREE.Color(color) } },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      vertexShader:
        'varying vec3 n; void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 n;uniform vec3 base;void main(){
    float k=smoothstep(.06,.8,abs(normalize(n).z));
    gl_FragColor=vec4(base,k*k*.39);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    });
    part(root, new THREE.SphereGeometry(r * 1.63, 48, 32), haze, x, y, z);
    for (const f of [1.57, 1.67, 1.71]) {
      const orbit = band(
        root,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.66, depthWrite: false, fog: false }),
        x,
        y,
        z,
        r * f,
        r * (f === 1.57 ? 0.038 : 0.01),
      );
      orbit.rotation.set(1.48, 0.3, x > 0 ? -0.4 : 0.47, 'ZXY');
    }
  }
  for (let i = 0; i < 2450; i++) {
    const a = rng() * tau,
      r = 138 + rng() * 42,
      s = 0.4 + 0.19 * Math.sin(2 * a) + 0.18 * (rng() + rng() + rng() - 1.5);
    dust.push(Math.cos(a) * r, s * r, Math.sin(a) * r);
    colors.push(...new THREE.Color(rng.pick(['#ffd7ed', '#fff7ac', '#7eeeff', '#ffffff'])).toArray());
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  root.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.52, vertexColors: true, fog: false })));
  // 大型浮礁保持在翼行航道外，水晶簇随岩体一起升降。
  for (const [x, y, z, r] of [
    [-25, 20, -24, 4.7],
    [17, 22, -31, 4],
    [-43, 27, 9, 3.2],
    [25, 19, 9, 3.1],
    [8, 30, -36, 1.9],
    [-83, 29, 4, 6.3],
    [81, 35, -38, 5],
    [103, 16, 29, 4],
    [-43, 21, 76, 5],
    [31, 21, -86, 6],
  ]) {
    const isle = makeFloatingIsle(rng, minerals, {
      radius: r,
      depth: r * 1.65,
      crystals: 6,
      crystalColors: ['#ff99d2', '#67deff', '#ffd981'],
      tree: true,
    });
    isle.position.set(x, y, z);
    root.add(isle);
    updatables.push((t) => (isle.position.y = y + 0.57 * Math.sin(0.53 * t + x)));
  }
}

export function decorateCastle(ctx, g, wall, roofs, win) {
  const { colliders, root, experiences } = ctx;
  colliders.push({ t: 'r', x: 0, z: -9, hx: 3.37, hz: 3.41, rot: 0 });
  for (const s of [-1, 1])
    for (const d of [-2.6, 2.5]) {
      colliders.push({ t: 'c', x: s * 4.05, z: -9 + d * 1.5, r: 1.65 });
    }
  // 后排尖塔沿用前塔的尖拱券，每圈留出石柱之间的间隔。
  const arch = new THREE.ExtrudeGeometry(lancet(0.325, 1.56), {depth: 0.075, bevelEnabled: false, curveSegments: 4});
  const pane = new THREE.ShapeGeometry(lancet(0.234, 1.394), 4);
  for (const [x, z, h, r] of [
    [0, -2.25, 14, 1.52],
    [-1.51, -3.45, 10.2, 0.73],
    [1.51, -3.45, 11, 0.76],
    [-4.48, 0.32, 6.7, 0.66],
    [4.48, 0.32, 7.1, 0.66],
  ]) {
    part(g, new THREE.CylinderGeometry(0.91 * r, r, h - 2, 20), wall, x, h / 2 + 1, z);
    const profile = [
      [1.37, -0.08],
      [1.39, 0],
      [1.15, 0.34],
      [0.72, 1.21],
      [0.33, 2.23],
      [0.09, 3.5],
      [0, 3.73],
    ];
    part(
      g,
      new THREE.LatheGeometry(
        profile.map(([u, v]) => new THREE.Vector2(u * r, v * r)),
        24,
      ),
      roofs[Number(x !== 0)],
      x,
      h,
      z,
    );
    for (const [a, b] of [
      [0, 1.38],
      [0.35, 1.16],
      [1.22, 0.73],
      [2.24, 0.34],
    ]) {
      band(g, gold, x, h + a * r, z, b * r, 0.05).rotation.x = Math.PI / 2;
    }
    for (let j = 0; j < 9; j++) {
      const a = (j * tau) / 9;
      const frame = new THREE.Group();
      frame.position.set(x, h - 1.26, z);
      frame.rotation.y = a;
      g.add(frame);
      const surface = r * (0.91 + 0.09 * 1.26 / (h - 2));
      part(frame, arch, slate, 0, -0.78, surface - 0.048);
      part(frame, pane, win, 0, -0.70, surface + 0.036);
      box(frame, gold, 0, -0.14, surface + 0.046, 0.249, 0.038, 0.02);
      box(frame, gold, 0, -0.022, surface + 0.046, 0.022, 1.32, 0.02);
      box(frame, ivory, 0, -0.786, surface, 0.373, 0.093, 0.159);
    }
    part(g, new THREE.OctahedronGeometry(0.178), warm, x, h + 3.7 * r, z).scale.y = 2;
    part(g, new THREE.CylinderGeometry(0.023, 0.041, 1.59, 6), gold, x, h + 4 * r, z);
    part(g, new THREE.ConeGeometry(0.25, 0.93, 3), M('#bb2862'), x + 0.45, h + 4 * r + 0.43, z).rotation.z =
      -Math.PI / 2;
    if (Math.abs(x) > 4) colliders.push({ t: 'c', x: x * 1.5, z: -9 + z * 1.5, r: 1 });
  }
  for (let i = 0; i < 56; i++) {
    const a = (i * tau) / 56,
      x = 6.91 * Math.sin(a),
      z = 6.91 * Math.cos(a);
    if (Math.abs(z) < 1.18 || (z > 0 && Math.abs(x) < 1.57)) continue;
    const edge = new THREE.Group();
    g.add(edge);
    edge.position.set(x, 2.1, z);
    edge.rotation.y = a;
    box(edge, slate, 0, 0.2, 0, 0.797, 0.4, 0.28);
    box(edge, gold, 0, 0.415, 0, 0.8, 0.07, 0.32);
    if (i % 2 === 0) box(edge, ivory, 0, 0.54, 0, 0.38, 0.3, 0.31);
  }
  // 星门嵌在正门墙体上，操纵机关时依然能从桥上看见。
  const door = new THREE.Group();
  door.position.set(0, CASTLE.y + 2.09, -5.37);
  root.add(door);
  part(door, new THREE.CircleGeometry(1.66, 64), slate);
  for (const r of [1.66, 1.78]) band(door, gold, 0, 0, 0.04, r, 0.071);
  for (const side of [-1, 1]) box(door, gold, side * 1.77, -1.06, -0.04, 0.19, 2.19, 0.23);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    part(
      door,
      new THREE.OctahedronGeometry(i % 3 ? 0.047 : 0.087),
      warm,
      1.735 * Math.sin(a),
      1.735 * Math.cos(a),
      0.115,
    );
  }
  part(door, new THREE.ConeGeometry(0.154, 0.32, 5), warm, 0, 1.97, 0.1).rotation.z = Math.PI;
  bakeStatic(door);
  const rings = [1.39, 0.99, 0.59].map((radius, i) => {
    const g = new THREE.Group();
    door.add(g);
    const mat = glow('#a8badd');
    band(g, gold, 0, 0, 0.1, radius, 0.029);
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12;
      box(
        g,
        j % 3 ? ivory : gold,
        radius * Math.sin(a),
        radius * Math.cos(a),
        0.128,
        0.036,
        j % 3 ? 0.092 : 0.21,
        0.048,
      ).rotation.z = -a;
    }
    part(g, new THREE.OctahedronGeometry(0.157), mat, 0, radius, 0.155).scale.y = 1.21;
    bakeStatic(g);
    return { g, mat, start: [-1.4, 1.85, -0.99][i] };
  });
  const portal = part(
    door,
    new THREE.CircleGeometry(1.62, 64),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader:
        'varying vec2 v; void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float time; varying vec2 v; void main(){
    float r=length(v);float q=atan(v.y,v.x)*3.+r*10.-time*3.;
    float s=pow(.5+.5*sin(q+sin(q+r*17.)),3.);
    vec3 c=mix(vec3(.048,.019,.18),vec3(.68,.18,.68),s);
    c+=vec3(.25,.79,1.)*(.24*pow(.5+.5*sin(26.*r-3.*time),2.)+exp(-3.*r)*4.);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
    }),
    0,
    0,
    0.44,
  );
  const reset = () => {
    portal.visible = false;
    for (const [i, r] of rings.entries()) {
      r.g.rotation.z = r.start;
      r.mat.color.set(i ? '#807594' : '#ffa14e');
    }
  };
  reset();
  experiences.dream_gate = () => {
    let step = 0,
      finish = 0;
    return {
      hint: '左右转动亮环，星石对准顶部金冠时互动锁定',
      update({ dt, t, action, left, right, hint, cue, eye, target }) {
        const r = rings[step];
        if (r) {
          r.g.rotation.z += dt * 1.45 * (Number(left) - Number(right));
          const angle = THREE.MathUtils.euclideanModulo(r.g.rotation.z + Math.PI, tau) - Math.PI;
          const aligned = Math.abs(angle) < 0.21;
          r.mat.color.set(aligned ? '#62fff7' : '#ff944b');
          if (action && aligned) {
            r.g.rotation.z = 0;
            step++;
            cue('chime');
            hint(step === 3 ? '星门开启' : '已锁定 ' + step + '/3 · 转动下一环');
          } else if (action) hint('等星石转到正上方变成青色再锁定');
        } else {
          finish += dt;
          portal.visible = true;
          portal.material.uniforms.time.value = t;
          portal.scale.setScalar(THREE.MathUtils.smoothstep(finish, 0, 0.79));
        }
        eye.set(0, 16.74, -1.42 - Math.min(1.6, finish * 0.73));
        target.copy(door.position);
        return finish > 2.85;
      },
      stop: reset,
    };
  };
}

export function buildLake(ctx, bridges, sky) {
  const { root, walkDecks, updatables, experiences, rng } = ctx;
  const bank = createRng(467);
  const beds = [];
  for (let i=0;i<28;i++) {
    const a = i*2.4;
    for (let j=0;j<3;j++) {
      const r = bank.range(24.97,26.58);
      const x = Math.cos(a)*r + bank.range(-.69,.69), z = Math.sin(a)*r + bank.range(-.69,.69);
      if (Math.abs(x)<4 || Math.abs(z+9)<3 || Math.hypot(x+12,z-23.8)<2.8) continue;
      beds.push([x,height(x,z)-.08,z,bank.range(.66,1.48)]);
    }
  }
  const wind = {value:0};
  const petals = epiphytes(beds,wind,true);
  root.add(petals);
  updatables.push(t=>{wind.value=t;});
  const shore = new THREE.Group();
  shore.position.set(-12, 3, 23.8);
  const slab = box(shore, slate, 0, -0.11, 0, 3.5, 0.22, 4.4);
  walkDecks.push({ group: shore, mesh: slab, material: 'stone' });
  for (const s of [-1, 1]) {
    box(shore, gold, s * 1.61, 0.02, 0, 0.09, 0.04, 4.4);
    part(shore, new THREE.CylinderGeometry(0.14, 0.22, 2.9, 8), ivory, s * 1.55, -0.63, -2);
    part(shore, new THREE.OctahedronGeometry(0.23), ice, s * 1.55, 0.99, -2);
  }
  bakeStatic(shore);
  root.add(shore);
  // 分簇的睡莲、青石与发光花蕊打破圆形湖岸的轮廓，给南岸观月视线留出开口。
  const lilies = new THREE.Group();
  const leaf = M('#246978', { side: THREE.DoubleSide }),
    petal = M('#ffa7df', { emissive: '#c657ba', emissiveIntensity: 0.62 });
  const rock = M('#70628e', { flatShading: true });
  for (let j = 0; j < 55; j++) {
    const a = (j * tau) / 55;
    if (Math.abs(a) < 0.12 || (a > 5.41 && a < 6.05)) continue;
    for (let k = 0; k < 4; k++) {
      const b = a + rng.range(-0.057, 0.057),
        r = rng.range(23.6, 25.17);
      const stone = part(
        lilies,
        new THREE.DodecahedronGeometry(rng.range(0.29, 0.83), 0),
        rock,
        Math.sin(b) * r,
        2.32,
        Math.cos(b) * r,
      );
      stone.scale.y = rng.range(0.37, 0.83);
      stone.rotation.y = b;
    }
    if (j % 3 === 0) continue;
    for (let k = 0; k < 6; k++) {
      const b = a + rng.range(-0.072, 0.072),
        r = rng.range(19.3, 23.8),
        x = Math.sin(b) * r,
        z = Math.cos(b) * r;
      const pad = part(
        lilies,
        new THREE.CircleGeometry(rng.range(0.23, 0.59), 16, 0.2, 5.88),
        leaf,
        x,
        2.414 + 0.005 * k,
        z,
      );
      pad.rotation.set(-Math.PI / 2, rng() * tau, 0, 'YXZ');
      if (k % 3) continue;
      for (let i = 0; i < 8; i++) {
        const f = (i * tau) / 8;
        const p = part(
          lilies,
          new THREE.SphereGeometry(0.12, 6, 4),
          petal,
          x + 0.097 * Math.sin(f),
          2.51,
          z + 0.097 * Math.cos(f),
        );
        p.scale.set(0.51, 0.5, 1.46);
        p.rotation.set(-0.48, f, 0, 'YXZ');
      }
      part(lilies, new THREE.OctahedronGeometry(0.088), warm, x, 2.62, z);
    }
  }
  bakeStatic(lilies);
  root.add(lilies);
  const water = new THREE.Vector3(0, LAKE.y, 0);
  const falls = new THREE.Group();
  const flow = new THREE.ShaderMaterial({
    uniforms: { noise: { value: getSharedNoise() }, time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader:
      'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D noise;uniform float time;varying vec2 v;
    void main(){vec2 p=v*vec2(4.,.6)+vec2(0.,time*.58);
     float a=texture2D(noise,p).r+.6*texture2D(noise,p*2.+time*.19).g;
     gl_FragColor=vec4(mix(vec3(.12,.51,.85),vec3(.73,1.,1.),a*.74),smoothstep(.28,1.05,a)*.83);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`,
  });
  const splashes = [];
  for (const s of [-1, 1]) {
    const x = s * 6.86,
      z = -1.1;
    part(falls, new THREE.CylinderGeometry(0.71, 1.25, 11.85, 28, 1, true), flow, x, 8.25, z);
    for (let j = 0; j < 3; j++) {
      const ring = band(
        falls,
        new THREE.MeshBasicMaterial({ color: '#bafaff', transparent: true, opacity: 0.7, depthWrite: false }),
        x,
        2.42,
        z,
        1,
        0.028,
      );
      ring.rotation.x = Math.PI / 2;
      splashes.push(ring);
    }
  }
  root.add(falls);
  const points = [];
  for (let i = 0; i < 440; i++) {
    const a = rng() * tau,
      d = 24 * Math.sqrt(rng());
    points.push(d * Math.sin(a), 2.43 + rng() ** 6, d * Math.cos(a));
  }
  const flecks = new THREE.BufferGeometry();
  flecks.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const lights = new THREE.Points(
    flecks,
    new THREE.PointsMaterial({ color: '#fcfff2', size: 0.086, transparent: true, opacity: 0.81 }),
  );
  root.add(lights);
  updatables.push((t) => {
    lights.rotation.y = t * 0.013;
    flow.uniforms.time.value = t;
    splashes.forEach((ring, i) => {
      const a = (i / 3 + t * 0.49) % 1;
      ring.scale.setScalar(0.85 + a * 1.9);
      ring.material.opacity = 0.78 * (1 - a);
    });
  });
  experiences.dream_moon = moonLake(root, updatables, water, new V(-12, 4.64, 22.12), [
    bridges,
    petals,
    sky,
    root.getObjectByName('dream-keep'),
    falls,
  ]);
}
