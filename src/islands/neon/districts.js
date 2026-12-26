import * as T from 'three';
import { bakeStatic } from '../../shared/island-kit/kit.js';
import { model } from '../../shared/island-kit/library.js';
import {
  TAU,
  mesh,
  group,
  box,
  drum,
  rim,
  oval,
  panel,
  pipe,
  paint,
  light,
  block,
  frameStage,
  local,
} from './cityKit.js';

const { clamp, damp, smoothstep } = T.MathUtils;

// 温室花墙。机械蜂有惯性，需要真正停在花蕊前，掠过不算授粉。
export function buildGarden(stage, m, updates, colliders) {
  const garden = group(stage, 0, 0, -2);
  box(garden, m.steel, 0, 0.18, 0, 6.2, 0.55, 2.45);
  colliders.push(block(stage, 0, -2, 3.1, 1.23));
  const mint = light('#7fffd4');
  for (const z of [-0.88, 0.93]) {
    const arch = [
      [-3, 0, z],
      [-2.9, 3.1, z],
      [-2, 4.36, z],
      [0, 4.83, z],
      [2, 4.36, z],
      [2.9, 3.1, z],
      [3, 0, z],
    ];
    pipe(garden, m.shell, arch, 0.11);
    pipe(
      garden,
      mint,
      arch.map(([x, y, z]) => [x * 0.97, y * 0.98, z]),
      0.036,
    );
  }
  const glass = new T.MeshStandardMaterial({
    color: '#68eaca',
    roughness: 0.13,
    transparent: true,
    opacity: 0.21,
    side: T.DoubleSide,
    depthWrite: false,
  });
  oval(garden, glass, 0, 1.1, -0.95, 3.08, 3.64, 0.62);
  for (let j = -7; j <= 7; j++) {
    const plant = group(garden, j * 0.375, 0.42, 0.17 * Math.sin(j * 28));
    for (let k = 0; k < 6; k++) {
      const leaf = oval(
        plant,
        k % 3 ? m.teal : m.jade,
        0.12 * Math.sin(k),
        0.3,
        0.16 * Math.cos(k),
        0.12,
        0.31 + 0.21 * Math.sin(j * k),
        0.08,
      );
      leaf.rotation.set(k * 0.11, 0, k * 0.27 - 0.7);
    }
  }
  const peach = paint('#ff8855');
  peach.emissive.set('#ec552c');
  peach.emissiveIntensity = 0.43;
  const orchid = paint('#ff8bbe');
  orchid.emissive.set('#df3c9a');
  orchid.emissiveIntensity = 0.52;
  const flowers = [
    [-1.6, 1.4],
    [-1.6, 3],
    [1.6, 3],
    [1.6, 1.4],
  ].map(([x, y], i) => {
    pipe(
      garden,
      m.jade,
      [
        [x, 0.42, -0.1],
        [x + 0.24, y * 0.67, -0.24],
        [x, y, 0.22],
      ],
      0.048,
    );
    const flower = group(stage, x, y, -1.67);
    const petals = group(flower);
    for (let j = 0; j < 11; j++) {
      const blade = group(petals);
      blade.rotation.z = (j * TAU) / 11;
      oval(blade, i % 2 ? orchid : peach, 0, 0.39, 0, 0.124, 0.32, 0.088).rotation.x = -0.35;
      oval(blade, m.white, 0, 0.34, 0.08, 0.023, 0.19, 0.02).rotation.x = -0.35;
    }
    bakeStatic(petals);
    const heart = light('#ffda4a');
    oval(flower, heart, 0, 0, 0.12, 0.25, 0.25, 0.14);
    const halo = mesh(flower, new T.TorusGeometry(0.47, 0.029, 5, 32), heart, 0, 0, 0.25);
    return { x, y, heart, halo, petals };
  });
  bakeStatic(garden);
  const bee = group(stage, 0, 1.4, -0.96);
  const body = group(bee);
  oval(body, m.gold, 0, 0, 0, 0.25, 0.18, 0.17);
  box(body, m.steel, 0, 0, 0.14, 0.32, 0.12, 0.08);
  for (const side of [-1, 1]) {
    oval(body, m.cyan, 0.092 * side, 0, 0.184, 0.035, 0.035, 0.01);
    pipe(
      body,
      m.steel,
      [
        [side * 0.06, 0.1, 0],
        [side * 0.07, 0.22, 0],
        [side * 0.18, 0.28, 0],
      ],
      0.017,
    );
  }
  bakeStatic(body);
  const wings = [-1, 1].map((s) => oval(bee, m.cyan, s * 0.27, 0.13, 0, 0.19, 0.082, 0.04));
  let active = false;
  updates.push((t) => {
    wings.forEach((wing, i) => (wing.rotation.z = (i ? 1 : -1) * (0.5 + 0.47 * Math.sin(t * 36))));
    if (!active) bee.position.set(Math.cos(t) * 0.77, 1.98 + 0.3 * Math.sin(t * 2), -0.96);
  });
  return () => {
    active = true;
    let x = 0,
      y = 1.4,
      vx = 0,
      vy = 0,
      dwell = 0,
      done = 0,
      end = 0;

    return {
      hint: '把机械蜂停在亮圈内，等花瓣展开',
      get gauge() {
        return end ? '四朵花全部授粉' : '授粉 ' + done + '/4  ·  悬停 ' + Math.round((dwell / 0.5) * 100) + '%';
      },
      update(f) {
        frameStage(stage, f, 2.21, -1.5, 5.2, 2.53);
        if (end) return f.t > end;
        vx = damp(vx, (f.right - f.left) * 1.6, 7, f.dt);
        vy = damp(vy, (f.up - f.down) * 1.6, 7, f.dt);
        x = clamp(x + vx * f.dt, -2.05, 2.05);
        y = clamp(y + vy * f.dt, 0.91, 3.5);
        bee.position.set(x, y, -0.96);
        bee.rotation.z = -vx * 0.17;
        const flower = flowers[done];
        for (const a of flowers) a.halo.visible = a === flower;
        const still = Math.hypot(x - flower.x, y - flower.y) < 0.43 && Math.hypot(vx, vy) < 0.55;
        dwell = still ? dwell + f.dt : 0;
        flower.halo.scale.setScalar(1 + 0.1 * Math.sin(f.t * 6) - dwell * 0.8);
        if (dwell >= 0.5) {
          flower.heart.color.set('#4affb2');
          flower.petals.scale.setScalar(1.24);
          flower.halo.visible = false;
          dwell = 0;
          f.cue('water');
          if (++done === flowers.length) {
            f.cue('chime');
            end = f.t + 2;
          }
        }
      },
      stop() {
        active = false;
        bee.rotation.z = 0;
        for (const a of flowers) {
          a.heart.color.set('#ffda4a');
          a.halo.visible = true;
          a.petals.scale.setScalar(1);
          a.halo.scale.setScalar(1);
        }
      },
    };
  };
}

