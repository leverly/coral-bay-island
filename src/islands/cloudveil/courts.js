import * as THREE from 'three';
import { SITES, height } from './terrain.js';
import { M, bakeStatic, canvasTex, hipRoofGeometry, addRoofDetails } from '../../shared/island-kit/kit.js';
import { weatheredRock, rockMaterial } from '../../shared/island-kit/nature.js';

const { smoothstep, clamp } = THREE.MathUtils;
const V = THREE.Vector3;
const tau = 2 * Math.PI;
function site(ctx, point) {
  const g = new THREE.Group();
  g.position.set(point.x, height(point.x, point.z), point.z);
  ctx.root.add(g);
  return g;
}

function pavilion(ctx, venue) {
  const { m, block, part, paperLantern, colliders, rect } = ctx;
  const g = new THREE.Group();
  block(g, m.masonry, 0, 0.03, 0, 6, 0.32, 3.86);
  block(g, m.timber, 0, 0.205, 0, 5.76, 0.09, 3.79);
  for (const s of [-1, 1]) {
    for (const v of [-1, 1]) {
      part(g, new THREE.CylinderGeometry(0.11, 0.13, 3.15, 10), m.red, 2.55 * s, 1.77, v * 1.53);
      block(g, m.stone, 2.55 * s, 0.37, v * 1.53, 0.38, 0.3, 0.38);
      block(g, m.bronze, 2.55 * s, 2.98, v * 1.53, 0.43, 0.13, 0.53);
    }
    block(g, m.dark, s * 2.55, 3.16, 0, 0.19, 0.24, 4.16);
    paperLantern(g, m, m.scarlet, s * 2.16, 2.48, 1.72, 0.24, 0.19);
  }
  block(g, m.white, 0, 1.68, -1.68, 5.2, 2.92, 0.17);
  block(g, m.dark, 0, 3.23, 1.54, 5.9, 0.32, 0.26);
  const roof = part(g, hipRoofGeometry(7.1, 4.86, 1.41, { ridgeRatio: 0.5, upturn: 0.37 }), m.tile, 0, 3.4, 0);
  addRoofDetails(roof, 7.1, 4.86, 1.41, m.tile, { ridgeRatio: 0.5, upturn: 0.37 });
  bakeStatic(g);
  venue.add(g);
  colliders.push(rect(venue.position.x, venue.position.z, 3, 1.94));
}

