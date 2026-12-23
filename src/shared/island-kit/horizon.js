import * as T from 'three';
import { createRng } from '../core/rng.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSharedNoise } from '../core/noiseTexture.js';
import { makeInstanced } from './nature.js';
import { applySurface } from '../core/realMaterials.js';

// 远山上每丛灌木用三片交错的树冠。噪声同时控制边缘和向光面的明度，远处仍有清晰的不规则轮廓。
function scrub(items) {
  const foliage = mergeGeometries(
    [0, 1, 2].map((i) => new T.PlaneGeometry(2, 1.85).rotateX(-0.22).rotateY((i * Math.PI * 2) / 3)),
  );
  const material = new T.MeshLambertMaterial({ map: getSharedNoise(), side: T.DoubleSide });
  material.customProgramCacheKey = () => 'ridge-scrub';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 n = texture2D(map, vMapUv).rgb;
      vec2 p = vMapUv*2.-1.;
      if (dot(p,p) > .7 + dot(n-.5,vec3(.43,.37,.32))) discard;
      diffuseColor.rgb *= (.26 + .68*vMapUv.y) * (.62 + .43*n.r + .5*n.b);`,
    );
  };
  return makeInstanced(foliage, material, items, { castShadow: false });
}

// A single indexed mesh per archipelago. The same faults continue through
// successive contours, so cliffs read as rock strata from sea level as well.
export function karstRange(peaks, seed, { rock = '#647374', canopy = '#3d7337', haze = '#b0d8da' } = {}) {
  const rng = createRng(seed);
  const group = new T.Group();
  group.name = 'karst-range';
  const positions = [],
    colors = [],
    uv = [],
    indices = [],
    shrubs = [];
  const stone = new T.Color(rock),
    leaf = new T.Color(canopy),
    air = new T.Color(haze);
  const n = 64;
  for (const [x, z, radius, height] of peaks) {
    const phase = rng() * 6.28,
      tilt = rng.range(-.47, .47);
    const crown = rng.range(.69,1.24);
    const shelf = rng.range(.32,.74);
    const slope = rng.range(-.23,.18);
    const shoulder = rng.range(.61, 1.26);
    const profile = [
      [0, 1.24],
      [0.09, 1],
      [0.24, 0.81],
      [0.32, 0.79],
      [0.39, 0.67],
      [0.42, 0.64],
      [0.56, 0.63],
      [0.61, 0.61],
      [0.66, 0.54],
      [0.76, 0.52],
      [0.81, 0.49],
      [0.91, 0.38],
      [0.97, 0.23],
      [1, 0],
    ];
    const strata = Array.from({ length: n }, () => rng.range(0.88, 1.12));
    for (const [i, [f, w]] of profile.entries()) {
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n;
        const fault = Math.sin(a * 3 + phase + f) + 0.44 * Math.cos(a * 7 + phase);
        const ridge = Math.sin(13 * a + phase + f * 0.91) + 0.62 * Math.sin(21 * a - f * 2.2);
        const ledge = Math.exp(-((f-shelf)**2)/.016);
        const width = w * (1. + slope*ledge + .084*Math.sin(f*17.+phase));
        const r =
          radius *
          width *
          (1 + (shoulder - 1) * f) *
          strata[j] *
          (1 + fault * 0.18 + 0.061 * ridge + rng.range(-0.035, 0.035));
        const px = x + r * Math.cos(a) + tilt * radius * f;
        const pz = z + r * Math.sin(a) * 0.89;
        const high = Math.pow(f, crown);
        const y = (height + 4) * high - 4 + w * radius *
          (.082 * fault + .045 * ridge + rng.range(-.05, .05));
        const richness = Math.sin(5*a+f*7+phase) + Math.sin(3*a-8*f+phase*.5);
        const green = f > .88 || richness + .69*ledge + rng.range(-.7,.7) > .93;
        const col = (green ? leaf : stone)
          .clone()
          .multiplyScalar(rng.range(.55,1.17) * (.95+.24*ridge) * (1.-.28*ledge) * strata[j]);
        col.lerp(air, 0.006 + 0.068 * (1 - f) ** 2);
        const k = positions.length / 3;
        positions.push(px, y, pz);
        colors.push(...col);
        uv.push((px + 0.38 * pz) / 16, (y + 0.3 * pz) / 20);
        if (i) {
          const next = j === n - 1 ? k - n + 1 : k + 1;
          indices.push(k - n, k, next, k - n, next, next - n);
        }
        if (green && w && rng() < .8) {
          const s = Math.min(radius, 36) * rng.range(.032,.097);
          shrubs.push({
            x: px,
            z: pz,
            y,
            rot: a,
            sx: s * 1.46,
            sy: s * rng.range(0.77, 1.54),
            sz: s,
            col: leaf.clone().multiplyScalar(rng.range(0.72, 1.7)),
          });
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = applySurface(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), 'rock', {
    strength: 0.87,
  });
  group.add(new T.Mesh(geo, mat));
  if (shrubs.length) group.add(scrub(shrubs));
  return group;
}

// A drifting veil between ridges, with transparent edges above and below.
// The planes are kept beyond the playable paths and do not write depth.
export function mistBanks(root, updates, banks, color, opacity = 0.52) {
  const geo = new T.PlaneGeometry(1, 1);
  const time = { value: 0 };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { time, tint: { value: new T.Color(color) }, alpha: { value: opacity } },
    vertexShader: `varying vec2 p; varying float elevation; void main(){
      p=uv;
      vec4 local=instanceMatrix*vec4(position,1.);
      elevation=local.y;
      gl_Position=projectionMatrix*modelViewMatrix*local;
    }`,
    fragmentShader: `varying vec2 p; varying float elevation; uniform vec3 tint; uniform float time,alpha;
    float hash(vec2 v){return fract(sin(dot(v,vec2(17.75,81.99)))*13758.5453);}
    float field(vec2 v){
      vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 st=p*vec2(7.,2.7)-vec2(time*.033,0.);
      st.y+=field(st*.7)*1.43;
      float n=field(st)*.61+field(st*2.81)*.26+field(st*7.31)*.13;
      vec2 d=p*2.-1.;
      float m=smoothstep(.11,1.27,1.-dot(d,d)+2.1*(n-.62));
      m*=.88+.45*field(st*vec2(8.,3.));
      m*=smoothstep(.9,6.7,elevation);
      gl_FragColor=vec4(tint*(.74+.51*n),m*alpha*(1.-smoothstep(.48,1.,max(abs(d.x),abs(d.y)))));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const fog = makeInstanced(
    geo,
    mat,
    banks.map(([x, y, z, sx, sy, rot = 0]) => ({ x, y, z, sx, sy, rot })),
    { castShadow: false },
  );
  fog.name = 'ridge-mist';
  root.add(fog);
  updates.push((t) => {
    time.value = t;
  });
}
