import * as T from 'three';
import { createRng } from '../../shared/core/rng.js';
import { buildRibbon } from '../../shared/core/pathBuilder.js';
import { reflectCoast } from '../../shared/core/coastalLight.js';
import { neonPanelTexture, bakeStatic } from '../../shared/island-kit/kit.js';
import { visitorModel, stand } from '../../shared/island-kit/visitorModel.js';
import { createSkyline } from './skyline.js';
import { height } from './terrain.js';
import { DISTRICTS, MERIDIAN } from './meta.js';
import { buildPromenade } from './promenade.js';
import { buildPlanet, BRIDGE_Y } from './planet.js';
import { buildGarden, buildCourt, buildKitchen, buildTaxi } from './districts.js';
import { TAU, group, mesh, oval, drum, box, pipe, rim, block, local, panel, paint, light } from './cityKit.js';

function boulevards(root, mat) {
  const streets = group(root);
  streets.name = 'neon-boulevards';
  const map = neonPanelTexture('avenue', { base: '#324861', grid: 4 });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const lane = new T.MeshStandardMaterial({ map, roughness: 0.44, metalness: 0.28 });
  const laneAt = (points, edgeMaterial, halfWidth = 1.42, lift = 0.058) => {
    streets.add(
      buildRibbon(points, {
        halfWidth,
        lift,
        yAt: height,
        material: lane,
        edgeMaterial,
        edgeHeight: 0.026,
        edgeWidth: 0.072,
        uScale: 0.31,
      }),
    );
  };
  // 内街绕开南北两座塔基，外侧步道衔接飞场与发射台。
  const ring = (r, offset = 0) =>
    Array.from({ length: 129 }, (_, i) => {
      const a = (i * TAU) / 128;
      const d = r + offset * Math.pow(Math.sin(a), 22);
      return [d * Math.cos(a), d * Math.sin(a)];
    });
  laneAt(ring(19, 7.15), mat.cyan);
  laneAt(ring(37.4), mat.white);
  for (const s of [-1, 1]) {
    laneAt(
      [
        [17 * s, 0],
        [39 * s, 0],
      ],
      mat.gold,
      1.6,
      0.078,
    );
    laneAt(
      [
        [0, 26 * s],
        [0, 37 * s],
      ],
      mat.cyan,
      1.25,
      0.078,
    );
  }
  laneAt(
    [
      [35, 8],
      [51, 8],
    ],
    mat.pink,
    1.18,
    0.08,
  );
  for (const { x, z, color } of DISTRICTS) {
    const line = light(color);
    laneAt(
      [
        [x * 0.61, z * 0.61],
        [x, z],
      ],
      line,
      1.66,
      0.087,
    );
    for (const sign of [-1, 1]) {
      const offset = sign * 4.85;
      laneAt(
        [
          [x * 0.83, z * 0.83],
          [x + 0.71 * offset, z - 0.71 * offset * Math.sign(z * x)],
          [x * 1.21 + 0.71 * offset, z * 1.21 - 0.71 * offset * Math.sign(z * x)],
        ],
        line,
        0.76,
        0.064,
      );
    }
  }
  bakeStatic(streets);
}

// 扭转的太阳能叶片下设雨水收集槽，沿湖岸和街口交错种植。
function solarTree(g, m, accent, size) {
  g.scale.setScalar(size);
  drum(g, m.steel, 0.19, 0.97, 0.64, 0.78);
  rim(g, accent, 0.47, 0.98, 0.055);
  drum(g, m.shell, 2.56, 0.19, 4.76, 0.35);
  for (let i = 0; i < 9; i++) {
    const petal = group(g);
    petal.rotation.y = (i * TAU) / 9;
    pipe(
      petal,
      m.shell,
      [
        [0.14, 0.48, 0],
        [0.34, 2, 0.16],
        [0.68, 3.69, 0.24],
        [2.66, 5.14, 0],
      ],
      0.072,
    );
    pipe(
      petal,
      accent,
      [
        [0.2, 3.5, 0],
        [0.65, 4, 0.28],
        [1.85, 4.85, 0.48],
        [2.9, 5.3, 0],
      ],
      0.04,
    );
    const leaf = oval(petal, i % 3 ? m.teal : m.jade, 1.6, 4.67, 0, 1.42, 0.126, 0.5);
    leaf.rotation.z = 0.42;
    oval(petal, accent, 1.14, 4.02, 0.07, 0.068, 0.29, 0.068);
    for (let j = 0; j < 3; j++) {
      oval(petal, j === 2 ? m.jade : m.teal, 0.56, 0.61 + j * 0.07, 0.15 * j - 0.12, 0.39, 0.12, 0.14).rotation.z =
        0.46 + j * 0.28;
    }
  }
  rim(g, m.cyan, 4.83, 2, 0.043);
}

