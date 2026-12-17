import * as THREE from 'three';
import { createRng } from '../../shared/core/rng.js';
import { samplePath } from '../../shared/core/pathBuilder.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { bakeStatic, tubeFromPoints, uniqueMat } from '../../shared/island-kit/kit.js';
import { createFlowerField } from '../../shared/island-kit/nature.js';
import { createSkyWhale } from './skyWhale.js';

const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function turned(parent, material, profile) {
  return mesh(parent, new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 32), material);
}

// 牌在眼位身后，两台仪器都以局部 +Z 为正面。只转到岛内坐标，世界原点由相机统一加。
const eyeZ = 2.97;
function aim(frame, group, x, y, z) {
  frame.eye.set(0, 1.68, eyeZ).applyQuaternion(group.quaternion).add(group.position);
  frame.target.set(x, y, z).applyQuaternion(group.quaternion).add(group.position);
}

function makeOrrery(g, { brass, enamel, light }) {
  const axis = 1.63;
  turned(g, brass, [[0.64, 0.3], [0.64, 0.37], [0.45, 0.44], [0.25, 0.66], [0.26, 0.8], [0, 0.8]]);
  const plate = mesh(g, new THREE.CylinderGeometry(0.87, 0.89, 0.12, 48), enamel, 0, axis, -0.09);
  plate.rotation.x = Math.PI / 2;
  for (const r of [0.9, 0.84, 0.65, 0.41, 0.19]) {
    mesh(g, new THREE.TorusGeometry(r, r === 0.9 ? 0.048 : 0.012, 6, 64), brass, 0, axis);
  }
  // 外圈分度、金色子午线及托住两端轴承的弧形支架。
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60;
    const tick = mesh(g, new THREE.BoxGeometry(0.016, i % 5 ? 0.048 : 0.12, 0.025), brass,
      Math.sin(a) * 0.77, axis + Math.cos(a) * 0.77);
    tick.rotation.z = -a;
  }
  // 嵌入蓝釉盘面的微型星簇，留出正上方的校准线。
  const starMap = createRng(311);
  for (let i = 0; i < 34; i++) {
    const angle = starMap.range(0.18, TAU - 0.18), r = starMap.range(0.24, 0.71);
    mesh(g, new THREE.OctahedronGeometry(i % 6 ? 0.009 : 0.021), light,
      Math.sin(angle) * r, axis + Math.cos(angle) * r, -0.026).scale.y = 1.6;
  }
  mesh(g, new THREE.BoxGeometry(0.025, 0.72, 0.018), light, 0, axis + 0.52);
  mesh(g, new THREE.OctahedronGeometry(0.078), light, 0, axis + 0.91).scale.y = 1.5;
  for (const s of [-1, 1]) {
    g.add(tubeFromPoints([[s * 0.45, 0.35, 0], [s * 0.94, 0.79, 0], [s, axis, 0]], 0.058, brass));
    mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.22, 12), brass, s * 0.98, axis).rotation.z = Math.PI / 2;
  }
  bakeStatic(g);

  const sun = mesh(g, new THREE.SphereGeometry(0.15, 20, 12), light, 0, axis, 0.21);
  const flash = mesh(g, new THREE.TorusGeometry(1, 0.017, 5, 48),
    new THREE.MeshBasicMaterial({ color: '#fff3ad', transparent: true, depthWrite: false }), 0, axis, 0.31);
  const arms = [0.65, 0.41].map((radius, i) => {
    const arm = new THREE.Group();
    arm.position.set(0, axis, 0.05 + i * 0.07);
    const color = i ? '#ff88b3' : '#74edff';
    const star = uniqueMat(color, { emissive: color, roughness: 0.19 });
    mesh(arm, new THREE.CylinderGeometry(0.018, 0.028, radius, 8), brass, 0, radius / 2);
    mesh(arm, new THREE.TorusGeometry(0.13, 0.014, 6, 26), brass, 0, radius).rotation.x = 0.8;
    mesh(arm, new THREE.SphereGeometry(0.096, 18, 12), star, 0, radius);
    bakeStatic(arm);
    g.add(arm);
    return { arm, star };
  });
  const startAngle = Math.PI / 2;
  function reset() {
    arms[0].arm.rotation.z = startAngle;
    arms[1].arm.rotation.z = -startAngle;
    arms[0].star.emissiveIntensity = 1.35;
    arms[1].star.emissiveIntensity = 0.2;
    flash.visible = false;
    sun.scale.setScalar(1);
  }
  reset();
  return () => {
    let stage = 0, progress = 0, aligned = 0;
    return {
      hint: '向右转动星仪，让蓝星对准金线',
      update(frame) {
        const { left, right, dt, t, cue } = frame;
        if (stage < 2) {
          const { arm, star } = arms[stage];
          if (stage ? left && !right : right && !left) progress += dt;
          arm.rotation.z = (stage ? -startAngle : startAngle) * (1 - progress / 1.2);
          star.emissiveIntensity = 1.3 + Math.sin(6 * t) * 0.42;
          if (progress >= 1.2 - 1e-6) {
            arm.rotation.z = 0;
            star.emissiveIntensity = 0.85;
            progress = 0;
            stage++;
            aligned = t;
            cue(stage === 1 ? 'bell' : 'chime');
            frame.hint?.(stage === 1 ? '向左转动星仪，让粉星与蓝星会合' : '双星会合，星盘已点亮');
          }
        }
        const elapsed = stage === 2 ? t - aligned : 0;
        flash.visible = elapsed > 0 && elapsed < 1.6;
        flash.scale.setScalar(0.18 + elapsed * 0.68);
        flash.material.opacity = 1 - smooth(elapsed, 0.3, 1.6);
        sun.scale.setScalar(1 + 0.44 * Math.sin(Math.PI * smooth(elapsed, 0, 2.4)));
        aim(frame, g, 0, axis + 0.08, 0);
        return elapsed >= 2.4;
      },
      stop: reset,
    };
  };
}

