import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Skin, createAircraft } from './aircraft.js';

// Carrier-local coordinates: flight deck is y=0, waterline is y=-20.
const white = 0xe6e6d5, yellow = 0xf2b736, red = 0xc94937, ink = 0x202c37;
const hull = 0x697d8c, plate = 0x899daa, rim = 0xb2bec2, shade = 0x435664, glass = 0x183b4e;
const sides = [-1, 1];
// z, port edge, starboard edge. The port apron has two angled knuckles.
const outline = [
  [-160, -14, 14], [-146, -20, 20], [-108, -30, 31], [-83, -32, 35],
  [-50, -33, 35], [-23, -38, 35], [61, -38, 35], [104, -34, 35],
  [136, -32, 31], [154, -28, 28], [160, -24, 24],
];
const parking = [
  [-22.8, -86, .32], [-23, -64, .32], [23.9, -65, -.32], [24.5, -43, -.32],
  [-26, 12, .56], [-26, 34, .56], [24.5, 73, -.45], [24.5, 95, -.45], [-23.5, 116, .38],
];

function mesh(group, name, batch, options = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .67, metalness: .17, ...options });
  const object = new THREE.Mesh(batch.geometry(), mat);
  object.name = name;
  group.add(object);
  return object;
}

function stripe(batch, color, x, z, w, l, y = .022) {
  batch.face(color, [x - w / 2, y, z - l / 2], [x - w / 2, y, z + l / 2],
    [x + w / 2, y, z + l / 2], [x + w / 2, y, z - l / 2]);
}
function stroke(batch, color, x, z, x2, z2, width, y = .024) {
  const t = width / (2 * Math.hypot(x2 - x, z2 - z));
  const dx = (z2 - z) * t, dz = (x - x2) * t;
  batch.face(color, [x - dx, y, z - dz], [x + dx, y, z + dz], [x2 + dx, y, z2 + dz], [x2 - dx, y, z2 - dz]);
}
function border(batch, color, x, z, w, l, weight, y) {
  for (const s of sides) {
    stripe(batch, color, x + s * w / 2, z, weight, l, y);
    stripe(batch, color, x, z + s * l / 2, w + weight, weight, y);
  }
}

// Stencilled hull numbers are geometry, readable from either end of the deck
// and on the bridge; no dependency on system fonts or a DOM canvas.
function pennant(batch, point, color) {
  const bar = (x, y, w, h) => batch.face(color, point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h));
  for (const y of [0, .435, .87]) bar(0, y, .57, .13);
  bar(0, .12, .13, .33); bar(.44, .55, .13, .33);
  for (const x of [.76, 1.2]) bar(x, 0, .13, 1);
  for (const y of [0, .435, .87]) bar(.87, y, .35, .13);
}

