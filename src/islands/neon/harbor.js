import * as THREE from 'three';
import { bakeStatic, cylBetween } from '../../shared/island-kit/kit.js';
import { makeRect } from '../../shared/core/collision.js';
import { buildReef } from './reef.js';

const { clamp, smoothstep } = THREE.MathUtils;
const amber = '#ffbe4a', cyan = '#62f5ff', green = '#72ffac';
const lamp = color => new THREE.MeshBasicMaterial({ color });
const sides = [-1, 1];

function mount(parent, obj, x = 0, y = 0, z = 0) {
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
function box(parent, mat, x, y, z, w, h, d) {
  return mount(parent, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z);
}
function drum(parent, mat, x, y, z, r, h) {
  return mount(parent, new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), mat), x, y, z);
}
function rod(parent, mat, a, b, r) {
  parent.add(cylBetween(new THREE.Vector3(...a), new THREE.Vector3(...b), r, r, mat));
}
// 只转到岛内坐标，跨岛的世界偏移由公共第一人称控制器处理。
function local(dock, v, x, y, z) {
  return v.set(x, y, z).applyQuaternion(dock.quaternion).add(dock.position);
}

export function buildHarbor(root, projects, experiences, updatables, steel, trim) {
  const colliders = [], walkDecks = [], signAt = {};
  const paint = new THREE.MeshStandardMaterial({ color: '#ec8432', roughness: 0.46, metalness: 0.28 });
  const mat = { steel, trim, paint, gold: lamp(amber), blue: lamp(cyan) };
  for (const project of projects) {
    const crane = project.key === 'neon_crane';
    const dock = mount(root, new THREE.Group(), project.x, 0, project.z);
    dock.name = project.key;
    dock.rotation.y = Math.atan2(project.x, project.z);
    dock.translateZ(-1.2); // 局部 -Z 指向湖心；栈桥岸端与项目坐标重合。
    const fixed = mount(dock, new THREE.Group());
    const block = (x, z, hx, hz) => {
      const p = local(dock, new THREE.Vector3(), x, 0, z);
      colliders.push(makeRect(p.x, p.z, hx, hz, dock.rotation.y));
    };
    const deck = box(fixed, steel, 0, 0.83, 0, 2.32, 0.22, 2.4);
    walkDecks.push({ group: dock, mesh: deck, material: 'metal' });
    for (let i = -5; i <= 5; i++) box(fixed, trim, 0, 0.944, i * 0.21, 1.83, 0.009, 0.018);
    for (const s of sides) {
      const x = s * 1.08;
      if (s === Math.sign(project.z)) {
        // 圆牌与远离路灯一侧的岸端栏柱共轴，入口中线留给游客。
        const post = local(dock, new THREE.Vector3(), x, 0, 1.08);
        signAt[project.key] = { x: post.x, z: post.z };
      }
      for (const z of [-1.08, 0, 1.08]) {
        drum(fixed, steel, x, 0.16, z, 0.12, 1.6);
        drum(fixed, trim, x, 1.43, z, 0.044, 1);
        drum(fixed, paint, x, 1.03, z, 0.083, 0.18);
      }
      for (const y of [1.39, 1.93]) rod(fixed, trim, [x, y, -1.1], [x, y, 1.1], 0.038);
      box(fixed, crane ? mat.gold : mat.blue, x, 1.04, 0, 0.035, 0.032, 2.2);
      block(x, 0, 0.07, 1.13);
    }
    // 操作台隔开游客区和升降机械，台后为不可步入的设备平台。
    box(fixed, steel, 0, 1.33, -1.04, 2.1, 0.82, 0.32);
    box(fixed, trim, 0, 1.77, -1.02, 2.07, 0.09, 0.47).rotation.x = 0.22;
    for (const s of sides) {
      drum(fixed, steel, s * 0.87, 1.83, -0.96, 0.115, 0.09);
      drum(fixed, trim, s * 0.87, 1.93, -0.96, 0.032, 0.18);
      drum(fixed, paint, s * 0.87, 2.01, -0.96, 0.069, 0.13);
    }
    for (let i = -4; i <= 4; i++) box(fixed, i === 0 ? mat.gold : mat.blue, i * 0.089, 1.84, -1.01, 0.056, 0.025, 0.076);
    block(0, -1.01, 1.12, 0.24);
    if (crane) {
      block(0, -3.45, 2.8, 0.97);
      experiences[project.key] = freight(dock, fixed, mat);
    } else {
      block(0, -1.96, 0.95, 0.8);
      experiences[project.key] = sounding(dock, fixed, mat, updatables);
    }
    bakeStatic(fixed);
  }
  return { colliders, walkDecks, signAt };
}

