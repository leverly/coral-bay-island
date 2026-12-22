import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, bakeStatic, cylBetween } from '../../shared/island-kit/kit.js';

const ease = THREE.MathUtils.smoothstep;

// 以足爪为原点，鸟喙朝 +X。体羽、头部和左右翼各自合批，羽色写在顶点上。
function buildBird() {
  const plumage = M('#ffffff', { vertexColors: true, roughness: .7 });
  const parts = [];
  function add(geometry, color, x, y, z, pitch = 0, yaw = 0, roll = 0) {
    const pos = geometry.attributes.position;
    const tint = new THREE.Color(color), rgb = [];
    for (let i = 0; i < pos.count; i++) {
      const value = .87 + .2 * geometry.attributes.normal.getY(i);
      rgb.push(tint.r * value, tint.g * value, tint.b * value);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    geometry.rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(x, y, z);
    parts.push(geometry);
  }
  function oval(color, x, y, z, rx, ry, rz, roll = 0, yaw = 0, segments = 10) {
    const shape = new THREE.SphereGeometry(1, segments, Math.ceil(segments * .65));
    shape.scale(rx, ry, rz);
    add(shape, color, x, y, z, 0, yaw, roll);
  }
  function batch() {
    const mesh = new THREE.Mesh(mergeGeometries(parts), plumage);
    mesh.castShadow = mesh.receiveShadow = true;
    parts.length = 0;
    return mesh;
  }
  const ink = '#112338', blue = '#15529b', jade = '#06a79c', ochre = '#cd7027';
  oval('#117980', -.025, .189, 0, .231, .136, .119, .49, 0, 20);
  oval('#f09921', .04, .163, 0, .155, .115, .107, .81, 0, 16);
  oval('#ffe9b4', .111, .247, 0, .072, .067, .081, .55);
  for (let i = -2; i <= 2; i++) {
    oval([ink, blue, jade, blue, ink][i + 2], -.317, .086, i * .028, .255 - Math.abs(i) * .047, .014, .033, .135, -i * .07);
  }
  for (const s of [-1, 1]) {
    oval(ochre, -.005, .053, s * .047, .013, .067, .013, -.27);
    for (const dz of [-.011, .011]) {
      oval('#b97541', .008, .002, s * .047 + dz, .05, .009, .007, -.14, -dz * 18, 7);
      oval(ink, .052, -.011, s * .047 + 1.6 * dz, .007, .018, .005, .35, 0, 7);
    }
  }
  const body = batch();
  oval('#00868e', 0, .029, 0, .122, .104, .112, 0, 0, 22);
  oval('#fff1c8', .054, -.012, 0, .081, .067, .099);
  for (let i = -3; i <= 3; i++) {
    oval(i % 2 ? '#33cec3' : '#097f9b', -.051, .108 - i * i * .004, i * .023, .111, .017, .018, -.19, i * .045);
  }
  for (const s of [-1, 1]) {
    oval(ink, -.006, .035, s * .095, .101, .034, .019, -.08);
    oval('#ffb638', .039, .038, s * .109, .027, .027, .008);
    oval('#080f15', .039, .038, s * .115, .021, .021, .009);
    oval('#fcffff', .045, .046, s * .124, .005, .005, .003, 0, 0, 7);
    oval('#2ab6c2', -.065, .002, s * .091, .049, .014, .016, .34);
  }
  add(new THREE.ConeGeometry(.039, .188, 12), ink, .192, .019, 0, 0, 0, -1.62);
  add(new THREE.ConeGeometry(.025, .179, 10), '#e39a3d', .19, -.007, 0, 0, 0, -1.48);
  const head = batch();
  head.position.set(.083, .297, 0);
  body.add(head);
  oval(blue, -.015, .01, .122, .099, .048, .173);
  for (let i = 0; i < 10; i++) {
    const len = .218 - .008 * i;
    oval(i % 2 ? '#184582' : '#13325f', -.054 - .018 * i, 0, len + .067 - i * .008,
      .033, .013, len, 0, -.28 - .073 * i, 8);
    oval(i % 2 ? '#0f9db3' : '#11c7bf', -.021 - .016 * i, .024, .18 - i * .009,
      .027, .016, .135, 0, -.27 - .068 * i, 8);
  }
  for (let i = 0; i < 8; i++) {
    oval(i % 2 ? jade : '#58dbc1', .04 - i * .02, .045, .102 - i * .007, .023, .011, .074, 0, -.39, 7);
  }
  const wing = batch();
  const wings = [wing, wing.clone()];
  wings.forEach((w, i) => {
    w.scale.z = i ? -1 : 1;
    w.position.set(.047, .232, w.scale.z * .088);
    body.add(w);
  });
  return { body, head, wings };
}

// 瀑前回旋的鸟群复用观鸟屋的分层羽翼模型。每只沿椭圆切线转身，滑翔和振翅交替。
export function waterfallFlock(parent) {
  const prototype = buildBird().body;
  const birds = Array.from({length: 4}, (_, i) => {
    const body = prototype.clone();
    body.scale.setScalar(1.32 - i * .087);
    parent.add(body);
    return { body, wings: body.children.slice(1) };
  });
  return t => {
    birds.forEach(({body,wings}, i) => {
      const a = t * .69 - i * .38;
      const r = 8.5 - i*.43;
      body.position.set(-2 + Math.sin(a)*r, 23.3 + 2.2*Math.sin(a*2) + i*.72, -42.5 - 4.6*Math.cos(a));
      body.rotation.set(.28, Math.atan2(-4.6*Math.sin(a),r*Math.cos(a)), .24*Math.cos(a*2), 'YZX');
      const beat = Math.sin(t*20+i) * (.43 + .4*Math.cos(a*3));
      for (const wing of wings) wing.rotation.x = -wing.scale.z * (beat+.12);
    });
  };
}

function buildWhistle() {
  const pipe = new THREE.Group();
  const brass = M('#dcab57', { metalness: .55, roughness: .3 });
  const tube = (z, end, radius, mat) => pipe.add(cylBetween(new THREE.Vector3(0, 0, z),
    new THREE.Vector3(0, 0, end), radius, radius, mat, 14));
  tube(-.2, 0, .019, M('#ac6231'));
  for (const z of [-.2, -.183, -.07]) tube(z, z + .009, .021, brass);
  tube(-.04, .035, .016, brass);
  for (const z of [-.156, -.126, -.096]) {
    const hole = new THREE.Mesh(new THREE.SphereGeometry(.006, 8, 5), M('#301c17'));
    hole.position.set(0, .016, z);
    pipe.add(hole);
  }
  bakeStatic(pipe);
  pipe.rotation.set(.18, .33, 0);
  return pipe;
}

export function birdExperience(group) {
  const { body, head, wings } = buildBird();
  const pipe = buildWhistle();
  group.add(body, pipe);
  body.visible = pipe.visible = false;
  return () => {
    let call = Infinity, landed = false, answered = false;
    return {
      hint: '吹响鸟哨，引彩羽鸟落枝',
      update({ t, action, eye, target, cue, hint }) {
        if (action && call === Infinity) {
          call = t;
          cue('bird');
          hint?.('看向巢架，彩羽鸟正飞向横枝');
        }
        const s = t - call, lean = ease(s, 2.35, 3.58) - ease(s, 6.45, 7.95);
        eye.set(0, 1.62 - .02 * lean, .08 - .54 * lean);
        const follow = -.23 * ease(s, 0, .52) + .09 * ease(s, 1.3, 2.5) + .14 * ease(s, 4.22, 4.86);
        target.set(follow, 1.58 + .29 * (ease(s, .25, 1.1) - ease(s, 1.2, 2.52)), -1.96);
        pipe.visible = s < 1.05;
        if (pipe.visible) {
          const raise = ease(s, 0, .25) - ease(s, .62, 1.05);
          pipe.position.set(.12 - .075 * raise, -.225 + .14 * raise - .21 * ease(s, .6, 1.05), -.32 + .252 * raise).add(eye);
        }
        eye.applyQuaternion(group.quaternion).add(group.position);
        target.applyQuaternion(group.quaternion).add(group.position);
        body.visible = s > .38;
        if (!body.visible) return false;
        const flight = 1 - ease(s, .38, 2.5), flap = ease(s, 5.32, 5.68) - ease(s, 5.92, 6.56);
        const hop = ease(s, 4.36, 4.7);
        body.position.set(-.145 - 1.29 * flight + .22 * hop, 1.38 + 1.11 * flight + .13 * Math.sin(hop * Math.PI)
          + flight * .047 * Math.sin(s * 18), -1.96 - 3.06 * flight);
        body.rotation.y = -.32 - .86 * flight + .18 * hop;
        if (!landed && s >= 2.5) {
          landed = true;
          cue('bird');
          hint?.('彩羽鸟落枝了，留意它侧头和展翅');
        }
        if (!answered && s >= 5.43) { answered = true; cue('bird'); }
        const tilt = ease(s, 3.2, 3.62) - ease(s, 3.98, 4.31);
        head.rotation.set(.24 * tilt, -.88 * tilt - .18 * Math.sin(s * 4), .073 * Math.sin(s * 8) - .2 * tilt);
        const open = 1 - ease(s, 2.34, 2.92) + flap;
        for (const wing of wings) {
          const beat = .65 * Math.sin(s * 20) * (1 - flap) + .48 * flap;
          const fold = 1 - open;
          wing.rotation.set(wing.scale.z * (1.39 * fold - beat * open), -wing.scale.z * 1.03 * fold, .09 * fold, 'ZXY');
        }
        return s >= 8;
      },
      stop() { body.visible = pipe.visible = false; },
    };
  };
}
