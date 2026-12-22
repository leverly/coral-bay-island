import * as THREE from 'three';
import { M, uniqueMat, bakeStatic, cylBetween } from '../../shared/island-kit/kit.js';
import { height } from './terrain.js';
import { nearTrail, part, box, gold, ice, slate, ivory, warm } from './paths.js';

const V = THREE.Vector3,
  tau = Math.PI * 2;
const { smoothstep, clamp, damp } = THREE.MathUtils;
function base(ctx, key, offset = 4) {
  const project = ctx.find('dream_' + key);
  const g = new THREE.Group();
  g.name = project.key;
  g.position.set(project.x, height(project.x, project.z), project.z - offset);
  ctx.root.add(g);
  return g;
}
function lathe(g, m, points, y = 0) {
  return part(
    g,
    new THREE.LatheGeometry(
      points.map(([r, h]) => new THREE.Vector2(r, h)),
      24,
    ),
    m,
    0,
    y,
  );
}
function mushroom(g, mat, rng) {
  lathe(g, ivory, [
    [0.3, -0.74],
    [0.35, 0.17],
    [0.23, 0.61],
    [0.16, 0.82],
    [0.19, 1.3],
    [0.28, 1.57],
  ]);
  lathe(g, mat, [
    [0, 1.27],
    [0.58, 1.36],
    [1, 1.56],
    [1.065, 1.64],
    [0.89, 1.92],
    [0.61, 2.17],
    [0.32, 2.31],
    [0, 2.34],
  ]);
  part(g, new THREE.TorusGeometry(1.04, 0.039, 6, 32), ice, 0, 1.61).rotation.x = Math.PI / 2;
  for (let k = 0; k < 13; k++) {
    const a = (tau * k) / 13,
      r = k % 2 ? 0.88 : 0.55;
    const spot = part(
      g,
      new THREE.SphereGeometry(rng.range(0.063, 0.145), 8, 6),
      warm,
      r * Math.sin(a),
      k % 2 ? 1.93 : 2.21,
      r * Math.cos(a),
    );
    spot.scale.y = 0.54;
  }
  bakeStatic(g);
}
function echoes(ctx) {
  const valley = base(ctx, 'echo'),
    { rng, colliders, experiences } = ctx;
  const mushrooms = [];
  for (const [i, color] of ['#f65c99', '#6bdfe4', '#ffb349'].entries()) {
    const mat = uniqueMat(color, { emissive: color, emissiveIntensity: 0.1, roughness: 0.33 });
    const g = new THREE.Group();
    g.position.set((i - 1) * 2.57, 0, i === 1 ? -0.5 : 0.12);
    valley.add(g);
    mushroom(g, mat, rng);
    const star = part(g, new THREE.OctahedronGeometry(0.226), warm, 0, 2.91);
    star.visible = false;
    mushrooms.push({ mat, g, star });
    colliders.push({ t: 'c', x: valley.position.x + g.position.x, z: valley.position.z + g.position.z, r: 0.48 });
  }
  const grove = new THREE.Group();
  ctx.root.add(grove);
  for (let i = 0; i < 25; i++) {
    const a = (tau * i) / 25,
      d = rng.range(6, 11);
    const x = valley.position.x + Math.cos(a) * d,
      z = valley.position.z + Math.sin(a) * d;
    if (z > -46 || nearTrail(x, z, 2.85)) continue;
    const g = new THREE.Group();
    g.position.set(x, height(x, z), z);
    g.scale.setScalar(rng.range(0.5, 2.18));
    mushroom(g, M(rng.pick(['#9448bd', '#6c9bd9', '#d870ce'])), rng);
    grove.add(g);
    colliders.push({ t: 'c', x, z, r: g.scale.x * 0.32 });
  }
  bakeStatic(grove);
  const notes = [0, 3, 6],
    names = ['左', '中', '右'];
  function light(j) {
    mushrooms.forEach(({ mat, g, star }, i) => {
      const on = i === j;
      star.visible = on;
      g.scale.y = on ? 1.16 : 1;
      mat.emissiveIntensity = on ? 1.9 : 0.09;
    });
  }
  experiences.dream_echo = () => {
    const scores = [
      [0, 2, 1],
      [1, 0, 2, 1],
    ];
    let bar = 0,
      step = 0,
      playing = false,
      start = -1,
      next = 0,
      last = -1,
      flash = 0;
    const demo = (t, hint) => {
      playing = true;
      step = 0;
      start = t;
      next = 0;
      hint('听第 ' + (bar + 1) + ' 段 · 留意星光顺序');
    };
    return {
      hint: '互动试听，按亮起顺序弹奏左、中、右三朵蘑菇',
      update({ dt, t, action, eye, target, up, left, right, hint, cue }) {
        eye.set(0, 1.78, 5.32).add(valley.position);
        target.set(0, 1.52, 0).add(valley.position);
        flash -= dt;
        if (flash <= 0) light(-1);
        const key = up ? 1 : left ? 0 : right ? 2 : -1;
        const score = scores[bar];
        if (!score) return t - start > 1.65;
        if (action && !playing) demo(t, hint);
        if (playing) {
          if (next < score.length && t - start >= 0.56 * next) {
            const i = score[next++];
            light(i);
            flash = 0.4;
            cue('harp', notes[i]);
          }
          if (t - start > 0.56 * score.length) {
            playing = false;
            hint('轮到你了 · ' + score.map((i) => names[i]).join(' → '));
          }
        } else if (start >= 0 && key >= 0 && last !== key) {
          if (key !== score[step]) {
            cue('pulse');
            demo(t + 0.4, hint);
          } else {
            flash = 0.38;
            light(key);
            cue('harp', notes[key]);
            step++;
            if (step === score.length) {
              bar++;
              if (bar === scores.length) {
                hint('回声合奏完成');
                cue('chime');
                start = t;
              } else demo(t + 0.76, hint);
            }
          }
        }
        last = key;
        return false;
      },
      stop: () => light(-1),
    };
  };
}