function freight(dock, fixed, { steel, trim, paint, gold, blue }) {
  const z = -3.45, limit = 1.42;
  const bed = mount(fixed, new THREE.Group(), 0, 0, z);
  box(bed, steel, 0, 0.78, 0, 5.6, 0.32, 1.94);
  box(bed, steel, 0, 0.74, 1.62, 1.95, 0.24, 1.34);
  box(bed, paint, 0, 3.98, 0, 5.64, 0.37, 0.43);
  for (const s of sides) {
    const x = s * 2.54;
    for (const t of sides) {
      drum(bed, steel, x, -0.65, t * 0.7, 0.15, 3.1);
      rod(bed, trim, [x, 0.94, t * 0.73], [x, 3.93, t * 0.12], 0.105);
      box(bed, paint, x, 1.04, t * 0.73, 0.39, 0.2, 0.4);
      rod(bed, steel, [x, 3.16, t * 0.27], [x - s * 0.63, 3.89, t * 0.16], 0.061);
    }
    box(bed, steel, 0, 3.78, s * 0.19, 5.62, 0.078, 0.13);
    box(bed, trim, 0, 4.18, s * 0.19, 5.62, 0.07, 0.13);
    drum(bed, gold, x, 4.29, 0, 0.09, 0.18);
    const pad = mount(bed, new THREE.Group(), s * limit, 0, 0);
    box(pad, trim, 0, 1, 0, 1.59, 0.12, 1.32);
    box(pad, steel, 0, 1.065, 0, 1.34, 0.01, 1.08);
    for (const t of sides) {
      box(pad, s < 0 ? gold : blue, t * 0.73, 1.076, 0, 0.075, 0.036, 1.31);
      box(pad, s < 0 ? gold : blue, 0, 1.05, t * 0.66, 1.6, 0.11, 0.04);
    }
  }
  for (let i = -13; i <= 13; i++) box(bed, steel, 0.19 * i, 3.89, 0.22, 0.045, i % 3 ? 0.07 : 0.14, 0.02);

  const cargo = mount(dock, new THREE.Group(), -limit, 1.07, z);
  box(cargo, paint, 0, 0.48, 0, 1.23, 0.96, 0.96);
  for (let i = -4; i <= 4; i++) box(cargo, paint, i * 0.119, 0.48, 0, 0.052, 0.88, 1.02);
  for (const s of sides) {
    box(cargo, steel, s * 0.59, 0.48, 0, 0.093, 0.96, 1.04);
    box(cargo, trim, 0, 0.48 + s * 0.44, 0, 1.29, 0.08, 1.05);
    box(cargo, trim, s * 0.27, 0.48, 0.526, 0.052, 0.89, 0.044);
  }
  bakeStatic(cargo);
  const cart = mount(dock, new THREE.Group(), 0, 0, z);
  box(cart, steel, 0, 3.66, 0, 1.03, 0.18, 0.67);
  for (const s of sides) {
    box(cart, trim, 0, 3.86, s * 0.32, 1, 0.34, 0.09);
    for (const t of sides) drum(cart, steel, t * 0.34, 3.9, s * 0.39, 0.11, 0.084).rotation.x = Math.PI / 2;
  }
  bakeStatic(cart);
  const cables = mount(cart, new THREE.Group(), 0, 3.57);
  const head = mount(cart, new THREE.Group());
  box(head, paint, 0, 0.09, 0, 1.39, 0.18, 1.09);
  const lock = lamp(amber);
  box(head, lock, 0, 0.1, 0.552, 1.04, 0.076, 0.024);
  for (const s of sides) {
    box(head, steel, s * 0.667, 0.02, 0, 0.053, 0.26, 1.12);
    for (const t of sides) drum(cables, steel, s * 0.41, -0.5, t * 0.24, 0.018, 1);
  }
  bakeStatic(cables);
  bakeStatic(head);
  function lift(y) {
    head.position.y = y;
    cables.scale.y = 3.57 - y - 0.18;
  }
  function reset() {
    cart.position.x = head.position.x = cables.rotation.z = 0;
    cargo.position.set(-limit, 1.07, z);
    lock.color.set(amber);
    lift(3.12);
  }
  reset();
  return () => {
    const hint = '向左移到黄箱上方，灯变绿后互动抓取';
    let carrying = false, start = null, aligned = false, velocity = 0, sway = 0, swing = 0;
    return {
      hint,
      update({ dt, t, left, right, action, eye, target, cue, hint: show }) {
        if (start === null) {
          // Accelerating the trolley excites the suspended load. The cable,
          // lifting head and box must describe the same swing.
          const prev = velocity;
          velocity = THREE.MathUtils.damp(prev, (right-left)*(carrying?1.42:1.62), 6, dt);
          const x = cart.position.x = clamp(cart.position.x + velocity*dt, -limit, limit);
          if (Math.abs(x) >= limit) velocity=0;
          swing += (-21*sway - 4.1*swing)*dt - .76*(velocity-prev);
          sway = clamp(sway + swing*dt,-.36,.36);
          head.position.x = sway;
          cables.rotation.z = Math.atan2(sway,.27);
          cables.scale.y = Math.hypot(.27,sway);
          if (carrying) cargo.position.x = x+sway;
          const dest = carrying ? limit : -limit;
          const ready = Math.abs(dest-x-sway)<.16 && Math.abs(velocity+swing)<.39 && Math.abs(sway)<.108;
          if (ready !== aligned) {
            aligned = ready;
            lock.color.set(ready ? green : amber);
            if (ready) cue('pulse');
            show?.(ready ? (carrying ? '对准蓝色泊位，互动放箱' : '已对准，互动抓取货箱')
              : carrying ? '向右移到蓝色泊位' : hint);
          }
          if (action && ready) {
            start = t;
            cart.position.x = dest;
            velocity = swing = sway = head.position.x = cables.rotation.z = 0;
            if (carrying) cargo.position.x = dest;
            cue('servo');
            show?.(carrying ? '正在卸货' : '吊具已锁定，正在起吊');
          } else if (action) cue('rumble');
        }
        if (start !== null) {
          const elapsed = t - start;
          // 先降钩、停留锁定再起钩；卸货时货箱只跟随下降段。
          const lowering = 1 - smoothstep(elapsed, 0, 0.72);
          const raising = smoothstep(elapsed, 0.93, 1.68);
          lift(2.03 + (lowering + raising) * 1.09);
          cargo.position.y = 1.07 + (carrying ? lowering : raising) * 1.09;
          if (elapsed >= 1.68 && !carrying) {
            carrying = true; start = null; aligned = false;
            lock.color.set(amber);
            show?.('向右移到蓝色泊位，灯变绿后互动放箱');
            cue('servo');
          }
        }
        local(dock, eye, 0, 2.62, 0.46);
        local(dock, target, cart.position.x * 0.68, 2.37, z);
        return carrying && start !== null && t - start >= 2.05;
      },
      stop: reset,
    };
  };
}

