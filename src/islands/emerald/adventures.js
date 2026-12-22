import * as THREE from 'three';
import { M, bakeStatic, cylBetween, plankTexture } from '../../shared/island-kit/kit.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { LAUNCH, height, riverX, riverWidth, waterLevel } from './terrain.js';

const V = THREE.Vector3;
const { clamp, smoothstep, damp } = THREE.MathUtils;
function part(group, geo, mat, x, y, z) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function rod(group, a, b, r, mat) {
  group.add(cylBetween(new V(...a), new V(...b), r, r, mat));
}

// 起步点、缆柱和玩家可站立的板面共用高度。
function platform(ctx, { x, y, z, width: w, depth: d }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const floor = part(g, new THREE.BoxGeometry(w, 0.22, d), ctx.timber, 0, -0.11, 0);
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const a = i * (w / 2 - 0.16),
        b = j * (d / 2 - 0.16);
      const bottom = Math.max(-7, height(x + a, z + b) - y - 0.26);
      rod(g, [a, bottom, b], [a, 0.67, b], 0.105, M('#543d29'));
      part(g, new THREE.CylinderGeometry(0.123, 0.123, 0.14, 10), M('#e1b76d'), a, 0.55, b);
      ctx.colliders.push({ t: 'c', x: x + a, z: z + b, r: 0.11 });
    }
  ctx.walkDecks.push({ group: g, mesh: floor, material: 'wood' });
  ctx.root.add(g);
  return g;
}