// 月洞门真正开孔，两侧门垛有独立碰撞。水院回廊较小的花窗使用同一工艺。
function moonWall(ctx, g, x, y, z, w, h, r) {
  const { m, block, part } = ctx;
  const wall = new THREE.Shape();
  wall.moveTo(-w / 2, -0.25);
  wall.lineTo(w / 2, -0.25);
  wall.lineTo(w / 2, h);
  wall.lineTo(-w / 2, h);
  wall.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, y, r, 0, tau, true);
  wall.holes.push(hole);
  part(
    g,
    new THREE.ExtrudeGeometry(wall, { depth: 0.21, bevelEnabled: false, curveSegments: 24 }),
    m.white,
    x,
    0,
    z - 0.1,
  );
  block(g, m.tile, x, h + 0.07, z, w + 0.12, 0.16, 0.59);
  for (const s of [-1, 1]) part(g, new THREE.TorusGeometry(r, 0.072, 7, 48), m.dark, x, y, z + s * 0.11);
}
function garden(ctx) {
  const { m, part, block, colliders, walkDecks, rect, experiences } = ctx;
  const p = SITES.garden,
    g = site(ctx, p);
  part(
    g,
    new THREE.CylinderGeometry(5.08, 5.1, 0.2, 64),
    M('#337873', { roughness: 0.22, metalness: 0.18 }),
    0,
    0.055,
    0,
  );
  part(g, new THREE.TorusGeometry(5.08, 0.14, 8, 64), m.stone, 0, 0.18, 0).rotation.x = Math.PI / 2;
  for (let j = 0; j < 38; j++) {
    const a = j * 2.4,
      d = 2.15 + (j % 7) * 0.39;
    const x = d * Math.cos(a),
      z = d * Math.sin(a);
    if (Math.abs(z) < 1.25) continue;
    part(
      g,
      new THREE.CircleGeometry(0.2 + (j % 4) * 0.043, 12, 0.1, 5.98),
      M('#608636'),
      x,
      0.162 + 0.003 * (j % 6),
      z,
    ).rotation.x = -Math.PI / 2;
    if (j % 3) continue;
    for (let i = 0; i < 8; i++) {
      const angle = (i * tau) / 8;
      const petal = part(
        g,
        new THREE.SphereGeometry(0.08, 7, 5),
        M('#ffadc0'),
        x + 0.11 * Math.cos(angle),
        0.29,
        z + 0.11 * Math.sin(angle),
      );
      petal.scale.y = 1.82;
      petal.rotation.z = -0.81 * Math.cos(angle);
      petal.rotation.x = 0.81 * Math.sin(angle);
    }
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.25, 1.75, 36), m.stone);
  const arc = (x) => 0.12 + 0.54 * (1 - (x / 5.6) ** 2);
  // 桥腹与石板同弧，检测板保留宽深供步行控制器读取。
  const pos = floor.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + arc(pos.getX(i)) - 0.18);
  floor.geometry.computeVertexNormals();
  g.add(floor);
  walkDecks.push({ group: g, mesh: floor, material: 'stone', heightAt: (x) => g.position.y + arc(x - p.x) });
  for (let i = -11; i <= 11; i++) {
    const x = (11.2 / 23) * i;
    block(g, m.masonry, x, arc(x) - 0.034, 0, 0.479, 0.068, 1.84).rotation.z = Math.atan((-1.08 * x) / 31.36);
    if (i % 3 === 0) for (const s of [-1, 1]) block(g, m.stone, x, arc(x) + 0.22, s * 0.84, 0.14, 0.51, 0.14);
  }
  for (const s of [-1, 1]) colliders.push(rect(p.x, p.z + s * 0.885, 5.1, 0.049));
  for (const dx of [-3, 0, 3]) {
    moonWall(ctx, g, dx, 1.69, -3.25, 3, 3, 0.99);
    for (const s of [-1, 1]) block(g, m.red, dx + 1.39 * s, 1.5, -3, 0.11, 3, 0.12);
  }
  // 三扇花窗分别框住竹、塔、梅。景物落在窗后的池岸，南面石桥可以逐一取景。
  for (const dx of [-3, 0, 3]) {
    block(g, m.masonry, dx, 0.21, -4.38, 1.94, 0.69, 1.08);
    block(g, m.stone, dx, 0.57, -4.38, 2.03, 0.09, 1.14);
  }
  for (let i = 0; i < 5; i++) {
    const x = -3.55 + i * 0.28;
    for (let j = 0; j < 6; j++) {
      part(g, new THREE.CylinderGeometry(0.043, 0.051, 0.435, 8), M('#5b8634'), x, 0.82 + j * 0.438, -4.44);
      part(g, new THREE.CylinderGeometry(0.057, 0.057, 0.033, 8), M('#a0ac5d'), x, 1.039 + j * 0.438, -4.44);
      const blade = part(
        g,
        new THREE.SphereGeometry(0.081, 7, 5),
        M(i % 2 ? '#4c8029' : '#699333'),
        x + 0.18 * Math.cos(i + j * 3),
        0.91 + j * 0.438,
        -4.31,
      );
      blade.scale.set(3.4, 0.75, 0.52);
      blade.rotation.z = Math.cos(i + j * 3) * 0.69;
    }
  }
  for (let i = 0; i < 4; i++) {
    const r = 0.77 - 0.115 * i;
    block(g, m.red, 0, 0.84 + 0.44 * i, -4.44, r, 0.41, r);
    for (const a of [-1, 1]) block(g, m.cream, r * a * 0.23, 0.84 + 0.44 * i, -4.425 + r / 2, 0.104, 0.172, 0.02);
    part(
      g,
      hipRoofGeometry(r * 1.83, r * 1.83, 0.32, { ridgeRatio: 0.23, upturn: 0.092 }),
      m.tile,
      0,
      1.028 + 0.44 * i,
      -4.44,
    );
  }
  part(g, new THREE.ConeGeometry(0.085, 0.47, 12), m.bronze, 0, 2.81, -4.44);
  const blossom = M('#eb6480');
  for (let i = 0; i < 6; i++) {
    const x = 2.2 + i * 0.31;
    const y = 1.4 + 0.54 * Math.sin(i * 2) + i * 0.16;
    const twig = new THREE.CatmullRomCurve3([
      new V(3, 0.59, -4.4),
      new V(2.83, 1.1, -4.45),
      new V(x, y, -4.4),
      new V(x + 0.21, y + 0.33, -4.5),
    ]);
    part(g, new THREE.TubeGeometry(twig, 11, 0.035, 6), m.dark, 0, 0, 0);
    for (let k = 0; k < 9; k++)
      part(
        g,
        new THREE.IcosahedronGeometry(0.117, 1),
        k % 4 ? blossom : m.cream,
        x + 0.19 * Math.sin(k * 8),
        y + 0.06 * k,
        -4.39 + 0.16 * Math.cos(k),
      );
  }
  colliders.push(rect(p.x, p.z - 3.25, 4.6, 0.22));
  bakeStatic(g, { except: [floor] });
  experiences.cloudveil_garden = () => {
    let step = 0,
      progress = 0,
      finish = 0;
    return {
      hint: '沿石桥向东，在每扇花窗前互动取景',
      update({ dt, action, cue, hint, eye, target }) {
        if (action && step < 3 && progress >= step) {
          step++;
          cue('chime');
          hint('已收录花窗 ' + step + ' / 3');
        }
        progress = Math.min(step, progress + dt * 0.76);
        const x = -3 + 3 * smoothstep(progress, 0, 1) + 3 * smoothstep(progress, 1, 2);
        eye.set(x, arc(x) + 1.54, 0.12).add(g.position);
        target.set(x, 1.69, -3.25).add(g.position);
        if (step === 3) finish += dt;
        return finish > 1.12;
      },
    };
  };
}

