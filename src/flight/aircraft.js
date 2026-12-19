import * as THREE from 'three';

// Coloured sheet metal shared by the airframes and ships. Bake fittings into the
// same buffers as the skin rather than adding a scene node for every rivet.
export class Skin {
  positions = [];
  normals = [];
  colors = [];
  palette = new Map();

  face(color, ...points) {
    let c = this.palette.get(color);
    if (!c) this.palette.set(color, c = new THREE.Color(color));
    const a = points[0];
    for (let i = 2; i < points.length; i++) {
      const b = points[i - 1], d = points[i];
      const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
      const v = new THREE.Vector3(...d).sub(new THREE.Vector3(...a));
      const n = u.cross(v).normalize();
      for (const p of [a, b, d]) {
        this.positions.push(...p);
        this.normals.push(n.x, n.y, n.z);
        this.colors.push(c.r, c.g, c.b);
      }
    }
  }

  join(a, b, paint, closed = true) {
    for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % a.length;
      this.face(typeof paint === 'function' ? paint(i) : paint, a[i], a[j], b[j], b[i]);
    }
  }

  rod(color, a, b, r, end = r, sides = 8) {
    const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.96) u.set(1, 0, 0);
    u.cross(axis).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u);
    const ring = (p, radius) => Array.from({ length: sides }, (_, i) => {
      const angle = i * Math.PI * 2 / sides;
      return new THREE.Vector3(...p).addScaledVector(u, radius * Math.cos(angle))
        .addScaledVector(v, radius * Math.sin(angle)).toArray();
    });
    const front = ring(a, r), back = ring(b, end);
    this.join(front, back, color);
    this.face(color, ...front.reverse());
    this.face(color, ...back);
  }

  box(color, x, y, z, w, h, l) {
    const layer = dy => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) =>
      [x + i * w / 2, y + dy * h / 2, z + j * l / 2]);
    const low = layer(-1), high = layer(1);
    this.join(low, high, color);
    this.face(color, ...low.reverse());
    this.face(color, ...high);
  }

  geometry() {
    const geo = new THREE.BufferGeometry();
    for (const [key, values] of [['position', this.positions], ['normal', this.normals], ['color', this.colors]]) {
      geo.setAttribute(key, new THREE.Float32BufferAttribute(values, 3));
    }
    geo.computeBoundingSphere();
    return geo;
  }
}

const sides = [-1, 1];
const mix = (a, b, t) => a + (b - a) * t;
const seam = 0x364551, graphite = 0x182631, alloy = 0x9eaeb8, amber = 0xffb746;
const patterns = new Map();

// Stations: distance along the keel, half beam, chine height, crown, belly.
const keel = [
  [-9.4, .018, -.06, .02, .02], [-8.45, .32, -.015, .26, .23],
  [-7.44, .56, .03, .45, .4], [-6.32, .78, .06, .6, .55],
  [-5.42, .93, .09, .68, .66], [-4.36, 1.09, .1, .73, .76],
  [-3.12, 1.4, .12, .74, .87], [-1.64, 1.91, .15, .79, .95],
  [.18, 2.19, .16, .82, .98], [1.94, 2.28, .14, .78, .96],
  [3.8, 2.16, .1, .65, .84], [5.52, 1.76, .04, .49, .63],
  [6.98, .64, .015, .31, .38], [8.23, .22, .02, .13, .15],
];
const chine = [[0, 1], [.33, .95], [.62, .77], [.87, .38], [1, .05], [.92, -.32], [.68, -.8], [.36, -.98], [0, -1]];

