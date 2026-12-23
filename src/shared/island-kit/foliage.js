import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/rng.js';

const V = THREE.Vector3;
const radial = (a, r, y) => new V(Math.cos(a) * r, y, Math.sin(a) * r);
const sprays = new Map();

// 以枝梢为单位画叶片；不依赖 DOM。透明处保留相近的 RGB，避免 mip 采样出现黑边。
function sprayTexture(pine) {
  if (sprays.has(pine)) return sprays.get(pine);
  const rand = createRng(pine ? 411 : 98);
  const size = 512, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 192; data[i + 1] = 199; data[i + 2] = 174;
  }
  function stroke(x, y, dx, dy, width, tone, blade = false) {
    const len = Math.hypot(dx, dy), x0 = Math.max(0, Math.floor(Math.min(x, x + dx) - width));
    const x1 = Math.min(size, Math.ceil(Math.max(x, x + dx) + width));
    const y0 = Math.max(0, Math.floor(Math.min(y, y + dy) - width));
    const y1 = Math.min(size, Math.ceil(Math.max(y, y + dy) + width));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const u = ((i - x) * dx + (j - y) * dy) / (len * len);
      if (u < 0 || u > 1) continue;
      const v = ((j - y) * dx - (i - x) * dy) / len;
      // 弧形中脉和微小锯齿让每个叶尖有不同的轮廓。
      const mid = blade ? v - width * .31 * Math.sin(u * Math.PI) * Math.sin(y) : v;
      const ridge = blade ? 1 + .048 * Math.sin(u * 61) : 1;
      const edge = width * ridge * (blade ? Math.pow(4 * u * (1 - u), .78) * (1.15 - .32 * u) : 1 - .75 * u);
      if (Math.abs(mid) > edge) continue;
      const k = (j * size + i) * 4;
      const light = tone * (blade ? .83 + .17 * u + (mid > 0 ? .105 : 0)
        + (Math.abs(mid) < .83 ? .17 : .056 * Math.cos(53*u - .8*Math.abs(mid))) : 1);
      data[k] = Math.min(255, light); data[k + 1] = Math.min(255, light * 1.03);
      data[k + 2] = Math.min(255, light * .89); data[k + 3] = 255;
    }
  }
  stroke(256, 0, -12, 448, 5, 134);
  const count = pine ? 24 : 15;
  for (let n = 0; n < count; n++) {
    const t = n / count, side = n % 2 ? 1 : -1;
    const x = 256 - 12 * t, y = 30 + t * 397;
    const dx = side * rand.range(136, 189) * (1 - .8 * t ** 2), dy = rand.range(66, 126) * (1 - t * .62);
    stroke(x, y, dx, dy, 2.9, 155);
    const leaves = pine ? 40 : 9;
    for (let k = 0; k <= leaves; k++) {
      const f = k / leaves, a = Math.atan2(dy, dx) + (k % 2 ? 1 : -1) * rand.range(.42, 1.32);
      const len = pine ? rand.range(26, 54) : rand.range(34, 65);
      stroke(x + dx * f, y + dy * f, len * Math.cos(a), len * Math.sin(a),
        pine ? rand.range(1.1, 3.2) : len * rand.range(.2, .34), rand.range(171, 249) + 14 * t, true);
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  sprays.set(pine, map);
  return map;
}

// Thin leaves transmit a fraction of the actual incident light. Inject after
// Three has applied the current light's shadow and before its BRDF.
export function transmitLeaf(frag) {
  const lighting = THREE.ShaderChunk.lights_fragment_begin;
  const marker = 'getDirectionalLightInfo( directionalLight, directLight );';
  const at = lighting.indexOf('RE_Direct(', lighting.indexOf(marker));
  if (at < 0 || !lighting.includes(marker)) return frag;
  return frag.replace('#include <lights_fragment_begin>', lighting.slice(0,at) + `
    {
      float wrap = max(.0, .31 - dot(normal,directLight.direction));
      float forward = pow(max(.0,dot(-geometryViewDir,directLight.direction)), 4.);
      reflectedLight.directDiffuse += diffuseColor.rgb * directLight.color *
        vec3(1.12,1.,.63) * wrap * (.112 + .15 * forward);
    }
    ` + lighting.slice(at));
}

export function leafMaterial({ pine = false, color = '#ffffff', wind } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color, map: sprayTexture(pine), vertexColors: true, roughness: .69,
    side: THREE.DoubleSide, alphaTest: pine ? .19 : .26,
  });
  mat.onBeforeCompile = shader => {
      // Use the leaf's own pigment for diffuse transmission in shaded crowns.
      shader.fragmentShader = transmitLeaf(shader.fragmentShader).replace('#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (gl_FrontFacing ? .034 : .076)
          * vec3(.93, 1.0, .74) * (.58 + vMapUv.y*.7);`);
      if (!wind) return;
      shader.uniforms.uLeafTime = wind;
      shader.vertexShader = 'uniform float uLeafTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 p = position;
        #ifdef USE_INSTANCING
          p = (instanceMatrix * vec4(p, 1.)).xyz;
        #endif
        float gust = dot(p, vec3(.63, .25, .49)) + uLeafTime * 1.65;
        transformed.xz += uv.y * vec2(.052 * sin(gust), .031 * cos(1.29 * gust));
      `);
  };
  mat.customProgramCacheKey = () => wind ? 'leaf-spray-wind' : 'leaf-spray';
  return mat;
}

