import * as THREE from 'three';
import { Skin, createAircraft } from './aircraft.js';

const TAU = Math.PI * 2;
const sides = [-1, 1];
const ink = 0x121a24, steel = 0x45586b, silver = 0xc8d7df, ivory = 0xffe7b8;
const red = 0xe72d3b, orange = 0xff6821, gold = 0xffc64a, violet = 0x9b45ff;

// The flight camera looks along +Y.  Every airframe is therefore a real solid
// (depth is Y), while its readable silhouette stays in the X/Z playfield.
function prism(skin, color, points, depth, y = 0, accent = null) {
  const low = points.map(([x, z]) => [x, y - depth * .5, z]);
  const high = points.map(([x, z]) => [x, y + depth * .5, z]);
  skin.join(low, high, color);
  skin.face(color, ...low.slice().reverse());
  skin.face(color, ...high);
  if (accent) skin.face(accent, ...points.map(([x, z]) => [x, y + depth * .5 + .012, z]));
}

function hull(skin, color, stations, flank = color) {
  const rings = stations.map(([z, w, bottom, top]) => [
    [-w, bottom, z], [w, bottom, z], [w, top, z], [-w, top, z],
  ]);
  for (let i = 1; i < rings.length; i++) {
    skin.join(rings[i - 1], rings[i], j => j === 1 ? flank : color);
  }
  skin.face(color, ...rings[0].slice().reverse());
  skin.face(color, ...rings.at(-1));
}

function canopy(skin, color, points, depth = 2.2, y = 2.2) {
  prism(skin, color, points, depth, y, 0x93eaff);
  // A bright seam gives the glass a readable side profile without a second mesh.
  const [a, b, c, d] = points;
  skin.rod(0xd8f6ff, [a[0], y + depth * .51, a[1]], [b[0], y + depth * .51, b[1]], .16, .12, 5);
  skin.rod(0x1b4e71, [c[0], y + depth * .51, c[1]], [d[0], y + depth * .51, d[1]], .12, .1, 5);
}

function wing(skin, color, points, y = .3, depth = .8, accent = null) {
  prism(skin, color, points, depth, y, accent);
  const tip = points[points.length - 1], root = points[0];
  skin.rod(accent || silver, [root[0], y + depth * .54, root[1]], [tip[0], y + depth * .54, tip[1]], .08, .05, 5);
}

function drive(skin, x, z, radius, y = 0) {
  skin.rod(ink, [x, y - .2, z - radius * .62], [x, y - .2, z + radius * .7], radius, radius * .84, 10);
  skin.rod(steel, [x, y + .5, z - radius * .67], [x, y + .5, z + radius * .42], radius * .7, radius * .53, 8);
  skin.rod(orange, [x, y + .65, z + radius * .48], [x, y + .65, z + radius * .68], radius * .42, radius * .2, 8);
}

function dart(skin, glass) {
  hull(skin, red, [[-29, .2, -.2, .3], [-22, 2.1, -.6, 1.3], [-9, 4.1, -1.4, 2.4], [7, 4.4, -1.5, 2.5], [18, 2.8, -.9, 1.7], [27, 1.1, -.35, .8]], ink);
  wing(skin, red, [[-5, 1], [-16, 10], [11, 23], [17, 13]], .45, .72, gold);
  wing(skin, red, [[-5, 1], [16, 13], [11, 23], [-16, 10]], -.35, .72, gold);
  prism(skin, ink, [[-8, -1.4], [4, -1.5], [14, 1.1], [4, 2.2], [-6, 1.5]], 1.4, 2.2);
  canopy(glass, 0x1779a4, [[-12, -.5], [-5, -1.7], [3, -1.2], [8, 1], [-7, 1.4]], 1.35, 2.45);
  prism(skin, steel, [[9, 1], [14, 2.5], [23, 2.3], [19, 1.1]], .9, 2.25);
  drive(skin, 0, 25, 4.6, 0);
}

