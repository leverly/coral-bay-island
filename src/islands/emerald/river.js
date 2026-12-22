import * as THREE from 'three';
import { getSharedNoise } from '../../shared/core/noiseTexture.js';
import { createRng } from '../../shared/core/rng.js';
import { createRockScatter, makeInstanced, rockMaterial, weatheredRock } from '../../shared/island-kit/nature.js';
import { hangingSprays, leafMaterial } from '../../shared/island-kit/foliage.js';
import { FALL, riverX, riverWidth, height, waterLevel } from './terrain.js';

const slope = (z) => waterLevel(z - 0.5) - waterLevel(z + 0.5);

// 横向 u 固定在两岸，纵向 v 以米计。表面法线、泡沫与几何体沿同一水流方向运动。
function streamMaterial(time, vertical) {
  const mat = new THREE.MeshStandardMaterial({
    color: 'white',
    roughness: vertical ? 0.46 : 0.21,
    side: THREE.DoubleSide,
    transparent: vertical,
    depthWrite: !vertical,
  });
  mat.customProgramCacheKey = () => 'emerald-flow-' + vertical;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.flowTime = time;
    shader.uniforms.ripples = { value: getSharedNoise() };
    shader.vertexShader =
      'varying vec3 flow;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nflow=vec3(uv, whitewater);');
    shader.vertexShader = 'attribute float whitewater;\n' + shader.vertexShader;
    shader.fragmentShader =
      'varying vec3 flow; uniform sampler2D ripples; uniform float flowTime;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        float edge = abs(flow.x * 2. - 1.);
        vec2 loc = flow.xy * vec2(1.6, .09);
        vec3 wave = texture2D(ripples, loc - vec2(.0, flowTime * .29)).rgb;
        vec3 grain = texture2D(ripples, loc * vec2(2.2, 1.53) + wave.r * .14 - vec2(.0, flowTime * .55)).rgb;
        ${
          vertical
            ? `
          float stripe = texture2D(ripples, vec2(flow.x*4. + wave.b*.09, flow.y * .036 - flowTime * .66)).g;
          float strands = texture2D(ripples, vec2(flow.x * 11. + .14*grain.g, flow.y * .075 - flowTime * 1.1)).r;
          float channels=texture2D(ripples,vec2(flow.x*.94+wave.g*.038,flow.y*.009)).g;
          float eddy=texture2D(ripples,vec2(flow.x*.65,flow.y*.27-flowTime*1.95)+grain.bg*.056).g;
          float curtain=channels*.21+stripe*.25+wave.r*.19+grain.g*.13+strands*.08+eddy*.186;
          float mist=smoothstep(.318,.762,curtain+flow.z*.136);
          float gaps=smoothstep(.227,.46,curtain+.065*flow.z);
          float glint=smoothstep(.53,.89,strands)*smoothstep(.25,.69,stripe);
          diffuseColor = vec4(mix(vec3(.042,.193,.203),vec3(.855,.982,.978),mist)+glint*.15,
            (.33+.62*mist)*gaps *
            (1. - smoothstep(.51,.98,edge + .37*(wave.b-.5) + .21*(strands-.5))));
        `
            : `
          float froth = smoothstep(.635,.89,grain.b*.41 + wave.g*.55 + .34*flow.z +
            .32*smoothstep(.65,.98,edge + .15*wave.b));
          vec3 jade = mix(vec3(.009,.174,.167), vec3(.045,.42,.328), .64*wave.r + .36*edge);
          diffuseColor.rgb = mix(jade, vec3(.82,.99,.96), froth);
        `
        }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        normal = normalize(normal + vec3(grain.gb-.5,wave.b-.5)*(.24 + .42*flow.z));`,
        );
  };
  return mat;
}

function surface(parent, name, rows, columns, material, sample) {
  const pos = [],
    uv = [],
    intensity = [],
    index = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      const [x, y, z, v, foam] = sample(j / columns, i / rows);
      pos.push(x, y, z);
      uv.push(j / columns, v);
      intensity.push(foam);
      if (i === rows || j === columns) continue;
      const a = i * (columns + 1) + j,
        b = a + columns + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('whitewater', new THREE.Float32BufferAttribute(intensity, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function addMist(root, rng, updatables) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.48, '#ffffff65');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  // 雾滴使用点精灵，避免屏幕空间遮蔽把透明四边形当作实体。
  for (const spray of [true, false]) {
    const count = spray ? 48 : 19;
    const geo = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const color = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
    geo.setAttribute('position', pos);
    geo.setAttribute('color', color);
    const particles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: tex,
        size: spray ? 5 : 13,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    );
    const anchors = Array.from({ length: count }, () => {
      const x = spray ? rng.range(-9, 2) : rng.range(-53, 53);
      const z = spray ? rng.range(-53, -49) : rng.range(-73, -14);
      return { x, z, y: spray ? 9.7 : height(x, z) + 5, phase: rng() };
    });
    particles.frustumCulled = false;
    particles.renderOrder = 3;
    root.add(particles);
    updatables.push((t) => {
      anchors.forEach(({ x, y, z, phase }, i) => {
        const u = (phase + t * (spray ? 0.35 : 0.042)) % 1;
        pos.setXYZ(i, x + (u - 0.5) * (spray ? 2 : 11), y + u * 4, z + u * 2);
        color.setXYZW(i, 0.78, 0.95, 0.92, Math.sin(u * Math.PI) * (spray ? 0.32 : 0.11));
      });
      pos.needsUpdate = color.needsUpdate = true;
    });
  }
}

export function buildRiver(root, updatables, nearPath) {
  const time = { value: 0 };
  const rng = createRng(5127);
  updatables.push((t) => {
    time.value = t;
  });
  surface(root, 'emerald-canyon-river', 460, 24, streamMaterial(time, false), (u, t) => {
    const z = FALL.z + 152 * t;
    const x = riverX(z) + (u * 2 - 1) * (riverWidth(z) + 0.65);
    const foam = Math.min(1, slope(z) * 2.4 + Math.max(0, (-46 - z) * 0.26));
    const swell = Math.sin(4 * z + 1.7 * x) + 0.48 * Math.sin(8 * z - 3 * x);
    return [x, waterLevel(z) + 0.022 + (0.024 + foam * 0.115) * swell, z, z, foam];
  });
  // 水帘越过岩唇后沿抛物线散开，以不等速纹理表达下落加速。
  const sheet = streamMaterial(time, true);
  for (const [offset, width, reach] of [
    [-5.31, 2.63, 4.6],
    [-3.83, 1.68, 6.26],
    [-1.42, 3.44, 6.2],
    [0.52, 1.16, 5.37],
    [1.95, 2.26, 5.06],
    [3.15, 0.85, 4.18],
    [5.25, 1.63, 4.63],
  ]) {
    surface(root, 'emerald-falls', 40, 24, sheet, (u, t) => {
      const d = u * 2 - 1;
      const x = FALL.x + offset + d * width * (0.53 + 0.225 * t * t) + 0.18 * Math.sin(t * 5 + offset) * t;
      // 大尺度弧面保持平顺，细流交给着色器，侧看时避免水帘折返露出背面。
      const z =
        FALL.z - 1.35 + reach * t + (0.08 + 0.21 * t) * Math.sin(4 * x + offset) + 0.063 * Math.cos(10 * x + 8 * t);
      return [x, FALL.lip + 0.25 + 0.106 * Math.sin(x * 3) - 31.6 * t * t, z, t * 23 + offset, t];
    });
  }
  // 落水点的岩层沿同一断层错落露出，河岸低处换成湿色砾石。
  const cliffs = [],
    rocks = [];
  for (let i = 0; i < 60; i++) {
    const x = rng.range(-28, 22);
    const top = height(x, -58) - rng.range(1, 10);
    const z = (Math.abs(x + 3) < 7 ? -58.9 : -56.8) + rng.range(-1, 1.1);
    const half = (top - height(x, z + 3)) * 0.58;
    if (half < 1) continue;
    cliffs.push({
      x,
      z,
      y: top - half,
      sx: rng.range(1, 3.5),
      sy: half,
      sz: rng.range(0.8, 2),
      rot: rng.range(-0.32, 0.32),
      col: rng.pick(['#666458', '#54594b', '#444f4d']),
    });
  }
  for (let i = 0; i < 310; i++) {
    const z = rng.range(-52, 83),
      sign = i % 2 ? 1 : -1;
    const bank = riverX(z) + sign * riverWidth(z);
    if (nearPath(bank, z, 2.6) || (sign < 0 && Math.abs(z + 32) < 4)) continue;
    const x = bank + sign * rng.range(-0.75, 0.72);
    rocks.push({ x, z, y: height(x, z), scale: rng.range(0.19, 0.94) });
    if (i % 3 || z > 48 || (sign > 0 && z > -32 && z < 15)) continue;
    const cx = bank + sign * 4.4,
      ground = height(cx, z);
    if (nearPath(cx, z, 3)) continue;
    const top = ground + rng.range(1.8, 4.8);
    const bottom = waterLevel(z) - 0.7;
    cliffs.push({
      x: cx,
      z,
      y: (top + bottom) * 0.5,
      sx: rng.range(1.3, 2.3),
      sy: (top - bottom) * 0.5,
      sz: rng.range(1.7, 3.1),
      rot: rng.range(-0.45, 0.45),
      col: rng.pick(['#53634b', '#60604e', '#494e42']),
    });
  }
  root.add(
    makeInstanced(weatheredRock(112, 3, true), rockMaterial('#ffffff', [1.7, 3.6]), cliffs, { receiveShadow: true }),
  );
  root.add(createRockScatter(rng, rocks, { color: '#435a52', color2: '#6b745c' }));
  const vines = [];
  for (let i = 0; i < 124; i++) {
    const x = rng.range(-18, 13);
    if (x > -9 && x < 4) continue;
    const z = rng.range(-55.6, -54.7);
    const y = height(x, z) + 0.3;
    vines.push([x, y, z, rng.range(1.1, 7.2)]);
  }
  for (let i = 0; i < 68; i++) {
    const x = rng.range(-14, 9);
    if (x > -9 && x < 4) continue;
    vines.push([x, height(x, -57.2), -57.1, rng.range(2, 9)]);
  }
  // 岩壁上的错层石棚压住垂藤根部。湿暗面和有植被的顶面使用独立顶点色。
  const shelves = [],
    plants = [];
  const ledge = weatheredRock(527, 2, true);
  const p = ledge.attributes.position,
    tints = [];
  for (let i = 0; i < p.count; i++) {
    const moss = THREE.MathUtils.smoothstep(p.getY(i), 0.37, 0.86);
    tints.push(0.43 + 0.12 * moss, 0.524 + 0.51 * moss, 0.48 - 0.21 * moss);
  }
  ledge.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  const basalt = rockMaterial('#ffffff', [1.14, 1.17], 0.73);
  basalt.vertexColors = true;
  const ledgeRng = createRng(214);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 44; i++) {
      const lateral = ledgeRng.range(7.25, 16.7);
      const cx = FALL.x + side * lateral,
        base = ledgeRng.range(12, 39.2);
      const y = base - 0.8 * Math.sin(lateral);
      const z = -55.73 + ledgeRng.range(-0.64, 1.09);
      const sx = ledgeRng.range(0.71, 2.33),
        sy = ledgeRng.range(0.49, 1.81),
        sz = ledgeRng.range(1.32, 2.16);
      shelves.push({
        x: cx,
        y,
        z,
        sx,
        sy,
        sz,
        rx: ledgeRng.range(-0.087, 0.17),
        rz: ledgeRng.range(-0.41, 0.34),
        rot: ledgeRng.range(-0.58, 0.5),
        col: ledgeRng.pick(['#827b68', '#78806c', '#656c5c']),
      });
      if (i % 3 === 0) continue;
      for (let j = -1; j <= 1; j++) {
        plants.push([cx + sx * j * 0.43, y + 0.73 * sy, z + 0.86 * sz, ledgeRng.range(0.8, 3.95)]);
      }
    }
  }
  root.add(makeInstanced(ledge, basalt, shelves, { receiveShadow: true }));
  const creepers = new THREE.Mesh(hangingSprays(plants), leafMaterial({ color: '#64953e', wind: time }));
  creepers.receiveShadow = true;
  root.add(creepers);
  const curtain = new THREE.Mesh(hangingSprays(vines), leafMaterial({ color: '#719c3e', wind: time }));
  curtain.castShadow = curtain.receiveShadow = true;
  root.add(curtain);
  addMist(root, rng, updatables);
}