function fuselage(skin, p) {
  for (const s of sides) {
    const rings = keel.map(([z, w, y, top, bottom]) => chine.map(([x, h]) =>
      [s * w * x, y + h * (h < 0 ? bottom : top), z]));
    for (let i = 1; i < rings.length; i++) {
      skin.join(rings[i - 1], rings[i], j => {
        if (i < 3) return p.nose;
        if (j >= 5) return p.belly;
        if (j === 4) return p.edge;
        if (i >= 12 || (i === 8 && j < 2)) return p.dark;
        return (i + 2 * j) % 7 === 0 ? p.light : p.base;
      }, false);
      if ([2, 3, 6, 8, 10, 11, 12].includes(i)) {
        const ring = rings[i];
        for (let j = 1; j < ring.length; j++) skin.rod(seam, ring[j - 1], ring[j], .012, .012, 4);
      }
      if (i >= 3 && i <= 9) skin.rod(p.rim, rings[i - 1][4], rings[i][4], .024, .02, 5);
    }
    // Dorsal avionics spine and flush heat exchangers behind the canopy.
    const spine = [[-2.6, 1.08, .4], [-1.2, 1.18, .63], [.9, 1.12, .54], [3, .92, .44], [5.8, .54, .18]];
    const sections = spine.map(([z, y, w]) => [[0, y, z], [s * w * .66, y - .05, z], [s * w, y - .24, z]]);
    for (let i = 1; i < sections.length; i++) skin.join(sections[i - 1], sections[i], j => j ? p.dark : p.light, false);
    for (let i = 0; i < 8; i++) {
      const z = 1.21 + i * .145, y = 1.12 - .095 * (z - .9);
      skin.face(graphite, [s * .08, y, z], [s * .28, y - .042, z + .045],
        [s * .28, y - .047, z + .122], [s * .08, y - .006, z + .075]);
    }
  }
  skin.rod(seam, [0, -.06, -9.4], [0, -.06, -9.56], .022, .009);
  skin.rod(p.dark, [0, .99, -.98], [0, 1.48, -.67], .095, .028, 5);
  skin.rod(alloy, [0, -.44, 5.8], [0, -.31, 8.28], .062, .04);
  skin.rod(graphite, [-.17, -.31, 8.28], [.17, -.31, 8.28], .08);
}

// The inlet starts as a swept, four-sided compression ramp, then gradually
// rolls into the round engine casing. The rear ring is left open to see inside.
function engine(skin, s, p) {
  const center = s * 1.24;
  const ring = (z, w, h, x = 1.24, y = -.06) => Array.from({ length: 20 }, (_, i) => {
    const a = i * Math.PI / 10;
    return [s * (x + w * Math.cos(a)), y + h * Math.sin(a), z];
  });
  const lip = [[1.02, .29, -3.87], [2.06, .26, -3.25], [1.79, -.65, -2.85], [.98, -.72, -3.37]]
    .map(([x, y, z]) => [s * x, y, z]);
  const shrink = (scale, depth) => lip.map(([x, y, z]) => [mix(s * 1.46, x, scale), mix(-.21, y, scale), z + depth]);
  const rim = shrink(.89, .012), throat = shrink(.81, .43);
  skin.join(lip, rim, p.rim);
  skin.join(rim, throat, i => i === 0 ? seam : graphite);
  skin.face(0x080f16, ...throat);
  skin.join(lip, [[s * .98, .65, -.8], [s * 2.41, .28, -.6], [s * 2.09, -.68, -.3], [s * .71, -.86, -.5]],
    i => [p.base, p.dark, p.belly, p.edge][i]);
  const stations = [ring(-1.2, .74, .49, 1.52), ring(.42, .91, .79, 1.54), ring(2.7, 1.02, .94, 1.4),
    ring(4.85, .96, .91, 1.32), ring(6.15, .83, .82), ring(6.65, .79, .77)];
  for (let i = 1; i < stations.length; i++) {
    skin.join(stations[i - 1], stations[i], j => j >= 10 ? p.belly : i >= 5 ? p.dark : j % 4 === 1 ? p.light : p.base);
  }
  for (const z of [4.86, 6.17, 6.61]) {
    const r = z < 5 ? .965 : z < 6.5 ? .837 : .804;
    const x = z < 5 ? 1.32 : 1.24;
    skin.join(ring(z, r, r - .01, x), ring(z + .046, r, r - .01, x), seam);
  }
  skin.join(stations.at(-1), ring(7.06, .76, .76), i => i % 2 ? 0x57616c : 0x677581);
  skin.join(ring(6.94, .776, .776), ring(7.07, .77, .77), 0x333944);
  const front = ring(7.07, .765, .765), back = ring(7.91, .628, .628);
  for (let i = 0; i < 20; i++) {
    const j = (i + 1) % 20;
    const tooth = [mix(back[i][0], back[j][0], .5), mix(back[i][1], back[j][1], .5), 8.02];
    skin.face(i % 2 ? 0x59616c : 0x8b8b8b, front[i], front[j], back[j], tooth, back[i]);
    skin.rod(0x2b3039, front[i], back[i], .019, .009, 4);
    skin.face(0xaaa08c, back[i], tooth, back[j]);
  }
  skin.join(back, ring(7.88, .568, .568), 0x998975);
  skin.join(ring(7.88, .568, .568), ring(7.15, .48, .48), i => i % 2 ? 0x211f26 : 0x39333b);
  skin.rod(0x120f19, [center, -.06, 7.08], [center, -.06, 7.16], .53, .52, 20);
  skin.rod(0x6d4b3f, [center, -.06, 7.18], [center, -.06, 7.48], .23, .07, 16);
}