function skyline(root, colliders, mat) {
  const city = group(root);
  city.name = 'neon-skyline';
  const { cyan, pink, gold, white, shell, steel } = mat;
  const sky = createSkyline(city, height, createRng(4601), [cyan, pink, gold], [white, cyan, pink]);
  // 楼群分成街坊，让出四条斜向视线和 34–38m 试飞走廊。
  for (const s of [-1, 1]) {
    for (const [x, z, w, h] of [
      [-24, 9, 3.1, 16],
      [-26, 13, 3.2, 21],
      [-28, 8, 2.8, 10],
      [11, 26, 3.6, 17],
      [7.7, 29, 3.3, 10],
      [-11, 26, 3.1, 11],
      [-7.5, 29, 3.2, 20],
      [29, 13, 2.8, 9],
    ]) {
      if ((s === -1 && x === -28) || (s === 1 && x === 29)) continue;
      const yaw = Math.atan2(x, s * z);
      sky.tower(x, s * z, w, w * 0.88, h, { yaw });
      colliders.push({ t: 'r', x, z: s * z, hx: w * 0.58, hz: w * 0.52, rot: yaw });
    }
  }
  sky.finish();
  reflectCoast(city);
  // 外海的阶梯式居住舱和环状温室填补海天线，不占用磁轨与航道。
  const coast = group(root);
  coast.name = 'neon-ocean-habitats';
  const glass = paint('#21486e');
  for (const [x, z, h, side] of [
    [-93, 43, 62, 1],
    [-109, -52, 77, -1],
    [88, 77, 54, 1],
    [55, -106, 65, -1],
    [-35, 107, 50, -1],
  ]) {
    const tower = group(coast, x, 0, z);
    tower.rotation.y = Math.atan2(x, z);
    const line = side > 0 ? cyan : gold;
    drum(tower, steel, h * 0.5 - 3, 2.5, h + 7, 6);
    for (let j = 0; j < 4; j++) {
      const r = 10.8 - 1.26 * j;
      const tier = group(tower, side * ((j % 2) - 0.5) * 5, h * (0.25 + j * 0.21), 0);
      drum(tier, shell, -2.5, r, 4.7, r * 0.46);
      drum(tier, glass, 1.6, r - 0.14, 3.4);
      rim(tier, line, -0.12, r, 0.14);
      for (const y of [0.82, 1.72, 2.62, 3.48]) rim(tier, shell, y, r, 0.104);
      for (let k = 0; k < 32; k++) {
        const blade = group(tier);
        blade.rotation.y = (k * TAU) / 32;
        box(blade, k % 4 === 0 ? line : shell, 0, 1.72, r, 0.234, 3.46, 0.27);
        if (k % 3 === 0) oval(blade, mat.teal, 0, 3.68, r - 1, 0.98, 0.75, 1);
      }
      drum(tier, steel, 3.25, r, 0.48);
    }
    drum(tower, shell, h, 3.3, 12, 2.45);
    rim(tower, line, h + 6, 3.6, 0.2);
    drum(tower, white, h + 12, 0.078, 15, 0.176);
  }
  bakeStatic(coast);
  reflectCoast(coast);
}