function chef(parent, m) {
  const bot = group(parent);
  oval(bot, m.shell, 0, 0.52, 0, 0.42, 0.5, 0.32);
  oval(bot, m.copper, 0, 0.56, 0.25, 0.27, 0.32, 0.11);
  oval(bot, m.shell, 0, 1.15, 0, 0.57, 0.43, 0.43);
  oval(bot, m.steel, 0, 1.12, 0.19, 0.51, 0.33, 0.31);
  for (const s of [-1, 1]) {
    oval(bot, m.cyan, 0.179 * s, 1.15, 0.488, 0.046, 0.083, 0.023);
    oval(bot, m.copper, 0.55 * s, 1.18, 0, 0.104, 0.222, 0.19);
    oval(bot, m.shell, s * 0.48, 0.52, 0.11, 0.115, 0.294, 0.11).rotation.z = s * 0.43;
  }
  drum(bot, m.copper, 1.57, 0.31, 0.16);
  for (let j = -1; j <= 1; j++) oval(bot, m.white, j * 0.205, 1.75 - 0.065 * Math.abs(j), 0, 0.214, 0.23, 0.23);
  bakeStatic(bot);
  return bot;
}

// 打印机每一层取自玩家选中的料盒，错误层退回；订单后半段会重复使用前面的原料。
export function buildKitchen(stage, m, updates, colliders) {
  const shop = group(stage);
  colliders.push(block(stage, 0, -1.89, 3.15, 1.42));
  const amber = light('#ff954c');
  box(shop, m.steel, 0, 0.46, -1.47, 6.2, 1.11, 1.96);
  box(shop, m.copper, 0, 0.99, -1.48, 6.37, 0.16, 2.05);
  box(shop, amber, 0, 0.88, -0.476, 6.21, 0.04, 0.05);
  box(shop, m.slate, 0, 2.04, -3.18, 6.16, 4.16, 0.18);
  for (const s of [-1, 1]) {
    box(shop, m.shell, 2.94 * s, 2, -1.95, 0.18, 4, 0.26);
    for (let j = 0; j < 4; j++) {
      box(shop, m.steel, s * 2, 1.3 + 0.57 * j, -2.69, 1.74, 0.09, 0.77);
      for (let i = 0; i < 5; i++) {
        const bottle = group(shop, s * (1.34 + i * 0.32), 1.35 + 0.57 * j, -2.6);
        drum(bottle, [amber, m.jade, m.pink, m.cyan][(i + j) % 4], 0.162, 0.11, 0.32);
        drum(bottle, m.white, 0.346, 0.079, 0.054);
      }
    }
  }
  for (let j = -6; j <= 6; j++) {
    box(shop, j % 2 ? m.copper : m.white, j * 0.5, 3.62, -1.78, 0.5, 0.107, 3.13).rotation.x = 0.16;
    box(shop, j % 2 ? m.copper : m.white, j * 0.5, 3.23, -0.24, 0.496, 0.32, 0.073);
  }
  panel(shop, '潮汐堡  /  24h', 'PRINT TO ORDER', '#ffcd72', 2, 0, 2.91, -3.04);
  const robot = chef(stage, m);
  updates.push((t) => {
    robot.position.set(1.65, 1.19 + 0.06 * Math.sin(t * 2.3), -1.71);
    robot.rotation.y = -0.42 + 0.13 * Math.sin(t);
  });
  const ingredients = [m.jade, paint('#f13c27'), paint('#ffb02f')];
  const names = ['海藻', '番茄', '芝士'];
  const order = [0, 1, 2, 0];
  const printer = group(stage, 0, 1.11, -1.16);
  for (const side of [-1, 1]) box(printer, m.shell, side * 0.71, 0.87, -0.4, 0.063, 1.88, 0.07);
  drum(printer, m.white, 0, 0.68, 0.08);
  const bun = paint('#e7923a');
  oval(printer, bun, 0, 0.15, 0, 0.52, 0.15, 0.52);
  box(printer, m.steel, 0, 1.41, -0.228, 1.54, 0.315, 0.082);
  const head = group(stage, 0, 2.31, -1.16);
  drum(head, m.steel, 0, 0.223, 0.1, 0.144);
  drum(head, m.cyan, -0.07, 0.13, 0.04, 0.084);
  const beam = drum(head, light('#7eebff'), -0.42, 0.015, 0.65, 0.054);
  beam.visible = false;
  const selection = group(stage, 0, 2.51, -1.15);
  const selector = box(selection, m.cyan, 0, -0.16, 0, 0.41, 0.03, 0.47);
  const layers = order.map((i, j) => {
    const slice = group(stage, 0, 1.366 + j * 0.143, -1.16);
    if (i === 0) {
      for (let l = 0; l < 10; l++)
        oval(
          slice,
          ingredients[i],
          0.32 * Math.sin((l * TAU) / 10),
          0,
          0.32 * Math.cos((l * TAU) / 10),
          0.255,
          0.085,
          0.266,
        );
    } else if (i === 1) drum(slice, ingredients[i], 0, 0.5, 0.13);
    else box(slice, ingredients[i], 0, 0, 0, 0.89, 0.078, 0.89).rotation.y = 0.23;
    bakeStatic(slice);
    slice.visible = false;
    return slice;
  });
  const top = group(stage, 0, 1.986, -1.16);
  oval(top, bun, 0, 0, 0, 0.56, 0.224, 0.56);
  for (let i = 0; i < 15; i++)
    oval(top, m.white, 0.35 * Math.sin(i * 2.4), 0.19, 0.27 * Math.cos(i * 3), 0.025, 0.013, 0.044);
  bakeStatic(top);
  top.visible = false;
  for (let i = 0; i < 3; i++) {
    box(printer, ingredients[i], (i - 1) * 0.48, 1.41, 0, 0.39, 0.244, 0.37);
    panel(printer, names[i], '', '#ffffcb', 0.388, (i - 1) * 0.48, 1.41, 0.192);
  }
  bakeStatic(shop);
  bakeStatic(printer);
  return () => {
    let index = 1,
      n = 0,
      move = 0,
      last = -2,
      end = 0;
    return {
      hint: '左右选料，按互动逐层打印',
      get gauge() {
        return end ? '潮汐堡出炉！' : '第 ' + (n + 1) + ' 层需要' + names[order[n]] + '  ·  已选' + names[index];
      },
      update(f) {
        frameStage(stage, f, 1.93, -1.21, 3.16, 1.67, 0.53);
        const dir = f.right - f.left;
        if (dir && dir !== move && !end) {
          index = (index + dir + 3) % 3;
          f.cue('servo');
        }
        move = dir;
        selector.position.x = (index - 1) * 0.48;
        const depositing = n > 0 && f.t - last < 0.4;
        beam.visible = depositing;
        head.position.x = depositing ? 0.36 * Math.sin((f.t - last) * TAU * 5) : 0;
        if (n) {
          layers[n - 1].scale.y = smoothstep(f.t - last, 0, 0.39);
          const gap = 2.23 - layers[n - 1].position.y;
          beam.scale.y = gap / 0.65;
          beam.position.y = -0.08 - gap * 0.5;
        }
        if (end) {
          top.position.y = 1.986 + 0.24 * (1 - smoothstep(f.t - end, 0, 0.6));
          return f.t > end + 2;
        }
        if (f.action && f.t - last > 0.4) {
          if (index !== order[n]) {
            f.hint('料盒不对，这层需要' + names[order[n]]);
            f.cue('pulse');
            return;
          }
          last = f.t;
          const layer = layers[n++];
          layer.visible = true;
          layer.scale.y = 0.01;
          f.cue('servo');
          if (n === order.length) {
            end = f.t;
            top.visible = true;
            f.cue('chime');
          }
        }
      },
      stop() {
        beam.visible = false;
        head.position.x = 0;
        selector.position.x = 0;
        top.visible = false;
        layers.forEach((o) => (o.visible = false));
      },
    };
  };
}