// Each station is [span, leading edge, trailing edge, dihedral, half thickness].
function foil(skin, s, rows, p, main = false) {
  const chords = [0, .055, .22, .43, .68, .78, .965, 1];
  const point = ([x, le, te, y, thick], u, top = 1) =>
    [s * x, y + top * thick * (.07 + .93 * Math.sin(Math.PI * Math.pow(u, .74))), mix(le, te, u)];
  const lines = rows.map(row => chords.map(u => point(row, u)));
  const lower = rows.map(row => chords.map(u => point(row, u, -1)));
  for (let i = 1; i < rows.length; i++) {
    const tip = i === rows.length - 1;
    skin.join(lines[i - 1], lines[i], j => {
      if (tip && main) return j < 5 ? p.accent : p.edge;
      if (main && p.hostile && i >= 3 && j === 5) return p.accent;
      if (j === 0 || j === 6) return p.edge;
      if (j >= 5 || (i === 2 && j === 2)) return p.dark;
      return (i + j) % 4 === 1 ? p.light : p.base;
    }, false);
    skin.join(lower[i - 1], lower[i], j => tip ? p.edge : j >= 5 ? p.dark : p.belly, false);
    for (const j of [0, 7]) skin.face(p.rim, lines[i - 1][j], lines[i][j], lower[i][j], lower[i - 1][j]);
    for (const j of [1, 4, 5, 6]) skin.rod(seam, lines[i - 1][j], lines[i][j], j === 5 ? .021 : .011, .012, 4);
    for (let j = 1; j < chords.length; j++) skin.rod(seam, lines[i][j - 1], lines[i][j], .01, .01, 4);
  }
  skin.join(lines.at(-1), lower.at(-1), p.edge, false);
  return lines;
}

function wings(skin, lamps, p, s, enemy) {
  const rows = enemy ? [
    [1, -3.4, 7, .1, .39], [2.74, -1.34, 7.23, .15, .24], [4.82, 2.45, 6.75, .17, .15],
    [6.1, 3.69, 6.43, .23, .093], [7.8, 5.32, 5.99, .38, .055], [8.16, 5.58, 5.91, .44, .04],
  ] : [
    [.77, -5.92, 5.06, .13, .37], [2.29, -2.67, 5.38, .19, .245], [3.22, -1.45, 5.33, .2, .19],
    [5.64, 1.54, 4.28, .15, .11], [7.02, 3.15, 4.06, .12, .06], [7.31, 3.52, 4.02, .1, .046],
  ];
  const lines = foil(skin, s, rows, p, true);
  const tip = rows.at(-1), x = s * tip[0], y = tip[3], z = tip[1];
  skin.rod(p.dark, [x, y, z - .32], [x, y, z + .75], .044, .069);
  skin.rod(p.edge, [x, y, z + .75], [x, y, z + 1.04], .069, .012);
  lamps.rod(s < 0 ? 0xff3428 : 0x26ffbc, [x, y, z - .32], [x, y, z - .13], .054, .066);
  const a = lines[2], b = lines[3];
  // Project the wing insignia on the actual upper panel, not a floating decal.
  const stamp = (u, v) => a[2].map((_, k) => mix(mix(a[2][k], b[2][k], u), mix(a[4][k], b[4][k], u), v) + (k === 1 ? .035 : 0));
  const paint = (col, ...uv) => skin.face(col, ...uv.map(([u, v]) => stamp(u, v)));
  paint(p.rim, [.48, .04], [.82, .85], [.48, .65], [.14, .85]);
  paint(p.accent, [.48, .16], [.71, .765], [.48, .59], [.25, .765]);
  // Recessed hinge covers and paired access panels along the flaperons.
  for (let i = 2; i <= 3; i++) {
    const [ax, ay, az] = lines[i][5];
    skin.rod(p.edge, [ax, ay, az - .25], [ax, ay, az + .28], .049, .035, 6);
    skin.rod(p.rim, [ax, ay, az + .27], [ax, ay, az + .31], .034, .027, 6);
  }
}