function makeHarp(g, { brass, wood, light }, updatables) {
  turned(g, wood, [[0.88, 0.29], [0.82, 0.42], [0.52, 0.49], [0.36, 0.66], [0, 0.66]]).scale.z = 0.56;
  mesh(g, new THREE.BoxGeometry(1.81, 0.17, 0.42), wood, 0, 0.69);
  bakeStatic(g);
  const harp = new THREE.Group();
  harp.position.y = 0.76;
  g.add(harp);
  for (const s of [-1, 1]) {
    harp.add(tubeFromPoints([[s * 0.68, 0, 0], [s * 0.84, 0.72, 0], [s * 0.83, 1.48, 0]], 0.083, wood));
    mesh(harp, new THREE.SphereGeometry(0.108, 12, 9), brass, s * 0.83, 1.48);
    mesh(harp, new THREE.OctahedronGeometry(0.08), light, s * 0.83, 1.64).scale.y = 1.5;
  }
  const crown = [[-1.32, 1.66, 0], [-0.83, 1.48, 0], [0, 1.27, 0], [0.83, 1.48, 0], [1.32, 1.66, 0]];
  harp.add(tubeFromPoints(crown, 0.065, brass, 32, 9));
  const heights = [1.39, 1.3, 1.27, 1.3, 1.39];
  for (let i = 0; i < heights.length; i++) {
    for (const y of [0.04, heights[i] - 0.04]) {
      mesh(harp, new THREE.CylinderGeometry(0.039, 0.029, 0.12, 9), brass, (i - 2) * 0.28, y);
    }
  }
  bakeStatic(harp);
  // 铃管与悬丝共用一个摆轴，整组只需一次绘制。
  const chimes = new THREE.Group();
  chimes.position.y = 1.58;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (1 + i * 0.13), length = 0.5 - i * 0.115;
      const thread = 0.17 + i * 0.05;
      mesh(chimes, new THREE.CylinderGeometry(0.009, 0.009, thread, 5), brass, x, thread / 2 - 0.23);
      mesh(chimes, new THREE.CylinderGeometry(0.036, 0.044, length, 10, 1, true), brass, x, -0.23 - length / 2);
      mesh(chimes, new THREE.SphereGeometry(0.047, 8, 6), brass, x, -0.23 - length);
    }
  }
  bakeStatic(chimes);
  harp.add(chimes);
  updatables.push(t => { chimes.rotation.x = 0.12 * Math.sin(t * 2.6); });

  // 每弦分两段，在中点横向振动。颜色、粗细和形变共用一次实例绘制。
  const strings = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7), new THREE.MeshBasicMaterial(), 10);
  harp.add(strings);
  const pose = new THREE.Object3D();
  const colors = ['#9988c7', '#85fbff', '#ffcd7a'].map(c => new THREE.Color(c));
  const notes = [0, 2, 3, 4, 6];
  function tune(step, elapsed) {
    for (let i = 0; i < heights.length; i++) {
      const bend = i === step - 1 ? 0.094 * Math.sin(elapsed * 46) * Math.exp(-elapsed * 6) : 0;
      const half = heights[i] / 2, radius = step === i ? 0.027 : 0.011;
      for (let j = 0; j < 2; j++) {
        pose.position.set((i - 2) * 0.28 + bend / 2, half * (j + 0.5), 0);
        pose.rotation.z = Math.atan2(j ? bend : -bend, half);
        pose.scale.set(radius, Math.hypot(bend, half), radius);
        pose.updateMatrix();
        strings.setMatrixAt(2 * i + j, pose.matrix);
        strings.setColorAt(2 * i + j, colors[i < step ? 2 : i === step ? 1 : 0]);
      }
    }
    strings.instanceColor.needsUpdate = strings.instanceMatrix.needsUpdate = true;
  }
  const whale = createSkyWhale(g);
  function reset() {
    tune(0, 0);
    harp.rotation.x = 0;
    whale.hide();
  }
  reset();
  return () => {
    let step = 0, struck = -Infinity;
    return {
      hint: '拨响发亮的琴弦 · 1 / 5',
      update(frame) {
        const { action, t, cue, dt } = frame;
        if (action && step < notes.length && t - struck >= 0.25 - 1e-6) {
          struck = t;
          cue('harp', notes[step++]);
          frame.hint?.(step < notes.length ? `拨响发亮的琴弦 · ${step + 1} / 5` : '听，浮鲸正从云海中跃起');
          if (step === notes.length) cue('whale');
        }
        if (t - struck < 0.95 + dt) tune(step, t - struck);
        if (step < notes.length) {
          aim(frame, g, 0, 1.48, 0);
          return false;
        }
        // 琴架沿底轴前倾让出视野，眼位不离开琴台，循声抬头。
        const elapsed = t - struck, rise = smooth(elapsed, 0.2, 1.45);
        harp.rotation.x = -1.48 * rise;
        const p = whale.swim(elapsed);
        aim(frame, g, p.x * 0.93 * rise, 1.48 + (p.y - 1.48) * rise, p.z * rise);
        return elapsed >= 7;
      },
      stop: reset,
    };
  };
}

