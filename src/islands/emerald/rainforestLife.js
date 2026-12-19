import * as THREE from 'three';
import { M } from '../../shared/island-kit/kit.js';

const TAU = Math.PI * 2;

function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function leafGeometry(width = 1, length = 2) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, width * .32, length * .35, width * .08,
    width * .08, length, 0, -width * .32, length * .35, -width * .08,
  ], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

function bananaClump(parent, x, y, z, scale, rng) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rng() * TAU;
  const trunk = M('#6f5a32', { roughness: .95 });
  const greens = ['#247b43', '#3d9a4c', '#62ad51', '#1d653e'].map(c => M(c, { side: THREE.DoubleSide, roughness: .85 }));
  part(group, new THREE.CylinderGeometry(.12 * scale, .19 * scale, 1.15 * scale, 7), trunk, 0, .56 * scale, 0);
  const leaf = leafGeometry(1.1 * scale, 2.8 * scale);
  for (let i = 0; i < 7; i++) {
    const blade = part(group, leaf, greens[i % greens.length], 0, .85 * scale, 0);
    blade.rotation.set(-.55 + i * .11, i * TAU / 7, -.08 + Math.sin(i) * .16);
    blade.scale.y = .72 + rng() * .4;
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  parent.add(group);
}

function fernClump(parent, x, y, z, scale, rng) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const leaf = leafGeometry(.32 * scale, 1.35 * scale);
  const greens = ['#2b7043', '#4e9a50', '#82bd58'].map(c => M(c, { side: THREE.DoubleSide, roughness: .9 }));
  for (let i = 0; i < 9; i++) {
    const frond = part(group, leaf, greens[i % greens.length], 0, .03, 0);
    frond.rotation.set(-.2 - rng() * .35, i * TAU / 9, (rng() - .5) * .2);
    frond.scale.setScalar(.72 + rng() * .5);
  }
  parent.add(group);
}

function monkey(parent, x, y, z, scale, phase, rng) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rng() * TAU;
  const fur = M('#6b422c', { roughness: .94 });
  const face = M('#d39b68', { roughness: .78 });
  part(group, new THREE.SphereGeometry(.28 * scale, 10, 8), fur, 0, .38 * scale, 0);
  part(group, new THREE.SphereGeometry(.19 * scale, 10, 8), face, .18 * scale, .58 * scale, 0);
  part(group, new THREE.SphereGeometry(.1 * scale, 8, 6), fur, .05 * scale, .82 * scale, 0);
  for (const s of [-1, 1]) {
    part(group, new THREE.CapsuleGeometry(.045 * scale, .35 * scale, 3, 6), fur, s * .22 * scale, .25 * scale, 0).rotation.z = s * .55;
    part(group, new THREE.CapsuleGeometry(.035 * scale, .44 * scale, 3, 6), fur, s * .08 * scale, .35 * scale, -.22 * scale).rotation.x = s * .35;
  }
  const tail = part(group, new THREE.TorusGeometry(.23 * scale, .035 * scale, 6, 18, Math.PI * 1.55), fur, -.27 * scale, .5 * scale, .06 * scale);
  tail.rotation.set(Math.PI / 2, .1, -.45);
  group.userData.phase = phase;
  parent.add(group);
  return group;
}

function riverBird(parent, x, y, z, scale, phase, rng) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rng() * TAU;
  const body = M(['#1c6c72', '#f0a83a', '#d95d4e'][Math.floor(rng() * 3)], { roughness: .72 });
  const wing = M('#f4e7bc', { side: THREE.DoubleSide, roughness: .75 });
  part(group, new THREE.SphereGeometry(.16 * scale, 9, 7), body, 0, .2 * scale, 0);
  part(group, new THREE.SphereGeometry(.11 * scale, 9, 7), body, .17 * scale, .3 * scale, 0);
  for (const s of [-1, 1]) {
    const w = part(group, new THREE.PlaneGeometry(.27 * scale, .14 * scale), wing, 0, .24 * scale, s * .12 * scale);
    w.rotation.y = s * .65;
  }
  group.userData.phase = phase;
  parent.add(group);
  return group;
}

function butterfly(parent, x, y, z, scale, phase, rng) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const mat = M(['#ffcf57', '#ff87ad', '#83d8ff', '#d8a4ff'][Math.floor(rng() * 4)], { side: THREE.DoubleSide, emissive: '#42273d', emissiveIntensity: .16 });
  for (const s of [-1, 1]) {
    const wing = part(group, new THREE.PlaneGeometry(.18 * scale, .26 * scale), mat, s * .1 * scale, 0, 0);
    wing.rotation.y = s * .55;
  }
  group.userData.phase = phase;
  parent.add(group);
  return group;
}

/** 热带雨林分层生态：香蕉、蕨类、附生色块以及树冠猴群/河岸鸟/蝴蝶。 */
export function createRainforestLife({ spots = [], animals = [], rng = Math.random } = {}) {
  const group = new THREE.Group();
  group.name = 'emerald-rainforest-life';
  const actors = [];
  const plantSpots = spots.length ? spots : [
    { x: -24, y: 1, z: 8 }, { x: 24, y: 1, z: 4 }, { x: -20, y: 1, z: -12 }, { x: 19, y: 1, z: -18 },
  ];
  plantSpots.slice(0, 26).forEach((p, i) => {
    if (i % 3 === 0) bananaClump(group, p.x, p.y, p.z, rng.range?.(.55, 1.1) ?? (.55 + rng() * .55), rng);
    else fernClump(group, p.x, p.y, p.z, rng.range?.(.55, 1.35) ?? (.55 + rng() * .8), rng);
  });

  const animalSpots = animals.length ? animals : [
    [-18, 7, -4], [-10, 10, 3], [15, 8, -11], [23, 5, 8],
  ];
  animalSpots.forEach(([x, y, z], i) => actors.push(monkey(group, x, y, z, .8 + rng() * .5, i * 1.7, rng)));
  for (let i = 0; i < 9; i++) {
    const p = plantSpots[(i * 3 + 1) % plantSpots.length];
    actors.push(riverBird(group, p.x + (rng() - .5) * 2, p.y + 1.1, p.z + (rng() - .5) * 2, .8 + rng() * .35, i * 1.3, rng));
  }
  for (let i = 0; i < 22; i++) {
    const p = plantSpots[(i * 5 + 2) % plantSpots.length];
    actors.push(butterfly(group, p.x + (rng() - .5) * 4, p.y + 1.1 + rng() * 1.7, p.z + (rng() - .5) * 4, .7 + rng() * .7, i * .73, rng));
  }
  return {
    group,
    update(t) {
      actors.forEach((actor, i) => {
        const phase = actor.userData.phase || i;
        if (actor.children.length > 2 && i < animalSpots.length) {
          actor.rotation.z = Math.sin(t * 1.2 + phase) * .06;
          actor.position.y += Math.sin(t * .8 + phase) * .0008;
        } else {
          actor.position.x += Math.sin(t * .35 + phase) * .0018;
          actor.position.y += Math.sin(t * 2.4 + phase) * .003;
          actor.rotation.z = Math.sin(t * 7 + phase) * .18;
        }
      });
    },
  };
}
