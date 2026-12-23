import { bindWaterShadow, shadowUniforms, waterShadowGLSL } from '../../shared/core/coastalLight.js';
import { model } from '../../shared/island-kit/library.js';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { getSharedNoise } from '../../shared/core/noiseTexture.js';
import { bakeStatic, M, cylBetween } from '../../shared/island-kit/kit.js';
import { CANAL as C, BRIDGES, bridgeHeight } from './terrain.js';

// 镜像相机单独使用此层，主相机仍使用默认层。
export const MIRROR_LAYER = 19;
const V = THREE.Vector3;
const { damp, clamp, smoothstep } = THREE.MathUtils;
const southBerth = 22;
const northBerth = 49;
const berthOffset = 4.36;

// 低分辨率倒影只画岸边建筑和桥，避免重复绘制山林。离开河岸时仅保留远处水色。
function waterSurface({ root, updatables }, quay) {
  const surface = new Reflector(new THREE.PlaneGeometry(2 * C.end, 2 * C.half + 0.32), {
    textureWidth: 512,
    textureHeight: 320,
    multisample: 0,
    clipBias: 0.001,
  });
  surface.position.set(0, C.water, C.z);
  surface.rotation.x = -Math.PI / 2;
  const mat = surface.material;
  root.getObjectByName('theme-sky')?.layers.enable(MIRROR_LAYER);
  let sun;
  Object.assign(mat.uniforms, shadowUniforms(), { sunVector: { value: new V() } });
  const layer = MIRROR_LAYER;
  const fill = new THREE.HemisphereLight(0xffeccd, 0x886850, 1.8);
  fill.layers.set(layer);
  root.add(fill);
  for (const group of [quay, root.getObjectByName('cloudveil-shops'), root.getObjectByName('cloudveil-lanterns')])
    group.traverse(o => {
      if (!o.name.startsWith('LanternFrame-') && o.parent?.userData.prefab !== 'LanternFrame')
        o.layers.enable(layer);
    });
  mat.uniforms.waves = { value: getSharedNoise() };
  mat.uniforms.t = { value: 0 };
  mat.uniforms.strength = { value: 0 };
  mat.vertexShader = mat.vertexShader
    .replace('void main()', 'varying vec2 p; varying vec3 world; void main()')
    .replace('vUv = textureMatrix', 'p=position.xy; world=(modelMatrix*vec4(position,1.)).xyz; vUv = textureMatrix');
  mat.fragmentShader = `
    ${waterShadowGLSL}
    uniform vec3 sunVector;
    varying vec3 world;
    uniform sampler2D tDiffuse,waves;
    uniform float t,strength;
    varying vec2 p;
    varying vec4 vUv;
    #include <logdepthbuf_pars_fragment>
    void main(){
      #include <logdepthbuf_fragment>
      vec2 uv = p*vec2(.082,.17);
      vec2 noise=texture2D(waves,uv + vec2(t*.022,t*.036)).gb
        + .6*texture2D(waves,uv*1.9-vec2(t*.048,.0)).bg-.8;
      vec2 q=clamp(vUv.xy/max(vUv.w,.001)+vec2(.005,.022)*noise,.002,.998);
      vec3 refl=texture2D(tDiffuse,q).rgb;
      float edge=smoothstep(3.9,5.6,abs(p.y));
      vec3 pond=mix(vec3(.029,.064,.071),vec3(.007,.018,.024),edge)+noise.x*.009;
      vec3 V=normalize(cameraPosition-world);
      vec3 N=normalize(vec3(.14*noise.x,1.,.13*noise.y));
      float fres=.032+.968*pow(1.-clamp(dot(V,N),0.,1.),5.);
      float sun=sunAtWater(world);
      float spec=max(0.,dot(N,normalize(sunVector+V)));
      vec3 glint=vec3(1.,.49,.18)*sun*(.17*pow(spec,190.)+2.74*pow(spec,1850.));
      float amount=strength*(.24+.61*fres)*(1.-.29*edge);
      gl_FragColor=vec4(mix(pond*(.67+.33*sun),refl*vec3(.89,.84,.79),amount)+glint,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const mirror = surface.onBeforeRender;
  surface.onBeforeRender = function (renderer, scene, camera, ...rest) {
    if (scene.overrideMaterial || !camera.isPerspectiveCamera) return;
    sun ??= scene.children.find(o=>o.isDirectionalLight && o.castShadow);
    if (sun) mat.uniforms.sunVector.value.subVectors(sun.position,sun.target.position).normalize();
    bindWaterShadow(mat.uniforms,renderer,sun);
    const d = Math.hypot(camera.position.z - surface.matrixWorld.elements[14], camera.position.y);
    mat.uniforms.strength.value = 1 - smoothstep(d, 22, 42);
    if (d >= 42) return;
    surface.getReflectionCamera(camera).layers.set(layer);
    mirror.call(surface, renderer, scene, camera, ...rest);
  };
  updatables.push((t) => {
    mat.uniforms.t.value = t;
  });
  root.add(surface);
}

// 石券沿内外两条椭圆分块，收分和倒角在低机位、倒影里也能看到。
function voussoirs(frame, materials, a, sign) {
  const n = 33,
    step = Math.PI / n;
  for (let i = 0; i < n; i++) {
    const key = i === 16;
    const left = i * step + 0.005,
      right = (i + 1) * step - 0.005;
    const arc = (angle, r) => new V(-(5.22 + r) * Math.cos(angle), 0.3 + (3.63 + r) * Math.sin(angle), 0);
    const h = key ? 0.54 : 0.359 + 0.016 * Math.sin(4 * i);
    const shape = new THREE.Shape(
      [arc(left, 0.018), arc(right, 0.018), arc(right, h), arc(left, h)].map((p) => new THREE.Vector2(p.x, p.y)),
    );
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: key ? 0.208 : 0.125,
      bevelSize: 0.013,
      bevelThickness: 0.014,
      bevelSegments: 1,
    });
    const stone = new THREE.Mesh(geo, materials[i % materials.length]);
    stone.rotation.y = -Math.PI / 2;
    stone.position.x = a + (sign === 1 ? (key ? 0.18 : 0.107) : -0.012);
    frame.add(stone);
  }
}

function bridge({ m, block, part, colliders, walkDecks, rect, paperLantern }, quay, x, ashlar) {
  const w = x === 0 ? 4 : 3;
  const frame = new THREE.Group();
  frame.position.set(x, 0, C.z);
  const y = (z) => bridgeHeight(z + C.z);
  // 石券与顶板的曲线分别采样，拱腹留足乌篷船高度。
  const shape = new THREE.Shape();
  shape.moveTo(-9, -0.12);
  shape.lineTo(-5.22, -0.12);
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI;
    shape.lineTo(-5.22 * Math.cos(a), 0.3 + 3.63 * Math.sin(a));
  }
  shape.lineTo(5.22, -0.12);
  shape.lineTo(9, -0.12);
  for (let i = 18; i >= -18; i--) shape.lineTo(i / 2, y(i / 2) - 0.13);
  shape.closePath();
  const arch = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  const uv = arch.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.29, uv.getY(i) * 0.41);
  const body = new THREE.Mesh(arch, m.masonry);
  body.rotation.y = -Math.PI / 2;
  body.position.x = w / 2;
  frame.add(body);
  for (let i = 0; i < 40; i++) {
    const z = (i + 0.5) * 0.45 - 9,
      tilt = Math.atan((4.76 * z) / 81);
    block(frame, m.stone, 0, y(z) - 0.097, z, w + 0.34, 0.19, 0.45 / Math.cos(tilt) - 0.007).rotation.x = tilt;
  }
  for (const s of [-1, 1]) {
    const a = (s * w) / 2;
    colliders.push(rect(x + a, C.z, 0.1, 8.5));
    for (let i = -6; i <= 6; i++) {
      const z = 1.5 * i;
      const post = model('LotusPost');
      if (post) {
        post.position.set(a, y(z), z);
        frame.add(post);
      } else {
        block(frame, m.stone, a, y(z) + 0.41, z, 0.2, 0.97, 0.21);
        block(frame, m.bronze, a, y(z) + 0.92, z, 0.22, 0.08, 0.23);
        block(frame, m.stone, a, y(z) + 0.143, z, 0.277, 0.216, 0.29);
        block(frame, m.stone, a, y(z) + 0.848, z, 0.264, 0.086, 0.276);
        if (Math.abs(i) < 6) {
          part(
            frame,
            new THREE.LatheGeometry(
              [
                [0.121, 0],
                [0.132, 0.046],
                [0.101, 0.131],
                [0.046, 0.168],
                [0, 0.203],
              ].map((p) => new THREE.Vector2(...p)),
              8,
            ),
            m.stone,
            a,
            y(z) + 0.958,
            z,
          );
        }
      }
      if (Math.abs(i) === 3) {
        const yy = y(z) + 0.84;
        block(frame, m.red, a + s * 0.321, yy, z, 0.802, 0.104, 0.115);
        block(frame, m.bronze, a + s * 0.643, yy, z, 0.08, 0.143, 0.148);
        paperLantern(frame, m, m.scarlet, a + s * 0.584, yy - 0.527, z, 0.256, 0.216);
        part(frame, new THREE.CylinderGeometry(0.029, 0.052, 0.235, 7), m.bronze, a + s * 0.584, yy - 0.961, z);
      }
      if (Math.abs(i) === 6) {
        block(frame, m.red, a, y(z) + 1.53, z, 0.14, 1.45, 0.14);
        block(frame, m.tile, a, y(z) + 2.32, z, 0.48, 0.14, 0.48);
        paperLantern(frame, m, m.scarlet, a, y(z) + 1.78, z, 0.25, 0.18);
      }
      if (i === 6) continue;
      const slant = Math.atan((4.76 * (z + 0.75)) / 81);
      const fret = new THREE.Group();
      frame.add(fret);
      fret.position.set(a, y(z + 0.75) + 0.48, z + 0.75);
      fret.rotation.x = slant;
      for (const side of [-1, 1]) {
        block(fret, m.stone, 0, 0, side * 0.461, 0.077, 0.421, 0.067);
        block(fret, m.red, 0, 0, side * 0.321, 0.069, 0.394, 0.05);
        for (const k of [-1, 1])
          block(fret, m.bronze, 0, k * 0.092, side * 0.108, 0.062, 0.044, 0.288).rotation.x = k * side * 0.699;
      }
      block(fret, m.dark, 0, -0.163, 0, 0.115, 0.048, 0.964);
      block(fret, m.dark, 0, 0.163, 0, 0.115, 0.048, 0.964);
      for (const h of [0.24, 0.72]) {
        const rail = block(
          frame,
          h > 0.6 ? m.red : m.stone,
          a,
          y(z + 0.75) + h,
          z + 0.75,
          0.12,
          0.113,
          1.5 / Math.cos(Math.atan((4.76 * (z + 0.75)) / 81)),
        );
        rail.rotation.x = Math.atan((4.76 * (z + 0.75)) / 81);
      }
    }
    voussoirs(frame, ashlar, a, s);
    for (const [r, t, mat] of [
      [0.202, 0.031, m.dark],
      [0.157, 0.018, m.bronze],
    ]) {
      part(frame, new THREE.TorusGeometry(r, t, 6, 24), mat, a + s * 0.212, 4.228, 0).rotation.y = Math.PI / 2;
    }
    part(frame, new THREE.BoxGeometry(0.036, 0.132, 0.132), m.bronze, a + s * 0.224, 4.228, 0).rotation.x = Math.PI / 4;
    for (const end of [-1, 1]) {
      const zz = end * 4.64;
      const seal = model('RiverSeal');
      if (seal) {
        seal.position.set(a + s * .041, 3.065, zz);
        seal.rotation.y = s * Math.PI / 2;
        frame.add(seal);
        continue;
      }
      for (const [r, depth, mat] of [
        [0.38, 0.127, m.stone],
        [0.279, 0.16, m.dark],
        [0.209, 0.183, m.bronze],
      ]) {
        part(frame, new THREE.CylinderGeometry(r, r, depth, 16), mat, a + s * depth * 0.44, 3.065, zz).rotation.z =
          Math.PI / 2;
      }
      part(frame, new THREE.TorusGeometry(0.157, 0.026, 6, 16), m.dark, a + s * 0.195, 3.065, zz).rotation.y =
        Math.PI / 2;
    }
  }
  quay.add(frame);
  // 与拱面同一高度函数，行人不会走进桥腹。
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 18));
  walkDecks.push({ group: frame, mesh: deck, material: 'stone', heightAt: (_, z) => bridgeHeight(z) });
}

function boat({ m, part, block, paperLantern }) {
  const hull = new THREE.Group();
  const planks = applySurface(new THREE.MeshStandardMaterial({ color: '#ad6637', roughness: .69 }),
    'wood', { repeat: [.95, 1.3], strength: .74 });
  const breadth = u => .886 - .68 * u ** 4;
  const sheer = u => .134 + .238 * u ** 4;
  // 从龙骨沿弧形舷板放样到内侧压条。每道板独立法线，板缝留出一道窄阴影。
  function strake(side, material, section) {
    const pos = [], tex = [], idx = [];
    const n = section.length;
    for (let i = 0; i <= 32; i++) {
      const u = i / 16 - 1;
      section.forEach(([k, height, offset], j) => {
        const a = pos.length / 3;
        pos.push(u * 2.408, sheer(u) + height, side * (k * breadth(u) + offset));
        tex.push(i / 16, j / (n - 1));
        if (!j || !i) return;
        if (side > 0) idx.push(a-n-1,a-1,a, a-n-1,a,a-n);
        else idx.push(a-n-1,a,a-1, a-n-1,a-n,a);
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    part(hull, geo, material, 0,0,0);
  }
  for (const s of [-1, 1]) {
    strake(s, m.dark, [[0,-.45,0],[.67,-.31,0],[.89,-.093,0],[.939,.019,0]]);
    for (let i = 0; i < 3; i++) {
      const k = .939+i*.022, h = .019+.091*i;
      strake(s, i===1 ? planks : m.dark, [[k,h,0],[k,h+.007,.018],[k+.022,h+.091,0]]);
    }
    strake(s, m.bronze, [[1.005,.292,0],[1,.298,.044],[1,.339,.038],[1,.35,-.058],[1,.307,-.061]]);
    strake(s, m.dark, [[1,.307,-.061],[.929,-.028,-.07],[0,-.14,0]]);
    block(hull, m.dark, 2.41*s, .422, 0, .115,.663,.471);
    block(hull, m.bronze, 2.41*s, .747, 0, .147,.048,.506);
    for (const x of [-1.3, -.26, .77, 1.63]) {
      const u = x/2.408;
      part(hull, new THREE.TorusGeometry(.057,.012,5,12), m.bronze,
        x,sheer(u)+.18,s*(breadth(u)+.021));
    }
  }
  for (let i = -11; i <= 11; i++) {
    const u = i / 12;
    block(hull, planks, 2.4*u, .194 + .18*u**4, 0, .194, .046, 1.93*breadth(u)-.117)
      .rotation.z = Math.atan(.3 * u**3);
  }
  for (const x of [-1.33,.42]) block(hull, m.timber, x,.43,0,.284,.081,1.67);
  const canopy = applySurface(new THREE.MeshStandardMaterial({ color:'#315253', roughness:.76,
    side: THREE.DoubleSide }), 'fabric', { repeat:[2,2], strength:.83 });
  const roof = part(
    hull,
    new THREE.CylinderGeometry(0.87, 0.87, 2.14, 22, 1, true, 0, Math.PI),
    canopy,
    -0.44,
    0.89,
    0,
  );
  // 半圆篷的轴向沿船身，篷顶朝上。
  roof.rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const x = -1.52 + i * 0.54;
    const hoop = part(hull, new THREE.TorusGeometry(0.875, 0.034, 6, 24, Math.PI), m.timber, x, 0.89, 0);
    hoop.rotation.y = Math.PI / 2;
    for (const s of [-1, 1]) block(hull, m.timber, x, 0.63, 0.862 * s, 0.066, 0.66, 0.066);
  }
  for (const s of [-1, 1]) {
    block(hull, m.dark, 1.57, 0.626, 0.57 * s, 0.07, 0.72, 0.07);
    paperLantern(hull, m, m.scarlet, 1.57, 0.925, 0.57 * s, 0.127, 0.11);
  }
  bakeStatic(hull);
  return hull;
}

export function buildCanal(ctx) {
  const { root, m, block, part, updatables, experiences, walkDecks } = ctx;
  const quay = new THREE.Group();
  const ashlar = ['#c9bca2', '#e4d5ba', '#c5baa9'].map((color) =>
    applySurface(new THREE.MeshStandardMaterial({ color, roughness: 0.87 }), 'rock', { strength: 0.68 }),
  );
  const dampStone = applySurface(new THREE.MeshStandardMaterial({ color: '#656851', roughness: 0.54 }), 'rock', {
    strength: 0.7,
  });
  for (const s of [-1, 1]) {
    for (let i = -16; i < 16; i++) {
      const x = i * 4 + 2,
        z = C.z + s * 5.71;
      block(quay, m.masonry, x, 1.07, z, 4, 2.19, 0.59);
      for (let j = 0; j < 4; j++) {
        const k = i * 4 + j,
          dx = x + j - 1.5;
        block(quay, ashlar[Math.abs(k) % 3], dx, 2.18, z, 0.986, 0.138, 0.762);
        block(quay, dampStone, dx, 0.75, z, 0.993, 0.354 + 0.072 * Math.sin(k * 1.43), 0.644);
      }
      block(quay, m.dark, x, 2.088, z, 3.99, 0.045, 0.704);
      if (BRIDGES.some((a) => Math.abs(x - a) < 3) || Math.abs(x + 51) < 4) continue;
      block(quay, m.dark, x, 2.48, z, 0.16, 0.81, 0.16);
      block(quay, m.bronze, x, 2.914, z, 0.21, 0.094, 0.21);
      const iz = z - s * 0.384;
      block(quay, m.stone, x, 1.507, iz, 0.315, 0.326, 0.185);
      part(quay, new THREE.TorusGeometry(0.139, 0.024, 6, 16), m.bronze, x, 1.414, iz - s * 0.114);
      part(quay, new THREE.CylinderGeometry(0.05, 0.059, 0.191, 8), m.dark, x, 1.548, iz - s * 0.09).rotation.x =
        Math.PI / 2;
    }
    block(quay, m.masonry, 64 * s, 1.05, C.z, 0.55, 2.25, 11.6);
  }
  for (const x of BRIDGES) bridge(ctx, quay, x, ashlar);
  bakeStatic(quay);
  root.add(quay);
  waterSurface(ctx, quay);
  // The two lanterns on the west face illuminate the central arch.
  for (const side of [-1,1]) {
    const lamp = new THREE.PointLight('#ff7837', 3.6, 4.8, 2);
    lamp.position.set(-2.59,bridgeHeight(C.z + 4.5) + .31,C.z + side*4.5);
    lamp.layers.enable(MIRROR_LAYER);
    root.add(lamp);
  }
  const stairs = new THREE.Group();
  stairs.position.set(-51, 0, 31.05);
  for (let i = 0; i < 7; i++) block(stairs, m.timber, 0, 2.08 - 0.145 * i, 1.29 - 0.43 * i, 4.9, 0.22, 0.435);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.22, 3));
  walkDecks.push({
    group: stairs,
    mesh: deck,
    material: 'wood',
    heightAt: (_, z) => 2.19 - 0.145 * clamp(Math.round((32.34 - z) / 0.43), 0, 6),
  });
  bakeStatic(stairs);
  root.add(stairs);
  const skiff = boat(ctx);
  skiff.name = 'cloudveil-skiff';
  const scull = new THREE.Group();
  scull.add(cylBetween(new V(0, 0, 0), new V(0.23, -1.25, 0.58), 0.04, 0.038, m.timber));
  block(scull, m.dark, 0.226, -1.24, 0.58, 0.15, 0.65, 0.065).rotation.x = -0.43;
  scull.position.set(1, 1.09, 0.67);
  skiff.add(scull);
  root.add(skiff);
  for (const [x, z] of [
    [-59, 23],
    [northBerth, C.z - berthOffset],
    [southBerth, C.z + berthOffset],
  ]) {
    const parked = boat(ctx);
    parked.name = 'cloudveil-moored';
    parked.position.set(x, C.water, z);
    root.add(parked);
  }
  // 两舷的弧形白浪随船速展开，停靠时隐藏。
  const wakes = [];
  for (const s of [-1, 1]) {
    const line = new THREE.CatmullRomCurve3(
      [
        [1.9, 0.024, 0.59],
        [1.22, 0.03, 0.96],
        [-0.2, 0.025, 1.25],
        [-2.81, 0.022, 1.57],
      ].map(([x, y, z]) => new V(x, y, z * s)),
    );
    const wake = new THREE.Mesh(
      new THREE.TubeGeometry(line, 22, 0.036, 4),
      new THREE.MeshBasicMaterial({ color: '#dcffea', transparent: true, opacity: 0.56, depthWrite: false }),
    );
    skiff.add(wake);
    wakes.push(wake);
  }
  const lamps = [
    [-30, -1.26],
    [-12, 1.36],
    [13, -1.26],
    [32, 1.38],
  ].map(([x, offset]) => {
    const g = new THREE.Group();
    g.position.set(x, C.water, C.z + offset);
    root.add(g);
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const petal = part(
        g,
        new THREE.SphereGeometry(0.122, 8, 5),
        m.cream,
        Math.cos(a) * 0.16,
        0.124,
        Math.sin(a) * 0.16,
      );
      petal.scale.set(0.71, 1.46, 0.71);
      petal.rotation.z = -0.79 * Math.cos(a);
      petal.rotation.x = 0.79 * Math.sin(a);
    }
    part(
      g,
      new THREE.SphereGeometry(0.12, 12, 6),
      M('#ffd872', { emissive: '#ff981e', emissiveIntensity: 2 }),
      0,
      0.22,
      0,
    );
    bakeStatic(g);
    return g;
  });
  updatables.push((t) =>
    lamps.forEach((g, i) => {
      g.position.y = C.water + 0.037 * Math.cos(t * 2 + i);
      g.rotation.y = t * 0.33 + i;
    }),
  );
  function reset() {
    skiff.position.set(-51, C.water, 28.33);
    skiff.rotation.set(0, 0, 0);
    scull.rotation.x = 0;
    lamps.forEach((g) => {
      g.visible = true;
    });
    wakes.forEach((w) => {
      w.visible = false;
    });
  }
  reset();
  experiences.cloudveil_skiff = () => {
    let started = false,
      x = -51,
      lane = 2.33,
      v = 0,
      speed = 0,
      next = 0,
      score = 0,
      finish = 0;
    return {
      get gauge() {
        return (
          '莲灯 ' +
          score +
          '/4   ·   ' +
          (next === 4
            ? '靠岸'
            : (lamps[next].position.z < C.z ? '左舷 ' : '右舷 ') + Math.ceil(lamps[next].position.x - x - 1.75) + ' m')
        );
      },
      hint: '穿过三座拱桥，拾取至少三盏莲灯',
      get result() {
        return {
          success: score >= 3,
          message: '拾灯 ' + score + '/4' + (score < 3 ? ' · 减速靠灯，集齐三盏再靠岸' : ' · 灯船归埠'),
        };
      },
      update({ dt, t, action, up, down, left, right, eye, target, cue, hint }) {
        if (action && !started) {
          started = true;
          cue('water');
        }
        if (started) {
          speed = damp(speed, 5.4 + Number(up) * 2.1 - Number(down) * 2.4, 2.9, dt);
          x = Math.min(57, x + dt * speed);
          // Passing under each bridge constricts the channel, with a short
          // eddy just downstream. The long oar cannot reverse instantaneously.
          const eddy = 0.46 * Math.sin(((x - 2) * Math.PI) / 19);
          v = damp(v, (Number(right) - Number(left)) * 2.6 + eddy, 3.6, dt);
          // 靠近泊位时平滑收窄航道。右舷的长橹需要比左舷更多的摆动空间。
          const leftLimit = 2 + 0.33 * smoothstep(Math.abs(x - northBerth), 5, 10);
          const rightLimit = 1 + 1.33 * smoothstep(Math.abs(x - southBerth), 5, 12);
          lane = clamp(lane + v * dt, -leftLimit, rightLimit);
          if (next < lamps.length && x + 1.75 >= lamps[next].position.x) {
            const hit = Math.abs(C.z + lane - lamps[next].position.z) < 1;
            if (hit) {
              lamps[next].visible = false;
              score++;
              cue('chime');
            }
            next++;
            hint((hit ? '收得莲灯' : '错过莲灯') + ' · 已拾取 ' + score + '/4');
          }
          scull.rotation.x = 0.44 * Math.sin(t * 4.5);
          wakes.forEach((w, j) => {
            w.visible = speed > 0.27;
            w.material.opacity = 0.37 + 0.14 * Math.cos(t * 6 + j);
            w.scale.z = 1 + 0.037 * Math.sin(8 * t + j);
          });
        }
        skiff.position.set(x, C.water + 0.026 * Math.sin(t * 3), C.z + lane);
        skiff.rotation.set(0.014 * Math.sin(t * 2) - v * 0.016, -0.05 * v, 0);
        eye.set(0.42, 1.19, 0).applyQuaternion(skiff.quaternion).add(skiff.position);
        target.set(x + 7, C.water + 1.03, C.z + lane * 0.67 + v * 0.21);
        if (x === 57) finish += dt;
        return finish > 1;
      },
      stop: reset,
    };
  };
}
