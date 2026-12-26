import * as T from 'three';
import { bakeStatic, canvasTex } from '../../shared/island-kit/kit.js';
import { reflectCoast } from '../../shared/core/coastalLight.js';
import { createRng } from '../../shared/core/rng.js';
import { TAU, group, box, mesh, oval, rim, drum, pipe, light, panel, block } from './cityKit.js';

// 海洋观测仪的经纬网。用折线勾出大陆轮廓，陆地上的点阵代表观测站。
function atlas() {
  const coast = [
    [
      [-17, 15],
      [-9, 31],
      [4, 36],
      [11, 37],
      [19, 32],
      [32, 31],
      [43, 12],
      [51, 11],
      [42, -1],
      [39, -12],
      [32, -26],
      [25, -34],
      [18, -35],
      [11, -18],
      [10, -5],
      [4, 4],
      [-10, 6],
    ],
    [
      [-10, 36],
      [-9, 44],
      [-1, 44],
      [-5, 49],
      [8, 54],
      [12, 57],
      [5, 59],
      [16, 69],
      [32, 71],
      [37, 66],
      [51, 69],
      [62, 66],
      [75, 73],
      [103, 77],
      [116, 72],
      [141, 73],
      [166, 69],
      [180, 67],
      [173, 60],
      [164, 53],
      [156, 51],
      [166, 61],
      [138, 54],
      [141, 47],
      [126, 40],
      [129, 35],
      [122, 39],
      [122, 29],
      [115, 22],
      [107, 20],
      [110, 12],
      [104, 9],
      [99, 15],
      [104, 2],
      [96, 7],
      [92, 22],
      [87, 22],
      [77, 7],
      [71, 20],
      [66, 25],
      [55, 26],
      [58, 21],
      [43, 12],
      [34, 29],
      [29, 34],
      [28, 41],
      [20, 40],
      [14, 45],
      [16, 37],
      [8, 44],
      [2, 42],
      [-1, 37],
    ],
    [
      [-168, 65],
      [-151, 70],
      [-126, 71],
      [-111, 68],
      [-89, 73],
      [-71, 66],
      [-81, 57],
      [-66, 60],
      [-51, 49],
      [-69, 44],
      [-81, 32],
      [-81, 26],
      [-85, 30],
      [-97, 28],
      [-94, 19],
      [-86, 22],
      [-83, 11],
      [-76, 8],
      [-93, 15],
      [-106, 21],
      [-118, 32],
      [-124, 45],
      [-131, 55],
      [-151, 60],
      [-163, 56],
    ],
    [
      [-81, 8],
      [-69, 12],
      [-52, 4],
      [-48, -2],
      [-35, -7],
      [-41, -21],
      [-50, -27],
      [-60, -39],
      [-66, -55],
      [-74, -51],
      [-73, -20],
      [-81, -6],
    ],
    [
      [112, -21],
      [124, -14],
      [131, -12],
      [138, -17],
      [143, -11],
      [154, -25],
      [151, -34],
      [145, -39],
      [133, -32],
      [115, -35],
    ],
    [
      [-73, 78],
      [-52, 83],
      [-23, 82],
      [-16, 73],
      [-44, 59],
      [-56, 66],
    ],
    [
      [130, 31],
      [139, 37],
      [142, 45],
      [145, 44],
      [141, 35],
    ],
    [
      [47, -13],
      [50, -16],
      [45, -26],
      [43, -23],
    ],
    [
      [-8, 50],
      [-5, 59],
      [1, 52],
    ],
    [
      [97, 5],
      [107, -6],
      [118, -8],
      [107, -9],
    ],
    [
      [110, 5],
      [119, 7],
      [117, -4],
      [109, -2],
    ],
    [
      [131, -1],
      [143, -4],
      [151, -10],
      [134, -7],
    ],
    [
      [166, -46],
      [177, -36],
      [174, -43],
    ],
  ];
  return canvasTex('neon-atlas', 1536, 768, (ctx, w, h) => {
    const rng = createRng(2126);
    ctx.fillStyle = '#063b82';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    for (const shape of coast) {
      shape.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](((x + 180) * w) / 360, ((90 - y) * h) / 180));
      ctx.closePath();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#53fff9';
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#137ba6';
    ctx.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 6)
      for (let x = 1; x < w; x += 6) {
        ctx.fillStyle = rng() > 0.945 ? '#ffeaaa' : rng() > 0.3 ? '#62ffe2' : '#13b1cc';
        ctx.fillRect(x, y, 4, 4);
      }
    ctx.restore();
    ctx.fillStyle = 'rgba(145,231,255,.44)';
    for (let i = 0; i < 36; i++) {
      ctx.fillRect((i * w) / 36, 0, 1.6, h);
      ctx.fillRect(0, (i * h) / 18, w, 1.6);
    }
  });
}