function deckSurface(group, paint, lights) {
  const top = new Skin();
  for (let i = 1; i < outline.length; i++) {
    const [z, a, b] = outline[i - 1], [end, c, d] = outline[i];
    top.face(0x515d64, [a, 0, z], [c, 0, end], [d, 0, end], [b, 0, z]);
    for (const [left, right, s] of [[a, c, -1], [b, d, 1]]) {
      stroke(paint, white, left - s * .65, z, right - s * .65, end, .225);
      stroke(paint, yellow, left - s * 1.09, z, right - s * 1.09, end, .103);
    }
  }
  const deck = mesh(group, 'Non-skid flight deck', top, { roughness: .87, metalness: .09 });
  const uv = [];
  for (let i = 0; i < top.positions.length; i += 3) uv.push(top.positions[i] / 9, top.positions[i + 2] / 9);
  deck.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const grain = new Uint8Array(256 * 256 * 4);
  let seed = 828;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let i = 0; i < grain.length; i += 4) {
    const n = 152 + 103 * random();
    grain.set([n, n, n, 255], i);
  }
  const map = new THREE.DataTexture(grain, 256, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  deck.material.map = map;
  deck.material.bumpMap = map;
  deck.material.bumpScale = .023;

  // Plating seams and inset cruciform tie-downs. Sparse near the launch rail.
  for (let i = 0; i < 60; i++) {
    const z = i * 5 - 148;
    const j = outline.findIndex(row => row[0] > z);
    const [z0, l, r] = outline[j - 1], [z1, l1, r1] = outline[j];
    const t = (z - z0) / (z1 - z0), lo = l + (l1 - l) * t + 1, hi = r + (r1 - r) * t - 1;
    if (!(i % 2)) stripe(paint, 0x323e47, (lo + hi) / 2, z, hi - lo, .041, .006);
    for (let x = -34 + (i % 2) * 2.5; x < hi; x += 5) {
      if (x <= lo || Math.abs(x) < 3) continue;
      stripe(paint, 0x222f39, x, z, .27, .27, .011);
      stripe(paint, 0x829099, x, z, .155, .041, .015);
      stripe(paint, 0x829099, x, z, .041, .155, .015);
    }
  }
  for (let i = 0; i < 132; i++) {
    const x = (i % 2 ? -1 : 1) * (1.25 + random() * 1.34);
    const z = random() * 220 - 97;
    stroke(paint, i % 3 ? 0x354049 : 0x3e4b54, x, z, x + (random() - .5) * .18, z + 2 + random() * 23, .03 + random() * .15, .009);
  }
  // Recessed shuttle lane, two steel guide rails and launch alignment paint.
  stripe(paint, ink, 0, -16, .94, 277, .014);
  for (const s of sides) {
    stripe(paint, rim, s * .36, -16, .106, 277, .02);
    stripe(paint, yellow, s * .72, -16, .126, 277);
    stripe(paint, white, s * 10.4, -1, .32, 312);
    stripe(paint, red, s * 12.85, 0, .54, 299);
    for (let z = -148; z < 149; z += 4) stripe(paint, white, s * 12.85, z, .55, 2, .031);
    for (let z = -144; z <= 144; z += 12) {
      stripe(paint, ink, s * 9.69, z, .47, .81, .023);
      stripe(lights, z > 115 ? 0xff7041 : 0xb2edff, s * 9.69, z, .22, .54, .04);
      stripe(paint, white, s * 8.98, z, .55, .18);
    }
    for (const z of [-136, -86, -36, 14, 64, 114]) {
      stroke(paint, yellow, s * 3.22, z + 3.4, s * 1, z, .28, .034);
      for (let j = 0; j < 3; j++) stripe(paint, white, s * (6.83 + j * .94), z, .52, 5.22);
    }
    for (let i = 0; i < 7; i++) stripe(paint, white, s * (1.6 + i * 1.27), 151, .76, 9.3);
    for (let i = 0; i < 10; i++) stripe(lights, 0x58ffc4, s * (1.52 + i * 1.17), -158.5, .62, .28, .04);
    for (const z of [74, 85, 96]) {
      // The actual arresting cables sit flush in transverse channels. Only
      // their outboard fairleads stand proud of the flight deck.
      stripe(paint, ink, s * 7.13, z, 14.27, .174, .039);
      stripe(paint, 0x93a2ac, s * 7.13, z - .031, 14.27, .041, .043);
      paint.box(shade, 14.5 * s, .12, z, 1.36, .24, .79);
      paint.box(yellow, 14.5 * s, .251, z, .67, .04, .66);
    }
  }
  for (let z = -151; z < 143; z += 8) stripe(paint, white, 0, z, .24, 4.9, .034);
  pennant(paint, (u, v) => [(u - .665) * 9, .041, 141 - v * 12], white);
  for (const [x, z] of [[-25, -25], [25.6, 47], [-24, 78]]) {
    border(paint, ink, x, z, 17, 21, .43, .024);
    border(paint, yellow, x, z, 16.4, 20.4, .157, .029);
    for (const s of sides) for (let i = -7; i <= 7; i++) {
      stroke(paint, yellow, x + i, z + s * 10.15, x + i + .54, z + s * 9.34, .32);
    }
    stripe(paint, white, x, z, 4, .22);
    stripe(paint, white, x, z, .22, 4);
  }
  for (const [x, z, angle] of parking) {
    const dx = Math.sin(angle), dz = Math.cos(angle);
    stroke(paint, yellow, x - dx * 9, z - dz * 9, x + dx * 8.5, z + dz * 8.5, .125);
    for (const s of sides) stroke(paint, yellow, x - s * dz * 3 - dx * 4.7, z + s * dx * 3 - dz * 4.7,
      x - dx * 4.7, z - dz * 4.7, .16);
  }
}