const gates = [
  [-13, 1.24],
  [5, -1.38],
  [23, 1.32],
  [43, -1.36],
];
function rafting(ctx) {
  const { root } = ctx;
  platform(ctx, LAUNCH.raft);
  const raft = new THREE.Group();
  raft.name = 'emerald-raft';
  const orange = M('#f46b19', { roughness: 0.37 }),
    rubber = M('#213139'),
    cord = M('#fff0bb');
  const loop = new THREE.CatmullRomCurve3(
    [
      [-0.87, -0.86],
      [-0.67, -1.37],
      [0, -1.55],
      [0.67, -1.37],
      [0.87, -0.86],
      [0.87, 0.86],
      [0.61, 1.38],
      [0, 1.53],
      [-0.61, 1.38],
      [-0.87, 0.86],
    ].map(([x, z]) => new V(x, 0.06 * z * z, z)),
    true,
  );
  part(raft, new THREE.TubeGeometry(loop, 56, 0.255, 12, true), orange, 0, 0, 0);
  part(raft, new THREE.TubeGeometry(loop, 56, 0.02, 6, true), cord, 0, 0.252, 0);
  part(raft, new THREE.BoxGeometry(1.7, 0.12, 2.55), rubber, 0, -0.113, 0);
  for (const z of [-0.71, 0.32])
    part(raft, new THREE.CapsuleGeometry(0.145, 1.2, 4, 10), orange, 0, 0.06, z).rotation.z = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const p = loop.getPointAt(i / 12);
    const strap = part(raft, new THREE.TorusGeometry(0.254, 0.032, 6, 20), rubber, ...p);
    strap.lookAt(p.clone().add(loop.getTangentAt(i / 12)));
  }
  bakeStatic(raft);
  const paddle = new THREE.Group();
  rod(paddle, [0, 0, 0], [0, -1.35, 0.32], 0.026, rubber);
  part(paddle, new THREE.BoxGeometry(0.18, 0.51, 0.044), M('#ffbe27'), 0, -1.21, 0.31).rotation.x = -0.23;
  // 桨柄和防滑握把固定为同一部件，随划桨动作翻转到操舵侧。
  rod(paddle, [-0.112, 0, 0], [0.112, 0, 0], 0.036, M('#ffd162'));
  part(paddle, new THREE.CylinderGeometry(0.035, 0.035, 0.38, 9), M('#455157'), 0, -0.36, 0.085).rotation.x = -0.23;
  raft.add(paddle);
  root.add(raft);
  const flags = new THREE.Group();
  for (const [z, lane] of gates)
    for (const sign of [-1, 1]) {
      const x = riverX(z) - lane + sign * 1.28;
      const y = waterLevel(z);
      part(flags, new THREE.SphereGeometry(0.19, 12, 8), orange, x, y + 0.06, z);
      rod(flags, [x, y, z], [x, y + 1.35, z], 0.028, cord);
      for (const h of [0.51, 0.94, 1.32])
        part(flags, new THREE.CylinderGeometry(0.04, 0.04, 0.19, 7), orange, x, y + h, z);
    }
  bakeStatic(flags);
  root.add(flags);
  function reset() {
    raft.position.set(-6.78, waterLevel(-32) + 0.19, -32);
    raft.rotation.set(0, 0, 0, 'YXZ');
    paddle.visible = false;
  }
  reset();
  return () => {
    let z = -32,
      lane = -6.78 - riverX(z),
      speed = 0,
      velocity = 0,
      gate = 0,
      hits = 0;
    let launched = false,
      landed = 0;
    return {
      get gauge() { return '穿标 '+hits+'/4   ·   '+speed.toFixed(1)+' m/s   ·   '+(gate===4?'靠岸':(gates[gate][1]>0?'右门 ':'左门 ')+Math.ceil(gates[gate][0]-z)+' m'); },
      hint: '四道标门穿过三道 · 急弯前减速，提前划桨',
      get result() {
        return { success: hits >= 3, message: '穿标 ' + hits + '/4' + (hits < 3 ? ' · 提前转向，至少穿过三道' : '') };
      },
      update({ dt, t, action, left, right, up, down, eye, target, cue, hint }) {
        if (!launched && action) {
          launched = true;
          cue('water');
        }
        const steer = Number(left) - Number(right);
        const grade = waterLevel(z - 0.5) - waterLevel(z + 0.5);
        if (launched && z < 54) {
          speed = damp(speed, 6.65 + grade * 10 + 2 * Number(up) - 2.4 * Number(down), 2.4, dt);
          // Flow pushes the raft to the outside of each bend. The paddle
          // has less authority and takes longer to bite in aerated water.
          const bend = riverX(z+2) - 2*riverX(z) + riverX(z-2);
          const crossFlow = clamp(-.038 * speed * speed * bend, -1.05, 1.05);
          velocity = damp(velocity, (3.8 - .85*grade)*steer - .36*lane + crossFlow, 4.3 - grade, dt);
          const old = z;
          z = Math.min(54, z + speed * dt);
          const limit = riverWidth(z) - 1.66;
          lane = clamp(lane + velocity * dt, -limit, limit);
          if (Math.abs(lane) === limit && lane * velocity > 0) {
            speed *= .87;
            velocity *= -.36;
          }
          if ([-21, 8, 33].some((drop) => old < drop && z >= drop)) cue('water');
          if (gate < gates.length && z >= gates[gate][0]) {
            const pass = Math.abs(lane + gates[gate][1]) < 1.28;
            if (pass) hits++;
            gate++;
            cue(pass ? 'chime' : 'water');
            const next = gates[gate];
            hint((pass ? '穿标' : '漏标') + ' · ' + hits + '/4' + (next ? (next[1] > 0 ? ' · 下一门靠右' : ' · 下一门靠左') : ''));
          }
        }
        const x = riverX(z) + lane,
          y = waterLevel(z);
        const yaw = Math.atan2(riverX(z + 1) - riverX(z - 1), 2) + velocity * 0.042;
        const pitch = Math.atan(grade) * 0.84;
        const roll = 0.04 * Math.sin(4 * t) + velocity * 0.027;
        raft.position.set(x, y + 0.19 + (0.038 + grade * 0.17) * Math.sin(t * 6), z);
        raft.rotation.set(pitch, yaw, roll, 'YXZ');
        paddle.visible = launched;
        paddle.position.set(steer > 0 ? 0.56 : -0.56, 0.77, 0.48);
        paddle.rotation.set(0.57 * Math.sin(t * 5.4), 0, steer > 0 ? 0.62 : -0.62);
        eye.set(0, 1.01, -0.55).applyQuaternion(raft.quaternion).add(raft.position);
        target.set(riverX(z + 5) + lane * 0.78, waterLevel(z + 5) + 0.58, z + 5);
        if (z >= 54) landed += dt;
        return landed > 0.68;
      },
      stop: reset,
    };
  };
}