function stone(ctx) {
  const { m, part, colliders, circle, rect, experiences } = ctx;
  const g = site(ctx, SITES.stoneGarden);
  moonWall(ctx, g, 0, 1.45, 0, 8, 3.46, 1.38);
  for (const s of [-1, 1]) colliders.push(rect(g.position.x + 2.74 * s, g.position.z, 1.3, 0.2));
  const stage = new THREE.Group();
  stage.position.set(0, 0, -2.17);
  g.add(stage);
  const mat = rockMaterial('#857f75', [1, 3]);
  for (const [x, z, r, h] of [
    [-0.82, 0, 0.45, 0.98],
    [0.06, 0.16, 0.53, 0.65],
    [0.71, -0.2, 0.59, 1.49],
    [0.49, -0.33, 0.26, 1.63],
    [-0.55, 0.23, 0.29, 0.58],
  ]) {
    const rock = part(stage, weatheredRock(733 + Math.round(13 * x), 2, true), mat, x, h * 0.78, z);
    rock.scale.set(r, h, r * 0.68);
    rock.rotation.z = x * 0.19;
  }
  colliders.push(circle(g.position.x, g.position.z - 2.17, 1.61));
  bakeStatic(stage);
  bakeStatic(g, { except: [stage] });
  const reset = () => {
    stage.rotation.y = -1.38;
  };
  reset();
  experiences.cloudveil_stone = () => {
    let end = 0,
      aligned = false;
    return {
      hint: '转动湖石，让两峰分开，右峰较高时互动定景',
      update({ dt, left, right, action, hint, cue, eye, target }) {
        if (!end) stage.rotation.y += dt * 1.08 * (Number(right) - Number(left));
        const ok = Math.cos(stage.rotation.y) > 0.94;
        if (ok !== aligned) {
          aligned = ok;
          hint(ok ? '双峰入画，互动定景' : '继续旋转，让高峰在右');
        }
        if (!end && action) {
          if (ok) {
            end = dt;
            cue('chime');
          } else hint('转动湖石直至双峰入画');
        }
        if (end) end += dt;
        eye.set(0, 1.61, 3.12 + smoothstep(end, 0, 1) * 0.44).add(g.position);
        target.set(0, 1.45, 0).add(g.position);
        return end > 1.4;
      },
      stop: reset,
    };
  };
}

