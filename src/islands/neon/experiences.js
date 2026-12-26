import * as THREE from 'three';
import { bakeStatic } from '../../shared/island-kit/kit.js';
import { makeLabelTexture } from '../../shared/island-kit/index.js';

const cyan = '#59eeff', pink = '#ff66d7', gold = '#ffda74';
const { clamp, damp, smoothstep } = THREE.MathUtils;
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const obj = new THREE.Mesh(geo, mat);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
const light = (color, options = {}) => new THREE.MeshBasicMaterial({ color, ...options });
function rim(parent, radius, tube, mat, y) {
  const torus = mesh(parent, new THREE.TorusGeometry(radius, tube, 6, 48), mat, 0, y);
  torus.rotation.x = Math.PI / 2;
  return torus;
}

// 甲板投影仪：模型和标牌共用同一组真实站点坐标。
export function starportGuide(deck, disc, updatables) {
  const map = new THREE.Group();
  map.position.copy(disc.position);
  deck.add(map);
  const origin = deck.position.clone().add(map.position);
  const glass = light(cyan, { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  mesh(map, new THREE.CylinderGeometry(0.92, 0.34, 0.62, 32, 1, true), glass, 0, 0.31);
  const orbit = light(cyan);
  rim(map, 0.89, 0.013, orbit, 0.62);
  rim(map, 0.56, 0.009, orbit, 0.62);
  const radar = mesh(map, new THREE.RingGeometry(0.1, 0.88, 16, 1, 0, 0.55), glass, 0, 0.63);
  radar.rotation.x = -Math.PI / 2;
  const features = [
    [{x:0,z:0}, '子午桥', '湖心接驳卫星  /  西岸发射', cyan],
    [{x:21,z:-21}, '温室与球场', '东北授粉  /  东南接球', pink],
    [{x:-21,z:21}, '夜市与快线', '西南打印汉堡  /  西北航拍', gold],
  ].map(([point, title, sub, color], i) => {
    const mat = light(color), pin = new THREE.Group();
    pin.position.set(point.x / 41, 0.64, point.z / 41);
    map.add(pin);
    mesh(pin, new THREE.CylinderGeometry(0.036, 0.074, 0.37, 6), mat, 0, 0.185);
    mesh(pin, new THREE.OctahedronGeometry(0.085), mat, 0, 0.46);
    rim(pin, 0.135, 0.011, mat, 0.03);
    const tex = makeLabelTexture(`0${i + 1}   ${title}`, { sub, fg: color, bg: '#07152d', border: color, w: 640, h: 176 });
    const label = mesh(map, new THREE.PlaneGeometry(1.94, 0.53), light('#ffffff', { map: tex, transparent: true }), 0.09, 1.75);
    label.rotation.y = -Math.PI / 2;
    return { pin, label, color };
  });
  let selected = 0;
  function show(index) {
    selected = index;
    orbit.color.set(features[index].color);
    features.forEach(({ label, pin }, i) => {
      label.visible = i === index;
      pin.scale.y = i === index ? 1.32 : 0.42;
    });
  }
  show(0);
  updatables.push(t => {
    radar.rotation.z = t * 1.4;
    features[selected].pin.rotation.y = t * 1.6;
    glass.opacity = 0.14 + 0.05 * Math.sin(3 * t);
  });
  return () => {
    let last = -1;
    return {
      hint: '切换投影，查看三处地标',
      update({ t, dt, action, eye, target, cue }) {
        if (action && selected < 2 && t - last >= 0.65) {
          show(selected + 1); last = t; cue(selected === 2 ? 'chime' : 'pulse');
          features[selected].label.scale.y = 0.06;
        }
        const { label } = features[selected];
        label.scale.y = damp(label.scale.y, 1, 7, dt);
        eye.copy(origin); eye.x -= 2.36; eye.y += 1.85;
        target.copy(origin); target.y += 1.02;
        return selected === 2 && t - last > 3.6;
      },
      stop() { for (const { label } of features) label.scale.y = 1; show(0); },
    };
  };
}

// 接收环位于核心东侧。收缩波前与金环重合时可击拍，每波只计一次。
export function relayPulse(root, core, shell, rings, orbs) {
  const dial = new THREE.Group();
  dial.rotation.y = Math.PI / 2;
  dial.visible = false;
  root.add(dial);
  const fixed = mesh(dial, new THREE.TorusGeometry(1.08, 0.027, 6, 56), light(gold));
  const wave = mesh(dial, new THREE.TorusGeometry(1.08, 0.036, 6, 56), light(cyan, { transparent: true, depthWrite: false }));
  const hits = [-1, 0, 1].map(i => mesh(dial, new THREE.OctahedronGeometry(0.1), light('#334c67'), i * 0.36, -1.49));
  return () => {
    dial.visible = true;
    let score = 0, lastBeat = -1, last = -10, miss = -10;
    return {
      hint: '光圈重合时击拍，共鸣三次',
      update({ t, action, eye, target, cue, hint }) {
        const beat = Math.floor(t / 2.4), phase = t - beat * 2.4;
        const ready = Math.abs(phase - 1.56) < .35 - .075*score;
        if (action && beat !== lastBeat && score < 3) {
          lastBeat = beat;
          if (ready) {
            last = t; hits[score++].material.color.set(gold);
            cue(score === 3 ? 'chime' : 'pulse');
          } else { miss = t; cue('rumble'); hint(phase < 1.56 ? '太早 · 等下轮光圈变金' : '太迟 · 下一轮提早击拍'); }
        }
        const bloom = Math.exp(-(t - last) * 2.4);
        dial.position.copy(core.position); dial.position.x += 2.6;
        wave.scale.setScalar(1 + (1.56 - phase) * 0.84);
        wave.visible = (beat !== lastBeat || t-miss < .21) && score < 3;
        wave.material.opacity = Math.min(1, phase * 3, (2.4 - phase) * 3);
        wave.material.color.set(ready ? gold : t - miss < 0.22 ? pink : cyan);
        fixed.scale.setScalar(1 + bloom * 0.34);
        fixed.visible = score < 3;
        shell.scale.setScalar(1 + bloom * 0.55);
        const finish = score === 3 ? smoothstep(t - last, 0, 2) : 0;
        for (const [i, r] of rings.entries()) r.scale.setScalar(1 + bloom * 0.32 + finish * 0.12 * Math.sin(t * 5 + i));
        for (const b of orbs) b.scale.setScalar(1 + bloom * 2);
        target.copy(core.position);
        eye.copy(target); eye.x += 8.65 + finish * 2; eye.y += 0.4 + finish * 3.4;
        return score === 3 && t - last > 3.5;
      },
      stop() {
        dial.visible = false;
        for (const hit of hits) hit.material.color.set('#334c67');
        for (const m of [shell, ...rings, ...orbs]) m.scale.setScalar(1);
      },
    };
  };
}

// 观景舱沿塔南侧升降，环内留出塔身和斜撑的净空。玻璃内侧没有横穿的导轨。
export function gravityPod(tower, floor, dark, metal, updatables) {
  const pod = new THREE.Group();
  pod.position.set(0, 3.8, 3.86);
  tower.add(pod);
  // 导轨与承托梁固定在塔侧；滑靴随舱体移动，全部避开朝向泄湖的视野。
  const guide = new THREE.Group();
  tower.add(guide);
  for (const x of [-0.48, 0.48]) {
    mesh(guide, new THREE.BoxGeometry(0.12, 16, 0.12), metal, x, 11.3, 2.29);
    for (let i = 0; i < 6; i++) {
      const y = 3.8 + i * 3.2;
      const anchor = 2.05 - (y - 1) / 21;
      mesh(guide, new THREE.BoxGeometry(0.16, 0.19, 2.29 - anchor), dark, x, y, (2.29 + anchor) / 2);
    }
    for (const y of [0, 3.1]) {
      mesh(pod, new THREE.BoxGeometry(0.23, 0.25, 0.4), dark, x, y, -1.43);
    }
  }
  bakeStatic(guide);
  const trim = light(cyan), caution = light(gold);
  const windowMat = new THREE.MeshStandardMaterial({ color: '#a2d7e6', roughness: 0.12, metalness: 0.1,
    transparent: true, opacity: 0.105, side: THREE.DoubleSide, depthWrite: false });
  mesh(pod, new THREE.CylinderGeometry(1.4, 1.4, 3.1, 48, 1, true), windowMat, 0, 1.55);
  for (const y of [0, 3.1]) {
    mesh(pod, new THREE.CylinderGeometry(1.46, 1.46, 0.17, 32), dark, 0, y);
    mesh(pod, new THREE.CylinderGeometry(1.24, 1.24, 0.21, 32), floor, 0, y);
    const edge = y === 0 ? 0.16 : 2.94;
    rim(pod, 1.4, 0.082, metal, edge);
    rim(pod, 1.4, 0.038, dark, edge + (y === 0 ? 0.08 : -0.08));
    rim(pod, 1.46, 0.024, trim, y);
    rim(pod, 1.09, 0.021, trim, y === 0 ? 0.11 : 2.99);
  }
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Group(); rib.rotation.y = (i + 0.5) * Math.PI / 3; pod.add(rib);
    mesh(rib, new THREE.BoxGeometry(0.13, 3, 0.13), metal, 0, 1.55, 1.37);
    mesh(rib, new THREE.BoxGeometry(0.045, 2.62, 0.02), trim, 0, 1.55, 1.296);
    for (const y of [0.22, 2.88]) mesh(rib, new THREE.BoxGeometry(0.23, 0.3, 0.24), dark, 0, y, 1.32);
    for (let j = 0; j < 8; j++) mesh(rib, new THREE.BoxGeometry(j % 4 ? 0.045 : 0.09, 0.014, 0.02), caution, -0.056, 0.55 + j * 0.27, 1.29);
  }
  bakeStatic(pod);
  const motes = Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4 + 0.26;
    return mesh(pod, new THREE.OctahedronGeometry(0.028), i % 2 ? trim : caution, Math.sin(a) * 1.04, 0.7, Math.cos(a) * 1.04);
  });
  updatables.push(t => motes.forEach((m, i) => {
    m.position.y = 1.5 + 1.18 * Math.sin(t * 0.9 + i * 2.2);
    m.rotation.y = t * 1.9 + i;
  }));
  return () => {
    let boost = 0, v = 0, drift = 0, reached = null, nextSound = 0;
    return {
      hint: '升至观景环，左右漂浮俯瞰环礁',
      update({ dt, t, up, down, left, right, action, eye, target, cue }) {
        if (action) boost = boost > 0 || pod.position.y > 15 ? -1 : 1;
        if (up || down) boost = 0;
        const drive = boost || Number(up) - Number(down);
        if (drive && t > nextSound) { nextSound = t + 2.5; cue('air'); }
        v = damp(v, drive * 4.1, drive ? 2.2 : 1.15, dt);
        const y = clamp(pod.position.y + v * dt, 3.8, 15.6);
        if (y === 3.8 || y === 15.6) { v = 0; boost = 0; }
        pod.position.y = y;
        drift = damp(drift, (Number(left) - Number(right)) * 0.49, 1.8, dt);
        eye.copy(tower.position).add(pod.position);
        eye.x += drift + 0.1 * Math.sin(t * 1.2);
        eye.z += 0.4;
        eye.y += 1.68 + 0.2 * Math.sin(t * 1.55) - 0.04 * v;
        target.set(0, 5.2, 0);
        if (y >= 14.7 && reached === null) { reached = t; cue('bell'); }
        trim.color.set(reached === null ? cyan : pink);
        return reached !== null && t - reached > 6;
      },
      stop() { pod.position.y = 3.8; trim.color.set(cyan); },
    };
  };
}