// 下降绳上端锚定悬臂，末端跟随安全扣。再次蹬壁只在上一段摆动衰减后生效。
function rappel(ctx) {
  const { root, timber } = ctx;
  const { y } = LAUNCH.rappel;
  const rig = platform(ctx, LAUNCH.rappel);
  const steel = M('#33464b', { metalness: 0.52 }),
    yellow = M('#ffac22');
  for (const s of [-1, 1]) {
    rod(rig, [s * 1.26, 0, 2.9], [s * 1.26, 3.35, 2.9], 0.12, timber);
    rod(rig, [s * 1.26, 0.12, 1], [s * 1.26, 2.6, 2.9], 0.074, steel);
    rod(rig, [s * 1.26, 3.34, 2.9], [s * 1.26, 3.34, 6.2], 0.092, steel);
  }
  rod(rig, [-1.42, 3.34, 6.2], [1.42, 3.34, 6.2], 0.13, yellow);
  const anchor = new V(3.35, y + 3.31, -51.2);
  const cable = part(root, new THREE.CylinderGeometry(0.019, 0.019, 1, 8), yellow, 0, 0, 0);
  const clasp = new THREE.Group();
  root.add(clasp);
  const clip = part(clasp, new THREE.TorusGeometry(0.069, 0.012, 8, 20), steel, 0, -0.081, 0);
  clip.scale.y = 1.36;
  part(clasp, new THREE.CylinderGeometry(0.027, 0.027, 0.112, 10), yellow, 0, 0.03, 0);
  part(clasp, new THREE.CylinderGeometry(0.018, 0.018, 0.082, 10), M('#d45824'), 0.06, -0.093, 0.002);
  rod(clasp, [0, -0.16, 0], [0.36, -0.81, 0.46], 0.027, steel);
  bakeStatic(clasp);
  const upAxis = new V(0, 1, 0),
    delta = new V();
  function line(end) {
    clasp.position.copy(end);
    cable.position.lerpVectors(anchor, end, 0.5);
    delta.subVectors(anchor, end);
    cable.scale.y = delta.length();
    cable.quaternion.setFromUnitVectors(upAxis, delta.normalize());
  }
  const reset = () => line(new V(4.4, y + 1, -54.1));
  reset();
  return () => {
    let started = false,
      swing = 0,
      drop = 0,
      speed = 0,
      wet = false,
      pushes = 0,
      landingSpeed = 0,
      finish = 0;
    const distance = y + 1.52 - (waterLevel(-50) + 1.12);
    const end = new V();
    return {
      get gauge() { return '余绳 '+(distance-drop).toFixed(1)+' m   ·   '+speed.toFixed(1)+' m/s   ·   '+(wet?'收绳':swing?'摆动中':'可蹬壁'); },
      hint: '中途再蹬壁一次 · 进入水雾后减速到 2.5 m/s 以下',
      get result() {
        const speed = landingSpeed.toFixed(1) + ' m/s';
        return { success: pushes >= 2 && landingSpeed <= 2.5, message: pushes < 2
          ? '中段贴壁 · 摆回时再蹬一次' : (landingSpeed > 2.5 ? '入水过快 · 提前收绳 ' : '轻落水面 · ') + speed };
      },
      update({ dt, action, up, down, eye, target, cue, hint }) {
        if (action && swing <= 0 && !wet) {
          started = true;
          pushes++;
          swing = 1;
          cue('air');
        }
        if (started) {
          speed = damp(speed, 3.7 + 2.3 * Number(down) - 2.5 * Number(up), 3, dt);
          drop = Math.min(distance, drop + dt * speed);
          const previous = swing;
          swing = Math.max(0, swing - dt * .47);
          if (previous && !swing && pushes === 1) hint('已摆回瀑壁 · 现在蹬壁');
        }
        const f = drop / distance,
          bounce = Math.sin(swing * Math.PI);
        const off = smoothstep(drop, 0, 2.5);
        eye.set(4.4 - 1.5 * f, y + 1.52 - drop, -53.28 + off * 3.58 + bounce * 1.78);
        target.set(-3.5, eye.y - 8 + 8.5 * f, eye.z + 4.8 - off * 6.8);
        end.copy(eye);
        end.x -= 0.52;
        end.y -= 0.45;
        end.z -= 0.57;
        line(end);
        if (!wet && f > 0.81) {
          wet = true;
          cue('water');
          hint('进入水雾 · 持续减速至 2.5 m/s 以下');
        }
        if (f === 1) {
          if (!finish) landingSpeed = speed;
          finish += dt;
        }
        return finish >= 1.12;
      },
      stop: reset,
    };
  };
}

