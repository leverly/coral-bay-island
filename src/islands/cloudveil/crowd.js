import * as THREE from 'three';
import { height as islandHeightAt } from './terrain.js';
import { createRng } from '../../shared/core/rng.js';

/* 云阙古洲游客：沿园路、廊桥和水院缓慢漫游，保持第一人称通行宽度。 */
const TAU = Math.PI * 2;
const SHIRTS = ['#c9574e', '#e0a33a', '#4e7fa2', '#6d9a62', '#b36aa0', '#e7d6a4'];
const PANTS = ['#33445b', '#5b4737', '#384b3d', '#6b4e55'];
const SKINS = ['#f1c6a2', '#d99d78', '#b9785e', '#f4d4b8'];

function mat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
}

function makePerson(index, rng) {
  const group = new THREE.Group();
  group.name = `cloudveil-tourist-${index + 1}`;
  const shirt = mat(SHIRTS[index % SHIRTS.length]);
  const pants = mat(PANTS[(index * 3) % PANTS.length]);
  const skin = mat(SKINS[(index * 5) % SKINS.length]);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 4, 8), shirt);
  torso.position.y = 0.62;
  torso.scale.x = 0.82;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), skin);
  head.position.y = 1.1;
  group.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.151, 10, 6, 0, TAU, 0, Math.PI * 0.52),
    mat(index % 3 ? '#30251f' : '#6a402b'),
  );
  hair.position.y = 1.12;
  group.add(hair);
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.38, 0.11), pants);
    leg.position.set(side * 0.075, 0.26, 0);
    group.add(leg);
    legs.push(leg);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.25, 3, 6), shirt);
    arm.position.set(side * 0.22, 0.66, 0);
    arm.rotation.z = side * 0.18;
    group.add(arm);
    arms.push(arm);
  }
  const umbrella = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), mat('#6b4931'));
  pole.position.y = 1.28;
  umbrella.add(pole);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.16, 12), mat(index % 2 ? '#c95a4b' : '#e4b65f'));
  canopy.position.y = 1.58;
  umbrella.add(canopy);
  umbrella.position.x = index % 3 === 0 ? 0.18 : -0.22;
  group.add(umbrella);
  group.scale.setScalar(0.92 + rng() * 0.18);
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, legs, arms, index, phase: rng() * TAU, speed: 0.32 + rng() * 0.18 };
}

function sampleRoute(route, u, out = new THREE.Vector3()) {
  const n = route.length - 1;
  const scaled = Math.min(n - 0.00001, (1 - Math.abs(2 * u - 1)) * n);
  const i = Math.floor(scaled) % n;
  const k = scaled - Math.floor(scaled);
  const a = route[i],
    b = route[i + 1];
  out.set(a[0] + (b[0] - a[0]) * k, 0, a[1] + (b[1] - a[1]) * k);
  return out;
}

export function createCloudveilCrowd({ paths = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'cloudveil-tourists';
  const rng = createRng(8817);
  const routes = paths.filter((p) => p.length >= 3);
  const people = [];
  const player = { x: 1e6, z: 1e6, active: false };
  const scratch = new THREE.Vector3();
  const count = 36;

  for (let i = 0; i < count; i++) {
    const route = routes[i % routes.length] || [
      [16, 8],
      [12, 9],
      [16, 8],
    ];
    const person = makePerson(i, rng);
    person.route = route;
    person.u = (i / count + rng() * 0.23) % 1;
    person.distance = route.reduce(
      (len, [x, z], j) => (j ? len + Math.hypot(x - route[j - 1][0], z - route[j - 1][1]) : 0),
      0,
    );
    person.lastGreeting = -Infinity;
    sampleRoute(route, person.u, scratch);
    person.x = scratch.x;
    person.z = scratch.z;
    person.group.position.set(person.x, islandHeightAt(person.x, person.z) + 0.075, person.z);
    person.group.rotation.y = Math.atan2(route[1][0] - route[0][0], route[1][1] - route[0][1]);
    person.parts = [];
    person.group.traverse((obj) => {
      if (obj.isMesh) person.parts.push(obj);
    });
    people.push(person);
  }

  // 每种身体部件一次实例绘制，碰撞和招手动画仍使用各自的局部骨架。
  const batches = people[0].parts.map(({ geometry }, i) => {
    const mesh = new THREE.InstancedMesh(geometry, mat('#ffffff'), count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    people.forEach((p, j) => mesh.setColorAt(j, p.parts[i].material.color));
    group.add(mesh);
    return mesh;
  });
  function update(t, dt = 1 / 60) {
    for (const p of people) {
      p.u = (p.u + (dt * p.speed) / p.distance) % 1;
      const x0 = p.x,
        z0 = p.z;
      sampleRoute(p.route, p.u, scratch);
      p.x = scratch.x;
      p.z = scratch.z;
      const dx = scratch.x - x0,
        dz = scratch.z - z0;
      p.group.position.set(p.x, islandHeightAt(p.x, p.z) + 0.075, p.z);
      if (Math.hypot(dx, dz) > 1e-5) p.group.rotation.y = Math.atan2(dx, dz);
      const stride = Math.sin(t * (5.2 + p.speed * 2) + p.phase);
      p.legs[0].rotation.x = stride * 0.32;
      p.legs[1].rotation.x = -stride * 0.32;
      p.arms[0].rotation.x = -stride * 0.16;
      p.arms[1].rotation.x = stride * 0.16;
      const near = player.active && Math.hypot(p.x - player.x, p.z - player.z) < 3.7;
      if (near) {
        p.arms[1].rotation.z = -0.9 + 0.18 * Math.sin(t * 6 + p.phase);
        p.lastGreeting = t;
      } else {
        p.arms[1].rotation.z = 0.18;
      }
      p.group.updateMatrixWorld(true);
      p.parts.forEach((part, i) => batches[i].setMatrixAt(p.index, part.matrixWorld));
    }
    batches.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
    });
  }
  update(0, 0);

  group.userData.people = people;
  group.userData.count = people.length;
  group.userData.playerActive = false;
  group.userData.setPlayer = (x, _y, z, active = true) => {
    player.x = x;
    player.z = z;
    player.active = active;
    group.userData.playerActive = active;
  };
  group.userData.setColliders = () => {};
  group.userData.update = update;
  return group;
}