// 光盾反弹赛：用落点相交判断，不依赖按键时机或渲染帧是否恰好命中碰撞时刻。
export function buildCourt(stage, m, updates, colliders) {
  const field = group(stage, 0, 0, -2.05);
  colliders.push(block(stage, 0, -2.05, 2.78, 2.06));
  box(field, m.steel, 0, 0.4, 0, 5.5, 0.96, 4.12);
  box(field, paint('#225184'), 0, 0.895, 0, 5.2, 0.066, 4);
  for (let i = -5; i <= 5; i++) {
    box(field, m.slate, i * 0.5, 0.932, 0, 0.022, 0.012, 4);
    box(field, i === 0 ? m.white : m.slate, 0, 0.932, i * 0.39, 5.14, 0.01, 0.023);
  }
  for (const s of [-1, 1]) {
    box(field, m.pink, s * 2.65, 1.01, 0, 0.086, 0.13, 4.12);
    box(field, m.cyan, 0, 0.947, s * 1.7, 5.13, 0.02, 0.047);
    box(field, m.white, s * 0.79, 0.951, 0, 0.027, 0.018, 3.94);
  }
  rim(field, m.white, 0.945, 0.61, 0.021);
  bakeStatic(field);
  const shield = group(stage, 0, 1.2, -0.32);
  box(shield, m.shell, 0, 0, 0, 1.35, 0.52, 0.17);
  box(shield, m.cyan, 0, 0.26, 0, 1.38, 0.073, 0.19);
  box(shield, m.cyan, 0, 0, 0.095, 1.13, 0.085, 0.02);
  const feeder = group(stage, 0, 1.5, -3.83);
  oval(feeder, m.steel, 0, 0, 0, 0.59, 0.46, 0.49);
  mesh(feeder, new T.TorusGeometry(0.3, 0.066, 6, 32), m.pink, 0, 0, 0.43);
  const orb = oval(stage, m.gold, 0, 1.5, -3.5, 0.22, 0.22, 0.22);
  const aim = group(stage, 0, 1, -0.68);
  rim(aim, m.gold, 0, 0.59, 0.046);
  const lanes = [-1, 1, -1, 0, 1];
  let playing = false;
  updates.push((t) => {
    if (!playing) {
      orb.position.set(0, 1.5 + 0.12 * Math.sin(t * 3), -3.42);
      feeder.position.x = 0;
    }
  });
  const cycle = 2.35;
  return () => {
    playing = true;
    let start = null,
      hits = 0,
      round = 0,
      result = null,
      returned = false;
    return {
      hint: '互动发球 · 左右移盾，松开回中，五球接三球',
      get gauge() {
        if (start === null) return '按互动开赛  ·  五球接住三球';
        if (result) return result.message;
        return (
          '第 ' +
          (round + 1) +
          '/5 球  ·  ' +
          ['← 左移', '松开回中', '右移 →'][1 + lanes[round]] +
          '  ·  已接 ' +
          hits
        );
      },
      get result() {
        return result;
      },
      update(f) {
        frameStage(stage, f, 1, -2, 5.05, 2.94, 3.06);
        if (start === null) {
          if (!f.action) return;
          start = f.t;
          f.cue('pulse');
        }
        const elapsed = f.t - start;
        if (result) return elapsed > cycle * lanes.length + 1.15;
        const u = (elapsed - round * cycle) / cycle;
        const lane = 1.67 * lanes[round];
        const progress = Math.min(1, u / 0.71);
        shield.position.x = damp(shield.position.x, 1.67 * (f.right - f.left), 6, f.dt);
        aim.position.x = lane;
        feeder.position.x = -lane * 0.72;
        orb.position.set(
          lane * (1.72 * progress - 0.72),
          1.29 + 0.67 * Math.sin(progress * Math.PI),
          -3.43 + progress * 3.12,
        );
        if (u >= 0.71) {
          if (aim.visible) {
            aim.visible = false;
            returned = Math.abs(shield.position.x - lane) < 0.79;
            if (returned) hits++;
            f.cue(returned ? 'chime' : 'pulse');
          }
          const fly = (u - 0.71) / 0.29;
          orb.position.z -= returned ? fly * 3 : -fly * 0.93;
          orb.position.y += returned ? fly * 0.78 : -fly * fly * 1.4;
        }
        if (u >= 1) {
          if (++round === lanes.length) {
            result = {
              success: hits >= 3,
              message: '接住 ' + hits + '/5 球' + (hits < 3 ? '，再试试提早移盾' : '，球场点亮'),
            };
          } else aim.visible = true;
        }
      },
      stop() {
        playing = false;
        shield.position.x = 0;
        aim.visible = true;
        aim.position.x = 0;
      },
    };
  };
}