function earth(parent) {
  const world = mesh(
    parent,
    new T.SphereGeometry(4.48, 80, 48),
    new T.ShaderMaterial({
      uniforms: { atlas: { value: atlas() } },
      vertexShader: `varying vec2 p; varying vec3 n,v;
      void main(){p=uv; n=normalMatrix*normal;
        vec4 pos=modelViewMatrix*vec4(position,1.); v=-pos.xyz;
        gl_Position=projectionMatrix*pos;}`,
      fragmentShader: `uniform sampler2D atlas; varying vec2 p; varying vec3 n,v;
      void main(){
        vec3 N=normalize(n);
        float edge=pow(1.-clamp(dot(N,normalize(v)),0.,1.),2.25);
        vec3 color=texture2D(atlas,p).rgb;
        float lit=.64+.42*dot(N,vec3(-.64,.58,.5));
        gl_FragColor=vec4(color*lit+edge*vec3(.24,1.36,2.3),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  world.rotation.z = -0.39;
  return world;
}

export const BRIDGE_Y = 1.24;

export function buildPlanet(root, updates, mat) {
  const { steel, shell, cyan, gold, white } = mat;
  const bridge = group(root);
  bridge.name = 'neon-meridian';
  const deck = box(bridge, steel, 0, BRIDGE_Y - 0.18, 0, 35, 0.36, 4);
  const colliders = [];
  for (const s of [-1, 1]) {
    const z = s * 1.93;
    colliders.push(block(bridge, 0, z, 16.75, 0.06));
    box(bridge, shell, 0, 1.03, z, 34, 0.48, 0.25);
    box(bridge, cyan, 0, 1.18, z, 34.1, 0.065, 0.3);
    for (const y of [1.53, 2.18]) box(bridge, shell, 0, y, z, 33.5, 0.061, 0.08);
    box(bridge, white, 0, 2.22, z, 33.5, 0.026, 0.05);
    for (let j = -8; j <= 8; j++) {
      box(bridge, steel, 2 * j, 1.7, z, 0.09, 1, 0.1);
      box(bridge, cyan, 2 * j, 1.67, z - s * 0.058, 0.04, 0.66, 0.02);
      if (j % 3 === 0) box(bridge, steel, 2 * j, -1, z * 0.81, 0.48, 4, 0.48);
    }
    box(bridge, gold, 0, 1.258, s * 1.17, 34, 0.01, 0.04);
    // 双叶形承托臂从湖底向上拱起，避开东西向步道和西岸两个泊位。
    const foot = group(bridge, 0, 0, s * 9.3);
    drum(foot, steel, -0.82, 1.46, 3.9, 2.2);
    rim(foot, cyan, 1.09, 1.47, 0.09);
    for (const d of [-1, 1]) {
      const pts = [
        [d * 0.66, 1, 9.3 * s],
        [d * 2.8, 4.1, 9.7 * s],
        [d * 3.1, 9, 8.1 * s],
        [d * 1.6, 14.3, 5.9 * s],
        [0, 18, 1.8 * s],
      ];
      pipe(bridge, shell, pts, 0.31);
      pipe(
        bridge,
        cyan,
        pts.map(([x, y, z]) => [x + 0.29, y, z]),
        0.046,
      );
    }
  }
  for (let i = -20; i <= 20; i++) {
    box(bridge, mat.slate, i * 0.82, 1.244, 0, 0.793, 0.015, 3.6);
    for (const s of [-1, 1]) box(bridge, cyan, i * 0.82, 1.258, 1.47 * s, 0.42, 0.012, 0.085);
  }
  panel(bridge, '子午桥  ·  2126', 'MERIDIAN    /    OCEAN NETWORK', '#57efff', 2.75, 12, 1.82, 1.86).rotation.y =
    Math.PI;
  bakeStatic(bridge);
  reflectCoast(bridge);
  const hub = group(root, 0, 10.4, 0);
  hub.name = 'neon-planet';
  hub.rotation.y = Math.PI / 2;
  const world = earth(hub);
  const fixed = group(hub);
  const brass = mat.copper;
  for (const [r, thickness, m] of [
    [7.78, 0.24, shell],
    [7.5, 0.072, cyan],
    [7.96, 0.052, white],
    [7.05, 0.035, gold],
  ]) {
    mesh(fixed, new T.TorusGeometry(r, thickness, 8, 112), m);
  }
  for (let i = 0; i < 96; i++) {
    const bay = group(fixed);
    bay.rotation.z = (TAU * i) / 96;
    box(bay, i % 4 ? white : gold, 0, 7.31, 0, 0.045, i % 4 ? 0.12 : 0.32, 0.06);
    if (i % 8 === 0) {
      box(bay, steel, 0, 7.78, 0, 0.85, 0.54, 0.74);
      box(bay, brass, 0, 7.8, 0.39, 0.67, 0.34, 0.08);
      box(bay, white, 0, 7.8, 0.44, 0.37, 0.1, 0.05);
    }
  }
  const orbit = group(fixed);
  orbit.rotation.z = 0.38;
  orbit.rotation.x = 1.29;
  for (const [r, m] of [
    [5.5, white],
    [5.64, cyan],
    [6.28, gold],
  ])
    mesh(orbit, new T.TorusGeometry(r, 0.034, 6, 80), m);
  for (let i = 0; i < 56; i++) {
    const cell = group(orbit);
    cell.rotation.z = (i * TAU) / 56;
    box(cell, i % 7 ? brass : gold, 0, 5.98, 0, 0.59, 0.46, 0.067);
  }
  bakeStatic(fixed);
  reflectCoast(hub);
  const beacon = group(hub, 0, 0, 3.62);
  const sat = group(beacon, 0, 6.7, 0);
  box(sat, shell, 0, 0, 0, 0.56, 0.57, 0.66);
  for (const s of [-1, 1]) {
    box(sat, steel, 0.69 * s, 0, 0, 0.8, 0.42, 0.24);
    for (const x of [0.43, 0.68, 0.93]) box(sat, cyan, s * x, 0, 0.13, 0.215, 0.36, 0.04);
  }
  const signal = light('#ffbc45');
  oval(sat, signal, 0, 0, 0.35, 0.23, 0.23, 0.15);
  bakeStatic(sat);
  const targets = [1.2, -0.8, 0.4].map((angle) => {
    const lamp = light('#fbb445');
    const node = group(hub, 0, 0, 4.08);
    node.rotation.z = -angle;
    mesh(node, new T.TorusGeometry(0.68, 0.084, 7, 40), lamp, 0, 6.7, 0);
    node.visible = false;
    return { angle, node, lamp };
  });
  let playing = false;
  updates.push((t) => {
    world.rotation.y = -2.99 + t * 0.042;
    if (!playing) beacon.rotation.z = 1.48 * Math.sin(t * 0.31);
  });
  function start() {
    let angle = 0,
      v = 0,
      hits = 0,
      end = 0,
      ready = false;
    playing = true;
    targets[0].node.visible = true;
    return {
      hint: '转动卫星，停在金环里按互动接驳',
      get gauge() {
        if (end) return '三个节点就位 · 海网连通';
        const delta = targets[hits].angle - angle;
        return (
          '接驳 ' +
          hits +
          '/3  ·  ' +
          (ready ? '已锁定，按互动' : Math.abs(delta) < 0.15 ? '松杆减速' : delta > 0 ? '向右转 ↻' : '向左转 ↺')
        );
      },
      update({ eye, target, dt, t, left, right, action, aspect, cue, hint }) {
        eye.set(Math.max(18, 4.08 + 8.2 / (0.59 * aspect)), 10.4, 0);
        target.copy(hub.position);
        if (end) return t > end;
        v = T.MathUtils.damp(v, Number(right) - Number(left), 7, dt);
        angle = T.MathUtils.clamp(angle + v * dt, -1.58, 1.58);
        beacon.rotation.z = -angle;
        const slot = targets[hits];
        ready = Math.abs(angle - slot.angle) < 0.16 && Math.abs(v) < 0.34;
        signal.color.set(ready ? '#7fff98' : '#ffbc45');
        if (!action) return;
        if (!ready) {
          cue('rumble');
          hint('对准金环，松杆后再接驳');
          return;
        }
        slot.lamp.color.set('#6bffab');
        cue('chime');
        if (++hits === targets.length) end = t + 2.3;
        else targets[hits].node.visible = true;
      },
      stop() {
        playing = false;
        signal.color.set('#ffbc45');
        for (const { node, lamp } of targets) {
          node.visible = false;
          lamp.color.set('#fbb445');
        }
      },
    };
  }
  return { start, colliders, deck: { group: bridge, mesh: deck, material: 'metal' } };
}