function sniper(skin, glass) {
  hull(skin, violet, [[-36, .25, -.2, .35], [-28, 2.3, -.8, 1.5], [-8, 3.8, -1.2, 2.4], [13, 3.4, -1.2, 2.1], [28, 2.2, -.8, 1.5], [35, .8, -.25, .7]], ink);
  wing(skin, violet, [[-1, .3], [-15, 12], [18, 31], [24, 18]], .5, .65, 0xff72d5);
  wing(skin, violet, [[-1, .3], [24, 18], [18, 31], [-15, 12]], -.45, .65, 0xff72d5);
  prism(skin, ink, [[-12, -1], [18, -1.1], [27, .9], [-3, 2.3], [-13, 1.2]], 1.3, 2.25);
  canopy(glass, 0x4326a0, [[-16, -.7], [-7, -1.7], [3, -1.3], [8, .9], [-8, 1.2]], 1.3, 2.5);
  skin.box(0xff5ec2, -1, 2.8, -25, 2.2, .55, 33);
  skin.box(silver, -1, 3.25, -18, 3.6, .72, 22);
  drive(skin, -7, 31, 3.8, 0);
  drive(skin, 7, 31, 3.8, 0);
}

function guard(skin, glass) {
  hull(skin, 0xb42c2b, [[-35, .8, -.35, .55], [-27, 5.5, -1.8, 3], [-8, 8.2, -2.4, 4], [13, 8.8, -2.7, 4.5], [28, 7.2, -2.2, 3.5], [38, 4.5, -1.5, 2.2]], ink);
  wing(skin, orange, [[-4, .5], [-21, 19], [15, 39], [24, 23]], .6, 1.05, ivory);
  wing(skin, orange, [[-4, .5], [24, 23], [15, 39], [-21, 19]], -.5, 1.05, ivory);
  prism(skin, ink, [[-18, -2], [15, -2.3], [29, 1], [12, 4], [-15, 3]], 2.5, 2.1);
  canopy(glass, 0x752735, [[-18, -1], [-10, -3.2], [3, -2.6], [12, .9], [-11, 1.8]], 2.1, 3.1);
  skin.box(steel, -17, 1.2, -27, 9, 5.5, 18);
  skin.box(ink, -17, 3.9, -31, 10, 6, 6);
  drive(skin, -17, 36, 7.4, 0);
  drive(skin, 17, 36, 7.4, 0);
}

// The flagship is deliberately built in X/Z profile. It is a long, shallow
// flying fortress with its bow at -X; each vulnerable module is a separate
// static batch so destroying it changes the silhouette instead of only a tint.
function fortressBase(skin) {
  prism(skin, steel, [[-195, 28], [-170, -46], [-115, -67], [42, -70], [178, -50], [195, 8], [164, 68], [-80, 76], [-164, 61]], 48, 0, ink);
  prism(skin, ink, [[-183, 18], [-155, -34], [-86, -49], [100, -48], [174, -25], [174, 34], [80, 55], [-94, 58], [-156, 42]], 54, 2, 0x27394b);
  prism(skin, 0x6e7d88, [[-188, 27], [-170, -18], [-126, -30], [-126, 42], [-167, 52]], 56, 3, silver);
  prism(skin, 0x273747, [[-108, -51], [69, -54], [151, -35], [132, -16], [-102, -18]], 58, 3, steel);
  prism(skin, 0x17222d, [[-98, 16], [130, 15], [151, 38], [74, 57], [-91, 53]], 60, 3, ink);
  for (let x = -132; x <= 126; x += 28) {
    skin.box(x < 0 ? silver : gold, x, 31, -32, 4, 4, 12);
    skin.box(ink, x, 31, 44, 4, 4, 13);
  }
  // Upper command bridge, side-facing and clearly separated from the hull.
  prism(skin, 0x506679, [[-78, -55], [-48, -92], [22, -96], [48, -68], [35, -50]], 40, 4, silver);
  prism(skin, 0x173447, [[-48, -91], [18, -94], [32, -70], [-39, -69]], 42, 6, 0x65d6ef);
  for (const x of [-132, -92, 82, 122]) drive(skin, x, 65, 13, 0);
}
function hangarPiece(skin) {
  prism(skin, red, [[26, 35], [45, 62], [93, 66], [117, 42], [106, 27], [51, 24]], 62, 4, ivory);
  prism(skin, ink, [[45, 38], [61, 57], [99, 56], [104, 40]], 65, 7, 0x202d3a);
  for (let z = 38; z < 59; z += 7) skin.box(gold, 62, 9, z, 4, 2, 2.8);
}
function hangarDamage(skin) {
  prism(skin, 0x090f16, [[31, 33], [55, 67], [105, 65], [119, 40], [104, 26], [52, 24]], 66, 4, 0x1a2830);
  skin.box(orange, 64, 15, 45, 58, 4, 3);
  skin.box(red, 92, 11, 55, 4, 3, 30);
}
function cannonPiece(skin) {
  prism(skin, 0x7b8992, [[-153, -60], [-135, -87], [-100, -82], [-93, -56], [-110, -45]], 54, 4, silver);
  skin.rod(ink, [-122, 21, -83], [-122, 21, -129], 9, 6, 12);
  skin.rod(gold, [-122, 22, -122], [-122, 22, -153], 3, 2, 8);
}
function cannonDamage(skin) {
  prism(skin, 0x1b2027, [[-153, -57], [-135, -85], [-104, -79], [-96, -58], [-112, -44]], 58, 3, 0x070a0e);
  skin.box(red, -122, 17, -91, 38, 3, 4);
}
function enginePiece(skin) {
  prism(skin, 0x556a77, [[141, -37], [166, -48], [193, -38], [190, -3], [163, 3], [141, -13]], 58, 2, silver);
  drive(skin, 167, -20, 15, 0);
  drive(skin, 190, -20, 10, 0);
}
function engineDamage(skin) {
  prism(skin, 0x171c22, [[140, -35], [166, -50], [194, -37], [191, -2], [161, 4], [141, -13]], 64, 2, 0x090c11);
  skin.box(orange, 169, 16, -18, 46, 4, 5);
  skin.box(red, 188, 14, -31, 6, 4, 18);
}
function coreArmor(skin) {
  prism(skin, silver, [[-43, -39], [0, -54], [43, -39], [48, 31], [0, 48], [-48, 31]], 68, 7, steel);
  skin.box(ink, 0, 26, 0, 74, 4, 66);
}
function corePiece(skin) {
  skin.rod(ink, [0, -28, 0], [0, 28, 0], 42, 42, 16);
  skin.rod(orange, [0, -31, 0], [0, 31, 0], 31, 31, 16);
  skin.rod(gold, [0, -34, 0], [0, 34, 0], 18, 18, 16);
}

