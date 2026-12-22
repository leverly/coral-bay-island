import * as THREE from 'three';
import { riverX, riverWidth, waterLevel } from './terrain.js';
import { M, bakeStatic } from '../../shared/island-kit/kit.js';
import { waterfallFlock } from './rainforestBird.js';

const matCache = new Map();
const geoCache = new Map();

function mat(color, options = {}) {
  const key = `${color}:${options.emissive || ''}:${options.side || ''}`;
  if (!matCache.has(key)) matCache.set(key, M(color, { roughness: .8, ...options }));
  return matCache.get(key);
}
function geo(key, create) {
  if (!geoCache.has(key)) geoCache.set(key, create());
  return geoCache.get(key);
}
function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const RAIN_FOREST_SPECIES = [
  ['jaguar', '美洲豹', 'understory', 'quad', '#d39a3d', 1.55],
  ['ocelot', '豹猫', 'understory', 'quad', '#b97432', .82],
  ['sloth', '树懒', 'canopy', 'sloth', '#756044', .92],
  ['howler-monkey', '吼猴', 'canopy', 'primate', '#352b26', .86],
  ['spider-monkey', '蜘蛛猴', 'canopy', 'primate', '#4b352d', .7],
  ['squirrel-monkey', '松鼠猴', 'canopy', 'primate', '#b8793d', .48],
  ['tapir', '貘', 'understory', 'quad', '#34322f', 1.18],
  ['capybara', '水豚', 'riverbank', 'quad', '#8b6748', .86],
  ['anteater', '食蚁兽', 'understory', 'quad', '#5e4c3e', .82],
  ['raccoon', '浣熊', 'riverbank', 'quad', '#67615c', .62],
  ['toucan', '巨嘴鸟', 'canopy', 'bird', '#1d2934', .72],
  ['lorikeet', '彩虹吸蜜鹦鹉', 'canopy', 'bird', '#1d9b73', .48],
  ['macaw', '金刚鹦鹉', 'sky', 'bird', '#d94d35', .68],
  ['harpy-eagle', '角雕', 'sky', 'raptor', '#5e4436', .9],
  ['hummingbird', '蜂鸟', 'sky', 'bird', '#238db2', .25],
  ['junglefowl', '冠鹤林鸟', 'understory', 'bird', '#b9573a', .62],
  ['kingfisher', '翠鸟', 'riverbank', 'bird', '#258bb0', .38],
  ['heron', '鹭鸟', 'wetland', 'bird', '#b9b8a6', .78],
  ['hornbill', '犀鸟', 'canopy', 'bird', '#dd9c31', .66],
  ['nightjar', '夜鹰', 'cliff', 'bird', '#55483c', .42],
  ['iguana', '绿鬣蜥', 'riverbank', 'reptile', '#4a9b4e', .65],
  ['caiman', '眼镜凯门鳄', 'wetland', 'reptile', '#455f48', 1.05],
  ['anaconda', '森蚺', 'wetland', 'snake', '#6c7d38', .86],
  ['chameleon', '变色龙', 'canopy', 'reptile', '#83a94e', .3],
  ['dart-frog', '蓝箭毒蛙', 'wetland', 'frog', '#2369cf', .2],
  ['red-eye-frog', '红眼树蛙', 'wetland', 'frog', '#48a967', .24],
  ['stick-insect', '巨型竹节虫', 'understory', 'insect', '#8b7951', .3],
  ['blue-morpho', '蓝闪蝶', 'understory', 'insect', '#3a83e4', .25],
  ['dragonfly', '蜻蜓', 'riverbank', 'insect', '#57c9d1', .22],
  ['river-fish', '河鱼群', 'riverbank', 'fish', '#e6a34b', .34],
].map(([id, name, habitat, archetype, color, scale]) => ({ id, name, habitat, archetype, color, scale }));

export { RAIN_FOREST_SPECIES };

