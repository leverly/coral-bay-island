import * as THREE from 'three';
import { M, bakeStatic, cylBetween, canvasTex } from '../../shared/island-kit/kit.js';
import { createRng } from '../../shared/core/rng.js';
import { height } from './terrain.js';

const V = THREE.Vector3;
const tau = 2 * Math.PI;
const { damp, clamp, smoothstep } = THREE.MathUtils;
function rod(g, a, b, r, mat) {
  g.add(cylBetween(new V(...a), new V(...b), r, r, mat, 7));
}
function site(ctx, key) {
  const p = ctx.projects.find((p) => p.key === key);
  const g = new THREE.Group();
  g.name = key;
  g.position.set(p.x, height(p.x, p.z), p.z);
  ctx.root.add(g);
  return g;
}

// 保持视线稳定，放箭后以发射时的方向计算抛物线，在靶平面判定落点。
function archery(ctx) {
  const { m, part, block, experiences, colliders, rect, paperLantern } = ctx;
  const g = site(ctx, 'cloudveil_archery');
  const scenery = new THREE.Group();
  g.add(scenery);
  const rings = [],
    paint = M('#b42f23'),
    paper = M('#fff2d5');
  const lit = M('#ffbc48', { emissive: '#ff7219', emissiveIntensity: 1.45 });
  const targets = [-2.7, 0, 2.7];
  for (const x of targets) {
    block(scenery, m.timber, x, 0.77, -10.21, 0.18, 2.3, 0.18);
    for (const s of [-1, 1]) rod(scenery, [x, 0.97, -10.16], [x + s * 0.65, -0.1, -9.7], 0.06, m.dark);
    for (let j = 0; j < 5; j++) {
      const disc = part(
        scenery,
        new THREE.CylinderGeometry(0.92 - j * 0.181, 0.92 - j * 0.181, j ? 0.014 : 0.19, 48),
        [m.dark, paper, paint, m.cream, paint][j],
        x,
        1.66,
        -10.1 + j * 0.018 + (j ? 0.1 : 0),
      );
      disc.rotation.x = Math.PI / 2;
    }
    rings.push(part(g, new THREE.TorusGeometry(0.946, 0.058, 8, 46), m.bronze, x, 1.66, -10));
    colliders.push(rect(x + 42, -54, 1, 0.58));
  }
  for (const s of [-1, 1]) {
    block(scenery, m.red, s * 4.47, 1.79, -10.33, 0.15, 4.8, 0.15);
    block(scenery, m.bronze, 4.46 * s, 4.02, -10.33, 0.83, 0.08, 0.09);
    paperLantern(scenery, m, m.scarlet, s * 4.46, 3.55, -10.33, 0.2, 0.26);
    for (let j = 0; j < 6; j++) {
      const x = s * (4.48 + (0.57 * j) / 6);
      block(scenery, m.red, x, 2.57, -10.38 + Math.sin(j) * 0.09, 0.108, 1.62, 0.04);
    }
  }
  for (let i = -8; i <= 8; i++) block(scenery, i % 3 ? m.timber : m.red, i * 0.55, 1.03, -11.13, 0.527, 2.98, 0.18);
  colliders.push(rect(42, -55.13, 4.8, 0.22));
  bakeStatic(scenery);
  const bow = new THREE.Group();
  g.add(bow);
  const wood = M('#702417');
  const arc = new THREE.CatmullRomCurve3(
    [
      [-0.18, -0.7, -0.56],
      [-0.14, -0.58, -0.52],
      [-0.085, -0.38, -0.66],
      [0, 0, -0.71],
      [0.085, 0.38, -0.66],
      [0.14, 0.58, -0.52],
      [0.18, 0.7, -0.56],
    ].map((a) => new V(...a)),
  );
  part(bow, new THREE.TubeGeometry(arc, 34, 0.018, 9), wood, 0, 0, 0);
  for (const s of [-1, 1]) {
    rod(bow, [s * 0.18, s * 0.7, -0.56], [0.022, 0.012, -0.2], 0.002, paper);
    rod(bow, [s * 0.011, s * 0.05, -0.71], [s * 0.028, s * 0.13, -0.71], 0.022, m.bronze);
  }
  const cross = part(bow, new THREE.TorusGeometry(0.022, 0.002, 7, 24), lit, 0.079, 0.084, -0.783);
  rod(bow, [0.005, 0.036, -0.715], [0.064, 0.067, -0.78], 0.004, m.bronze);
  block(bow, paint, cross.position.x, cross.position.y, -0.782, 0.004, 0.004, 0.004);
  bakeStatic(bow);
  const arrows = targets.map(() => {
    const a = new THREE.Group();
    g.add(a);
    rod(a, [0, 0, 0.78], [0, 0, 0], 0.008, m.timber);
    part(a, new THREE.ConeGeometry(0.024, 0.097, 7), m.bronze, 0, 0, -0.035).rotation.x = -Math.PI / 2;
    block(a, paint, 0, 0, 0.66, 0.006, 0.057, 0.15);
    bakeStatic(a);
    return a;
  });
  function reset() {
    bow.visible = false; windFlag.visible = false;
    arrows.forEach((a) => {
      a.visible = false;
    });
    rings.forEach((r) => {
      r.material = m.bronze;
    });
  }
  const windFlag=block(g,paint,0,2.98,-9.84,.48,.115,.065);
  reset();
  experiences.cloudveil_archery = () => {
    let aim = 0,
      step = 0,
      flight = -1,
      end = 0,
      shot = 0, wind = 0, elapsed = 0;
    bow.visible = true;
    return {
      hint: '瞄准金环 · 后两箭有侧风，看风向提前修正',
      get gauge() {
        const d = windFlag.position.x;
        const drift = step && step < 3 && Math.abs(d) >= .05
          ? `风偏 ${d < 0 ? '←' : '→'} ${Math.abs(d).toFixed(1)} m` : '风静';
        return `命中 ${step}/3   ·   ${drift}`;
      },
      update({ dt, eye, target, action, left, right, cue, hint }) {
        eye.set(0, 1.66, 0).add(g.position);
        target.set(0, 1.66, -10).add(g.position);
        if (step === 3) {
          end += dt;
          return end > 1.5;
        }
        // 风从举弓时开始计算，进场动画或阅读提示的时间不影响校准。
        if (elapsed || left || right || action) elapsed += dt;
        const gust = 0.55 * step * Math.sin(elapsed * 2.4 + 0.55);
        const offset = 3.05*(Number(right)-Number(left));
        aim = damp(aim, offset, 4.65, dt);
        if (step && flight<0) {
          const span=Math.round(gust*10);
          windFlag.position.x=gust;
          windFlag.rotation.z=gust*.42;
          windFlag.visible=Math.abs(span)>0;
        }
        bow.position.set(-0.079, 1.576, 0);
        bow.rotation.y = -Math.atan(aim / 10);
        rings[step].material = lit;
        const arrow = arrows[step];
        arrow.visible = true;
        if (action && flight < 0) {
          flight = 0;
          shot = aim; wind=gust;
          cue('air');
        }
        if (flight < 0) {
          arrow.position.set(aim * 0.0995, 1.57, -0.995);
          arrow.rotation.y = bow.rotation.y;
          arrow.rotation.x = 0.056;
        } else {
          flight = Math.min(1, flight + dt / 0.46);
          const u = flight;
          arrow.position.set(shot*(.0995+.9005*u)+wind*u*u,
            1.57+.09*u+.5*9.81*.46**2*u*(1-u), -.995-8.925*u);
          arrow.rotation.y = -Math.atan((.9005*shot + 2*wind*u)/8.925);
          arrow.rotation.x = 0.085 * (1 - 2 * u);
          if (u >= 1) {
            if (Math.abs(shot+wind-targets[step]) < .8-.1*step) {
              rings[step].material = m.cream;
              step++;
              cue('gong');
              hint(['', '命中，松手瞄中靶', '再中，向右瞄准', '三箭皆中'][step]);
            } else {
              cue('clay');
              hint(shot+wind>targets[step]?'偏右 · 等红标左移或向左修正':'偏左 · 等红标右移或向右修正');
            }
            flight = -1;
          }
        }
        return false;
      },
      stop: reset,
    };
  };
}