// Chamfered and raked superstructure blocks, with independently sized decks.
function house(batch, color, x, y, z, w, h, l, taper = .93, cut = .16) {
  const layer = (height, scale) => {
    const a = w * scale / 2, b = l * scale / 2, c = Math.min(a, b) * cut;
    return [[-a + c, -b], [-a, -b + c], [-a, b - c], [-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b]]
      .map(([dx, dz]) => [x + dx, height, z + dz]);
  };
  const bottom = layer(y, 1), top = layer(y + h, taper);
  batch.join(bottom, top, color);
  batch.face(color, ...top);
  batch.face(color, ...bottom.reverse());
}

function bridge(batch, x, y, z, w, l, h) {
  house(batch, shade, x, y - .37, z, w + 1.1, .47, l + 1.1, 1);
  house(batch, glass, x, y, z, w, h, l, 1.055);
  for (const s of sides) {
    for (let j = -3; j <= 3; j++) {
      const dx = j * w * .132;
      batch.rod(plate, [x + dx, y, z + s * l * .501], [x + dx * 1.055, y + h, z + s * l * .531], .083, .083, 4);
    }
    for (let j = -5; j <= 5; j++) {
      const dz = j * l * .08;
      batch.rod(plate, [x + s * w * .501, y, z + dz], [x + s * w * .529, y + h, z + dz * 1.055], .09, .09, 4);
    }
  }
  house(batch, rim, x, y + h, z, w * 1.13, .39, l * 1.1, 1);
}
function dome(batch, x, y, z, r) {
  const levels = [[0, .74], [.34, 1], [.86, .93], [1.34, .56], [1.51, .14]];
  for (let i = 1; i < levels.length; i++) {
    const [a, b] = levels[i - 1], [c, d] = levels[i];
    batch.rod(0xd6dbd8, [x, y + a * r, z], [x, y + c * r, z], r * b, r * d, 12);
  }
}
function turret(batch, x, y, z, s) {
  batch.rod(shade, [x, y, z], [x, y + 1.3, z], 1.43, 1.09, 10);
  house(batch, plate, x, y + 1.3, z, 2.22, 1.88, 2.56, .71);
  batch.rod(ink, [x, y + 2.24, z], [x + s * 3.3, y + 2.79, z - 1.1], .235, .14);
  dome(batch, x, y + 3.12, z + .2, .77);
}
function carrierHull(batch) {
  const layer = (y, scale, stretch, shift = 0) => {
    // The flight-deck overhang ends in a flat lip; the stem beneath it must
    // narrow to a knife edge at the waterline, not follow the apron footprint.
    const frame = (z, x) => {
      const rake = THREE.MathUtils.smoothstep(-z, 102, 160) * THREE.MathUtils.smoothstep(-y, 1.38, 10);
      return [x * scale * (1 - .968 * rake), y, z * stretch + shift];
    };
    return [...outline.map(([z, x]) => frame(z, x)), ...outline.map(([z, , x]) => frame(z, x)).reverse()];
  };
  const belts = [[0, 1, 1, 0, rim], [-1.38, 1, 1, 0, hull], [-2.2, .92, .99, 0, shade],
    [-4.8, .725, .973, 0, ink], [-8.1, .671, .966, 0, hull], [-17.85, .582, .951, 0, hull],
    [-19.05, .574, .95, 0, ink], [-22, .555, .936, 0, 0x833832], [-27, .41, .885, 1, 0x5c3031]];
  for (let i = 1; i < belts.length; i++) batch.join(layer(...belts[i - 1]), layer(...belts[i]), belts[i][4]);
  for (const s of sides) {
    for (let i = 0; i < 12; i++) {
      const z = -93.5 + i * 18;
      const x = s * (s === 1 ? 34.8 : z < -46 ? 32.2 : z < -24 ? 34.2 : z < 65 ? 37.65 : 34.5);
      house(batch, hull, x, -3.82, z, 4.84, 2.49, 15.32, 1.1);
      batch.box(plate, x, -1.22, z, 5.68, .27, 15.6);
      batch.box(ink, x + s * 2.61, -2.48, z, .16, 1.22, 12.96);
      for (let j = -3; j <= 3; j++) {
        batch.box(rim, x + s * 2.74, -2.5, z + j * 1.75, .36, .83, 1.3);
        batch.rod(shade, [x + s * 2.72, -1.07, z + j * 2.38], [x + s * 2.72, -.25, z + j * 2.38], .052, .052, 4);
      }
      batch.rod(plate, [x + s * 2.72, -.25, z - 7.24], [x + s * 2.72, -.25, z + 7.24], .064);
      for (const d of sides) {
        batch.rod(shade, [x * .595, -12, z + d * 4.5], [x + s, -3.81, z + d * 4.5], .62, .93, 4);
        batch.box(ink, s * 22.24, -9.86, z + d * 4.87, .7, 1.32, 4.18);
      }
    }
    for (const z of [-118, 129]) {
      const x = s * (z < 0 ? 28.15 : 32);
      house(batch, hull, x, -7, z, 4, 5.85, 6.1, 1.49);
      turret(batch, x + s * 1.06, -1.16, z, s);
    }
    // Side air intakes, flush lifeboat bays and stern gallery.
    for (let i = 0; i < 5; i++) {
      const z = -75 + i * 35;
      batch.box(shade, s * 23.55, -6.25, z, 3.2, 3.22, 21);
      for (let j = 0; j < 5; j++) batch.box(plate, s * 25.26, -7.38 + j * .515, z, .42, .21, 19.4);
    }
  }
  house(batch, shade, 0, -13.88, 152.5, 25, 9.22, 5, 1);
  batch.box(ink, 0, -9.28, 155.12, 18.95, 6.22, .24);
  for (let i = 0; i < 6; i++) batch.box(plate, 0, -6.54 - i * .37, 155.39, 18.62, .22, .3);
  batch.box(hull, 0, -12.5, 155.96, 23.1, .5, 4.8);
  batch.box(rim, 0, -2.08, 159.48, 36, .44, 1.1);
}