function fin(skin, s, p, enemy) {
  // Inclined local fin coordinates (chord, height, offset from mid-surface).
  const f = (z, h, d = 0) => [s * (1.63 + h * (enemy ? .8 : .43) + d), .33 + h, z];
  const outline = enemy ? [[3.9, 0], [5.5, 1.94], [7.83, 2.29], [7.77, 1.57], [6.98, 0]] :
    [[2.61, 0], [5.8, 2.96], [7.39, 2.96], [7.24, 2.23], [6.45, 0]];
  const limit = enemy ? 2.29 : 2.96;
  const offset = h => .106 - .069 * h / limit;
  const sheet = dir => outline.map(([z, h]) => f(z, h, dir * offset(h)));
  skin.join(sheet(-1), sheet(1), p.edge);
  for (const dir of sides) {
    skin.face(p.dark, ...sheet(dir));
    const draw = (color, pts, lift = .008) => skin.face(color, ...pts.map(([z, h]) => f(z, h, dir * (offset(h) + lift))));
    if (enemy) {
      draw(p.accent, [[5.12, 1.45], [5.5, 1.94], [7.83, 2.29], [7.77, 1.57], [6.14, 1.86]]);
      draw(p.rim, [[5.33, .59], [5.84, 1.29], [6.85, 1.38], [6.09, .95]]);
      draw(p.accent, [[5.54, .47], [6.08, .86], [6.72, .94], [6.05, .65]]);
    } else {
      draw(p.base, [[2.82, .09], [5.88, 2.84], [6.67, 2.84], [5.71, .09]]);
      draw(seam, [[5.78, .14], [6.73, 2.79], [6.77, 2.79], [5.84, .14]]);
      draw(p.accent, [[5.37, 2.57], [5.8, 2.96], [7.39, 2.96], [7.28, 2.53]], .018);
      draw(amber, [[5.28, 2.46], [5.36, 2.53], [7.28, 2.49], [7.26, 2.42]], .019);
      // Squadron flash and a cut-stencil X-1 on both faces of each rudder.
      draw(p.rim, [[4.64, 1.51], [5.68, 2.25], [6.2, 2.26], [5.34, 1.9]], .02);
      draw(p.rim, [[5.23, 1.72], [6.15, 2.11], [5.92, 1.76]], .02);
      const stripe = (z1, y1, z2, y2) => {
        const rear = -dir * s;
        const flip = z => 5.44 + (z - 5.44) * rear;
        draw(p.rim, [[flip(z1 - .048), y1], [flip(z1 + .048), y1], [flip(z2 + .048), y2], [flip(z2 - .048), y2]], .023);
      };
      stripe(4.89, .91, 5.26, 1.43); stripe(4.89, 1.43, 5.26, .91);
      draw(p.rim, [[5.37, 1.14], [5.55, 1.14], [5.55, 1.21], [5.37, 1.21]], .022);
      stripe(5.82, .91, 5.82, 1.43); stripe(5.7, 1.32, 5.82, 1.43);
    }
  }
}

