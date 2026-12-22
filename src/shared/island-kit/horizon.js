import * as T from 'three';
import { createRng } from '../core/rng.js';
import { makeInstanced } from './nature.js';
import { applySurface } from '../core/realMaterials.js';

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
  const n = 28;
  for (const [x, z, radius, height] of peaks) {
    const phase = rng() * 6.28,
      tilt = rng.range(-0.22, 0.22);
    const profile = [
      [0, 1.24],
      [0.09, 1],
      [0.24, 0.81],
      [0.32, 0.79],
      [0.39, 0.67],
      [0.66, 0.58],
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
        const r = radius * w * strata[j] * (1 + fault * 0.15 + rng.range(-0.045, 0.045));
        const px = x + r * Math.cos(a) + tilt * radius * f;
        const pz = z + r * Math.sin(a) * 0.89;
        const y = (height + 4) * f - 4 + w * radius * (0.065 * fault + rng.range(-0.046, 0.046));
        const green = i === 1 || i === 4 || i >= 6 || rng() < 0.17;
        const col = (green ? leaf : stone).clone().multiplyScalar(rng.range(0.56, 1.32) * strata[j]);
        col.lerp(air, 0.012 + 0.14 * (1 - f) ** 2);
        const k = positions.length / 3;
        positions.push(px, y, pz);
        colors.push(...col);
        uv.push((px + 0.38 * pz) / 16, (y + 0.3 * pz) / 20);
        if (i) {
          const next = j === n - 1 ? k - n + 1 : k + 1;
          indices.push(k - n, k, next, k - n, next, next - n);
        }
        if (green && w && rng() < 0.68) {
          const s = radius * rng.range(0.025, 0.066);
          shrubs.push({
            x: px,
            z: pz,
            y,
            sx: s * 1.4,
            sy: s * rng.range(0.6, 1.2),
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
    strength: 0.68,
  });
  group.add(new T.Mesh(geo, mat));
  if (shrubs.length)
    group.add(
      makeInstanced(new T.IcosahedronGeometry(1), new T.MeshLambertMaterial(), shrubs, {
        castShadow: false,
      }),
    );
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
    vertexShader: `varying vec2 p; void main(){
      p=uv;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 p; uniform vec3 tint; uniform float time,alpha;
    float hash(vec2 v){return fract(sin(dot(v,vec2(17.75,81.99)))*13758.5453);}
    float field(vec2 v){
      vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 st=p*vec2(9.,3.)-vec2(time*.039,0.);
      float n=field(st)*.61+field(st*2.81)*.26+field(st*7.31)*.13;
      vec2 d=p*2.-1.;
      float m=smoothstep(.04,.81,1.-dot(d,d)+1.3*(n-.57));
      gl_FragColor=vec4(tint*(.74+.51*n),m*alpha*(1.-smoothstep(.72,1.,max(abs(d.x),abs(d.y)))));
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
  updates.push(t => {
    time.value = t;
  });
}