function observatory(ctx) {
  const { m, part, block, experiences, colliders, rect } = ctx;
  const g = site(ctx, 'cloudveil_stars'),
    rng = createRng(517);
  const device = new THREE.Group();
  device.position.set(0, 2.32, -3.5);
  g.add(device);
  colliders.push(rect(-39, -48.5, 2.41, 1.33));
  const base = new THREE.Group();
  device.add(base);
  part(base, new THREE.CylinderGeometry(1.92, 2.17, 0.68, 16), m.masonry, 0, -2.18, 0);
  for (const s of [-1, 1]) {
    block(base, m.dark, s * 1.57, -1.04, 0, 0.23, 1.86, 0.33);
    part(base, new THREE.SphereGeometry(0.19, 16, 12), m.bronze, s * 1.57, 0, 0);
  }
  const stars = canvasTex('cv-celestial-atlas', 768, 768, (c, w, h) => {
    const grad = c.createRadialGradient(312, 262, 5, 384, 384, 540);
    grad.addColorStop(0, '#17688a');
    grad.addColorStop(0.56, '#102741');
    grad.addColorStop(1, '#0b1527');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff9cc';
    for (let i = 0; i < 960; i++) {
      const r = rng.range(0.37, 2.14);
      c.globalAlpha = rng.range(0.38, 1);
      c.beginPath();
      c.arc(rng() * w, rng() * h, r, 0, tau);
      c.fill();
    }
    c.globalAlpha = 0.72;
    c.strokeStyle = '#77bed7';
    c.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) {
      c.beginPath();
      c.arc(384, 384, 41 * i + 19, 0, tau);
      c.stroke();
    }
    c.font = 'bold 29px serif';
    c.textAlign = 'center';
    for (let i = 0; i < 12; i++) {
      c.fillText(
        '子丑寅卯辰巳午未申酉戌亥'[i],
        384 + 313 * Math.sin((i * tau) / 12),
        392 - 313 * Math.cos((i * tau) / 12),
      );
    }
  });
  part(base, new THREE.CircleGeometry(1.52, 96), new THREE.MeshBasicMaterial({ map: stars }), 0, 0, -0.061);
  part(base, new THREE.TorusGeometry(1.55, 0.068, 10, 80), m.bronze, 0, 0, 0);
  for (let i = 0; i < 60; i++) {
    const a = (i * tau) / 60;
    block(base, m.cream, 1.43 * Math.sin(a), 1.43 * Math.cos(a), 0, 0.009, i % 5 ? 0.048 : 0.115, 0.014).rotation.z =
      -a;
  }
  const gold = M('#ffce74', { emissive: '#ff9528', emissiveIntensity: 1.8 });
  const lock = M('#b7f9fb', { emissive: '#47ccda', emissiveIntensity: 1.2 });
  const rings = [1.1, 0.83, 0.58].map((r, i) => {
    const g = new THREE.Group();
    device.add(g);
    g.position.z = 0.08 + i * 0.091;
    part(g, new THREE.TorusGeometry(r, 0.024, 10, 80), m.bronze, 0, 0, 0);
    const needle = part(g, new THREE.OctahedronGeometry(0.088), gold, 0, r, 0);
    needle.scale.y = 1.35;
    block(g, m.bronze, 0, r * 0.78, 0, 0.025, r * 0.39, 0.028);
    part(base, new THREE.TorusGeometry(0.102, 0.012, 8, 24), m.cream, 0, r, 0.39);
    return { g, needle };
  });
  const constellation = new THREE.Group();
  device.add(constellation);
  const dots = [
    [-0.372, 0.053],
    [-0.219, 0.15],
    [-0.12, 0.111],
    [0.01, 0.013],
    [0.066, -0.165],
    [0.285, -0.19],
    [0.352, -0.017],
    [0.01, 0.013],
  ];
  dots.forEach(([x, y], i) => {
    if (i < 7) part(constellation, new THREE.SphereGeometry(0.03, 10, 6), gold, x, y, 0.31);
    if (i) rod(constellation, [...dots[i - 1], 0.31], [x, y, 0.31], 0.006, lock);
  });
  bakeStatic(base);
  bakeStatic(constellation);
  const reset = () => {
    rings.forEach(({ g, needle }, i) => {
      g.rotation.z = 1.6 + i * 1.76;
      needle.material = i ? m.bronze : gold;
    });
    constellation.visible = false;
  };
  reset();
  experiences.cloudveil_stars = () => {
    let step = 0,
      angle = 1.6,
      end = 0,
      running = false;
    return {
      hint: '互动启动，金针进入顶部圆标时再按，依次锁定三环',
      update({ dt, eye, target, action, cue, hint }) {
        eye.set(0, 2.31, -0.19).add(g.position);
        target.copy(device.position).add(g.position);
        if (step === 3) {
          end += dt;
          return end > 2;
        }
        if (!running) {
          if (action) {
            running = true;
            cue('harp', 0);
          }
          return false;
        }
        const { g: wheel, needle } = rings[step];
        needle.material = gold;
        angle -= dt * (1.2 + 0.19 * step);
        wheel.rotation.z = angle;
        if (action) {
          if (Math.cos(angle) > 0.887) {
            wheel.rotation.z = 0;
            needle.material = lock;
            step++;
            cue('harp', step * 2);
            hint(step === 3 ? '北斗七星已点亮' : '已锁定 ' + step + ' / 3 环');
            if (step === 3) constellation.visible = true;
            else angle = 1.6 * (1.2 + 0.19 * step);
          } else hint('等金针转到正上方再互动');
        }
        return false;
      },
      stop: reset,
    };
  };
}