function cockpit(skin, p) {
  const sections = [ // z, sill, width, arch rise
    [-6.44, .56, .125, .091], [-5.86, .57, .404, .49], [-5.17, .59, .564, .78],
    [-4.5, .61, .616, .935], [-3.79, .62, .622, .974], [-3.04, .65, .582, .867],
    [-2.31, .7, .504, .641], [-1.52, .81, .405, .33],
  ];
  const arcs = sections.map(([z, y, w, h]) => Array.from({ length: 17 }, (_, i) => {
    const angle = i * Math.PI / 16;
    return [Math.cos(angle) * w, y + Math.sin(angle) * h, z];
  }));
  const glass = new THREE.BufferGeometry(), indices = [];
  glass.setAttribute('position', new THREE.Float32BufferAttribute(arcs.flat(2), 3));
  for (let i = 0; i < arcs.length; i++) {
    if (i > 0) {
      for (const j of [0, 16]) {
        const a = arcs[i - 1][j], b = arcs[i][j];
        skin.rod(graphite, a, b, .072, .072);
        skin.rod(p.edge, [a[0], a[1] - .075, a[2]], [b[0], b[1] - .075, b[2]], .073, .07);
      }
      for (let j = 0; j < 16; j++) {
        const k = (i - 1) * 17 + j;
        indices.push(k, k + 1, k + 17, k + 1, k + 18, k + 17);
      }
    }
    if ([0, 2, 6, 7].includes(i)) {
      for (let j = 0; j < 16; j++) {
        const r = i === 2 ? .021 : .037;
        skin.rod(graphite, arcs[i][j], arcs[i][j + 1], r, r, 5);
      }
    }
  }
  glass.setIndex(indices);
  glass.computeVertexNormals();
  skin.face(p.dark, ...arcs.at(-1));
  skin.rod(graphite, [0, .57, -3.34], [0, 1.34, -3.12], .32, .23);
  skin.rod(0x38424a, [0, .71, -3.95], [0, 1.08, -3.82], .373, .286);
  skin.rod(0xb9c4cb, [0, 1.01, -4.02], [0, 1.32, -4.02], .225, .213, 12);
  skin.rod(0xd6e1e3, [0, 1.32, -4.02], [0, 1.411, -4.02], .213, .106, 12);
  skin.rod(0x10202b, [0, 1.18, -4.11], [0, 1.31, -4.11], .196, .186, 12);
  skin.rod(graphite, [-.36, .823, -5.22], [.36, .823, -5.22], .22);
  return glass;
}

function undercarriage(s, z) {
  const skin = new Skin(), nose = !s;
  const radius = nose ? .241 : .34;
  const y = -1.46 + radius, x = s * .38;
  skin.rod(0x586775, [0, .1, 0], [x * .72, y * .72, .09], .095, .08);
  skin.rod(0xc9d4db, [x * .54, y * .54, .068], [x, y, 0], .062, .052);
  skin.rod(0x8d9ba4, [-s * .24, .01, .45], [x * .75, y * .78, .04], .05, .043);
  skin.rod(seam, [x - .27, y, 0], [x + .27, y, 0], .082);
  for (const hub of nose ? [-.116, .116] : [x + s * .105]) {
    const half = nose ? .078 : .123;
    skin.rod(0x131b21, [hub - half, y, 0], [hub + half, y, 0], radius, radius, 20);
    skin.rod(alloy, [hub - half - .009, y, 0], [hub + half + .009, y, 0], radius * .58, radius * .58, 16);
    skin.rod(seam, [hub - half - .016, y, 0], [hub + half + .016, y, 0], radius * .35, radius * .35, 12);
  }
  if (s) skin.face(0x8293a1, [s * .21, 0, -.46], [s * .32, 0, .62], [s * .49, -.76, .33], [s * .46, -.77, -.32]);
  return { geometry: skin.geometry(), origin: [1.22 * s, -.54, z], side: s };
}