// 夜市两侧的饮品和水培摊，柜台朝向步行街，球形航灯悬在玩家头顶。
function marketStalls(zone, m, colliders) {
  const colors = [m.cyan, m.pink, m.gold];
  for (const side of [-1, 1]) {
    const stall = group(zone, side * 4.16, 0, 2.68);
    stall.rotation.y = (-side * Math.PI) / 2;
    const tint = side > 0 ? m.pink : m.cyan;
    colliders.push(block(zone, side * 4.16, 2.68, 0.61, 1.59));
    box(stall, m.steel, 0, 0.44, 0, 3.16, 1.1, 1.19);
    box(stall, m.copper, 0, 1, 0, 3.33, 0.094, 1.32);
    box(stall, tint, 0, 0.86, 0.605, 3, 0.051, 0.034);
    box(stall, m.steel, 0, 1.88, -0.54, 3.16, 1.95, 0.12);
    for (const x of [-1.52, 1.52]) box(stall, m.shell, x, 1.91, 0.39, 0.13, 1.84, 0.14);
    box(stall, m.steel, 0, 2.88, 0, 3.36, 0.21, 1.94);
    box(stall, tint, 0, 2.86, 0.976, 3.39, 0.06, 0.05);
    panel(
      stall,
      side > 0 ? '浮冰汽水' : '潮汐农场',
      side > 0 ? 'SODA LAB' : 'REEF GREENS',
      side > 0 ? '#ff938e' : '#6ffcdd',
      2.55,
      0,
      2.52,
      0.7,
    );
    for (let j = -3; j <= 3; j++) {
      const display = group(stall, j * 0.376, 1.04, 0.1);
      if (side > 0) {
        drum(display, colors[(j + 3) % 3], 0.216, 0.15, 0.42, 0.105);
        drum(display, m.white, 0.45, 0.155, 0.044);
        box(display, m.pink, 0.033, 0.526, 0, 0.025, 0.22, 0.025).rotation.z = -0.24;
      } else {
        drum(display, m.shell, 0.138, 0.17, 0.27, 0.116);
        for (let i = 0; i < 7; i++)
          oval(display, i % 2 ? m.jade : m.teal, 0, 0.32, 0.02, 0.063, 0.33, 0.069).rotation.set(i * 0.2, i, 0.7);
        oval(display, j % 2 ? m.pink : m.gold, 0, 0.54, 0, 0.082, 0.109, 0.082);
      }
    }
  }
  for (const z of [1.4, 4.8]) {
    pipe(
      zone,
      m.steel,
      [
        [-4, 3.58, z],
        [0, 3.12, z],
        [4, 3.58, z],
      ],
      0.029,
    );
    for (let j = -4; j <= 4; j++) {
      const bulb = group(zone, j * 0.78, 2.93 + 0.29 * (j / 4) ** 2, z);
      drum(bulb, m.steel, 0.11, 0.05, 0.33);
      oval(bulb, j % 2 ? m.gold : m.pink, 0, -0.06, 0, 0.137, 0.19, 0.137);
      rim(bulb, m.white, -0.046, 0.138, 0.014);
    }
  }
}