function printing(ctx) {
  const { block, m, part, experiences, lattice } = ctx;
  const g = site(ctx, SITES.print);
  pavilion(ctx, g);
  const bench = new THREE.Group();
  g.add(bench);
  for (const s of [-1, 1]) {
    lattice(bench, m, s * 1.46, 1.82, -1.53, 1.8, 1.63, m.paper, true);
    for (const z of [0.51, 1.41]) block(bench, m.dark, 0.97 * s, 0.66, z, 0.115, 0.83, 0.115);
  }
  block(bench, m.timber, 0, 1.08, 0.96, 2.42, 0.15, 1.28);
  block(bench, m.dark, 0, 1.165, 0.96, 1.43, 0.05, 0.97);
  block(bench, M('#fff3d4'), 0, 1.198, 0.96, 1.31, 0.01, 0.86);
  bakeStatic(bench);
  const ink = canvasTex('cv-print-landscape', 768, 512, (c, w, h) => {
    c.fillStyle = '#ffedcc';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#cf532b';
    c.beginPath();
    c.arc(549, 128, 52, 0, tau);
    c.fill();
    for (let i = 0; i < 4; i++) {
      c.fillStyle = ['#bbbea5', '#91a89a', '#4a7976', '#143f42'][i];
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 3)
        c.lineTo(
          x,
          187 + 72 * i + 68 * Math.sin(x * 0.011 + i * 2.1) + 19 * Math.sin(0.041 * x + i) + 5 * Math.sin(0.15 * x),
        );
      c.lineTo(w, h);
      c.fill();
    }
    c.fillStyle = '#193636';
    c.fillRect(264, 122, 35, 256);
    for (let i = 0; i < 6; i++) {
      const y = 124 + 35 * i,
        r = 34 + 7 * i;
      c.beginPath();
      c.moveTo(281, y - 26);
      c.lineTo(281 - r, y);
      c.lineTo(281 + r, y);
      c.fill();
    }
    c.fillRect(279, 55, 4, 63);
    c.fillStyle = '#1a3933';
    c.font = 'bold 42px serif';
    for (const [i, letter] of Array.from('雲闕春山').entries()) c.fillText(letter, 58, 74 + i * 49);
  });
  const print = part(g, new THREE.PlaneGeometry(1.28, 0.825), M('#fff', { map: ink }), 0, 1.206, 0.96);
  print.rotation.x = -Math.PI / 2;
  const brush = new THREE.Group();
  block(brush, m.red, 0, 0.03, 0, 1.39, 0.06, 0.115);
  block(brush, m.dark, 0, 0.082, 0, 0.58, 0.065, 0.075);
  bakeStatic(brush);
  g.add(brush);
  const stamp = block(g, m.red, 0.49, 1.211, 1.22, 0.113, 0.008, 0.113);
  const seal = block(g, m.bronze, 0.49, 1.31, 1.22, 0.12, 0.19, 0.12);
  function pose(p, end) {
    const v = clamp(p - 1, 0, 1);
    brush.position.set(0, 1.21, 1.38 - 0.84 * Math.min(p, 1) + 0.84 * v);
    print.geometry.setDrawRange(0, v > 0 ? 6 : 0);
    print.scale.y = Math.max(0.001, v);
    print.position.z = 0.5475 + 0.4125 * v;
    ink.repeat.y = v;
    ink.offset.y = 1 - v;
    stamp.visible = end > 0.47;
    seal.visible = end > 0 && end < 1;
    seal.position.y = 1.309 + 0.55 * Math.abs(Math.cos(end * Math.PI));
  }
  const reset = () => pose(0, 0);
  reset();
  experiences.cloudveil_print = () => {
    let p = 0,
      end = 0;
    return {
      hint: '上推木刷上墨，下拉拓印，互动盖章',
      update({ up, down, dt, action, eye, target, cue, hint }) {
        const old = p;
        if (p < 1 && up) p = Math.min(1, p + dt * 0.8);
        if (p >= 1 && down) p = Math.min(2, p + dt * 0.8);
        if (old < 1 && p === 1) {
          cue('clay');
          hint('下拉木刷，拓出山水');
        }
        if (old < 2 && p === 2) {
          cue('clay');
          hint('互动盖章，完成印样');
        }
        if (action && p === 2 && !end) {
          end = dt;
          cue('gong');
        }
        if (end) end += dt;
        pose(p, end);
        eye.set(0, 2.34, 1.83).add(g.position);
        target.set(0, 1.2, 0.96).add(g.position);
        return end > 1.52;
      },
      stop: reset,
    };
  };
}

