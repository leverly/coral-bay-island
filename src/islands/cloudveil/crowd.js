import { stand, visitorModel, HIP } from '../../shared/island-kit/visitorModel.js';
import * as THREE from 'three';
import { height as islandHeightAt } from './terrain.js';
import { createRng } from '../../shared/core/rng.js';

/* 云阙古洲游客：沿园路、廊桥和水院缓慢漫游，保持第一人称通行宽度。 */
const TAU = Math.PI * 2;
const SHIRTS = ['#c9574e', '#e0a33a', '#4e7fa2', '#6d9a62', '#b36aa0', '#e7d6a4'];
const PANTS = ['#33445b', '#5b4737', '#384b3d', '#6b4e55'];
const SKINS = ['#f1c6a2', '#d99d78', '#b9785e', '#f4d4b8'];

// 伞缘、伞骨、伞杆锚在左手，右手独立招呼游客。
function parasol() {
  const canopy = new THREE.Group();
  const cane = new THREE.MeshStandardMaterial({ color: '#70442b' });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 1.181, 6), cane);
  pole.position.y = 0.493;
  const cloth = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0.482, 0.924],
        [0.47, 0.946],
        [0.318, 1.018],
        [0.135, 1.064],
        [0.012, 1.073],
      ].map((p) => new THREE.Vector2(...p)),
      16,
    ),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }),
  );
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.478, 0.009, 4, 16), cane);
  trim.position.y = 0.929;
  trim.rotation.x = Math.PI / 2;
  canopy.add(pole, cloth, trim);
  canopy.position.set(-0.271, 0.689, 0.074);
  return canopy;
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
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.81 });
  const models = SHIRTS.map((shirt, i) => visitorModel(i, shirt, SKINS[i % 4], PANTS[i % 4], '#f5cf82', true));
  const simplified = new Map();
  models.forEach((near, i) => {
    const far = visitorModel(i, SHIRTS[i], SKINS[i%4], PANTS[i%4], '#f5cf82', true, true);
    for (const k of ['body','arm','leg']) simplified.set(near[k], far[k]);
  });
  const umbrella = parasol();

  for (let i = 0; i < count; i++) {
    const route = routes[i % routes.length] || [
      [16, 8],
      [12, 9],
      [16, 8],
    ];
    const person = stand(models[i % models.length], mat);
    person.group.name = `cloudveil-tourist-${i + 1}`;
    const canopy = umbrella.clone();
    canopy.children[1].material = canopy.children[1].material.clone();
    canopy.children[1].material.color.set(i % 2 ? '#c95a4b' : '#e4b65f');
    person.group.add(canopy);
    person.group.scale.setScalar(0.92 + rng() * 0.18);
    person.phase = rng() * TAU;
    person.speed = 0.32 + rng() * 0.18;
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
  const batches = new Map();
  for (const p of people)
    for (const part of p.parts) {
      const geometry = part.geometry;
      if (!batches.has(geometry)) batches.set(geometry, []);
      batches.get(geometry).push(part);
    }
  for (const [geometry, parts] of batches) {
    const mesh = new THREE.InstancedMesh(geometry, parts[0].material.clone(), parts.length);
    mesh.material.color.set('#ffffff');
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parts.forEach((part, i) => mesh.setColorAt(i, part.material.color));
    group.add(mesh);
    let far;
    if (simplified.has(geometry)) {
      far = new THREE.InstancedMesh(simplified.get(geometry), mesh.material, parts.length);
      far.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      far.castShadow = far.receiveShadow = true;
      far.frustumCulled = false;
      far.count = 0;
      group.add(far);
    }
    batches.set(geometry, { mesh, parts, far });
  }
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
      p.group.position.y -= HIP * p.group.scale.y * (1 - Math.cos(p.legs[0].rotation.x));
      p.arms[1].rotation.x = stride * 0.16;
      const near = player.active && Math.hypot(p.x - player.x, p.z - player.z) < 3.7;
      if (near) {
        p.arms[1].rotation.z = 2.33 + 0.18 * Math.sin(t * 6 + p.phase);
        p.lastGreeting = t;
      } else {
        p.arms[1].rotation.z = 0.18;
      }
      p.group.updateMatrixWorld(true);
    }
    updateDetail(group.userData.camera);
  }

  // 在岛屿局部坐标中按人决定距离，手脚跟随同一个身体，伞面保留原配色。
  function updateDetail(camera) {
    if (camera) group.worldToLocal(scratch.copy(camera.position));
    for (const person of people) {
      person.group.userData.far = !!camera &&
        scratch.distanceTo(person.group.position) > (person.group.userData.far ? 19 : 23);
    }
    for (const { mesh, parts, far } of batches.values()) {
      mesh.count = 0;
      if (far) far.count = 0;
      for (const part of parts) {
        const target = far && part.parent.userData.far ? far : mesh;
        target.setMatrixAt(target.count++, part.matrixWorld);
      }
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (far) {
        far.visible = far.count > 0;
        far.instanceMatrix.needsUpdate = true;
      }
    }
  }
  group.userData.updateDetail = updateDetail;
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