function mill(ctx) {
  const g = base(ctx, 'mill');
  const sails = new THREE.Group();
  const top = new THREE.Group();
  top.position.y = 5.86;
  g.add(top);
  const linen = M('#faaf87', { side: THREE.DoubleSide }),
    trim = M('#683770');
  lathe(g, ivory, [
    [2, -2],
    [2.2, 0.2],
    [2, 0.48],
    [1.33, 5.1],
    [1.42, 5.35],
    [0, 5.36],
  ]);
  for (const [r, y] of [
    [2.1, 0.41],
    [1.83, 2.3],
    [1.65, 4.7],
  ])
    part(g, new THREE.CylinderGeometry(r, r, 0.19, 32), slate, 0, y);
  for (let i = 0; i < 10; i++) {
    const w = new THREE.Group();
    w.rotation.y = (i * tau) / 10;
    g.add(w);
    box(w, slate, 0, 3.26, 1.656, 0.48, 1.04, 0.25);
    box(w, warm, 0, 3.26, 1.79, 0.32, 0.82, 0.04);
  }
  box(g, slate, 0, 1.03, 2, 0.86, 2.06, 0.18);
  part(top, new THREE.CylinderGeometry(1.67, 1.55, 1.44, 20), trim);
  part(top, new THREE.ConeGeometry(2, 2.8, 24), slate, 0, 2);
  part(top, new THREE.OctahedronGeometry(0.28), warm, 0, 3.52);
  top.add(sails);
  sails.position.z = 1.83;
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.Group();
    sails.add(blade);
    blade.rotation.z = (tau * i) / 6;
    box(blade, gold, 0, 2.32, 0, 0.099, 4.86, 0.113);
    const sheet = part(blade, new THREE.PlaneGeometry(0.99, 3.49), linen, 0.48, 2.9);
    sheet.rotation.y = -0.12;
    for (let j = 0; j < 6; j++) box(blade, trim, 0.472, 1.18 + 0.695 * j, 0.067, 1.014, 0.046, 0.049);
  }
  part(sails, new THREE.SphereGeometry(0.42, 18, 12), gold);
  bakeStatic(sails);
  bakeStatic(top, { except: [sails] });
  const lamps = [];
  for (let i = 0; i < 4; i++) {
    const x = i * 1.11 - 1.665;
    const m = uniqueMat('#5b4852', { emissive: '#ffd94b' });
    const bulb = part(g, new THREE.OctahedronGeometry(0.25), m, x, 1.62, 2.33);
    bulb.scale.y = 1.5;
    part(g, new THREE.CylinderGeometry(0.034, 0.06, 1.67, 6), gold, x, 0.7, 2.33);
    lamps.push(m);
  }
  bakeStatic(g, { except: [top] });
  ctx.colliders.push({ t: 'c', x: g.position.x, z: g.position.z, r: 2.32 });
  let active = false;
  ctx.updatables.push((t, dt) => {
    if (!active) sails.rotation.z -= 0.17 * (dt || 0);
  });
  function reset() {
    active = false;
    top.rotation.y = 0;
    lamps.forEach((m) => (m.emissiveIntensity = 0));
  }
  reset();
  ctx.experiences.dream_mill = () => {
    let angle = -1.1,
      spin = 0,
      power = 0,
      last = -1,
      end = 0;
    return {
      hint: '向右调整风车，正对你时保持，集满四盏灯再互动',
      update({ dt, action, left, right, eye, target, hint, cue }) {
        active = true;
        if (!end) angle = clamp(angle + (Number(right) - Number(left)) * dt, -1.3, 1.3);
        top.rotation.y = angle;
        const aligned = Math.abs(angle) < 0.25;
        spin = damp(spin, end ? 3.35 : aligned ? 2.04 : 0.19, 2, dt);
        sails.rotation.z -= spin * dt;
        power = clamp(power + (aligned ? 1 : -0.6) * dt, 0, 2);
        const n = Math.floor(2 * power);
        lamps.forEach((m, i) => (m.emissiveIntensity = i < n ? 2.3 : 0));
        if (!end && n !== last) {
          if (n > last && n > 0) cue('harp', n);
          last = n;
          hint(
            n === 4
              ? '风力已满 · 互动送风'
              : aligned
                ? '稳住风向 · ' + n + '/4'
                : angle < 0
                  ? '向右转动风车'
                  : '向左转动风车',
          );
        }
        if (!end && n === 4 && action) {
          cue('air');
          end = dt;
          hint('风帆全速旋转');
        }
        if (end) end += dt;
        eye.set(0, 2.29, 10.3).add(g.position);
        target.set(0, 5.08, 0).add(g.position);
        return end > 2.1;
      },
      stop: reset,
    };
  };
}