function opera(ctx) {
  const { m, part, block, experiences } = ctx;
  const g = site(ctx, SITES.kunqu);
  pavilion(ctx, g);
  const stage = new THREE.Group();
  g.add(stage);
  const jade = M('#207f7b'),
    silk = M('#ffebdc'),
    rouge = M('#cc4562'),
    black = M('#1d151e');
  for (let i = -15; i <= 15; i++) {
    const drape = part(
      stage,
      new THREE.CylinderGeometry(0.137, 0.164, 2.8, 9),
      i % 2 ? m.red : rouge,
      i * 0.167,
      1.7,
      -1.45,
    );
    drape.scale.z = 1.46;
  }
  const lights = [];
  for (const s of [-1, 1]) {
    const light = part(g, new THREE.SphereGeometry(0.29, 16, 10), m.cream, 1.53 * s, 1.98, 0);
    lights.push(light);
    part(stage, new THREE.TorusGeometry(0.36, 0.035, 8, 24), m.bronze, 1.53 * s, 1.98, 0);
  }
  bakeStatic(stage);
  const performer = new THREE.Group();
  g.add(performer);
  performer.position.y = 0.25;
  const ball = (x, y, z, r, mat) => part(performer, new THREE.SphereGeometry(r, 14, 10), mat, x, y, z);
  part(performer, new THREE.CylinderGeometry(0.143, 0.42, 1.13, 28), jade, 0, 0.565, 0);
  part(performer, new THREE.CylinderGeometry(0.246, 0.147, 0.54, 18), rouge, 0, 1.29, 0);
  part(performer, new THREE.CylinderGeometry(0.178, 0.176, 0.1, 18), m.bronze, 0, 1.064, 0);
  ball(0, 1.75, 0.04, 0.22, silk).scale.y = 1.18;
  ball(0, 1.9, -0.043, 0.246, black);
  ball(0, 2.12, -0.095, 0.142, black);
  for (const s of [-1, 1]) {
    ball(s * 0.084, 1.772, 0.236, 0.03, black).scale.set(1.36, 0.5, 0.68);
    ball(s * 0.12, 1.714, 0.22, 0.031, rouge).scale.z = 0.44;
    for (let i = 0; i < 5; i++)
      ball(s * (0.054 + 0.048 * i), 2.051 - 0.013 * i * i, 0.138, 0.055, i % 2 ? m.cream : rouge);
    for (let i = 0; i < 6; i++) ball(s * 0.25, 1.83 - i * 0.042, 0.08, 0.017, m.bronze);
  }
  ball(0, 1.642, 0.24, 0.024, rouge).scale.y = 0.52;
  // 交领、绣带和裙摆的金边与演员一起转身。
  for (const s of [-1, 1]) {
    block(performer, m.cream, 0.015 * s, 1.38, 0.207, 0.047, 0.46, 0.037).rotation.z = -s * 0.67;
    block(performer, m.bronze, 0.115 * s, 0.73, 0.265, 0.053, 0.62, 0.043).rotation.x = -0.16;
  }
  for (let j = 0; j < 3; j++)
    part(
      performer,
      new THREE.TorusGeometry(0.41 - j * 0.017, 0.013, 6, 26),
      m.cream,
      0,
      0.04 + j * 0.065,
      0,
    ).rotation.x = Math.PI / 2;
  for (let j = 0; j < 14; j++)
    ball(0.377 * Math.cos((j * tau) / 14), 0.197, 0.377 * Math.sin((j * tau) / 14), 0.035, m.bronze);
  bakeStatic(performer);
  const sleeves = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    performer.add(arm);
    arm.position.set(0.165 * s, 1.45, 0);
    part(arm, new THREE.CylinderGeometry(0.177, 0.095, 0.63, 14), jade, s * 0.28, 0, 0).rotation.z =
      (-s * Math.PI) / 2;
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.33, 1.13, 3, 16),
      M('#ffeae4', { side: THREE.DoubleSide }),
    );
    cloth.frustumCulled = false;
    performer.add(cloth);
    return { arm, cloth, s };
  });
  function pose(t, beat, p) {
    const side = [-1, 1, -1, 1][beat] || 0;
    lights.forEach((l, i) => {
      l.material = side === i * 2 - 1 ? m.cream : m.dark;
      l.scale.setScalar(l.material === m.cream ? 1 + 0.12 * Math.sin(7 * t) : 0.71);
    });
    performer.rotation.y = p * 0.42;
    performer.position.x = p * 0.25;
    for (const { arm, cloth, s } of sleeves) {
      const a = 0.15 + 0.87 * p * s + 0.16 * Math.cos(4 * t + s);
      arm.rotation.z = s * a;
      const pos = cloth.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const f = Math.floor(i / 4) / 16,
          w = (i % 4) / 3 - 0.5;
        pos.setXYZ(
          i,
          s * (0.165 + 0.59 * Math.cos(a) + 0.22 * f + 0.27 * f * Math.sin(4 * t - 5 * f + s)) + 0.32 * w,
          1.45 + 0.59 * Math.sin(a) - f * (0.82 + 0.33 * Math.sin(a)),
          0.1 + 0.16 * f * Math.sin(6 * f + t * 3) + 0.09 * Math.cos(w * 7),
        );
      }
      pos.needsUpdate = true;
      cloth.geometry.computeVertexNormals();
    }
  }
  const reset = () => pose(0, 0, 0);
  reset();
  experiences.cloudveil_kunqu = () => {
    let beat = 0,
      p = 0,
      end = 0;
    return {
      hint: '跟随亮灯左右摆袖，每盏灯保持半拍',
      update({ left, right, t, dt, eye, target, cue, hint }) {
        const dir = Number(right) - Number(left);
        p = THREE.MathUtils.damp(p, dir, 6, dt);
        if (beat < 4 && dir === (beat % 2 ? 1 : -1) && Math.abs(p - dir) < 0.13) {
          cue('harp', [0, 2, 4, 5][beat++]);
          hint(beat === 4 ? '水袖收势' : (beat % 2 ? '向右' : '向左') + '摆袖 · ' + beat + '/4');
        }
        if (beat === 4) end += dt;
        pose(t, beat, p);
        eye.set(0, 1.63, 3.28).add(g.position);
        target.set(0, 1.47, 0).add(g.position);
        return end > 1.52;
      },
      stop: reset,
    };
  };
}

export function buildCourts(ctx) {
  garden(ctx);
  stone(ctx);
  printing(ctx);
  opera(ctx);
}