// 纸鸢绕系线点倾侧，两条飘带从燕尾向下延伸，收放和横移都影响目标判定。
function kite(ctx) {
  const { m, block, part, experiences, colliders, circle } = ctx;
  const g = site(ctx, 'cloudveil_kite');
  const bird = new THREE.Group();
  g.add(bird);
  const blue = M('#134354', { side: THREE.DoubleSide }),
    red = M('#d43923', { side: THREE.DoubleSide });
  const gold = M('#ffcc57', { side: THREE.DoubleSide, emissive: '#c48d14', emissiveIntensity: 0.46 });
  function paper(points, mat, z) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    part(bird, new THREE.ShapeGeometry(shape), mat, 0, 0, z);
  }
  for (const s of [-1, 1]) {
    const wing = (points, mat, z) =>
      paper(
        points.map(([x, y]) => [x * s, y]),
        mat,
        z,
      );
    wing(
      [
        [0, 0.29],
        [0.53, 0.55],
        [1.8, 0.88],
        [1.36, 0.02],
        [0.66, -0.32],
        [0, -0.16],
      ],
      blue,
      0,
    );
    wing(
      [
        [0.12, 0.23],
        [0.58, 0.48],
        [1.68, 0.79],
        [1.27, 0.11],
        [0.62, -0.22],
        [0.19, -0.14],
      ],
      gold,
      0.016,
    );
    wing(
      [
        [0.4, 0.15],
        [0.77, 0.42],
        [1.52, 0.72],
        [1.17, 0.14],
        [0.76, -0.11],
      ],
      red,
      0.03,
    );
    wing(
      [
        [0, 0.1],
        [0.14, -0.02],
        [0.92, -1.05],
        [0.18, -0.75],
        [0, -0.45],
      ],
      blue,
      0.04,
    );
    wing(
      [
        [0.08, -0.25],
        [0.68, -0.9],
        [0.22, -0.68],
      ],
      red,
      0.05,
    );
    for (let j = 0; j < 3; j++) {
      const a = part(
        bird,
        new THREE.CircleGeometry(0.093 - j * 0.027, 14),
        j === 1 ? gold : blue,
        s * (0.78 + 0.19 * j),
        0.19 + 0.103 * j,
        0.058,
      );
      a.scale.y = 1.63;
      a.rotation.z = -s * 0.8;
    }
    rod(bird, [0, 0.18, 0.071], [1.78 * s, 0.88, 0.07], 0.013, m.timber);
    rod(bird, [0.85 * s, 0.51, 0.07], [0, 0, 0.61], 0.008, m.cream);
  }
  part(bird, new THREE.SphereGeometry(0.257, 14, 9), red, 0, 0.27, 0.05).scale.set(1, 1.91, 0.53);
  for (const s of [-1, 1]) {
    part(bird, new THREE.SphereGeometry(0.07, 10, 7), m.cream, s * 0.115, 0.493, 0.154);
    part(bird, new THREE.SphereGeometry(0.039, 8, 6), blue, s * 0.115, 0.49, 0.212);
  }
  bakeStatic(bird);
  const tails = [-1, 1].map((s) => {
    const tail = part(bird, new THREE.PlaneGeometry(0.077, 1, 1, 24), red, 0, 0, 0);
    tail.frustumCulled = false;
    return { s, tail };
  });
  for (const s of [-1, 1]) {
    block(g, m.red, s * 4, 1.53, -3.35, 0.11, 4.18, 0.11);
    block(g, m.bronze, s * 4, 3.61, -3.35, 0.65, 0.059, 0.065);
    for (let i = 0; i < 4; i++) block(g, i % 2 ? gold : red, s * 4, 3.37 - 0.44 * i, -3.35, 0.46, 0.45, 0.035);
    colliders.push(circle(18 + 4 * s, 56.65, 0.17));
  }
  const spool = new THREE.Group();
  g.add(spool);
  spool.position.set(0.28, 1.49, -0.69);
  for (const x of [-0.079, 0.079])
    part(spool, new THREE.CylinderGeometry(0.119, 0.119, 0.02, 14), m.red, x, 0, 0).rotation.z = Math.PI / 2;
  part(spool, new THREE.CylinderGeometry(0.066, 0.066, 0.15, 18), m.cream, 0, 0, 0).rotation.z = Math.PI / 2;
  rod(spool, [-0.168, 0, 0], [0.168, 0, 0], 0.012, m.bronze);
  rod(spool, [0.102, 0.08, 0], [0.17, 0.08, 0], 0.013, m.timber);
  bakeStatic(spool);
  const cord = part(g, new THREE.CylinderGeometry(0.007, 0.007, 1, 6), m.cream, 0, 0, 0);
  const ring = part(
    g,
    new THREE.TorusGeometry(1.46, 0.058, 8, 64),
    M('#ffbd41', { emissive: '#ff990c', emissiveIntensity: 1.6 }),
    0,
    0,
    0,
  );
  const goals = [
    [-4, 7],
    [4, 7],
    [0, 11],
  ];
  const delta = new V(),
    axis = new V(0, 1, 0),
    end = new V();
  function pose(t, x, y, bank) {
    bird.position.set(x + 0.19 * Math.sin(2 * t), y + 0.14 * Math.sin(2.6 * t), -13.8);
    bird.rotation.set(0.12 * Math.cos(3 * t), bank * 0.23, -bank * 0.35 + 0.068 * Math.sin(4 * t));
    end.set(0, 0, 0.61).applyQuaternion(bird.quaternion).add(bird.position);
    delta.subVectors(end, spool.position);
    cord.scale.y = delta.length();
    cord.position.lerpVectors(spool.position, end, 0.5);
    cord.quaternion.setFromUnitVectors(axis, delta.normalize());
    for (const { s, tail } of tails) {
      const pos = tail.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = Math.floor(i / 2) / 24;
        pos.setXYZ(
          i,
          s * (0.83 + u * 0.29) + 0.23 * u * Math.sin(t * 5 - 10 * u) - bank * u + 0.075 * (i % 2),
          -1 - u * 2.14,
          0.046 + u * 0.51 + 0.16 * u * Math.cos(11 * u - t * 5),
        );
      }
      pos.needsUpdate = true;
      tail.geometry.computeVertexNormals();
    }
  }
  const reset = () => {
    pose(0, 0, 5, 0);
    spool.visible = cord.visible = ring.visible = false;
    bird.position.set(-4, 3.5, -3.35);
  };
  reset();
  experiences.cloudveil_kite = () => {
    let started = false,
      step = 0,
      x = 0,
      y = 4,
      v = 0,
      hold = 0,
      finish = 0;
    return {
      hint: '让纸鸢停在金圈内，左右移动，上推升高、下拉降低',
      update({ action, dt, t, up, down, left, right, cue, hint, eye, target }) {
        if (action && !started) {
          started = true;
          cue('air');
        }
        if (started && step < 3) {
          v = damp(v, Number(right) - Number(left), 5, dt);
          x = clamp(x + v * dt * 4, -6, 6);
          y = clamp(y + dt * (3 * Number(up) - 3 * Number(down) + 0.56 * Math.sin(1.5 * t)), 3, 13);
          spool.rotation.x = (y - 4) * 4;
        }
        pose(t, x, y, v);
        spool.visible = cord.visible = true;
        if (step < 3) {
          const [tx, ty] = goals[step];
          ring.visible = true;
          ring.position.set(tx, ty, -14);
          const close = Math.hypot(bird.position.x - tx, bird.position.y - ty) < 1.17;
          hold = started && close ? hold + dt : 0;
          if (hold > 0.35) {
            hold = 0;
            step++;
            cue('harp', step * 2);
            hint('穿过风圈 ' + step + ' / 3');
          }
        } else {
          finish += dt;
          ring.visible = false;
        }
        eye.set(0, 1.76, 0).add(g.position);
        target.set(x * 0.32, 6.25 + (y - 4) * 0.47, -13.8).add(g.position);
        return finish > 1.5;
      },
      stop: reset,
    };
  };
}
export function buildOutings(ctx) {
  archery(ctx);
  observatory(ctx);
  kite(ctx);
}