function bloom(ctx) {
  const g = base(ctx, 'bloom'),
    flowers = [];
  const bed = new THREE.Group();
  g.add(bed);
  const colors = ['#e98def', '#e7bbff', '#ffbd64', '#69fff0', '#ffd2ee'];
  for (let j = 0; j < 220; j++) {
    const x = ctx.rng.range(-5.2, 5.2),
      z = ctx.rng.range(-5.6, 1.94);
    if (nearTrail(g.position.x + x, g.position.z + z, 1.33)) continue;
    const y = height(g.position.x + x, g.position.z + z) - g.position.y;
    const h = ctx.rng.range(0.21, 0.79);
    part(bed, new THREE.CylinderGeometry(0.013, 0.023, h + 0.12, 4), M('#37716e'), x, y + h / 2 - 0.06, z);
    const m = M(colors[j % 5], { emissive: colors[j % 5], emissiveIntensity: 0.35 });
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      const petal = part(
        bed,
        new THREE.SphereGeometry(0.096, 5, 3),
        m,
        x + 0.068 * Math.sin(a),
        y + h,
        z + 0.068 * Math.cos(a),
      );
      petal.scale.set(0.55, 0.4, 1.1);
      petal.rotation.set(-0.46, a, 0, 'YXZ');
    }
  }
  bakeStatic(bed);
  for (const [i, [x, y, color]] of [
    [-2.4, 1.38, '#ff69bc'],
    [0, 3.37, '#8863ee'],
    [2.4, 1.38, '#ff9876'],
  ].entries()) {
    const stem = M('#28988a'),
      bowl = new THREE.Group();
    bowl.position.set(x, y, 0);
    bowl.rotation.x = -0.23;
    g.add(bowl);
    part(g, new THREE.CylinderGeometry(0.05, 0.096, y + 0.5, 9), stem, x, y / 2 - 0.25);
    for (let k = 0; k < 3; k++) {
      const s = k % 2 ? 1 : -1;
      const leaf = part(g, new THREE.SphereGeometry(1, 12, 6), stem, x + s * 0.29, y * (0.18 + 0.14 * k), 0);
      leaf.scale.set(0.49, 0.133, 0.07);
      leaf.rotation.z = s * 0.59;
    }
    const petalMat = M(color, { emissive: color, emissiveIntensity: 0.31, side: THREE.DoubleSide });
    // 凹面花瓣从蕊心逐片向外折，轴向朝向赏花者。
    const geo = new THREE.PlaneGeometry(1, 1, 8, 12),
      pos = geo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const u = pos.getX(j),
        v = pos.getY(j) + 0.5;
      pos.setXYZ(j, u * 0.69 * Math.sin(Math.PI * v) ** 0.58, v * 0.98, 0.16 * Math.sin(v * 4.5) - u * u * 0.23);
    }
    geo.computeVertexNormals();
    const petals = new THREE.InstancedMesh(geo, petalMat, 10);
    bowl.add(petals);
    part(bowl, new THREE.SphereGeometry(0.23, 16, 10), warm, 0, 0, 0.09);
    const halo = part(bowl, new THREE.TorusGeometry(0.65, 0.019, 6, 48), ice, 0, 0, 0.48);
    flowers.push({ x, y, petals, halo });
    ctx.colliders.push({ t: 'c', x: g.position.x + x, z: g.position.z, r: 0.15 });
  }
  const bug = new THREE.Group();
  g.add(bug);
  part(bug, new THREE.SphereGeometry(0.05, 12, 6), slate).scale.set(1, 3, 0.89);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    bug.add(w);
    wings.push(w);
    for (const [y, r] of [
      [0.092, 0.197],
      [-0.091, 0.138],
    ]) {
      const wing = part(
        w,
        new THREE.SphereGeometry(1, 12, 7),
        M('#36cfff', { emissive: '#218ce5', emissiveIntensity: 0.42 }),
        s * r,
        y,
        0,
      );
      wing.scale.set(r * 1.13, r * 0.68, 0.026);
      wing.rotation.z = s * y * 5.5;
      part(w, new THREE.SphereGeometry(0.046, 8, 6), warm, s * r * 1.5, y * 1.4, 0.021);
    }
  }
  ctx.updatables.push((t) => wings.forEach((w, i) => (w.rotation.y = (i ? 1 : -1) * Math.sin(t * 18) * 1.07)));
  bakeStatic(g, { except: [bug, ...flowers.map((f) => f.halo)] });
  const spin = new THREE.Matrix4(),
    tilt = new THREE.Matrix4();
  function pose(step, hold) {
    flowers.forEach(({ petals, halo }, i) => {
      const open = step > i ? 1 : step === i ? hold : 0;
      halo.visible = i === step;
      halo.scale.setScalar(1 - 0.48 * open);
      for (let j = 0; j < 10; j++) {
        spin.makeRotationZ((j * tau) / 10);
        tilt.makeRotationX((1 - open) * 1.12 - 0.09 * (j % 2));
        petals.setMatrixAt(j, spin.multiply(tilt));
      }
      petals.instanceMatrix.needsUpdate = true;
      petals.computeBoundingSphere();
    });
  }
  const reset = () => {
    bug.position.set(0, 1.38, 0.89);
    pose(0, 0);
  };
  reset();
  ctx.experiences.dream_bloom = () => {
    let step = 0,
      hold = 0,
      end = 0;
    return {
      hint: '将蓝蝶移入发光花环，停留至星花绽放',
      update({ dt, t, left, right, up, down, hint, cue, eye, target }) {
        const p = bug.position;
        if (step < 3) {
          p.x = clamp(p.x + (Number(right) - Number(left)) * dt * 2.4, -3.5, 3.5);
          p.y = clamp(p.y + (Number(up) - Number(down)) * dt * 2, 0.42, 4.51);
          p.z = 0.91 + 0.081 * Math.sin(t * 4);
          const f = flowers[step];
          hold = clamp(hold + (Math.hypot(p.x - f.x, p.y - f.y) < 0.58 ? 1.64 : -3) * dt, 0, 1);
          if (hold === 1) {
            step++;
            cue('harp', step * 2);
            hint('星花绽放 · ' + step + '/3');
            hold = 0;
          }
          pose(step, hold);
        } else {
          end += dt;
          p.y += dt * 0.8;
          p.x -= dt * 1.33;
        }
        eye.set(0, 2.13, 6.3).add(g.position);
        target.set(0, 2.16, 0).add(g.position);
        return end > 1.72;
      },
      stop: reset,
    };
  };
}

export function buildMagic(ctx) {
  echoes(ctx);
  mill(ctx);
  bloom(ctx);
}
