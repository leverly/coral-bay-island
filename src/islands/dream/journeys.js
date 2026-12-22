import * as THREE from 'three';
import { height } from './terrain.js';
import { whaleSkin } from './skyWhale.js';
import { crystalGeom } from './minerals.js';
import { M, bakeStatic, cylBetween } from '../../shared/island-kit/kit.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { nearTrail, box, part, gold, ivory, ice, slate, warm } from './paths.js';

const V = THREE.Vector3;
const { damp, clamp, smoothstep } = THREE.MathUtils;
const upAxis = new V(0, 1, 0);
const heading = new THREE.Matrix4();
// 轨道和航线使用岛内坐标。Object3D.lookAt 需要世界坐标，挂到偏移后的岛上会改变车头与鲸头方向。
function faceForward(group, next) {
  group.quaternion.setFromRotationMatrix(heading.lookAt(next, group.position, upAxis));
}
function loop(pts) {
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => new V(...p)),
    true,
  );
  curve.arcLengthDivisions = 800;
  return curve;
}
// 轨道、车轴和第一人称视线都采用同一条曲线的弧长坐标。
export const cartTrack = loop([
  [-53, 8.15, 10],
  [-53, 9, 5],
  [-53, 15, -6],
  [-54, 21, -20],
  [-58, 21, -32],
  [-67, 16, -36],
  [-73, 10, -26],
  [-66, 11, -11],
  [-69, 17, 1],
  [-75, 14, 12],
  [-69, 10, 22],
  [-59, 12, 23],
  [-54, 10, 17],
]);
function cart(ctx) {
  const { root, colliders, experiences, minerals } = ctx;
  const track = cartTrack;
  const len = track.getLength();
  const rails = new THREE.Group();
  root.add(rails);
  const tie = M('#6c4264'),
    steel = M('#8383aa', { metalness: 0.62, roughness: 0.33 });
  const point = (u) => track.getPointAt((u + 1) % 1);
  const side = (u) =>
    track
      .getTangentAt((u + 1) % 1)
      .cross(upAxis)
      .normalize();
  const slices = Math.ceil(len / 0.83);
  const tracks = [[], []];
  for (let i = 0; i < slices; i++) {
    const u = i / slices,
      p = point(u),
      s = side(u),
      t = track.getTangentAt(u);
    const beam = box(rails, tie, p.x, p.y - 0.14, p.z, 2.12, 0.16, 0.26);
    beam.lookAt(t.add(p));
    for (const j of [0, 1]) tracks[j].push(p.clone().addScaledVector(s, (j - 0.5) * 1.54));
    if (i % 7 === 0) {
      for (const sign of [-1, 1]) {
        const top = p.clone().addScaledVector(s, sign * 1.07),
          foot = top.clone();
        if (nearTrail(top.x, top.z, 1.4)) continue;
        foot.y = height(top.x, top.z) - 0.23;
        top.y -= 0.15;
        rails.add(cylBetween(top, foot, 0.129, 0.19, steel));
        if (top.y - foot.y > 3) {
          const cross = top.clone().addScaledVector(s, -sign * 2.14);
          cross.y -= 2.65;
          rails.add(cylBetween(top, cross, 0.073, 0.083, tie));
        }
        colliders.push({ t: 'c', x: top.x, z: top.z, r: 0.16 });
        part(rails, new THREE.OctahedronGeometry(0.13), ice, top.x, top.y + 0.12, top.z);
      }
    }
    if (u > 0.255 && u < 0.42 && i % 3 === 0) {
      const arch = new THREE.Group();
      arch.position.copy(p);
      arch.lookAt(point(u + 0.001));
      rails.add(arch);
      for (const sign of [-1, 1]) {
        const crystal = part(
          arch,
          crystalGeom(0.67, 4.9),
          minerals.quartz(i % 2 ? '#67e8ff' : '#ce6fff'),
          sign * 3.1,
          -0.5,
        );
        crystal.rotation.z = sign * 0.53;
        const base = p.clone().addScaledVector(s, sign * 3.1);
        part(
          rails,
          crystalGeom(0.84, p.y - height(base.x, base.z) + 0.5),
          minerals.quartz('#746bdd'),
          base.x,
          height(base.x, base.z) - 0.43,
          base.z,
        );
      }
    }
  }
  for (const points of tracks) {
    const rail = new THREE.CatmullRomCurve3(points, true);
    part(rails, new THREE.TubeGeometry(rail, 2 * slices, 0.093, 7, true), gold);
  }
  // 登车站的遮檐和站台只占据轨道外侧。
  box(rails, slate, -53, 7.45, 10, 3.3, 1.18, 5);
  for (const s of [-1, 1]) {
    box(rails, gold, -54.62, 8.92, 10 + s * 2.23, 0.155, 4, 0.155);
    box(rails, gold, -51.38, 8.92, 10 + s * 2.23, 0.155, 4, 0.155);
    box(rails, M('#914977'), -53 + s, 11.31, 10, 2.26, 0.14, 5.44).rotation.z = -s * 0.33;
  }
  colliders.push({ t: 'r', x: -53, z: 10, hx: 1.65, hz: 2.5, rot: 0 });
  bakeStatic(rails);
  const car = new THREE.Group();
  car.name = 'dream-cart';
  root.add(car);
  box(car, slate, 0, 0.26, 0, 1.78, 0.17, 2.3);
  for (const s of [-1, 1]) {
    box(car, tie, s * 0.84, 0.65, 0, 0.114, 0.76, 2.24);
    box(car, gold, s * 0.84, 1.03, 0, 0.14, 0.057, 2.36);
    box(car, tie, 0, 0.62, s * 1.08, 1.68, 0.71, 0.11);
    box(car, gold, 0, 0.975, s * 1.08, 1.68, 0.039, 0.14);
    for (const k of [-1, 1])
      part(car, new THREE.CylinderGeometry(0.234, 0.234, 0.17, 14), steel, s * 0.77, 0.249, k * 0.72).rotation.z =
        Math.PI / 2;
  }
  box(car, steel, 0, 1.19, 0.79, 1.66, 0.095, 0.115);
  for (const s of [-1, 1]) {
    box(car, gold, s * 0.71, 1.06, 0.79, 0.08, 0.32, 0.08);
    part(car, new THREE.CylinderGeometry(0.074, 0.074, 0.39, 14), tie, s * 0.41, 1.19, 0.79).rotation.z =
      Math.PI / 2;
  }
  box(car, slate, -0.58, 1.26, 0.76, 0.16, 0.15, 0.14);
  bakeStatic(car);
  const brake = part(car, new THREE.SphereGeometry(0.091, 12, 8), warm, -0.58, 1.392, 0.76);
  const pose = (u) => {
    car.position.copy(point(u));
    faceForward(car, point(u + 0.002));
  };
  pose(0);
  experiences.dream_cart = () => {
    let distance = 0,
      speed = 0,
      braked = false,
      started = false,
      finish = 0,
      warning = false;
    return {
      hint: '互动发车，过晶洞后留意车头的制动灯',
      update({ dt, action, up, down, eye, target, hint, cue }) {
        if (action && !started) {
          started = true;
          cue('bell');
        }
        const left = len - distance;
        if (started && left > 0) {
          const slope = track.getTangentAt(distance / len).y;
          if (left < 20) {
            if (!warning) {
              cue('pulse');
              hint('金灯亮起 · 按住制动，停靠矿站');
              warning = true;
              brake.material = warm;
            }
            if (down) braked = true;
          }
          speed = damp(speed, clamp(11 - 6 * slope + Number(up) * 5 - Number(down) * 6, 5, 20), 1.9, dt);
          if (left < 20) speed = Math.min(speed, braked ? Math.sqrt(9 * left) : Math.max(0, (left - 0.88) * 1.43));
          distance = Math.min(len, distance + dt * speed);
          if (braked && len - distance < 0.03) distance = len;
          pose(distance / len);
        }
        if (distance === len) {
          if (!finish) cue('bell');
          finish += dt;
        }
        eye.set(0, 1.72, -0.38).applyQuaternion(car.quaternion).add(car.position);
        target.copy(point((distance + 4) / len));
        target.y += 1.58;
        return finish > 1.21;
      },
      stop() {
        pose(0);
        brake.material = ice;
      },
    };
  };
  brake.material = ice;
}