function sounding(dock, fixed, mat, updatables) {
  const { steel, trim, paint, gold, blue } = mat;
  const yTop = 0.84, yBottom = -1.55, z = -5.58;
  // 悬臂、卷扬筒、滑轮与吊索。镜头装在潜航器前端，沿吊索垂直运动。
  box(fixed, steel, 0, 0.79, -1.95, 1.93, 0.29, 1.56);
  drum(fixed, trim, 0, 1.15, -2.07, 0.62, 0.44);
  drum(fixed, steel, 0, 2.12, -2.07, 0.25, 1.62);
  drum(fixed, paint, 0, 2.96, -2.07, 0.36, 0.32);
  for (const s of sides) {
    drum(fixed, steel, s * 0.76, -0.1, -2.5, 0.13, 1.83);
    box(fixed, paint, s * 0.19, 3, -3.86, 0.13, 0.25, 3.9);
    rod(fixed, trim, [s * 0.17, 2, -2.07], [s * 0.19, 2.94, -4.25], 0.065);
    drum(fixed, trim, s * 0.17, 3, z, 0.2, 0.08).rotation.z = Math.PI / 2;
  }
  drum(fixed, steel, 0, 3.13, -2.15, 0.24, 0.34).rotation.z = Math.PI / 2;
  rod(fixed, steel, [0, 3.36, -2.15], [0, 3.18, z], 0.022);
  const tether = drum(dock, steel, 0, 0, z, 0.023, 1);
  const rov = mount(dock, new THREE.Group(), 0, yTop, z);
  box(rov, paint, 0, 0, 0, 0.74, 0.43, 0.72);
  drum(rov, steel, 0, 0.21, 0, 0.11, 0.14);
  drum(rov, steel, 0, 0, -0.37, 0.17, 0.15).rotation.x = Math.PI / 2;
  drum(rov, blue, 0, 0, -0.45, 0.105, 0.016).rotation.x = Math.PI / 2;
  for (const s of sides) {
    drum(rov, trim, s * 0.4, 0, 0, 0.15, 0.81).rotation.x = Math.PI / 2;
    box(rov, steel, s * 0.19, -0.24, -0.32, 0.082, 0.07, 1.35);
    drum(rov, paint, s * 0.19, -0.26, -0.93, 0.065, 0.23).rotation.x = Math.PI / 2;
    drum(rov, blue, s * 0.19, -0.26, -1.05, 0.052, 0.015).rotation.x = Math.PI / 2;
  }
  bakeStatic(rov);
  const buoys = mount(dock, new THREE.Group(), 0, 0, -7.34);
  for (const s of sides) {
    const x = s * 1.32;
    drum(buoys, steel, x, 0, 0, 0.29, 0.26);
    drum(buoys, paint, x, 0.16, 0, 0.25, 0.15);
    drum(buoys, trim, x, 0.43, 0, 0.059, 0.52);
    drum(buoys, s < 0 ? gold : blue, x, 0.76, 0, 0.073, 0.19);
    drum(buoys, steel, x, 0.87, 0, 0.092, 0.04);
  }
  bakeStatic(buoys);
  updatables.push(t => { buoys.position.y = 0.054 * Math.sin(t * 1.8); buoys.rotation.z = 0.04 * Math.sin(t * 1.27); });
  const reef = buildReef(dock, mat);
  function move(y) {
    rov.position.y = y;
    tether.scale.y = 3 - y - 0.26;
    tether.position.y = 3 - tether.scale.y / 2;
    reef.group.visible = y < 0;
  }
  function reset() {
    move(yTop);
    reef.update(0, 0);
  }
  reset();
  return () => {
    const hint = '向下潜入礁群，靠近金色信标后互动扫描';
    let start = null, ready = false, scanned = false, landed = null, rate=0;
    return {
      hint,
      update({ dt, t, down, up, action, eye, target, cue, hint: show }) {
        if (start === null || (scanned && landed === null)) {
          rate = THREE.MathUtils.damp(rate, (up-down)*1.28 + .12, 3.4, dt);
          move(clamp(rov.position.y + rate*dt, yBottom, yTop));
          if (rov.position.y === yBottom || rov.position.y === yTop) rate=0;
        }
        const y = rov.position.y;
        if (start === null) {
          if (ready !== (y <= yBottom + .23 && Math.abs(rate)<.36)) {
            ready = !ready;
            show?.(ready ? '已进入声呐范围，互动扫描' : hint);
            if (ready) cue('sonar');
          }
          if (action && ready) {
            start = t; cue('sonar'); show?.('声呐扫描中');
          } else if (action) cue('rumble');
        } else if (!scanned && t - start >= 1.6) {
          scanned = true; cue('chime'); show?.('已收到回波，向上浮出水面回收');
        }
        if (scanned && y === yTop && landed === null) {
          landed = t; cue('servo'); show?.('潜航器已回收');
        }
        if (reef.group.visible) reef.update(t, start === null ? 0 : clamp((t - start) / 1.6, 0, 1));
        local(dock, eye, 0, y, z - 0.49);
        local(dock, target, 0, y - 0.59, -8.2);
        return landed !== null && t - landed >= 0.65;
      },
      stop: reset,
    };
  };
}