export function buildInstruments(root, projects, h, updatables) {
  const materials = {
    brass: applySurface(uniqueMat('#ffc46d', { metalness: 0.64, roughness: 0.28, emissive: '#59310d' }), 'metal', { strength: 0.48 }),
    wood: applySurface(uniqueMat('#994456', { roughness: 0.48 }), 'wood', { repeat: [3, 1] }),
    stone: applySurface(uniqueMat('#ad98ce', { roughness: 0.84 }), 'stone', { repeat: [4, 1] }),
    enamel: uniqueMat('#211a50', { roughness: 0.24, metalness: 0.27 }),
    light: uniqueMat('#ffedc0', { emissive: '#ffcc67', emissiveIntensity: 1.9 }),
  };
  const trails = [], avoid = [], colliders = [], experiences = {};
  const rng = createRng(5614), flowers = [];
  for (const { key, x, z } of projects) {
    const west = key === 'dream_orrery';
    const cx = west ? x - 3.45 : x, cz = west ? z : z + 3.45;
    const g = new THREE.Group();
    g.name = key;
    g.position.set(cx, h(cx, cz), cz);
    g.rotation.y = west ? Math.PI / 2 : Math.PI;
    root.add(g);
    turned(g, materials.stone, [[1.11, -0.4], [1.11, 0.22], [0.94, 0.23], [0.94, 0.32], [0, 0.32]]);
    mesh(g, new THREE.TorusGeometry(0.95, 0.023, 6, 36), materials.brass, 0, 0.29).rotation.x = Math.PI / 2;
    experiences[key] = west ? makeOrrery(g, materials) : makeHarp(g, materials, updatables);
    colliders.push({ t: 'c', x: cx, z: cz, r: 1.11 });
    avoid.push({ x, z, r: 3.1 }, { x: cx, z: cz, r: 3.6 });
    if (!west) avoid.push({ x: cx, z: cz + 5.6, r: 6.9 }, { x: cx, z: cz + 11, r: 8 });
    const path = west ? [[-7.2, 9.4], [-9.2, 9.8], [x, z], [cx + 0.9, cz]]
      : [[0, 7.6], [-0.55, 10.8], [x, z], [cx, cz - 0.9]];
    trails.push(path);
    const samples = samplePath(path, 12);
    for (let i = 6; i < samples.length - 1; i += 2) {
      const [px, pz] = samples[i], [nx, nz] = samples[i + 1];
      const a = Math.atan2(nz - pz, nx - px);
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const r = side * rng.range(1.14, 1.75), shift = rng.range(-0.21, 0.21);
          const fx = px - r * Math.sin(a) + shift * Math.cos(a), fz = pz + r * Math.cos(a) + shift * Math.sin(a);
          flowers.push({ x: fx, y: h(fx, fz), z: fz });
        }
      }
    }
  }
  const border = createFlowerField('dream', rng, flowers, { height: 0.39, flowerSize: 0.1, stemColor: '#49658c', palette: ['#ffe2af', '#81e3ff', '#ff9ee5'] });
  for (const m of border.children) if (m.material.vertexColors) m.material.emissive.set('#8856a2');
  root.add(border);
  return { trails, avoid, colliders, experiences };
}