// 西北码头有一条独立的垂直起降通道。巡航段越过屋顶，避开低空试飞环。
export function buildTaxi(stage, m, updates, colliders) {
  const pad = group(stage, 0, 0, -2.62);
  drum(pad, m.steel, 0.028, 2.62, 0.26);
  rim(pad, m.cyan, 0.168, 2.53, 0.06);
  const engine = model('Reactor');
  if (engine) {
    engine.scale.setScalar(0.41);
    engine.position.set(0, 1.7, -2.84);
    engine.rotation.y = Math.PI / 2;
    pad.add(engine);
  }
  colliders.push(block(stage, 0, -3.45, 2.34, 2.88));
  const bus = group(stage, 0, 0.22, -2.62);
  bus.rotation.y = Math.PI;
  const cabin = group(bus);
  oval(cabin, m.shell, 0, 0.66, 0, 1.53, 0.64, 1.83);
  oval(cabin, m.steel, 0, 1, 0, 1.38, 0.51, 1.61);
  rim(cabin, m.gold, 1.28, 1.01, 0.055);
  for (const s of [-1, 1]) {
    const rotor = group(cabin, 1.59 * s, 0.8, 0);
    rim(rotor, m.shell, 0, 0.62, 0.115);
    rim(rotor, m.cyan, 0.027, 0.54, 0.055);
    drum(rotor, m.slate, 0, 0.24, 0.22);
    for (let i = 0; i < 5; i++) box(rotor, m.steel, 0, 0, 0, 1.07, 0.04, 0.065).rotation.y = (i * Math.PI) / 5;
    box(cabin, m.gold, 0.91 * s, 0.88, -1.26, 0.4, 0.16, 0.23);
  }
  bakeStatic(cabin);
  const sight = group(bus, 0, 1.91, -1.17);
  const focus = light('#c6ecff');
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      box(sight, focus, s * 0.139, q * 0.118, 0, 0.069, 0.007, 0.006);
      box(sight, focus, s * 0.17, q * 0.09, 0, 0.007, 0.061, 0.006);
    }
  sight.visible = false;
  const home = bus.position.clone();
  const depot = local(stage, new T.Vector3(), ...home);
  const a0 = Math.atan2(depot.z, depot.x);
  const path = new T.CatmullRomCurve3(
    Array.from({ length: 17 }, (_, j) => {
      const a = a0 + (j * TAU) / 16;
      const r = 29 + 26 * Math.sin((j * Math.PI) / 16);
      return new T.Vector3(r * Math.cos(a), 45 + 28 * Math.sin((j * Math.PI) / 16), r * Math.sin(a));
    }),
  );
  path.points[0].set(depot.x, 45, depot.z);
  path.points.at(-1).copy(path.points[0]);
  const pos = new T.Vector3();
  const inverse = stage.quaternion.clone().invert();
  const stops = [
    { name: '北岸观景塔', point: new T.Vector3(0, 18, -19), time: 6.5 },
    { name: '海洋地球仪', point: new T.Vector3(0, 10.4, 0), time: 12.5 },
    { name: '西岸火箭', point: new T.Vector3(-46, 10, 0), time: 18.5 },
  ];
  const hub = new T.Vector3(0, 9, 0);
  const axis = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  const basis = new T.Matrix4();
  const mount = new T.Quaternion();
  return () => {
    let start = null,
      count = 0,
      index = 0,
      ready = false,
      result = null;
    return {
      hint: '互动起飞 · 取景框变绿时再按互动拍摄',
      get gauge() {
        if (start === null) return '按互动升空  ·  拍到两处即可';
        if (result) return result.message;
        return (
          '航拍 ' +
          count +
          '/3  ·  ' +
          (index === 3 ? '返航' : stops[index].name + (ready ? ' · 现在拍摄' : ' · 等待绿框'))
        );
      },
      get result() {
        return result;
      },
      update(f) {
        if (start === null && f.action) {
          start = f.t;
          f.cue('air');
        }
        const t = start === null ? 0 : f.t - start;
        const u = smoothstep(t, 4, 21);
        path.getPointAt(u, pos);
        const climb = smoothstep(t, 0, 4) - smoothstep(t, 21, 25);
        pos.y = depot.y + (pos.y - depot.y) * climb;
        bus.position.copy(pos).sub(stage.position).applyQuaternion(inverse);
        bus.rotation.y = Math.atan2(pos.x, pos.z) - stage.rotation.y;
        // 摄像头装在车头之外，朝地标方向取景；不经过车顶或倾转风扇。
        mount.setFromAxisAngle(up, bus.rotation.y + stage.rotation.y);
        f.eye.set(0, 2.32, -2.06).applyQuaternion(mount).add(pos);
        f.target.copy(hub);
        for (const { time, point } of stops) {
          f.target.lerp(point, 1 - smoothstep(Math.abs(t - time), 1.35, 3));
        }
        axis.copy(f.target).sub(f.eye).normalize();
        basis.lookAt(f.eye, f.target, up);
        sight.quaternion.setFromRotationMatrix(basis).premultiply(mount.invert());
        sight.position.copy(f.eye).sub(pos).addScaledVector(axis, 1.17).applyQuaternion(mount);
        sight.visible = start !== null && t < 21;
        if (start === null) return;
        const when = stops[index]?.time;
        ready = index < 3 && Math.abs(t - when) <= 1.34;
        focus.color.set(ready ? '#40ff78' : '#c6ecff');
        if (ready && f.action) {
          count++;
          index++;
          f.cue('chime');
          ready = false;
        } else if (t > when + 1.34) {
          index++;
          f.cue('pulse');
        }
        if (t >= 21 && !result) result = { success: count >= 2, message: '快线返航 · 拍到 ' + count + '/3 处地标' };
        return t > 25.35;
      },
      stop() {
        bus.position.copy(home);
        bus.rotation.y = Math.PI;
        sight.visible = false;
      },
    };
  };
}