// 每座街区有独立招牌和候车区。座位、行人及路灯避开项目镜头中心。
function streetscape(root, mat, colliders) {
  const street = group(root);
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const people = ['#dc6d5a', '#40afa2', '#ffd674', '#92a5f3'].map((shirt, i) =>
    visitorModel(i, shirt, ['#edc6a2', '#d18b67', '#995942', '#ffe1bf'][i], '#344762', '#82efff', false, true),
  );
  for (const [i, { x, z, landmark, color, code }] of DISTRICTS.entries()) {
    const zone = group(street, x, height(x, z), z);
    zone.rotation.y = Math.atan2(-x, -z);
    const line = light(color);
    for (const s of [-1, 1]) {
      const pole = group(zone, 3.47 * s, 0, 0.4);
      drum(pole, mat.steel, 1.67, 0.16, 3.7, 0.23, 8);
      drum(pole, line, 3.72, 0.15, 0.52);
      rim(pole, line, 0.36, 0.23);
      colliders.push(block(zone, 3.47 * s, 0.4, 0.23, 0.23));
      const tree = group(zone, s * 4.44, 0, 6.55);
      solarTree(tree, mat, line, s > 0 ? 1.18 : 0.83);
      colliders.push(block(zone, s * 4.44, 6.55, 1, 1));
      const bench = group(zone, s * 3.03, 0, 3.82);
      box(bench, mat.steel, 0, 0.17, 0, 0.65, 0.56, 2.86);
      box(bench, mat.copper, 0, 0.48, 0, 0.78, 0.095, 2.96);
      box(bench, line, -s * 0.341, 0.29, 0, 0.04, 0.047, 2.8);
      box(bench, mat.shell, s * 0.32, 0.75, 0, 0.08, 0.42, 2.91);
      colliders.push(block(zone, s * 3.03, 3.82, 0.4, 1.47));
      const visitor = stand(people[(i + (s > 0 ? 1 : 0)) % people.length], cloth);
      zone.add(visitor.group);
      visitor.group.position.set(s * 2.38, 0, 3.9 + s * 0.68);
      visitor.group.rotation.y = -s * 0.91;
      visitor.arms[s > 0 ? 1 : 0].rotation.x = -1.3;
      colliders.push(block(zone, s * 2.38, 3.9 + s * 0.68, 0.25, 0.25));
    }
    if (i === 2) marketStalls(zone, mat, colliders);
    const y = i === 0 ? 5.85 : 4.82;
    const sign = group(zone, 0, y, i === 1 ? -2.54 : -0.25);
    box(sign, mat.steel, 0, 0, 0, 5.1, 1.35, 0.24);
    panel(sign, landmark, code, color, 5, 0, 0, 0.13);
    for (const k of [-1, 1]) {
      pipe(
        zone,
        mat.shell,
        [
          [3.47 * k, 3.37, 0.4],
          [3.43 * k, y - 0.3, -0.32],
          [2.48 * k, y, sign.position.z],
        ],
        0.12,
      );
    }
    // 临湖缩小的第二块街牌在分岔前就能看到。
    const kiosk = group(zone, 2.85, 0, 8.36);
    box(kiosk, mat.steel, 0, 1.03, 0, 0.18, 2.13, 0.21);
    box(kiosk, mat.steel, 0, 2.47, 0, 2.7, 0.76, 0.15);
    panel(kiosk, landmark, '0' + (i + 1) + '    ↑    9 m', color, 2.66, 0, 2.47, 0.08);
    colliders.push(block(zone, 2.85, 8.36, 0.12, 0.14));
  }
  for (const x of [-16.8, 16.8])
    for (const z of [-4.3, 4.3]) {
      const stem = group(street, x, height(x, z), z);
      solarTree(stem, mat, z > 0 ? mat.gold : mat.cyan, 1.24);
      colliders.push({ t: 'c', x, z, r: 1.25 });
    }
  bakeStatic(street);
  reflectCoast(street);
}

