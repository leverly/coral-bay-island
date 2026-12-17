import * as THREE from 'three';
import { applySurface } from '../../shared/core/realMaterials.js';
import { M, bakeStatic, cylBetween, hipRoofGeometry, plankTexture, thatchTexture } from '../../shared/island-kit/kit.js';
import { makeLabelTexture } from '../../shared/island-kit/index.js';
import { birdExperience } from './rainforestBird.js';
import { geyserExperience } from './geyser.js';

// 一支羽状蕨叶共用一套几何；叶轴向上拱起，两侧小叶逐渐收尖。
function fernFrond() {
  const vertices = [];
  const height = t => 1.55 * t - 1.23 * t * t;
  for (let i = 0; i < 10; i++) {
    const t = i / 10, y = height(t), y2 = height(t + .1);
    vertices.push(-.009, y, t, .009, y, t, 0, y2, t + .1,
      -.009, y2, t + .1, .009, y2, t + .1, 0, y, t);
    if (!i) continue;
    for (const side of [-1, 1]) {
      const w = side * .19 * Math.sin(Math.PI * (t + .15) * .83);
      const base = [0, y, t], spine = [w * .52, y + .05, t + .022], tip = [w, y2 - .035, t + .14];
      vertices.push(...base, ...spine, ...tip, ...base, ...tip, w * .48, y + .003, t + .098);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildFieldSites({ root, birds, geyser, h, walkDecks, updatables, experiences }) {
  const colliders = [];
  const timber = applySurface(new THREE.MeshStandardMaterial({ color: '#855f39', roughness: .8 }), 'wood');
  const planks = applySurface(M('#fff4e0', { map: plankTexture('fieldDeck', { planks: 10 }) }), 'wood', { strength: .52 });
  const bark = applySurface(new THREE.MeshStandardMaterial({ color: '#614530', roughness: .9 }), 'bark');
  const frond = fernFrond();
  const greens = ['#478445', '#83ac48'].map(color => M(color, { side: THREE.DoubleSide }));

  // 两座亭台都从局部 +Z 顺坡步入，朝 -Z 体验。高度、碰撞与镜头共用这套变换。
  function platform(project, yaw, hide) {
    const group = new THREE.Group();
    group.name = project.key;
    group.position.set(project.x, 0, project.z);
    group.rotation.y = yaw;
    const point = (x, z) => new THREE.Vector3(x, 0, z).applyQuaternion(group.quaternion).add(group.position);
    const ground = (x, z) => {
      const p = point(x, z);
      return h(p.x, p.z) - group.position.y;
    };
    group.position.y = Math.max(ground(-1.5, 1.2), ground(1.5, 1.2)) + .16;
    const rect = (x, z, hx, hz) => {
      const p = point(x, z);
      colliders.push({ t: 'r', x: p.x, z: p.z, hx, hz, rot: yaw });
    };
    function mesh(geo, mat, x, y, z) {
      const obj = new THREE.Mesh(geo, mat);
      obj.position.set(x, y, z);
      group.add(obj);
      return obj;
    }
    const box = (w, height, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, height, d), mat, x, y, z);
    const rod = (a, b, r, mat, tip = r) => group.add(cylBetween(new THREE.Vector3(...a), new THREE.Vector3(...b), tip, r, mat));
    const deck = box(3.3, .18, 2.4, planks, 0, -.09, 0);
    deck.receiveShadow = true;
    walkDecks.push({ group, mesh: deck, material: 'wood' });
    for (const s of [-1, 1]) {
      const x = s * 1.48;
      for (const z of [-1.08, 1.08]) {
        rod([x, ground(x, z) - .18, z], [x, hide ? 2.78 : .98, z], .119, timber, .085);
        rod([x, -.52, z], [x, -.18, z * .48], .064, timber);
      }
      box(.16, .19, 2.38, timber, x, -.26, 0);
      box(.14, .09, 2.32, timber, x, .92, 0);
      box(.08, .065, 2.26, timber, x, .48, 0);
      rect(x, 0, .1, 1.17);
      if (hide) {
        box(.14, .12, 2.9, timber, x, 2.68, 0);
        box(.05, .71, 2.12, planks, x, .47, 0);
        for (let i = 0; i < 4; i++) box(.06, .09, 2.14, timber, x, 2.17 + i * .13, 0);
        box(3.76, .15, .15, timber, 0, 2.69, s * 1.08);
      }
    }
    box(3.06, .11, .22, timber, 0, .89, -1.08);
    rect(0, -1.08, 1.5, .12);
    const sign = makeLabelTexture(project.name, { sub: hide ? 'BIRD HIDE' : 'GEOTHERMAL VENT', bg: '#244f43', w: 512, h: 160 });
    const sx = hide ? 0 : 1.8, sy = hide ? 2.54 : 1.68, sz = 1.18;
    if (!hide) {
      rod([sx, ground(sx, 1.1) - .12, 1.1], [sx, 1.8, 1.1], .062, timber);
      rect(sx, sz, .79, .08);
    }
    box(1.58, .51, .075, timber, sx, sy, sz);
    mesh(new THREE.PlaneGeometry(1.51, .46), M('#ffffff', { map: sign }), sx, sy, sz + .04);
    if (hide) {
      const straw = M('#f1ddad', { map: thatchTexture('birdHide'), roughness: .97, side: THREE.DoubleSide });
      mesh(hipRoofGeometry(4.32, 3.46, 1.21), straw, 0, 2.72, 0);
      rod([-1.08, 3.94, 0], [1.08, 3.94, 0], .097, bark);
      box(3.04, .68, .09, planks, 0, .42, -1.08);
    }
    for (const [k, [x, z]] of [[1.94, 1.75], [-1.72, 2.22], [1.81, -.55], [-2.18, -.89],
      [1.88, -2.11], [-1.65, -2.23], [1.65, 3.16], [-1.87, 3.54]].entries()) {
      for (let j = 0; j < 7; j++) {
        const leaf = mesh(frond, greens[(k + j) % 2], x, ground(x, z) - .035, z);
        leaf.rotation.set(-j * .097, k + j * 2.4, 0, 'YXZ');
        leaf.scale.setScalar(.68 + .22 * Math.sin(k * 11 + j));
      }
    }
    root.add(group);
    return { group, mesh, box, rod, ground, point, rect, finish: () => bakeStatic(group, { except: [deck] }) };
  }

  const hide = platform(birds, Math.PI / 2, true);
  const { rod, ground, box, rect } = hide;
  // 横枝落脚处近乎水平，留出鸟翼空间，右端用细藤绕成浅巢。
  for (const s of [-1, 1]) {
    const x = s * 1.14;
    rod([x, ground(x, -1.99) - .2, -1.99], [x, 1.38, -1.96], .086, bark, .048);
    rod([x, .91, -1.96], [x * .6, 1.34, -1.96], .042, bark, .025);
  }
  rod([-1.35, 1.34, -1.96], [1.35, 1.34, -1.96], .045, bark, .033);
  rod([-1, 1.34, -1.96], [-1.32, 1.65, -2.03], .028, bark, .009);
  rect(0, -1.96, 1.31, .1);
  box(.61, .065, .57, timber, .74, 1.38, -1.96);
  for (let i = 0; i < 9; i++) {
    const loop = hide.mesh(new THREE.TorusGeometry(.16 + i * .011, .018, 4, 15), i % 3 ? timber : bark,
      .74, 1.43 + i * .014, -1.96);
    loop.rotation.set(Math.PI / 2 + .085 * Math.sin(i * 2), .08 * Math.cos(i * 4), i * .77);
    loop.scale.y = .89;
  }
  hide.finish();
  experiences[birds.key] = birdExperience(hide.group);

  const vent = platform(geyser, Math.PI, false);
  experiences[geyser.key] = geyserExperience(vent, updatables, colliders);
  return colliders;
}