// 每个枝梢只用四个三角形，沿中脉起拱并扭转，根部保持在木枝上。
class Foliage {
  positions = []; uvs = []; colors = []; indices = [];
  add(base, angle, reach, rise, width, bank, light) {
    const start = this.positions.length / 3;
    const axis = radial(angle, reach, rise);
    const side = radial(angle + Math.PI / 2, width * .5, 0);
    for (const t of [0, .5, 1]) {
      const p = base.clone().addScaledVector(axis, t);
      p.y += Math.sin(t * Math.PI) * width * .13;
      const cross = side.clone().applyAxisAngle(axis.clone().normalize(), bank + t * .31);
      for (const sign of [-1, 1]) {
        const q = p.clone().addScaledVector(cross, sign);
        this.positions.push(q.x, q.y, q.z);
        this.uvs.push((sign + 1) / 2, t);
        const v = light * (.61 + .66 * t) * (1 + .11 * sign * Math.sin(7*angle));
        this.colors.push(v * (.9 + .28 * t), v, v * (1.06 - t * .23));
      }
    }
    for (const i of [start, start + 2]) this.indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  cluster(point, a, radius, count, rand, light) {
    for (let k = 0; k < count; k++) {
      const angle = a + k * 2.4 + rand.range(-.27, .27);
      this.add(point, angle, radius * rand.range(.65, 1.17), radius * rand.range(-.38, .83),
        radius * rand.range(.89, 1.45), rand.range(-1.35, 1.06), light * rand.range(.84, 1.23));
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}

// 沿自然弯曲的中心线逐圈收径，统一纵向树皮纹理的米制尺度。
function limb(points, radii, sides = 5, segments = points.length - 1) {
  const path = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(path, segments, 1, sides, false);
  const { position, normal, uv } = geo.attributes;
  const length = path.getLength(), wraps = Math.max(1, Math.round(radii[0] * 3.8));
  const v = new V();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, p = path.getPointAt(t);
    const f = t * (radii.length - 1), k = Math.min(Math.floor(f), radii.length - 2);
    const radius = THREE.MathUtils.lerp(radii[k], radii[k + 1], f - k);
    for (let j = 0; j <= sides; j++) {
      const idx = i * (sides + 1) + j, a = j / sides * Math.PI * 2;
      const flute = 1 + .08 * Math.sin(3 * a + t * 2) + .065 * Math.cos(7 * a - t * 3);
      v.fromBufferAttribute(normal, idx).multiplyScalar(radius * flute).add(p);
      position.setXYZ(idx, v.x, v.y, v.z);
      uv.setXY(idx, j / sides * wraps, length * t * .66);
    }
  }
  return geo;
}

export function broadleafGeometry(height, radius, variants) {
  const wood = [], tips = [];
  const spine = [[0, -.35, 0], [0, .18, 0], [-.08, height * .45, .09], [.12, height * .74, .03], [-.06, height * 1.19, -.12]].map(p => new V(...p));
  wood.push(limb(spine, [.43, .32, .21, .15, .022], 8, 6));
  const rand = createRng(704);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, t = i / 7;
    const base = spine[2].clone().lerp(spine[3], Math.min(1, t * 1.34));
    const tip = radial(a, radius * rand.range(.62, .95) * (1 - t * .38), height * (.84 + t * .39));
    const elbow = base.clone().lerp(tip, .53).add(radial(a + 1.57, rand.range(-.28, .28), -.12));
    wood.push(limb([base, elbow, tip], [.118 - .065 * t, .064, .014], 4));
    tips.push([tip, a], [elbow, a + .8]);
  }
  tips.push([spine[4], 0]);
  const crowns = Array.from({ length: variants }, () => {
    const leaves = new Foliage();
    tips.forEach(([point, a], i) => {
      const outer = i % 2 === 0;
      leaves.cluster(point, a + rand(), radius * (outer ? .87 : .63), outer ? 7 : 2, rand, outer ? 1.43 : .91);
    });
    return leaves.geometry();
  });
  return { trunk: mergeGeometries(wood), crowns };
}

export function coniferGeometry() {
  const rand = createRng(310), leaves = new Foliage();
  const wood = [limb([new V(0, -.28, 0), new V(0, 1.8, 0), new V(.05, 4, .03), new V(-.08, 5.94, 0)], [.25, .17, .092, .018], 7)];
  for (let i = 0; i < 42; i++) {
    const t = i / 42, a = i * 2.4 + rand.range(-.23, .23), y = 1.92 + t * 4;
    const base = new V(.04 - .1 * t * t, y, 0);
    const r = rand.range(1.36, 1.86) * (1 - .86 * t ** 1.4), rise = .74 * t - rand.range(.2, .5);
    leaves.add(base, a, r, rise, r * .86, rand.range(-.64, .38), 1.02 + t * .63);
    if (i < 12) wood.push(limb([base, base.clone().add(radial(a, r * .49, rise * .5 + r * .11)), base.clone().add(radial(a, r * .84, rise * .81 + .05))], [.053, .027, .008], 3));
  }
  return { trunk: mergeGeometries(wood), crown: leaves.geometry() };
}

// 板根边缘埋进实际坡面；脊线从树干连续下降到土里，避开螺旋梯下端。
function buttress(a, reach, height, ground) {
  const pos = [], uv = [], indices = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7, r = .78 + (reach - .78) * t;
    const p = radial(a + .11 * Math.sin(t * 4), r, 0);
    const width = .5 - .43 * t, crest = height * (1 - t) ** 2.25 - .12 * t;
    for (const [side, lift] of [[-1, -.32], [-.48, .64], [0, 1], [.4, .72], [1, -.32]]) {
      const q = p.clone().add(radial(a + Math.PI / 2, width * side, 0));
      const y = ground(q.x, q.z) + (lift < 0 ? lift : lift * crest);
      pos.push(q.x, y, q.z);
      uv.push(side * .56 + t * .31, (y + t * .7) * .64);
    }
    if (i < 7) for (let j = i * 5; j < i * 5 + 4; j++) indices.push(j, j + 1, j + 5, j + 1, j + 6, j + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function ancientTreeGeometry(ground) {
  const rand = createRng(384), leaves = new Foliage();
  const spine = [[0, -.8, 0], [0, .3, 0], [.06, 2, -.08], [-.14, 4.4, .09], [.1, 5.9, .1], [-.3, 7.7, -.1], [-.16, 9.8, .46], [.4, 11.7, .7]].map(p => new V(...p));
  const wood = [limb(spine, [1.58, 1.38, 1.15, 1.04, .95, .62, .36, .055], 24, 25)];
  for (let i = 0; i < 9; i++) {
    const a = i * .7 + rand.range(-.1, .1);
    wood.push(buttress(a, rand.range(2.4, 3.04), a < 1.2 ? 1.18 : rand.range(2.12, 3.64), ground));
  }
  for (let i = 0; i < 11; i++) {
    const upper = i >= 7, a = i * 2.4 + rand.range(-.17, .17);
    const base = spine[upper ? 5 : 4].clone();
    base.y += rand.range(-.2, .65);
    const len = upper ? rand.range(2.1, 3.3) : rand.range(4.55, 6.28);
    const tip = radial(a, len, (upper ? 10.65 : 8.5) + rand.range(-.21, .96));
    const shoulder = radial(a + .21, len * .32, base.y + 1.32);
    const fork = radial(a - .1, len * .66, tip.y - .82);
    wood.push(limb([base, shoulder, fork, tip], upper ? [.36, .24, .14, .04] : [.58, .36, .2, .05], 9, 8));
    leaves.cluster(tip, a, 1.91, 11, rand, 1.44);
    for (const side of [-1, 1]) {
      const end = fork.clone().add(radial(a + side * 1.16, rand.range(1.37, 2.25), rand.range(.69, 2.15)));
      const split = fork.clone().lerp(end, .61).add(radial(a, .29, -.27));
      wood.push(limb([fork, split, end], [.17, .093, .017], 6, 4));
      leaves.cluster(end, a + side, 1.82, 9, rand, 1.36);
      leaves.cluster(split, a, 1.35, 4, rand, .94);
    }
    // 只从甲板外侧落藤，避开吊篮的升降通道。
    if (!upper && len > 4.7 && Math.cos(a - 2.3) < .83) {
      const bottom = tip.clone().add(new V(.1, -rand.range(2.1, 3.65), .18));
      const mid = tip.clone().lerp(bottom, .5).add(radial(a, .23, 0));
      wood.push(limb([tip, mid, bottom], [.031, .024, .008], 4, 5));
      const curve = new THREE.CatmullRomCurve3([tip, mid, bottom]);
      for (let k = 0; k < 10; k++) leaves.add(curve.getPointAt(k / 10), a + k * 2.4, .26, -.45, .39, rand(), 1.2);
    }
  }
  leaves.cluster(spine.at(-1), 0, 2.04, 14, rand, 1.64);
  return { trunk: mergeGeometries(wood), crown: leaves.geometry() };
}

export function hangingSprays(anchors) {
  const rand = createRng(497), leaves = new Foliage();
  for (const [x, y, z, length] of anchors) {
    const origin = new V(x, y, z);
    for (let i = 0; i < 3; i++) {
      leaves.add(origin, Math.PI / 2 + i * 2.4, .47, .52, .86, i - 1, 1.48);
    }
    for (let f = 0; f < length; f += .26) {
      const p = new V(x + Math.sin(f * 4) * .09, y - f, z + .14);
      leaves.add(p, rand.range(.13, 3), .16, -.55, .49 * (1 - f / length * .55), rand.range(-.56, .53), 1.21);
    }
  }
  return leaves.geometry();
}

export function shrubGeometry() {
  const leaves = new Foliage(), rand = createRng(58);
  for (let i = 0; i < 16; i++) {
    const t = i / 16, a = i * 2.4;
    leaves.add(radial(a, .1, -.04), a, 1.02 - t * .74, .29 + t * .96, rand.range(.68, 1.13), rand.range(-1.2, .94), 1 + t * .74);
  }
  return leaves.geometry();
}