function island(batch, lights) {
  const x = 27;
  house(batch, shade, x, 0, 5, 13.8, 1.17, 44.5, .965);
  house(batch, hull, x, 1.17, 5, 12.9, 10.1, 43.45, .89);
  house(batch, plate, x, 11.27, 4, 12.08, 4.6, 38.6, .91);
  for (const s of sides) {
    for (let i = 0; i < 13; i++) {
      batch.box(ink, x + s * 6.09, 7.98, -12 + i * 2.76, .24, 1.07, 1.89);
      batch.box(rim, x + s * 6.24, 8.68, -12 + i * 2.76, .3, .115, 2.13);
    }
    for (let i = 0; i < 4; i++) {
      const z = -10 + i * 9.3;
      batch.box(shade, x + s * 6.41, 3.38, z, .22, 4.1, 3.69);
      batch.box(plate, x + s * 6.53, 3.31, z, .16, 3.71, 3.28);
      batch.box(ink, x + s * 6.66, 4.19, z, .13, .54, 1.01);
    }
    pennant(batch, (u, v) => [x + s * 6.48, 1.51 + v * 5.16, 17 + s * u * 5.16], white);
  }
  bridge(batch, x, 11.66, -8.2, 15.49, 15.6, 2.41);
  bridge(batch, x, 14.42, 15.7, 14.34, 15.48, 2.38);
  house(batch, hull, x, 14.44, -6.8, 11.2, 3.6, 14.3, .91);
  bridge(batch, x, 18.02, -7.5, 13.5, 14.63, 2.19);
  house(batch, plate, x, 15.72, 4.6, 9.98, 9.46, 10.59, .65);
  house(batch, shade, x, 25.18, 4.6, 7.75, .56, 8.05, 1);
  for (const s of sides) {
    batch.face(0x3d535f, [x + s * 4.79, 17.5, 1.66], [x + s * 3.67, 23.79, 1.66],
      [x + s * 3.67, 23.79, 7.51], [x + s * 4.79, 17.5, 7.51]);
    dome(batch, x + s * 4.12, 20.5, -9.3, 1.44);
    dome(batch, x + s * 4.82, 17.1, 17.23, 1.65);
    for (let i = 0; i < 3; i++) {
      const z = 11.4 + i * 4.2;
      batch.rod(shade, [x + s * 6.5, 16.9, z], [x + s * 8.1, 22.6 + i, z], .117, .042);
    }
    batch.rod(plate, [x + s * 2.3, 25.66, 4.6], [x + s * .53, 37, 4.6], .28, .16);
    batch.rod(plate, [x, 25.66, 4.6 + s * 2.9], [x, 37, 4.6 + s * .71], .28, .16);
    batch.rod(ink, [x + s * 2.3, 25.66, 4.6], [x - s * .53, 37, 4.6], .12, .09);
  }
  for (const level of [28, 31.5, 35.4]) {
    batch.box(shade, x, level, 4.6, 10, .28, 3.18);
    for (const s of sides) batch.rod(rim, [x + s * 4.83, level, 4.6], [x + s * 4.83, level + 2.27, 4.6], .105, .065);
  }
  batch.rod(plate, [x, 25.57, 4.6], [x, 39.9, 4.6], .56, .21);
  batch.rod(shade, [x, 39.8, 4.6], [x, 44.23, 4.6], .112, .066);
  lights.rod(0xff3c20, [x, 44.23, 4.6], [x, 44.79, 4.6], .174);
  dome(batch, x, 20.59, -4.88, 2.14);
  for (let i = 0; i < 4; i++) {
    const z = -10 + i * 8.3;
    batch.box(ink, x - 6.23, 12.6, z, .65, 1.6, 3.54);
    for (let j = 0; j < 4; j++) batch.box(rim, x - 6.63, 12.01 + j * .36, z, .16, .09, 3.41);
  }
}

