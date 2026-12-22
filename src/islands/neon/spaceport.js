import * as T from 'three';
import { bakeStatic, cylBetween, canvasTex } from '../../shared/island-kit/kit.js';
import { makeLabelTexture } from '../../shared/island-kit/index.js';

const tau = Math.PI * 2;
const light = (color) => new T.MeshBasicMaterial({ color });
function put(parent, obj, x = 0, y = 0, z = 0) {
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
const part = (g, geo, mat, ...xyz) => put(g, new T.Mesh(geo, mat), ...xyz);
const box = (g, mat, x, y, z, w, h, d) => part(g, new T.BoxGeometry(w, h, d), mat, x, y, z);
const drum = (g, mat, y, top, base, h, n = 24) => part(g, new T.CylinderGeometry(top, base, h, n), mat, 0, y, 0);
const hoop = (g, mat, y, r, width) => part(g, new T.TorusGeometry(r, width, 6, 64), mat, 0, y, 0);
const polar = (v, a, r, y) => v.set(r * Math.cos(a), y, r * Math.sin(a));

export function buildSpaceport(root, experiences, updates, steel, shell) {
  const fixed = put(root, new T.Group());
  const cyan = light('#43edff'),
    gold = light('#ffad42'),
    violet = light('#ba84ff');
  const glass = new T.MeshStandardMaterial({
    color: '#153662',
    metalness: 0.52,
    roughness: 0.16,
    emissive: '#081a36',
  });
  // 同一张幕墙图沿每层一米展开。每座塔楼偏移采样，发光窗后可辨认顶灯、百叶和隔间。
  const facade = canvasTex(
    'orbital-facade',
    768,
    512,
    (ctx) => {
      ctx.fillStyle = '#091326';
      ctx.fillRect(0, 0, 768, 512);
      for (let row = 0; row < 16; row++)
        for (let col = 0; col < 24; col++) {
          const x = col * 32,
            y = row * 32;
          const u = Math.sin(17 * col + row * 191.35) * 9173.1;
          const f = u - Math.floor(u);
          ctx.fillStyle = f < 0.54 ? '#183459' : f < 0.72 ? '#24577e' : f < 0.91 ? '#90c9ec' : '#fad597';
          ctx.fillRect(x + 1, y + 4, 30, 25);
          ctx.fillStyle = 'rgba(7,20,41,.6)';
          ctx.fillRect(x + 1, y + 22, 30, 7);
          if (f > 0.72) {
            ctx.fillRect(x + 3, y + 17, 14, 6);
            ctx.fillRect(x + 24, y + 9, 3, 16);
            ctx.fillStyle = '#e1f6ff';
            ctx.fillRect(x + 5, y + 5, 22, 2);
          }
        }
    },
    { repeat: [1, 1] },
  );
  const curtain = new T.MeshStandardMaterial({
    map: facade,
    emissiveMap: facade,
    emissive: '#dbedff',
    emissiveIntensity: 0.58,
    roughness: 0.21,
    metalness: 0.48,
    envMapIntensity: 1.45,
  });
  const blocks = [];
  // Split spires carry the orbital truss above the air corridor.
  for (let i = 0; i < 16; i++) {
    if (i === 0 || i === 8) continue;
    const a = (i * tau) / 16,
      h = i === 3 ? 57 : i === 4 ? 41 : i === 12 ? 46 : [33, 17, 23, 14, 28][i % 5];
    const g = put(fixed, new T.Group());
    polar(g.position, a, 46, 0);
    g.rotation.y = -a;
    const neon = i % 3 ? cyan : violet;
    blocks.push({ t: 'c', x: g.position.x, z: g.position.z, r: 4 });
    drum(g, steel, 1.45, 3.7, 4.2, 1.4, 12);
    drum(g, neon, 2.18, 3.6, 3.6, 0.12, 12);
    const skin = new T.CylinderGeometry(2, 3.45, h, 12, 1, true);
    const uv = skin.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) + i / 12, (uv.getY(k) * h + i * 3) / 16);
    part(g, skin, curtain, 0, h / 2 + 2.2, 0);
    for (let j = 1; j < h; j++) {
      const r = 3.5 - (1.45 * j) / h;
      part(g, new T.CylinderGeometry(r, r, 0.107, 12, 1, true), j % 6 ? steel : neon, 0, 2.2 + j, 0);
    }
    for (let k = 0; k < 6; k++) {
      const fin = put(g, new T.Group());
      fin.rotation.y = (k * tau) / 6;
      const length = h + (k % 2 ? 1 : 4);
      box(fin, shell, 0, 2 + length / 2, 2.85, 0.51, length, 0.56).rotation.x = -1.45 / h;
      box(fin, steel, 0, 2 + length / 2, 3.124, 0.31, length, 0.036).rotation.x = -1.45 / h;
      for (let j = 3; j < length; j += 4) {
        box(fin, steel, 0, 2 + j, 2.85 + ((length / 2 - j) * 1.45) / h, 0.64, 0.177, 0.68);
      }
      box(fin, neon, 0, 2 + length / 2, 3.152, 0.09, length, 0.06).rotation.x = -1.45 / h;
    }
    drum(g, shell, h + 2.4, 2.45, 2.6, 0.45);
    drum(g, glass, h + 3, 1.4, 1.8, 0.9);
    drum(g, steel, h + 4.8, 0.06, 0.25, 3);
    drum(g, gold, h + 6.3, 0.11, 0.11, 0.24);
    if (i === 3) {
      for (const [r, y] of [
        [12, h * 0.69],
        [9, h * 0.72],
      ]) {
        hoop(g, steel, y, r, 0.73).rotation.x = Math.PI / 2;
        hoop(g, cyan, y + 0.5, r + 0.41, 0.23).rotation.x = Math.PI / 2;
        for (let j = 0; j < 8; j++) {
          const arm = put(g, new T.Group(), 0, y, 0);
          arm.rotation.y = (j * tau) / 8;
          box(arm, steel, r / 2, 0, 0, r, 0.56, 0.43);
        }
      }
    }
    if (i % 2 === 0) {
      const crown = put(root, new T.Group(), g.position.x, h + 4, g.position.z);
      for (let j = 0; j < 3; j++) {
        const arc = part(crown, new T.TorusGeometry(4.7, 0.13, 6, 24, 1.75), neon);
        arc.rotation.z = (j * tau) / 3;
      }
      updates.push((t) => crown.rotation.set(1.27, a, t * 0.28));
    }
  }
  // Skybridges follow the coastline, leaving the two launch bays open.
  for (const start of [1, 9]) {
    const curve = new T.CatmullRomCurve3(
      Array.from({ length: 7 }, (_, j) => polar(new T.Vector3(), ((start + j) * tau) / 16, 46, 11)),
    );
    for (const [dy, r, m] of [
      [0, 0.87, steel],
      [0.82, 0.1, cyan],
      [-0.82, 0.08, violet],
    ]) {
      part(fixed, new T.TubeGeometry(curve, 96, r, 8), m, 0, dy, 0);
    }
  }
  for (const side of [-1, 1]) {
    const g = put(fixed, new T.Group(), 46 * side, 0, 0);
    blocks.push({ t: 'c', x: 46 * side, z: 0, r: 5 });
    drum(g, steel, 1.45, 5, 5.6, 1.5);
    for (const r of [3, 4.8]) hoop(g, side > 0 ? cyan : gold, 2.21, r, 0.075).rotation.x = Math.PI / 2;
    for (let i = 0; i < 24; i++) {
      const stripe = box(g, shell, 0, 2.21, 0, 0.22, 0.03, 0.9);
      polar(stripe.position, (i * tau) / 24, 4, 2.21);
      stripe.rotation.y = Math.PI / 2 - (i * tau) / 24;
    }
    const map = makeLabelTexture(side > 0 ? '云门飞行' : '轨道发射', {
      sub: side > 0 ? '01   /   SKY CIRCUIT' : '02   /   ORBITAL LAUNCH',
      bg: '#081934',
      fg: '#ecfeff',
      border: '#41deff',
    });
    part(g, new T.PlaneGeometry(5, 1.25), new T.MeshBasicMaterial({ map }), -5 * side, 2.65, 0).rotation.y =
      (-side * Math.PI) / 2;
  }
  experiences.neon_wing = flight(root, fixed, steel, shell, cyan, glass);
  experiences.neon_launch = launch(root, fixed, steel, shell, gold, cyan);
  bakeStatic(fixed);
  return blocks;
}