function makeAnimal(species, parent, position, rng) {
  const g = new THREE.Group();
  g.position.copy(position);
  g.userData.species = species.id;
  g.userData.phase = rng() * Math.PI * 2;
  g.userData.base = position.clone();
  const fur = mat(species.color);
  const dark = mat('#17191a');
  const pale = mat(species.id === 'jaguar' ? '#f0c35c' : '#d8bd8c');
  const s = species.scale;
  const sphere = (sx, sy, sz, x, y, z, material = fur) => {
    const m = part(g, geo(`sphere-${sx}-${sy}-${sz}`, () => new THREE.SphereGeometry(1, 8, 6)), material, x, y, z);
    m.scale.set(sx * s, sy * s, sz * s); return m;
  };
  if (species.archetype === 'quad') {
    sphere(.55, .3, .28, 0, .36, 0); sphere(.23, .2, .22, .42, .5, 0, pale);
    for (const x of [-.3, .3]) for (const z of [-.16, .16]) part(g, geo('leg', () => new THREE.CapsuleGeometry(.045, .28, 3, 6)), fur, x * s, .12 * s, z * s);
    const tail = part(g, geo('tail', () => new THREE.TorusGeometry(.24, .035, 5, 12, Math.PI * 1.5)), fur, -.5 * s, .48 * s, 0); tail.rotation.x = Math.PI / 2;
  } else if (species.archetype === 'primate' || species.archetype === 'sloth') {
    sphere(.25, .35, .22, 0, .42, 0); sphere(.18, .17, .17, .2, .73, 0, pale);
    for (const x of [-1, 1]) part(g, geo('arm', () => new THREE.CapsuleGeometry(.035, .48, 3, 6)), fur, x * .23 * s, .48 * s, -.05 * s);
    const tail = part(g, geo('tail', () => new THREE.TorusGeometry(.3, .025, 5, 14, Math.PI * 1.45)), fur, -.28 * s, .58 * s, 0); tail.rotation.set(Math.PI / 2, 0, -.4);
  } else if (species.archetype === 'bird' || species.archetype === 'raptor') {
    sphere(.24, .18, .3, 0, .28, 0); sphere(.13, .13, .13, .2, .4, 0, pale);
    part(g, geo('beak', () => new THREE.ConeGeometry(.07, .25, 5)), mat(species.archetype === 'raptor' ? '#d8b43b' : '#e2a832'), .37 * s, .4 * s, 0).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      const w = part(g, geo('wing', () => new THREE.PlaneGeometry(.42, .24)), fur, 0, .3 * s, side * .18 * s); w.rotation.y = side * .6;
    }
  } else if (species.archetype === 'reptile') {
    sphere(.55, .16, .2, 0, .17, 0); sphere(.18, .14, .18, .5 * s, .2 * s, 0, pale);
    const tail = part(g, geo('tail', () => new THREE.CapsuleGeometry(.06, .7, 3, 6)), fur, -.55 * s, .16 * s, 0); tail.rotation.z = -Math.PI / 2;
  } else if (species.archetype === 'snake') {
    const points = Array.from({ length: 8 }, (_, i) => new THREE.Vector3((i - 3.5) * .16 * s, Math.sin(i * 1.7) * .04, 0));
    part(g, geo('snake', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, .055 * s, 6)), fur, 0, .08, 0);
  } else if (species.archetype === 'frog') {
    sphere(.18, .12, .16, 0, .12, 0); sphere(.055, .055, .055, -.08, .22, .11, pale); sphere(.055, .055, .055, .08, .22, .11, pale);
  } else if (species.archetype === 'insect') {
    sphere(.07, .11, .16, 0, .12, 0, dark);
    for (const side of [-1, 1]) { const w = part(g, geo('insect-wing', () => new THREE.PlaneGeometry(.22, .16)), fur, side * .12, .16, 0); w.rotation.y = side * .5; }
  } else {
    sphere(.18, .1, .32, 0, 0, 0); part(g, geo('fish-tail', () => new THREE.ConeGeometry(.15, .22, 4)), fur, -.27, 0, 0).rotation.z = -Math.PI / 2;
  }
  bakeStatic(g);
  parent.add(g);
  return g;
}