function prototype(enemy) {
  if (patterns.has(enemy)) return patterns.get(enemy);
  const p = enemy ? {
    hostile: true, base: 0x4a505f, dark: 0x30323e, light: 0x686673, belly: 0x808692,
    edge: 0x282c38, nose: 0x343743, accent: 0xe33223, rim: 0xff9870,
  } : {
    base: 0x8397a8, dark: 0x52677a, light: 0x99abba, belly: 0xa8b8c3,
    edge: 0x627888, nose: 0x546875, accent: 0x135473, rim: 0xd1dfe2,
  };
  const skin = new Skin(), lamps = new Skin(), controls = [];
  fuselage(skin, p);
  for (const s of sides) {
    engine(skin, s, p);
    wings(skin, lamps, p, s, enemy);
    fin(skin, s, p, enemy);
    const surface = new Skin();
    const rows = enemy ? [[.82, -.86, 1.39, .015, .112], [2.01, .04, 1.36, .05, .073], [3.94, .97, 1.29, .17, .034]] :
      [[1.43, -1.65, 2.56, .026, .166], [2.32, -1.26, 2.54, .051, .136], [4.33, .63, 1.87, .106, .077], [4.52, .88, 1.71, .129, .043]];
    foil(surface, s, rows, p);
    controls.push({ geometry: surface.geometry(), s });
  }
  const glass = cockpit(skin, p);
  const airframe = {
    skin: skin.geometry(), lamps: lamps.geometry(), controls, glass,
    legs: [undercarriage(0, -4.64), undercarriage(-1, 1.77), undercarriage(1, 1.77)],
  };
  patterns.set(enemy, airframe);
  return airframe;
}