function nightShow(root, updates) {
  // 五颗航灯对应五个首通记录。点阵沿翼展分布，整群在湖面上空拍翼巡游。
  const lights = [MERIDIAN, ...DISTRICTS];
  // 航灯嵌入桥头仪表板，玩家沿桥中线通行。
  const board = group(root, 12, 1.77, -1.84);
  box(board, paint('#122747'), 0, 0, 0, 3.4, 0.94, 0.12);
  panel(board, '五盏航灯  ·  巨鳐巡游', '', '#64ede8', 2.45, 0, 0.14, 0.07);
  const lamps = lights.map(({ color }, i) => ({
    o: oval(board, light(color), (i - 2) * 0.51, -0.28, 0.09, 0.13, 0.06, 0.038),
    color,
  }));
  const count = 552;
  const rays = new T.InstancedMesh(new T.SphereGeometry(0.107, 5, 4), light('#ffffff'), count);
  rays.name = 'neon-manta';
  rays.frustumCulled = false;
  const d = new T.Object3D(),
    color = new T.Color();
  root.add(rays);
  const dots = Array.from({ length: count }, (_, i) => {
    const u = i < 504 ? ((i % 42) / 41 - 0.5) * 2 : 0;
    const v = i < 504 ? Math.floor(i / 42) / 11 : 1 + (i - 504) / 40;
    const z = 5.2 - 6 * Math.abs(u) - v * 8.4 * (1 - Math.abs(u)) ** 1.6;
    const edge = i < 42 || i >= 462;
    rays.setColorAt(i, color.set(edge ? '#ffe28c' : i % 3 ? '#4dfdff' : '#ee8aff').multiplyScalar(2.3));
    return [u, z];
  });
  updates.push((t) => {
    if (!rays.visible) return;
    const a = t * 0.24;
    rays.position.set(12 * Math.cos(a), 33 + 2 * Math.sin(a * 2), 12 * Math.sin(a));
    rays.rotation.y = -a;
    dots.forEach(([u, z], i) => {
      d.position.set(u * 10, 3.75 * u * u * Math.sin(t * 2 - Math.abs(u) * 1.9), z);
      d.updateMatrix();
      rays.setMatrixAt(i, d.matrix);
    });
    rays.instanceMatrix.needsUpdate = true;
  });
  const keys = lights.map((p) => p.key);
  let lit = 0;
  function syncProgress(completed) {
    lamps.forEach(({ o, color }, i) => o.material.color.set(completed[keys[i]] ? color : '#2a4558'));
    lit = keys.filter((k) => completed[k]).length;
    rays.visible = lit === keys.length;
  }
  function finale() {
    return {
      gauge: '五盏航灯全部点亮  ·  巨鳐巡游',
      update({ t, eye, target, action, aspect }) {
        const distance = Math.max(13, 18 / aspect);
        const swing = 0.28 * Math.cos(t * 0.55);
        eye
          .set(distance * swing, distance * 0.69, -distance * 0.75)
          .applyQuaternion(rays.quaternion)
          .add(rays.position);
        target.copy(rays.position);
        return t >= 6 || (action && t > 0.4);
      },
    };
  }
  function firstClear(key) {
    if (!keys.includes(key)) return;
    return {
      label: '航灯 ' + lit + '/5' + (rays.visible ? ' · 巨鳐已升空' : ' · 集齐可看巨鳐巡游'),
      finale: rays.visible ? finale : null,
    };
  }
  return { syncProgress, firstClear };
}

export function buildCity(root, experiences, updates, steel, shell) {
  const mat = {
    steel,
    shell,
    slate: paint('#536a81'),
    copper: paint('#ef9155'),
    teal: paint('#138878'),
    jade: paint('#5abb72'),
    cyan: light('#4befff'),
    white: light('#fff4d2'),
    gold: light('#ffc266'),
    pink: light('#ff60ad'),
  };
  const planet = buildPlanet(root, updates, mat);
  const { colliders } = planet;
  experiences[MERIDIAN.key] = planet.start;
  boulevards(root, mat);
  skyline(root, colliders, mat);
  streetscape(root, mat, colliders);
  const builders = {
    neon_garden: buildGarden,
    neon_print: buildKitchen,
    neon_arena: buildCourt,
    neon_taxi: buildTaxi,
  };
  const entrances = DISTRICTS.map((p) => {
    const stage = group(root, p.x, height(p.x, p.z) + 0.095, p.z);
    stage.name = p.key;
    stage.rotation.y = Math.atan2(-p.x, -p.z);
    experiences[p.key] = builders[p.key](stage, mat, updates, colliders);
    const signAt = local(stage, new T.Vector3(), -2.31, 0, 1.27);
    return { ...p, signAt: { x: signAt.x, z: signAt.z } };
  });
  const promenade = buildPromenade(root, mat, updates, colliders);
  const { syncProgress, firstClear } = nightShow(root, updates);
  syncProgress({});
  return {
    colliders,
    promenade,
    deck: planet.deck,
    syncProgress,
    firstClear,
    entrances,
    markerHeight: (x, z) => (Math.abs(z) <= 2 && Math.abs(x) <= 17.5 ? BRIDGE_Y : height(x, z)),
  };
}