function paraglide(ctx) {
  const { root } = ctx;
  const { y } = LAUNCH.glide;
  const stage = platform(ctx, LAUNCH.glide);
  const orange = M('#ff6b1d', { side: THREE.DoubleSide }),
    white = M('#fff2d5', { side: THREE.DoubleSide });
  rod(stage, [1, 0, -1.8], [1, 4.3, -1.8], 0.052, M('#33464b'));
  for (let j = 0; j < 6; j++) {
    part(
      stage,
      new THREE.CylinderGeometry(0.21 - j * 0.02, 0.188 - j * 0.02, 0.33, 12, 1, true),
      j % 2 ? white : orange,
      1.12 + j * 0.31,
      4.13 - j * 0.07,
      -1.8,
    ).rotation.z = -1.79;
  }
  const wing = new THREE.Group();
  wing.name = 'emerald-paraglider';
  const line = M('#32383e');
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.51,
      y = 5.7 - 0.085 * x * x;
    const cell = part(wing, new THREE.SphereGeometry(1, 12, 8), Math.abs(i) % 7 < 2 ? white : orange, x, y, 0);
    cell.scale.set(0.38, 0.245, 1.42 - x * x * 0.018);
    cell.rotation.z = Math.atan(-0.17 * x);
    if (i % 3 === 0 && i)
      for (const side of [-1, 1]) {
        rod(wing, [Math.sign(i) * 0.46, -0.52, 0.5], [x, y, side * 0.72], 0.01, line);
      }
  }
  for (const side of [-1, 1]) {
    rod(wing, [0.45 * side, -0.54, 0.47], [0.59 * side, 0.4, 0.51], 0.036, line);
    rod(wing, [0.46 * side, -0.24, 0.49], [0.61 * side, 0.12, 0.52], 0.02, orange);
  }
  bakeStatic(wing);
  root.add(wing);
  wing.visible = false;
  const path = new THREE.CatmullRomCurve3(
    [
      [56, y + 1.6, -21],
      [70, 32, -21],
      [88, 30, -12],
      [100, 27, 12],
      [103, 21, 36],
      [91, 14, 59],
      [75, 7, 70],
      [61, height(61, 73) + 1.58, 73],
    ].map((p) => new V(...p)),
  );
  const approach = path.getTangentAt(1).cross(new V(0,1,0)).normalize();
  for(const sign of [-1,1]) {
    const p = path.getPointAt(1).addScaledVector(approach, sign*2.45);
    const ground=height(p.x,p.z);
    rod(root,[p.x,ground-.12,p.z],[p.x,ground+3.8,p.z],.055,line);
    part(root,new THREE.BoxGeometry(.85,1.06,.06),orange,p.x-.4,ground+3.25,p.z).rotation.y=1.38;
  }
  const dir = new V(),
    side = new V(),
    upAxis = new V(0, 1, 0);
  return () => {
    let launched = false,
      u = 0,
      turn = 0,
      drift = 0,
      landing = 0,
      finish = 0;
    return {
      get gauge() { return '横移 '+(drift>0?'右 ':'左 ')+Math.abs(drift).toFixed(1)+' m   ·   目标 ±2.45 m'; },
      hint: '靠近南滩有侧风 · 左右拉绳，对准两面橙旗之间',
      get result() {
        const success = Math.abs(landing) <= 2.45;
        return {success, message: '落点偏差 ' + Math.abs(landing).toFixed(1) + ' m' +
          (success ? ' · 抵达旗门' : landing > 0 ? ' · 提早向左压伞' : ' · 提早向右压伞')};
      },
      update({ action, dt, t, left, right, cue, hint, eye, target }) {
        if (!launched && action) {
          launched = true;
          cue('air');
        }
        if (launched && u < 1) {
          const prev = u;
          u = Math.min(1, u + dt / 15.5);
          turn = damp(turn, Number(right) - Number(left), 3.5, dt);
          const wind = .54*Math.sin(u*14) + 1.8*smoothstep(u,.54,.79);
          drift = clamp(drift + dt * (turn * 4.8 + wind - drift * .36), -6, 6);
          if (prev < 0.55 && u >= 0.55) {
            cue('air');
            hint('风吹向右 · 间歇向左压伞，落在双旗之间');
          }
          if (u === 1) {
            landing = drift;
            cue(Math.abs(landing) <= 2.45 ? 'chime' : 'rumble');
          }
        }
        if (u === 1) finish += dt;
        const control = smoothstep(u, 0, .15);
        path.getPointAt(u, eye);
        path.getTangentAt(u, dir);
        side.crossVectors(dir, upAxis).normalize();
        eye.addScaledVector(side, drift * control);
        const flare = smoothstep(u,.82,1);
        eye.y += control * (1-flare) * (.36*Math.sin(t*2.3) - Math.abs(turn)*.5);
        const ground=height(eye.x,eye.z)+1.58;
        eye.y = THREE.MathUtils.lerp(Math.max(eye.y,ground),ground,smoothstep(u,.95,1));
        target
          .copy(eye)
          .addScaledVector(dir, 9)
          .addScaledVector(side, turn * control * 2);
        target.y -= 2.58 - 2.68 * smoothstep(u, 0.85, 1);
        wing.visible = true;
        wing.position.copy(eye);
        wing.rotation.set(0, Math.atan2(dir.x, dir.z), turn * control * 0.35, 'YXZ');
        return finish > 0.72;
      },
      stop() {
        wing.visible = false;
      },
    };
  };
}

export function buildAdventures(ctx) {
  ctx.timber = applySurface(
    new THREE.MeshStandardMaterial({
      map: plankTexture('adventurePier', { planks: 12 }),
      roughness: 0.82,
    }),
    'wood',
    { strength: 0.58 },
  );
  const rappelPoint = ctx.siteProjects.find((p) => p.key === 'emerald_rappel');
  const glidePoint = ctx.siteProjects.find((p) => p.key === 'emerald_paraglide');
  ctx.experiences.emerald_rafting = rafting(ctx);
  ctx.experiences[rappelPoint.key] = rappel(ctx);
  ctx.experiences[glidePoint.key] = paraglide(ctx);
  return [
    { ...rappelPoint, signAt: { x: 7.1, z: -60 }, bg: '#145b50', fg: '#fff9db', ring: '#ffbe4f' },
    { ...glidePoint, signAt: { x: 53, z: -23.6 }, bg: '#126a78', fg: '#fff9da', ring: '#ffc564' },
  ];
}