const anchors = {
  canopy: [[-28, 8], [-18, -8], [15, -15], [25, 5], [32, -12], [0, -30], [-35, 14], [10, 25]],
  understory: [[-25, 15], [-16, 0], [18, 10], [30, -4], [-28, -18], [12, -28], [34, 20]],
  riverbank: [[-5, 25], [-4, 15], [-4, 5], [-4, -5], [-2, -15], [0, -25], [2, -35]],
  wetland: [[-18, 29], [-28, 25], [12, 27], [30, 22], [40, 17]],
  cliff: [[-12, -42], [12, -39], [-38, -8], [38, -10]],
  sky: [[-28, 8], [-18, -8], [15, -15], [25, 5], [0, -30]],
};

function placeFor(species, i, terrainHeight, rng) {
  const list = anchors[species.habitat] || anchors.understory;
  const [x0, z0] = list[i % list.length];
  let x = x0 + (rng() - .5) * 2.8;
  const z = z0 + (rng() - .5) * 2.8;
  const fish = species.archetype === 'fish';
  if (fish || species.habitat === 'riverbank') x = riverX(z) + (i % 2 ? 1 : -1) * (riverWidth(z) + (fish ? -1.1 : .7));
  const ground = terrainHeight(x, z);
  let y = ground + .04;
  if (fish) y = waterLevel(z) + .02;
  if (species.habitat === 'canopy') y = ground + 5.5 + (i % 3) * 1.4;
  if (species.habitat === 'sky') y = ground + 9 + (i % 4) * 1.7;
  if (species.habitat === 'cliff') y = ground + 2 + (i % 3) * .7;
  return new THREE.Vector3(x, y, z);
}

export function createRainforestLife({ rng = Math.random, terrainHeight = () => 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'emerald-rainforest-life';
  const actors = [];
  const flock = waterfallFlock(group);
  RAIN_FOREST_SPECIES.forEach((species, i) => actors.push(makeAnimal(species, group, placeFor(species, i, terrainHeight, rng), rng)));
  // 额外的鱼群、蜻蜓和蓝闪蝶让河岸在远景也有动态层次。
  for (let i = 0; i < 8; i++) {
    const spec = RAIN_FOREST_SPECIES[i % RAIN_FOREST_SPECIES.length];
    const p = placeFor({ ...spec, archetype: i % 2 ? 'insect' : 'fish', habitat: 'riverbank', scale: .55 }, i + 30, terrainHeight, rng);
    actors.push(makeAnimal({ ...spec, id: `${spec.id}-ambient-${i}`, archetype: i % 2 ? 'insect' : 'fish', scale: .55, color: i % 2 ? '#56d1d4' : '#e6a34b' }, group, p, rng));
  }
  return {
    group,
    species: RAIN_FOREST_SPECIES,
    update(t) {
      flock(t);
      actors.forEach((actor, i) => {
        const base = actor.userData.base;
        const phase = actor.userData.phase || i;
        const id = actor.userData.species || '';
        const aerial = id.includes('macaw') || id.includes('eagle') || id.includes('hummingbird') || id.includes('nightjar') || id.includes('butterfly') || id.includes('dragonfly');
        actor.position.x = base.x + (aerial ? Math.sin(t * .35 + phase) * .8 : Math.sin(t * .7 + phase) * .025);
        actor.position.y = base.y + (aerial ? Math.sin(t * 1.7 + phase) * .45 : Math.sin(t * .9 + phase) * .035);
        actor.position.z = base.z + (aerial ? Math.cos(t * .3 + phase) * .7 : Math.cos(t * .55 + phase) * .025);
        actor.rotation.y = Math.sin(t * .22 + phase) * .15;
        actor.rotation.z = aerial ? Math.sin(t * 5 + phase) * .16 : Math.sin(t * 1.2 + phase) * .035;
      });
    },
  };
}