function flight(root, fixed, steel, shell, cyan, glass) {
  const ship = put(root, new T.Group());
  part(ship, new T.CapsuleGeometry(0.35, 1.7, 6, 16), shell).rotation.x = Math.PI / 2;
  part(ship, new T.SphereGeometry(0.34, 16, 12), glass, 0, 0.23, 0.16).scale.set(0.82, 0.78, 1.9);
  for (const s of [-1, 1]) {
    box(ship, shell, 0.74 * s, 0, -0.15, 1.36, 0.1, 0.6).rotation.y = s * 0.47;
    box(ship, steel, s * 0.99, 0.18, -0.7, 0.07, 0.54, 0.48).rotation.z = -s * 0.42;
    part(ship, new T.CapsuleGeometry(0.16, 0.81, 4, 10), steel, s * 0.98, 0, -0.39).rotation.x = Math.PI / 2;
    part(ship, new T.ConeGeometry(0.14, 1, 12), cyan, s * 0.98, 0, -1.4).rotation.x = -Math.PI / 2;
  }
  // Rear turbine and luminous annulus stay visible from the chase camera.
  part(ship, new T.CylinderGeometry(0.27, 0.32, 0.27, 16), steel, 0, 0, -1.08).rotation.x = Math.PI / 2;
  hoop(ship, cyan, 0, 0.24, 0.035).position.z = -1.23;
  part(ship, new T.SphereGeometry(0.17, 12, 8), cyan, 0, 0, -1.22).scale.z = 0.48;
  bakeStatic(ship);
  function park() {
    ship.position.set(46, 2.58, 0);
    ship.rotation.set(0, 0, 0);
  }
  park();
  const lanes = [1, -1, 1, 1, -1, -1];
  const gates = lanes.map((lane, i) => {
    const a = ((i + 0.5) * tau) / 6,
      r = 36 + lane * 2,
      y = 12 + 4 * Math.sin(2 * a);
    const g = put(fixed, new T.Group());
    polar(g.position, a, r, y);
    g.rotation.y = -a;
    hoop(g, steel, 0, 2.63, 0.21);
    for (const s of [-1, 1]) {
      box(g, shell, s * 2.45, 0, 0, 0.54, 1.22, 0.64);
      box(g, cyan, s * 2.45, 0, -0.33, 0.26, 0.93, 0.04);
    }
    const beam = put(root, new T.Group());
    beam.position.copy(g.position);
    beam.rotation.copy(g.rotation);
    const mat = light('#50ebff');
    for (const z of [-0.21, 0.21]) hoop(beam, mat, 0, 2.55, 0.095).position.z = z;
    return mat;
  });
  return () => {
    let lane = 0,
      next = 0,
      end = 0;
    const passed = new Set();
    const guide = () => '第 ' + ((next % 6) + 1) + ' 门 · 向' + (lanes[next % 6] > 0 ? '左' : '右') + '压杆';
    return {
      hint: guide(),
      update({ t, dt, left, right, eye, target, cue, hint }) {
        const a = (t * tau) / 24,
          y = 12 + 4 * Math.sin(2 * a);
        const input = Number(left) - Number(right);
        lane = T.MathUtils.damp(lane, input * 2, 3.4, dt);
        polar(ship.position, a, 36 + lane, y);
        ship.rotation.set(-Math.atan2(8 * Math.cos(2 * a), 36 + lane), -a, 0.14 + input * 0.32 - lane * 0.13, 'YXZ');
        polar(eye, a - 0.145, 36 + lane * 0.86, y + 1.36 - 1.16 * Math.cos(2 * a));
        polar(target, a + 0.08, 36 + lane, y + 0.62 * Math.cos(2 * a));
        if (end) return t > end;
        if (t >= 2 + 4 * next) {
          const i = next++ % 6;
          const hit = Math.abs(lane - 2 * lanes[i]) < 1.15;
          if (hit) passed.add(i);
          gates[i].color.set(passed.has(i) ? '#56ff99' : '#ff5366');
          cue(hit ? 'chime' : 'rumble');
          if (passed.size === 6) {
            end = t + 1.6;
            hint('6 / 6 · 试飞完成');
          } else hint((hit ? '穿越 ' : '漏过 ') + passed.size + '/6 · ' + guide());
        }
      },
      stop() {
        park();
        gates.forEach((m) => m.color.set('#50ebff'));
      },
    };
  };
}