// 浮鲸背上的鞍座以航向为 +Z。胸鳍、尾鳍随推进节律摆动。
function whale(ctx) {
  const { root, experiences, updatables, colliders } = ctx;
  const route = loop([
    [60, 11.6, 12],
    [69, 13, 14],
    [86, 16, 19],
    [98, 19, 8],
    [97, 24, -12],
    [83, 25, -24],
    [68, 20, -18],
    [63, 15, -3],
  ]);
  const len = route.getLength();
  const body = new THREE.Group(),
    whale = whaleSkin();
  body.name = 'dream-whale';
  whale.rotation.y = -Math.PI / 2;
  whale.scale.setScalar(1.36);
  body.add(whale);
  root.add(body);
  const saddle = new THREE.Group();
  const leather = applySurface(M('#864661'), 'fabric', { repeat: [2, 3], strength: 0.64 });
  box(saddle, leather, 0, 1.5, 0.83, 1.22, 0.15, 1.56);
  box(saddle, gold, 0, 1.583, 1.553, 1.221, 0.019, 0.041);
  for (let j = -12; j <= 12; j++) box(saddle, ivory, 0.047 * j, 1.577, 1.487, 0.025, 0.008, 0.009);
  for (const s of [-1, 1]) {
    const horn = new THREE.CatmullRomCurve3([
      new V(s * 0.72, 1.36, 0.48),
      new V(s * 0.61, 1.88, 1.45),
      new V(s * 0.39, 1.96, 1.75),
    ]);
    part(saddle, new THREE.TubeGeometry(horn, 18, 0.058, 12), gold);
    const handhold = new THREE.CatmullRomCurve3([0.34, 0.47, 0.61, 0.72, 0.86].map(t => horn.getPointAt(t)));
    part(saddle, new THREE.TubeGeometry(handhold, 14, 0.068, 12), leather);
    for (let i = 0; i <= 10; i++) {
      const t = 0.34 + i * 0.052;
      const cuff = i % 10 === 0;
      const binding = part(saddle, new THREE.TorusGeometry(0.068, cuff ? 0.013 : 0.004, 6, 12),
        cuff ? gold : slate, ...horn.getPointAt(t));
      binding.quaternion.setFromUnitVectors(new V(0, 0, 1), horn.getTangentAt(t));
    }
    part(saddle, new THREE.SphereGeometry(0.084, 8, 6), ice, s * 0.39, 1.96, 1.75);
  }
  bakeStatic(saddle);
  body.add(saddle);
  const dock = new THREE.Group();
  for (const s of [-1, 1]) {
    part(dock, new THREE.CylinderGeometry(0.19, 0.31, 4.48, 10), ivory, 55, 9.79, 12 + s * 3.4);
    part(dock, new THREE.OctahedronGeometry(0.43), warm, 55, 12, 12 + s * 3.4);
    colliders.push({ t: 'c', x: 55, z: 12 + s * 3.4, r: 0.24 });
  }
  bakeStatic(dock);
  root.add(dock);
  const point = (u, shift) => {
    const tangent = route.getTangentAt(u % 1);
    return route.getPointAt(u % 1).addScaledVector(tangent.cross(upAxis).normalize(), shift);
  };
  // 幼鲸在远海从下方靠近，再越过左侧浪峰，最后在返港前潜入云层。
  const calf = whaleSkin();
  calf.visible = false;
  calf.scale.setScalar(0.91);
  root.add(calf);
  const stars = [0.16, 0.33, 0.52, 0.71].map((u, i) => {
    const lane = i % 2 ? 2 : -2;
    const g = new THREE.Group();
    root.add(g);
    g.position.copy(point(u, lane));
    g.position.y += 2.29;
    const star = new THREE.Shape();
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5,
        r = j % 2 ? 0.49 : 1.14;
      const x = r * Math.sin(a),
        y = r * Math.cos(a);
      if (!j) star.moveTo(x, y);
      else star.lineTo(x, y);
    }
    part(
      g,
      new THREE.ExtrudeGeometry(star, { depth: 0.16, bevelSegments: 2, bevelThickness: 0.075, bevelSize: 0.08 }),
      warm,
    );
    part(g, new THREE.TorusGeometry(1.52, 0.044, 6, 44), gold);
    g.lookAt(point(u + 0.01, lane).add(new V(0, 2.29, 0)));
    bakeStatic(g);
    g.visible = false;
    return { g, lane, u };
  });
  const pose = (u, shift, t) => {
    body.position.copy(point(u, shift));
    faceForward(body, point(u + 0.009, shift));
    body.position.y += 0.13 * Math.sin(2.78 * t);
    whale.morphTargetInfluences[0] = Math.sin(2.78 * t);
    whale.morphTargetInfluences[1] = Math.cos(2.78 * t);
  };
  let riding = false;
  updatables.push((t) => {
    if (!riding) pose(0, 0, t);
  });
  pose(0, 0, 0);
  experiences.dream_whale = () => {
    let u = 0,
      lane = 0,
      lateral = 0,
      speed = 0,
      started = false,
      next = 0,
      score = 0,
      finish = 0;
    riding = true;
    stars.forEach(({ g }) => (g.visible = true));
    return {
      get gauge() { return '星芒 '+score+'/4   ·   '+(stars[next] ? (stars[next].lane<0?'左侧 ':'右侧 ')+Math.ceil((stars[next].u-.023-u)*len)+' m':'返航'); },
      hint: '收集三颗星芒 · 巨鲸转向有惯性，接近时收力',
      get result() {
        return { success: score>=3, message:'鲸港星芒 '+score+'/4'+(score<3?' · 减速转向，至少带回三颗':' · 鲸群归航') };
      },
      update({ dt, t, action, up, down, left, right, eye, target, cue, hint }) {
        if (!started && action) {
          started = true;
          cue('whale');
        }
        if (started) {
          speed = damp(speed, 9 + Number(up) * 4 - Number(down) * 4, 1.7, dt);
          u = Math.min(1, u + (speed * dt) / len);
          lateral = damp(lateral, (Number(right)-Number(left))*3.31, 3.5, dt);
          lane = clamp(lane + lateral*dt, -3, 3);
          const goal = stars[next];
          if (goal && u >= goal.u - 0.023) {
            goal.g.visible = false;
            next++;
            const caught = Math.abs(goal.lane - lane) < 1.62;
            if (caught) {
              score++;
              cue('harp', 2 * score - 1);
            }
            hint((caught ? '拾到星芒' : '掠过星芒') + ' · ' + score + '/4');
          }
        }
        const shift = lane * smoothstep(u, 0, 0.09) * (1 - smoothstep(u, 0.79, 0.97));
        pose(u, shift, t);
        body.rotateZ(-lateral*.044);
        calf.visible = u > 0.09 && u < 0.79;
        if (calf.visible) {
          const s = (u - 0.09) / 0.7;
          const depth = 18 * (smoothstep(s, 0.69, 1) + 1 - smoothstep(s, 0, 0.33));
          const v = u + 0.087;
          calf.position.copy(point(v, -7.4));
          calf.position.y += 2.13 * Math.sin(11 * s) - depth;
          const front = point(v + 0.014, -7.4);
          front.y += 2.13 * Math.sin(11 * s + 0.22) - depth;
          faceForward(calf, front);
          calf.rotateY(-Math.PI / 2);
          calf.morphTargetInfluences[0] = Math.sin(t * 4);
          calf.morphTargetInfluences[1] = Math.cos(t * 4);
        }
        eye.set(0, 2.55, 0.45).applyQuaternion(body.quaternion).add(body.position);
        target.copy(point(u + 0.034, shift));
        target.y += 1.69;
        if (u === 1) {
          if (!finish) {
            cue('whale');
            hint('返回鲸港 · 收集星芒 ' + score + '/4');
          }
          finish += dt;
        }
        return finish > 1.2;
      },
      stop() {
        riding = false;
        calf.visible = false;
        stars.forEach(({ g }) => (g.visible = false));
        pose(0, 0, 0);
      },
    };
  };
}