function park(group) {
  const jet = createAircraft();
  jet.update(0, 0, { gear: 1 });
  jet.group.updateMatrixWorld();
  const parts = [], pose = new THREE.Object3D();
  const instances = (name, geometry, material, y) => {
    const planes = new THREE.InstancedMesh(geometry, material, parking.length);
    planes.name = name;
    parking.forEach(([x, z, angle], index) => {
      pose.position.set(x, y, z);
      pose.rotation.y = angle;
      pose.updateMatrix();
      planes.setMatrixAt(index, pose.matrix);
    });
    group.add(planes);
  };
  for (const obj of jet.group.children) {
    if (obj.name === 'Canopy') {
      instances('Parked canopies', obj.geometry, new THREE.MeshStandardMaterial({ color: 0x19394d, metalness: .37, roughness: .13 }), 2);
    } else if (obj.name === 'Deck contact') {
      instances('Parking contact', obj.geometry, obj.material, .056);
    } else if (obj.visible && obj.geometry.attributes.color) {
      parts.push(obj.geometry.clone().applyMatrix4(obj.matrix));
    }
  }
  instances('Parked X-1 airframes', mergeGeometries(parts), jet.group.getObjectByName('Airframe').material, 2);
  parts.forEach(part => part.dispose());
}

function escort() {
  const batch = new Skin();
  const frames = [[-76, .42], [-66, 4], [-46, 8.6], [-19, 9.86], [28, 9.81], [64, 8.7], [70, 7.61]];
  const section = (y, scale, length) => [...frames, ...frames.slice().reverse().map(([z, w]) => [z, -w])]
    .map(([z, w]) => [w * scale, y + (z < -46 && y > 2 ? (-46 - z) * .054 : 0), z * length]);
  const deck = section(7.8, 1, 1), lower = section(1.04, .87, .945);
  batch.join(deck, lower, hull);
  batch.join(lower, section(-4, .73, .91), ink);
  batch.face(shade, ...deck);
  house(batch, plate, 0, 7.8, -8, 16.9, 8.5, 40.9, .72);
  bridge(batch, 0, 15.8, -19, 13.91, 11.3, 1.82);
  house(batch, hull, 0, 16.3, -6, 11.6, 10.6, 13.83, .48);
  house(batch, shade, 0, 26.9, -6, 6.16, .58, 7, 1);
  batch.rod(plate, [0, 27.48, -6], [0, 38, -6], .63, .127);
  for (let i = 0; i < 3; i++) batch.box(shade, 0, 28.2 + i * 2.7, -6, 9 - i * 2, .36, 2.1);
  dome(batch, 0, 18.1, -18.3, 1.8);
  house(batch, hull, 0, 7.8, 24, 16, 8, 22, .9);
  batch.box(ink, 0, 11.5, 35, 10, 6, .23);
  house(batch, plate, 0, 15.8, 18, 8, 7, 8, .81);
  house(batch, ink, 0, 22.8, 18, 6.52, 1, 6.52, .9);
  for (const s of sides) {
    dome(batch, 4.6 * s, 15.8, 27, 1.53);
    turret(batch, s * 6.9, 7.9, 8.82, s);
    for (let i = 0; i < 6; i++) batch.box(glass, 7.94 * s, 11.66, -21 + i * 4.8, .31, .59, 1.44);
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) batch.box(plate, (i - 2.5) * 1.26, 7.92, -41 + j * 1.38, 1.15, .21, 1.19);
  house(batch, plate, 0, 8.34, -50, 5.8, 3.77, 6.4, .58);
  batch.rod(ink, [0, 10.44, -52], [0, 12.3, -60], .33, .173);
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, b = (i + 1) * Math.PI / 16;
    stroke(batch, white, Math.cos(a) * 6.4, 52 + Math.sin(a) * 6.4, Math.cos(b) * 6.4, 52 + Math.sin(b) * 6.4, .33, 7.87);
  }
  for (const s of sides) stripe(batch, yellow, s * 2, 52, .53, 6, 7.87);
  stripe(batch, yellow, 0, 52, 4, .53, 7.87);
  return batch;
}

