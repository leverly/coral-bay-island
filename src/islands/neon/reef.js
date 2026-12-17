import * as THREE from 'three';
import { bakeStatic, cylBetween } from '../../shared/island-kit/kit.js';
import { createRng } from '../../shared/core/rng.js';
import { height } from './terrain.js';

// 以吊点为中心的局部水体。海面材质只有正面，潜入后用闭合内壁遮住天空和岸上的灯带。
function waterVolume() {
  const geo = new THREE.CylinderGeometry(6, 6, 4, 32, 6);
  const pos = geo.attributes.position, colors = [];
  const deep = new THREE.Color('#041e36'), top = new THREE.Color('#127788');
  const color = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const f = (pos.getY(i) + 2) / 4;
    color.lerpColors(deep, top, f ** 5);
    if (f === 1 && Math.hypot(pos.getX(i), pos.getZ(i)) < 1) color.set('#55d7d9');
    colors.push(color.r, color.g, color.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const volume = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  volume.position.set(0, -1.92, -6.07);
  return volume;
}

export function buildReef(dock, { steel, trim, paint, blue }) {
  const group = new THREE.Group(), fixed = new THREE.Group();
  dock.add(group);
  group.add(waterVolume(), fixed);
  const rng = createRng(852);
  const rock = new THREE.MeshStandardMaterial({ color: '#378b97', roughness: 0.95, emissive: '#092f43', flatShading: true });
  const coral = ['#fc856d', '#58e2bf', '#bc90e3'].map(color => new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.32, roughness: 0.78,
  }));
  const point = new THREE.Vector3();
  function floor(x, z) {
    point.set(x, 0, z).applyQuaternion(dock.quaternion).add(dock.position);
    return height(point.x, point.z);
  }
  // 岩体埋入真实坡面，留出中间的声呐视线和吊索下降通道。
  const stone = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 66; i++) {
    const z = -6.15 - rng() * 5.2;
    const x = (i % 2 ? -1 : 1) * ((z > -9.4 ? 1.05 : 0) + rng() * 3.2);
    const y = floor(x, z), r = 0.18 + rng() * 0.67;
    const boulder = new THREE.Mesh(stone, rock);
    boulder.position.set(x, y - 0.06, z);
    boulder.scale.set(r, r * (0.57 + rng() * 0.95), r * 0.75);
    boulder.rotation.y = rng() * 6;
    fixed.add(boulder);
    if (i % 3 === 0) continue;
    const base = new THREE.Vector3(x, y + boulder.scale.y * 0.7, z);
    const mat = coral[Math.floor(i / 3) % coral.length];
    for (let j = -2; j <= 2; j++) {
      const tip = base.clone().add(new THREE.Vector3(j * 0.105, 0.21 + rng() * 0.33, rng() * 0.22 - 0.11));
      fixed.add(cylBetween(base, tip, 0.018, 0.046, mat, 5));
      const fork = tip.clone().add(new THREE.Vector3(j < 0 ? -0.1 : 0.1, -0.04, 0.04));
      fixed.add(cylBetween(base.clone().lerp(tip, 0.5), fork, 0.01, 0.028, mat, 5));
    }
  }

  // 信标三脚架、耐压壳和环形换能器。回波环从信标向潜航器扩展。
  const beacon = new THREE.Group();
  beacon.position.set(0, -2.14, -8.2);
  fixed.add(beacon);
  const part = (mat, r, h, y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), mat);
    m.position.y = y;
    beacon.add(m);
  };
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3, x = Math.sin(a) * 0.49, z = Math.cos(a) * 0.49;
    const foot = new THREE.Vector3(x, floor(x, z - 8.2) + 2.11, z);
    beacon.add(cylBetween(foot, new THREE.Vector3(0, -0.19, 0), 0.039, 0.06, trim));
  }
  part(steel, 0.26, 0.51, -0.32);
  part(paint, 0.27, 0.23, -0.34);
  part(blue, 0.27, 0.035, -0.49);
  part(trim, 0.31, 0.075, -0.1);
  const signal = new THREE.MeshBasicMaterial({ color: '#ffbe4a' });
  part(signal, 0.205, 0.26, 0.065);
  part(steel, 0.249, 0.063, 0.22);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.014, 5, 44), signal);
  beacon.add(halo);
  for (const m of bakeStatic(fixed)) m.castShadow = false;
  const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.015, 5, 56), blue);
  wave.position.copy(beacon.position);
  wave.rotation.x = Math.PI / 2;
  group.add(wave);

  const dust = [];
  for (let i = 0; i < 220; i++) dust.push(rng() * 7 - 3.5, -rng() * 3.1, -6 - rng() * 5);
  const flakes = new THREE.BufferGeometry();
  flakes.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
  const plankton = new THREE.Points(flakes, new THREE.PointsMaterial({
    color: '#87efed', size: 0.019, transparent: true, opacity: 0.48, depthWrite: false,
  }));
  group.add(plankton);
  return {
    group,
    update(t, scan) {
      signal.color.set(scan === 1 ? '#72ffac' : '#ffbe4a');
      wave.visible = scan > 0 && scan < 1;
      wave.scale.setScalar(0.28 + (2 * scan % 1) * 2.3);
      plankton.position.y = Math.sin(t * 0.64) * 0.14;
    },
  };
}