function weakpoint(skin, type) {
  const color = type === 'core' ? gold : type === 'engine' ? orange : type === 'cannon' ? red : violet;
  skin.rod(ink, [0, -2, 0], [0, 2, 0], type === 'core' ? 43 : 32, type === 'core' ? 40 : 29, 16);
  skin.rod(color, [0, -2.4, 0], [0, 2.4, 0], type === 'core' ? 30 : 21, type === 'core' ? 27 : 18, 12);
  skin.rod(ivory, [0, -2.7, 0], [0, 2.7, 0], type === 'core' ? 12 : 8, type === 'core' ? 10 : 6, 10);
}

function batch(parent, name, geometry, material, capacity = 8) {
  function allocate(n) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, n));
    mesh.name = name;
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3)
      .setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    return mesh;
  }
  let mesh = allocate(capacity);
  return {
    reset() { mesh.count = 0; },
    push(matrix, color) {
      if (mesh.count === mesh.instanceMatrix.count) {
        const old = mesh;
        mesh = allocate(old.instanceMatrix.count * 2);
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.instanceColor.array.set(old.instanceColor.array);
        mesh.count = old.count;
        parent.remove(old);
        old.dispose();
      }
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, color);
    },
    flush() {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

function radialPatch() {
  const data = new Uint8Array(64 * 64 * 4).fill(255);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot(i % 64 - 31.5, Math.floor(i / 64) - 31.5) / 32;
    data[i * 4 + 3] = 255 * (1 - THREE.MathUtils.smoothstep(r, .08, 1)) ** 2;
  }
  const map = new THREE.DataTexture(data, 64, 64);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createSquadron(scene) {
  const root = new THREE.Group();
  root.name = '海隼 · 侧视空战编队';
  scene.add(root);

  const hullMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .43, metalness: .28 });
  const glassMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .16, metalness: .08,
    transparent: true, opacity: .76, depthWrite: false });
  const patches = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const soft = new THREE.MeshBasicMaterial({ map: radialPatch(), transparent: true, depthWrite: false, toneMapped: false });
  const shade = soft.clone(); shade.opacity = .38;
  const shadows = batch(root, '机腹投影', patches, shade, 32);
  const lights = batch(root, '喷口与武器辉光', patches, soft, 160);
  const batches = [shadows, lights];

  const model = (name, build, drives, guns, span, cap = 8) => {
    const skin = new Skin(), glass = new Skin();
    build(skin, glass);
    const item = { name, drives, guns, span,
      hull: batch(root, `${name} · 机体`, skin.geometry(), hullMat, cap),
      glass: batch(root, `${name} · 座舱`, glass.geometry(), glassMat, cap),
    };
    batches.push(item.hull, item.glass);
    return item;
  };
  const jet = createAircraft();
  jet.group.scale.setScalar(4.25);
  const paint=jet.group.getObjectByName('Airframe').material;
  root.add(jet.group);
  const models = {
    dart: model('突击机', dart, [[0, 26, 5]], [[0, -29]], 28, 12),
    sniper: model('狙击机', sniper, [[-7, 32, 4], [7, 32, 4]], [[0, -34]], 34, 10),
    guard: model('护卫机', guard, [[-17, 38, 8], [17, 38, 8]], [[-18, -35], [18, -35]], 43, 8),
  };

  const fortress = {};
  for (const [name, build] of [['base', fortressBase], ['hangar', hangarPiece], ['hangarDamage', hangarDamage],
    ['cannon', cannonPiece], ['cannonDamage', cannonDamage], ['engine', enginePiece], ['engineDamage', engineDamage],
    ['armor', coreArmor], ['core', corePiece]]) {
    const skin = new Skin(); build(skin);
    fortress[name] = batch(root, `旗舰 · ${name}`, skin.geometry(), hullMat, 1);
    batches.push(fortress[name]);
  }
  const weakModels = {};
  for (const kind of ['hangar', 'cannon', 'engine', 'core']) {
    const skin = new Skin(); weakpoint(skin, kind);
    weakModels[kind] = batch(root, `旗舰弱点 · ${kind}`, skin.geometry(), hullMat, 2);
    batches.push(weakModels[kind]);
  }

  const pose = new THREE.Matrix4(), localRoll = new THREE.Matrix4(), patch = new THREE.Matrix4();
  const tint = new THREE.Color(), white = new THREE.Color(1, 1, 1);
  const rollAxis = new THREE.Vector3(0, 0, 1);
  const destroyed = new Set();

  function spot(x, y, z, rx, rz, color, target = lights) {
    patch.makeScale(rx, 1, rz).setPosition(x, y, z).premultiply(pose);
    target.push(patch, tint.setHex(color));
  }
  function aircraftPose(unit, roll = 0) {
    const a = Number.isFinite(unit.angle) ? unit.angle : 0;
    const turn = THREE.MathUtils.clamp(unit.turn || 0, -1, 1) * .36;
    localRoll.makeRotationAxis(rollAxis, roll + turn);
    pose.makeRotationY(-a).multiply(localRoll).setPosition(unit.x || 0, 0, unit.z || 0);
  }
  function pushAircraft(e, item, color, roll = 0, glassColor = color) {
    aircraftPose(e, roll + .66*Math.sin(e.angle));
    item.hull.push(pose, tint.copy(color));
    item.glass.push(pose, tint.copy(glassColor));
  }
  function markWeakpoints(enemies) {
    destroyed.clear();
    for(const kind of ['hangar','cannon','engine']) {
      if(!enemies.some(e=>e.kind===kind&&e.hp>0))destroyed.add(kind);
    }
  }
  function drawFortress(boss, time) {
    const critical = boss.hp <= boss.maxHp * .35;
    const pulse = .82 + .18 * Math.sin(time * (critical ? 15 : 6));
    pose.identity().setPosition(boss.x || 0, 0, boss.z || 0);
    const baseColor = boss.flash > 0 ? new THREE.Color(1.8, .7, .6) : new THREE.Color(1, 1, 1);
    fortress.base.push(pose, baseColor);
    if (destroyed.has('hangar')) {
      fortress.hangarDamage.push(pose, baseColor);
    } else fortress.hangar.push(pose, baseColor);
    if (destroyed.has('cannon')) fortress.cannonDamage.push(pose, baseColor);
    else fortress.cannon.push(pose, baseColor);
    if (destroyed.has('engine')) fortress.engineDamage.push(pose, baseColor);
    else fortress.engine.push(pose, baseColor);
    if (boss.enraged) {
      fortress.core.push(pose, tint.setRGB(pulse * 1.3, pulse * .35, pulse * .12));
      spot(0, 34, 0, 30 + pulse * 8, 30 + pulse * 8, critical ? 0xff210c : 0xff8c1b);
      spot(0, 37, 0, 14, 14, 0xfff5c2);
    } else {
      fortress.armor.push(pose, baseColor);
    }
    for (const [x, z, r] of [[-122, -83, 10], [-48, -64, 9], [120, -44, 12], [0, 0, 12]]) {
      if (!critical) continue;
      spot(x, 35, z, r, r, 0xff2d1a);
    }
    if (boss.enraged || boss.warning > 0) {
      for (const [x, z] of [[-121, -40], [64, 52], [158, -20]]) {
        spot(x, 38, z, 16 + 4 * Math.sin(time * 22), 16 + 4 * Math.sin(time * 22), 0xff3d13);
      }
    }
  }

  function update(dt, state) {
    const time = state.time || 0, p = state.player || {}, enemies = state.enemies || [];
    const stateBoss = state.boss && state.boss.hp > 0 ? state.boss : null;
    for (const b of batches) b.reset();
    markWeakpoints(enemies);

    const playerRoll = p.roll > 0 ? TAU * (1 - THREE.MathUtils.clamp(p.roll / .48, 0, 1)) : 0;
    jet.group.visible=p.hp>0;
    if(jet.group.visible) {
      const bank=.95*Math.sin(p.angle)+.26*p.turn+playerRoll;
      jet.group.position.set(p.x,0,p.z);
      jet.group.rotation.set(0,-p.angle,bank,'YXZ');
      jet.update(dt,time,{throttle:p.braking ? .25:.77,boost:p.burning||p.counter>0,roll:p.turn,damage:1-p.hp/100});
      paint.emissive.setHex(p.flash?0xff6e32:p.counter?0xffb126:0x009cef);
      paint.emissiveIntensity=p.flash&&!state.reduced?1:p.counter ? .63:p.invulnerable ? .55:.16;
      pose.makeRotationY(-p.angle).setPosition(p.x,0,p.z);
      spot(0,-12,3,28,38,0x04192c,shadows);
    }

    let boss = stateBoss;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      if (e.kind === 'boss') { boss = e; continue; }
      if (['hangar', 'cannon', 'engine', 'core'].includes(e.kind)) {
        if (e.kind === 'core' && !boss?.enraged) continue;
        aircraftPose(e, 0);
        weakModels[e.kind].push(pose, tint.setRGB(e.flash > 0 ? 2 : 1, e.flash > 0 ? .7 : 1, e.flash > 0 ? .5 : 1));
        spot(0, 38, 0, e.r * .7, e.r * .7, e.warning > 0 ? 0xff280b : e.kind === 'core' ? 0xffba27 : 0x66dfff);
        continue;
      }
      const item = models[e.kind] || models.dart;
      const purple = e.kind === 'sniper';
      const critical = e.hp <= e.maxHp * .35;
      const pulse = .5 + .5 * Math.sin(time * (critical ? 13 : 6));
      const color = e.flash > 0 ? new THREE.Color(1.8, .7, .55) : critical ? new THREE.Color(1.15 + pulse * .35, .52, .38) : new THREE.Color(1, 1, 1);
      pushAircraft(e, item, color, e.evade>0 ? TAU*e.evade/.58 : 0, purple ? new THREE.Color(1.2, .55, 1.5) : color);
      const flame = purple ? 0xe968ff : critical ? 0xff2824 : 0xff7821;
      for (const [x, z, w] of item.drives) {
        spot(x, 4, z + 2, w, w * (1.45 + pulse * .4), flame);
        spot(x, 5, z + 1, w * .55, w * .9, 0xfff6df);
      }
      const cockpitPulse = .55 + .45 * Math.sin(time * (e.warning > 0 ? 18 : 7) + (e.id || 0));
      spot(0, 4.6, -8, item.span * .08, item.span * .13, purple ? (cockpitPulse > .5 ? 0xf385ff : 0x7f2eff) : (cockpitPulse > .5 ? 0x8defff : 0x1a8fb4));
      if (e.warning > 0) {
        const r = 9 + 3 * Math.sin(30 * time);
        for (const [x, z] of item.guns) {
          spot(x, 22, z, r, r, purple ? 0xff35dd : 0xff3c0c);
          spot(x, 23, z, r * .55, r * .55, 0xfffabe);
        }
      }
    }
    if (boss) drawFortress(boss, time);
    for (const b of batches) b.flush();
  }
  return { update };
}