// A reflected sky/horizon and a narrow sun glint remain visible even when the
// flight scene has no environment map. All colour calculations are linear.
const canopy = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.FrontSide, fog: true,
  uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  vertexShader: `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    #include <fog_pars_vertex>
    varying vec3 eye, n;
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      eye = -mvPosition.xyz;
      n = normalMatrix * normal;
      gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      #include <fog_vertex>
    }`,
  fragmentShader: `
    #include <logdepthbuf_pars_fragment>
    #include <fog_pars_fragment>
    varying vec3 eye, n;
    void main() {
      #include <logdepthbuf_fragment>
      vec3 N = normalize(n), V = normalize(eye);
      vec3 R = (vec4(reflect(-V, N), 0.0) * viewMatrix).xyz;
      float edge = pow(1.0 - max(0.0, dot(N, V)), 2.7);
      vec3 sky = mix(vec3(.046,.1,.155), vec3(.69,.92,1.07), smoothstep(-.12,.04,R.y));
      sky = mix(sky, vec3(.064,.32,.63), smoothstep(.03,.69,R.y));
      float glint = pow(max(dot(R,normalize(vec3(-.52,1.,.34))),0.0), 230.0);
      vec3 tint = mix(vec3(.026,.098,.162),vec3(.375,.205,.082),edge);
      gl_FragColor = vec4(mix(tint, sky, .38 + .51*edge) + glint*3.5, .61 + .34*edge);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});

// Both plumes share a single draw. The chamber floor and translucent exhaust
// use the same UV coordinate, with a negative range for the radial hot core.
function exhaust() {
  const vertices = [], uv = [], indices = [];
  for (const s of sides) {
    const rings = [[.001, -.67, -1], [.48, -.64, -.42], [.556, -.08, 0], [.62, .09, .09], [.41, .55, .55], [.024, 1, 1]];
    for (let j = 0; j < rings.length; j++) {
      const [r, z, v] = rings[j];
      for (let i = 0; i <= 24; i++) {
        const a = i * Math.PI / 12, k = vertices.length / 3;
        vertices.push(s * 1.24 + Math.cos(a) * r, -.06 + Math.sin(a) * r, z);
        uv.push(i / 24, v);
        if (i && j) indices.push(k - 26, k - 25, k, k - 26, k, k - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 2), 5);
  return geo;
}
const exhaustShape = exhaust();
function jetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 }, phase: { value: 0 }, lengthM: { value: 1 }, burn: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float lengthM;
      varying vec2 st;
      void main() {
        st=uv;
        vec3 p=position;
        if (p.z>0.0) p.z*=lengthM;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float power, phase, burn;
      varying vec2 st;
      void main() {
        #include <logdepthbuf_fragment>
        float z=max(0.0,st.y);
        float bands=.82+.18*cos(z*34.0-phase*.7);
        float edge=1.0+.13*sin(st.x*75.398+z*3.0+phase);
        vec3 hot=mix(vec3(1.65,.36,.055),vec3(1.15,1.48,2.5),burn);
        vec3 cold=mix(vec3(.46,.14,.76),vec3(.12,.31,1.4),burn);
        vec3 color=mix(hot,cold,smoothstep(-.1,.68,z));
        float alpha=power * bands * edge * pow(1.0-z,1.64);
        if(st.y<0.0) alpha*=1.0+.75*abs(st.y);
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Feathered contact shadows, with no blob texture or shadow-map dependency.
function contactGeometry() {
  const vertices = [], colors = [], indices = [];
  for (const [x, z, w, l, density] of [[0, 0, 3.26, 9.3, .56], [0, 2, 7.2, 3.54, .31],
    [0, -4.64, .85, .92, .79], [-1.7, 1.77, .96, 1.18, .86], [1.7, 1.77, .96, 1.18, .86]]) {
    const base = vertices.length / 3;
    vertices.push(x, 0, z); colors.push(1, 1, 1, density);
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * i / 10;
      vertices.push(x + Math.cos(a) * w, 0, z + Math.sin(a) * l);
      colors.push(1, 1, 1, 0);
      if (i) indices.push(base, base + i + 1, base + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(indices);
  return g;
}
const contact = contactGeometry();

export function createAircraft(enemy = false) {
  const group = new THREE.Group();
  group.name = enemy ? '赤鳐 · 拦截机' : '海隼 X-1';
  const data = prototype(enemy);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .49, metalness: .31, side: THREE.DoubleSide });
  const add = (name, geo, mat = paint) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    group.add(mesh);
    return mesh;
  };
  add('Airframe', data.skin);
  add('Canopy', data.glass, canopy);
  add('Navigation lights', data.lamps, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const surfaces = data.controls.map(({ geometry, s }) => {
    const mesh = add('Stabilator', geometry);
    mesh.position.set(0, enemy ? .28 : -.01, enemy ? -3.28 : 6.21);
    return { mesh, s };
  });
  const legs = data.legs.map(({ geometry, origin, side }) => {
    const mesh = add('Landing gear', geometry);
    mesh.position.set(...origin);
    return { mesh, side };
  });
  const jets = add('Twin exhaust', exhaustShape, jetMaterial());
  jets.position.z = 7.94;
  const shadow = enemy ? null : add('Deck contact', contact, new THREE.MeshBasicMaterial({
    vertexColors: true, color: 0x071521, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
  const angles = new THREE.Euler(0, 0, 0, 'YXZ');
  const yaw = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  function update(dt, t, { throttle = 0, boost = false, gear = 0, roll = 0, pitch = 0, damage = 0 } = {}) {
    for (const { mesh, side } of legs) {
      mesh.visible = gear > .015;
      mesh.rotation.z = side ? -side * (1 - gear) * 1.48 : 0;
      mesh.rotation.x = side ? 0 : -(1 - gear) * 1.49;
    }
    for (const { mesh, s } of surfaces) mesh.rotation.x = (enemy ? -1 : 1) * (pitch * .25 + s * roll * .22);
    paint.color.setRGB(1 - .36 * damage, 1 - .48 * damage, 1 - .54 * damage);
    const u = jets.material.uniforms;
    const shimmer = .965 + .035 * Math.sin(91 * t) + .02 * Math.sin(157 * t);
    jets.visible = boost || throttle > .005;
    u.phase.value = t * 38;
    u.burn.value = boost ? 1 : throttle * .28;
    u.power.value = shimmer * (boost ? .98 : .08 + .46 * throttle);
    u.lengthM.value = shimmer * (boost ? 5.18 : .23 + 1.85 * throttle ** 2);
    if (shadow) {
      const h = group.position.y - 20;
      shadow.visible = h >= 1 && h < 9 && Math.abs(group.position.x) < 24 && Math.abs(group.position.z - 6000) < 153;
      if (shadow.visible) {
        angles.setFromQuaternion(group.quaternion, 'YXZ');
        shadow.quaternion.copy(group.quaternion).invert();
        shadow.position.set(0, .055 - h, 0).applyQuaternion(shadow.quaternion);
        shadow.quaternion.multiply(yaw.setFromAxisAngle(up, angles.y));
        shadow.material.opacity = .94 * Math.min(1, (9 - h) / 7);
      }
    }
  }
  update(0, 0, { gear: enemy ? 0 : 1 });
  return { group, update };
}