export function createFleet(scene) {
  const carrier = new THREE.Group();
  carrier.name = '28 · 海上航空编队';
  carrier.position.set(0, 20, 6000);
  scene.add(carrier);
  const steel = new Skin(), markings = new Skin(), lights = new Skin();
  carrierHull(steel);
  island(steel, lights);
  deckSurface(carrier, markings, lights);
  mesh(carrier, 'Hull, galleries and island', steel);
  mesh(carrier, 'Flight deck markings', markings, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const lamps = new THREE.Mesh(lights.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
  lamps.name = 'Approach and boundary lights';
  carrier.add(lamps);
  park(carrier);
  const antenna = new Skin();
  antenna.box(shade, 0, 0, 0, 7.5, 1.29, .46);
  antenna.box(plate, 0, 0, -.27, 7.25, 1.05, .16);
  for (let i = -8; i <= 8; i++) antenna.box(ink, i * .412, 0, .25, .084, 1.12, .19);
  const radar = mesh(carrier, 'Rotating search array', antenna);
  radar.position.set(27, 38.4, 4.6);
  const formation = [[-442, -467, .118], [472, -236, -.122], [-328, 393, -.052]];
  const destroyer = mesh(carrier, 'Escort', escort());
  formation.forEach(([x, z, yaw], i) => {
    const ship = i ? destroyer.clone() : destroyer;
    ship.position.set(x, -20, z);
    ship.rotation.y = yaw;
    if (i) carrier.add(ship);
  });
  return { update(dt, t) { radar.rotation.y = t * 1.22; } };
}
