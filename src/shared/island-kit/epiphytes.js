import * as T from 'three';
import { createRng } from '../core/rng.js';
import { makeInstanced } from './nature.js';
import { transmitLeaf } from './foliage.js';

// Each plant has two whorls of arching leaves and a fluted central flower.
// The transverse coordinate remains continuous across the midrib.
export function rosetteGeometry(seed, bloom = false) {
  const rand = createRng(seed);
  const points = [], uvs = [], colors = [], faces = [];
  const rows = 8, cols = 4;
  for (let i = 0; i < (bloom ? 8 : 13); i++) {
    const a = i * 2.39996 + rand.range(-.16, .16);
    const inner = i > (bloom ? 4 : 7);
    const radius = bloom ? (inner ? .14 : .32) : rand.range(.64, 1.08) * (inner ? .63 : 1);
    const height = bloom ? (inner ? .55 : .33) : rand.range(.63, 1.12) + (inner ? .24 : 0);
    const half = bloom ? .079 : radius * rand.range(.135, .23);
    const twist = rand.range(-.53,.53), curve = rand.range(-.21,.21);
    const tone = rand.range(.64, 1.14);
    const base = points.length / 3;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const envelope = Math.pow(Math.max(0, Math.sin(Math.PI * t)), .72);
      const reach = radius * (bloom ? t * t : t * (.43 + .57*t));
      const y = bloom ? .58*(1-(1-t)**14) + height * t * (1.35 - .35*t)
        : height * (1.52*t - (inner ? .87 : 1.48)*t*t);
      const angle = a + curve*t;
      const width = half * (.015 + envelope * (.57 + .74*t));
      for (let k = 0; k <= cols; k++) {
        const v = 2 * k / cols - 1;
        const side = width * v;
        const lift = width * (.34*Math.abs(v) + twist*t*v + .09*v*Math.sin(j*2.7+i));
        points.push(Math.cos(angle)*reach - Math.sin(angle)*side, y + lift,
          Math.sin(angle)*reach + Math.cos(angle)*side);
        uvs.push(v,t);
        const ao = tone * (.14 + .86*Math.sqrt(t));
        if (bloom) colors.push(.28 + .72*t, .69 + .31*t, 1);
        else colors.push(ao*(.54 + t*.53), ao, ao*(1.26 - t*.5));
        if (k && j) {
          const n = base + j*(cols+1) + k;
          faces.push(n-cols-2,n-cols-1,n, n-cols-2,n,n-1);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [key, data, n] of [['position',points,3],['uv',uvs,2],['color',colors,3]]) {
    g.setAttribute(key, new T.Float32BufferAttribute(data, n));
  }
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function waxySurface(time, bloom) {
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide, vertexColors: true, roughness: bloom ? .38 : .46,
  });
  m.customProgramCacheKey = () => 'epiphyte-' + bloom;
  m.onBeforeCompile = shader => {
    shader.uniforms.windTime = time;
    shader.vertexShader = 'uniform float windTime; varying vec2 blade;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        blade = uv;
        float offset = dot(instanceMatrix[3].xyz, vec3(.63,.33,.24));
        float bend = sin(1.62 * windTime + offset + 1.3*position.x);
        transformed.xz += vec2(.023,-.011)*bend*${bloom ? '(.6+.4*uv.y)' : 'uv.y'};
      `);
    let frag = 'varying vec2 blade;\n' + shader.fragmentShader;
    frag = frag.replace('#include <color_fragment>', `
      #include <color_fragment>
      float x = abs(blade.x);
      float rib = 1.-smoothstep(.02,.074+fwidth(x),x);
      float phase = (blade.y - .19*x + .061*x*x) * 94.;
      float vein = cos(phase) * (1. - smoothstep(.5,2.6,fwidth(phase)));
      diffuseColor.rgb *= .88 + .11*vein + .44*rib;
    `);
    if (bloom) {
      frag = frag.replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance = vColor.rgb * blade.y * (.10 + .72*blade.y + .65*rib + .86*smoothstep(.74,1.,x));
        totalEmissiveRadiance += vec3(.34, .21, .07) * sin(3.14159*blade.y);
      `);
    } else {
      frag = transmitLeaf(frag).replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor += .05*vein - .085*rib;');
    }
    shader.fragmentShader = frag;
  };
  return m;
}

export function epiphytes(spots, time, moonlit = false) {
  const rng = createRng(19068);
  const green = moonlit ? ['#6676ba','#397ea7','#6f56a4'] : ['#3e923c','#398b5d','#1c785e','#74a333'];
  const flowers = moonlit ? ['#ff6fc9','#da83ff','#7ceaff'] : ['#39ede1','#4ee0ff','#9ae8ab'];
  const foliage = [], petals = [];
  for (const [x,y,z,scale] of spots) {
    const loc = { x,y,z,rot:rng()*6.28,rx:rng.range(-.16,.16),rz:rng.range(-.25,.25),
      sx:scale,sy:scale*rng.range(.87,1.31),sz:scale };
    foliage.push({...loc, col:rng.pick(green)});
    if (rng() < .56) petals.push({...loc, col:rng.pick(flowers)});
  }
  const group = new T.Group();
  group.name = 'flowering-rosettes';
  for (const bloom of [false,true]) {
    const items = bloom ? petals : foliage;
    if (!items.length) continue;
    const mesh = makeInstanced(rosetteGeometry(781,bloom), waxySurface(time,bloom), items,
      { castShadow: !bloom, receiveShadow: true });
    mesh.frustumCulled = true;
    group.add(mesh);
  }
  return group;
}