function fishing({ root, experiences, walkDecks }) {
  const dock = new THREE.Group();
  root.add(dock);
  dock.position.set(-32, 1.92, 78.32);
  const wood = applySurface(new THREE.MeshStandardMaterial({ color: '#815781' }), 'wood', { repeat: [2, 1] });
  const floor = box(dock, wood, 0, -0.19, 0, 3.38, 0.23, 7.2);
  walkDecks.push({ group: dock, mesh: floor, material: 'wood', heightAt: () => 1.92 });
  for (let i = 0; i < 19; i++) box(dock, wood, 0, -0.05, (i - 9) * 0.38, 3.4, 0.1, 0.37);
  for (const s of [-1, 1])
    for (const z of [-2.8, 0, 3.15]) {
      part(dock, new THREE.CylinderGeometry(0.12, 0.16, 3.28, 8), slate, s * 1.52, -1, z);
      part(dock, new THREE.OctahedronGeometry(0.21), warm, s * 1.52, 0.83, z);
    }
  bakeStatic(dock);
  const g = new THREE.Group();
  g.position.set(-32, 1.92, 81.47);
  g.rotation.y = Math.PI;
  root.add(g);
  const pole = new THREE.Group();
  g.add(pole);
  pole.position.set(0.43, 0.99, -0.46);
  pole.add(cylBetween(new V(), new V(0.16, 0.5, -2.61), 0.024, 0.046, gold));
  part(pole, new THREE.CylinderGeometry(0.13, 0.13, 0.1, 12), slate, -0.036, 0.016, -0.39).rotation.z = Math.PI / 2;
  const red = M('#ff2115', { emissive: '#ff1d06', emissiveIntensity: 1.55 });
  const gauge = part(pole, new THREE.SphereGeometry(0.065, 12, 8), ice, 0.056, 0.17, -0.85);
  const bobber = new THREE.Group();
  g.add(bobber);
  part(bobber, new THREE.SphereGeometry(0.133, 12, 8), warm);
  part(bobber, new THREE.CylinderGeometry(0.043, 0.068, 0.42, 8), M('#fa3058'), 0, 0.26);
  const wave = part(g, new THREE.TorusGeometry(0.51, 0.026, 5, 36), ice);
  wave.rotation.x = Math.PI / 2;
  const fish = new THREE.Group();
  g.add(fish);
  const aqua = M('#39ded3', { metalness: 0.27, emissive: '#116f90' });
  part(fish, new THREE.SphereGeometry(0.293, 24, 12), aqua).scale.set(1.66, 1, 0.58);
  part(fish, new THREE.ConeGeometry(0.265, 0.36, 5), gold, 0.535, 0).rotation.z = Math.PI / 2;
  part(fish, new THREE.SphereGeometry(0.045, 12, 8), slate, -0.305, 0.09, 0.12);
  for (let i = 0; i < 6; i++)
    part(fish, new THREE.OctahedronGeometry(0.038), warm, -0.18 + i * 0.088, Math.sin(i) * 0.054, 0.16);
  bakeStatic(fish);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new V(), new V()]),
    new THREE.LineBasicMaterial({ color: '#ffffff' }),
  );
  line.frustumCulled = false;
  g.add(line);
  g.visible = false;
  experiences.dream_fishing = () => {
    let state = 0,
      elapsed = 0,
      distance = 7,
      tension = 0.2;
    g.visible = true;
    return {
      hint: '互动抛竿，鱼漂下沉时再互动提竿',
      update({ dt, t, action, up, down, eye, target, hint, cue }) {
        elapsed += dt;
        const bite = state === 1 && elapsed > 1 && elapsed % 3.2 > 1.55;
        if (!state && action) {
          state = 1;
          elapsed = 0;
          cue('water');
          hint('观察鱼漂 · 等它下沉');
        } else if (state === 1) {
          if (bite && action) {
            state = 2;
            elapsed = 0;
            cue('chime');
            hint('上推收线，红灯时松手或下拉放线');
          } else if (action) hint('还没咬钩，等鱼漂沉下去');
          else if (bite && elapsed % 3.2 < 1.55 + dt) {
            cue('water');
            hint('咬钩了！互动提竿');
          } else if (elapsed % 3.2 < dt) hint('等下一次咬钩');
        }
        if (state === 2) {
          tension = clamp(tension + (up ? 0.73 : down ? -1.43 : -0.54) * dt, 0, 1);
          if (tension > 0.88) {
            if (gauge.material === ice) hint('张力太高 · 松手或下拉放线');
            gauge.material = red;
          } else if (tension < 0.48 && gauge.material !== ice) {
            hint('张力恢复 · 上推收线');
            gauge.material = ice;
          }
          if (gauge.material === ice && up) distance = Math.max(1.62, distance - 2.23 * dt);
          if (distance <= 1.62) {
            state = 3;
            elapsed = 0;
            cue('bell');
            hint('钓到了月光鱼');
          }
        }
        const cast = state ? smoothstep(elapsed, 0, 0.58) : 0;
        const lift = state === 3 ? smoothstep(elapsed, 0, 1.18) : 0;
        const throwK = state === 1 ? cast : state ? 1 : 0;
        pole.rotation.x = 1.07 * (1 - throwK) + 0.24 * tension + 0.48 * lift;
        bobber.position.set(
          0,
          0.64 -
            throwK * 2.53 +
            Math.sin(throwK * Math.PI) * 1.4 +
            0.059 * Math.sin(t * 4) -
            (bite ? 0.55 : 0) +
            lift * 3.56,
          -2.45 - (distance - 2.45) * throwK,
        );
        wave.position.set(0, -1.78, bobber.position.z);
        wave.visible = state === 1 && elapsed > 0.58;
        wave.scale.setScalar(0.75 + 0.57 * (t % 1) + (bite ? 0.55 : 0));
        fish.visible = state >= 2;
        fish.position.copy(bobber.position);
        fish.position.y -= 0.39;
        fish.rotation.z = -0.61 + 0.24 * Math.sin(t * 12);
        const tip = new V(0.16, 0.5, -2.61).applyQuaternion(pole.quaternion).add(pole.position);
        const p = line.geometry.attributes.position;
        p.setXYZ(0, ...tip);
        p.setXYZ(1, ...bobber.position);
        p.needsUpdate = true;
        eye.set(0, 1.62, 0).add(g.position);
        target.set(0, -0.84 + lift * 2.01, 5.9).add(g.position);
        return state === 3 && elapsed > 3.24;
      },
      stop() {
        g.visible = false;
        gauge.material = ice;
      },
    };
  };
}
export function buildJourneys(ctx) {
  cart(ctx);
  whale(ctx);
  fishing(ctx);
}