function launch(root, fixed, steel, shell, gold, cyan) {
  const pad = put(fixed, new T.Group(), -46, 2.2, 0);
  for (const z of [-2.8, 2.8]) {
    for (const x of [-1, 0]) box(pad, steel, x, 5, z, 0.27, 10, 0.27);
    for (let j = 0; j < 10; j++) {
      pad.add(cylBetween(new T.Vector3(-1, j, z), new T.Vector3(0, j + 1, z), 0.08, 0.08, shell));
      box(pad, gold, -0.5, j, z, 1, 0.1, 0.22);
    }
  }
  const rocket = put(root, new T.Group(), -46, 2.4, 0);
  drum(rocket, shell, 4.5, 0.85, 0.85, 8);
  drum(rocket, steel, 6.5, 0.87, 0.87, 0.65);
  drum(rocket, gold, 8.48, 0.87, 0.87, 0.16);
  drum(rocket, shell, 9.7, 0.06, 0.85, 2.4);
  for (const z of [-1.14, 0, 1.14]) {
    const booster = put(rocket, new T.Group(), 0, 0, z);
    if (z) {
      drum(booster, shell, 2.4, 0.38, 0.38, 4);
      drum(booster, gold, 4.98, 0.02, 0.38, 1.2);
    }
    drum(booster, steel, 0.3, 0.23, 0.4, 0.6);
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12;
    const seam = box(rocket, steel, 0, 0, 0, 0.055, 4.8, 0.035);
    polar(seam.position, a, 0.85, 3.1);
    seam.rotation.y = Math.PI / 2 - a;
    const hatch = box(rocket, j % 2 ? steel : cyan, 0, 0, 0, 0.18, 0.29, 0.04);
    polar(hatch.position, a, 0.85, 7.7);
    hatch.rotation.y = Math.PI / 2 - a;
  }
  for (const y of [0.88, 5.5, 6.9, 8.2]) drum(rocket, steel, y, 0.873, 0.873, 0.08);
  bakeStatic(rocket);
  const plume = put(rocket, new T.Group());
  plume.visible = false;
  for (const z of [-1.14, 0, 1.14]) {
    const jet = part(plume, new T.ConeGeometry(0.39, 4, 12), z ? gold : cyan, 0, -2, z);
    jet.rotation.x = Math.PI;
  }
  const panel = put(root, new T.Group(), -40, 4.25, 0);
  panel.rotation.y = Math.PI / 2;
  panel.visible = false;
  box(panel, steel, 0, 0, 0, 3.5, 0.54, 0.12);
  const green = box(panel, light('#32eea2'), 0, 0, 0.07, 0.96, 0.27, 0.04);
  const needle = box(panel, light('#ffffff'), 0, 0, 0.12, 0.065, 0.45, 0.045);
  const lamps = [-1, 0, 1].map((x) => box(panel, cyan, x * 0.34, -0.38, 0, 0.27, 0.09, 0.1));
  return () => {
    let locks = 0,
      start = null,
      last = -1;
    panel.visible = true;
    lamps.forEach((m) => (m.visible = false));
    return {
      hint: '指针进入绿区时互动 · 校准 0/3',
      update({ t, action, eye, target, cue, hint }) {
        eye.set(-34, 5, 0);
        target.set(-46, 7.5, 0);
        if (start === null) {
          const cycle = Math.floor(t);
          needle.position.x = 1.58 * Math.cos(Math.PI * t);
          green.scale.x = 1 - locks * 0.15;
          if (action && cycle !== last) {
            last = cycle;
            if (Math.abs(needle.position.x) > 0.48 * green.scale.x) {
              cue('rumble');
              hint('本次校准错过 · 等下次过线');
            } else {
              lamps[locks++].visible = true;
              cue('servo');
              hint(locks === 3 ? '校准完成 · 点火' : '校准 ' + locks + '/3 · 等待下一次过线');
              if (locks === 3) {
                start = t;
                panel.visible = false;
                cue('rumble');
              }
            }
          }
          return;
        }
        const u = t - start,
          lift = 2.4 * u * u;
        rocket.position.y = 2.4 + lift;
        plume.visible = true;
        plume.scale.y = Math.min(0.14 + lift / 4, 1.6) * (0.94 + 0.06 * Math.sin(66 * u));
        eye.set(-34 + u * 3, 5 + lift * 0.84, Math.sin(u * 0.7) * 10);
        target.set(-46, 7.5 + lift, 0);
        return u > 6;
      },
      stop() {
        panel.visible = plume.visible = false;
        rocket.position.y = 2.4;
      },
    };
  };
}
