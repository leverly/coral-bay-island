import * as THREE from 'three';
import { M, uniqueMat, bakeStatic, canvasTex } from '../../shared/island-kit/kit.js';

const ease = THREE.MathUtils.smoothstep;
const gold = M('#e7b35a', { metalness: .52, roughness: .31 });

function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function band(parent, r, tube, y, material = gold) {
  const trim = part(parent, new THREE.TorusGeometry(r, tube, 6, 36), material, 0, y);
  trim.rotation.x = Math.PI / 2;
  return trim;
}
function vessel(parent, profile, material) {
  return part(parent, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 36), material);
}
function haze() {
  return canvasTex('cv-halo', 64, 64, ctx => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffffff75'); g.addColorStop(1, '#ffffff00');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
}

// 池桥南侧保留一条水道，河灯和倒影共享同一个水面坐标。
export function lanternExperience(pond, waterY, lantern) {
  const { group, petals, core } = lantern;
  const raft = new THREE.Group();
  pond.add(raft);
  raft.add(group);
  core.scale.set(.52, 1.1, .52);
  core.position.y = .17;
  part(group, new THREE.CylinderGeometry(.055, .054, .104, 16), M('#f6d3a1'), 0, .074);
  band(group, .135, .009, .032);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze(), color: '#ffb544', blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = .2; halo.scale.setScalar(.82); halo.renderOrder = 4;
  group.add(halo);
  const gleam = part(raft, new THREE.PlaneGeometry(.86, 1.18), new THREE.MeshBasicMaterial({
    map: haze(), transparent: true, color: '#ffab3e', blending: THREE.AdditiveBlending, depthWrite: false,
  }), 0, .008, .08);
  gleam.rotation.x = -Math.PI / 2; gleam.renderOrder = 2;
  const wake = band(raft, .212, .004, .011, new THREE.MeshBasicMaterial({ color: '#ffe6ab', transparent: true, depthWrite: false }));
  wake.renderOrder = 3;
  function pose(s, t) {
    const lit = ease(s, 0, .6), drift = ease(s, .82, 4.84);
    raft.position.set(.7 - drift * 1.72, waterY, 1.15 - .42 * drift + .12 * Math.sin(Math.PI * drift));
    group.position.y = .018 + .007 * Math.sin(3 * t);
    group.rotation.y = drift * 1.75;
    core.visible = lit > 0;
    core.material.emissiveIntensity = lit * (3.1 + .58 * Math.sin(t * 17));
    petals.forEach(p => { p.material.emissiveIntensity = .03 + lit * 1.14; });
    halo.material.opacity = lit * (.8 + .1 * Math.sin(t * 12));
    gleam.material.opacity = lit * .85;
    const phase = (Math.max(0, s) * 1.15) % 1;
    wake.material.opacity = lit * (1 - phase) * .72;
    wake.scale.setScalar(1 + phase * .92);
  }
  pose(0, 0);
  return () => {
    let start = Infinity, released = false;
    return {
      hint: '点燃灯芯，送河灯顺水漂流',
      update({ t, action, eye, target, cue }) {
        if (action && t < start) { start = t; cue('fire'); }
        const s = t - start, follow = ease(s, .8, 5);
        if (s >= .82 && !released) { cue('water'); released = true; }
        pose(s, t);
        eye.set(.17 - follow * .39, waterY + .55 + follow * .44, 1.93 + follow * .22).add(pond.position);
        target.copy(raft.position).add(pond.position); target.y += .13;
        return s >= 5.75;
      },
      stop() { pose(0, 0); },
    };
  };
}

export function teaExperience(pavilion, tableY, wood) {
  const tray = new THREE.Group();
  tray.position.y = tableY;
  pavilion.add(tray);
  const origin = pavilion.position.clone().add(tray.position);
  const clay = M('#8b4228', { roughness: .43 });
  const glaze = M('#caeee0', { roughness: .21, side: THREE.DoubleSide });
  const amber = M('#c57b16', { roughness: .12, emissive: '#8a4306', emissiveIntensity: .38 });
  part(tray, new THREE.CylinderGeometry(.46, .45, .034, 36), wood, 0, .017);
  band(tray, .437, .005, .035);
  const pot = new THREE.Group(), cup = new THREE.Group();
  tray.add(pot, cup);
  // 以壶嘴为局部原点，倾斜时水柱始终从壶口落入盏心。
  const body = new THREE.Group();
  body.position.set(.29, -.175, 0); pot.add(body);
  vessel(body, [[0,0],[.092,0],[.134,.026],[.158,.089],[.148,.142],[.09,.195],[0,.2]], clay);
  vessel(body, [[.1,.192],[.105,.202],[.065,.221],[0,.227]], clay);
  band(body, .097, .004, .195);
  part(body, new THREE.SphereGeometry(.026, 16, 10), clay, 0, .24);
  part(body, new THREE.TorusGeometry(.093, .019, 8, 24), clay, .157, .112);
  const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(-.11,.071,0), new THREE.Vector3(-.193,.091,0), new THREE.Vector3(-.255,.164,0), new THREE.Vector3(-.29,.175,0)]);
  part(body, new THREE.TubeGeometry(neck, 16, .022, 10), clay);
  bakeStatic(pot);
  const cupX = -.125, cupZ = -.145;
  const dish = part(tray, new THREE.CylinderGeometry(.135,.106,.013,32), glaze, cupX, .041, cupZ);
  const baseY = dish.position.y + .0065;
  vessel(cup, [[0,0],[.052,0],[.052,.012],[.074,.035],[.088,.081],[.081,.081],[.07,.04],[.048,.017],[0,.017]], glaze);
  band(cup, .085, .003, .081); band(cup, .052, .002, .009);
  bakeStatic(cup);
  const tea = part(cup, new THREE.CircleGeometry(.077, 32), amber);
  tea.rotation.x = -Math.PI / 2;
  const stream = part(tray, new THREE.CylinderGeometry(.007, .005, 1, 9), amber, cupX, 0, cupZ);
  const steam = Array.from({ length: 4 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haze(), depthWrite: false }));
    sprite.scale.set(.068, .165, 1); cup.add(sprite); return sprite;
  });
  function pose(s, t) {
    const pour = ease(s, 0, 1.18) - ease(s, 2.8, 3.9);
    const tilt = ease(s, .68, 1.3) - ease(s, 2.62, 3.14);
    const fill = ease(s, 1.23, 2.7);
    const lift = ease(s, 3.75, 4.95) - ease(s, 6.04, 7.15);
    pot.position.set(-.12 + (cupX + .12) * pour, .209 + .13 * pour + .07 * Math.sin(Math.PI * pour), .055 + (cupZ - .055) * pour);
    pot.rotation.z = .79 * tilt;
    cup.position.set(cupX + .076 * lift, baseY + .345 * lift, cupZ - .39 * lift);
    tea.visible = fill > 0; tea.position.y = .019 + .05 * fill;
    tea.scale.setScalar(.67 + .33 * fill);
    const length = (pot.position.y - baseY - tea.position.y) * ease(s, 1.16, 1.3);
    stream.visible = length > 0 && s < 2.78;
    stream.scale.setScalar(1 - ease(s, 2.58, 2.78)); stream.scale.y = length;
    stream.position.y = pot.position.y - length / 2;
    steam.forEach((sprite, i) => {
      const k = (t * .66 + i / steam.length) % 1;
      sprite.position.set(.026 * Math.sin(i * 8 + t * 3), .09 + k * .225, .018 * Math.sin(i));
      sprite.material.opacity = fill * .44 * Math.sin(k * Math.PI);
    });
    return lift;
  }
  pose(0, 0);
  return () => {
    let start = Infinity, poured = false, raised = false;
    return {
      hint: '倾壶斟茶，举盏观山',
      update({ t, action, eye, target, cue }) {
        if (action && t < start) start = t;
        const s = t - start, lift = pose(s, t);
        if (s >= 1.16 && !poured) { cue('water'); poured = true; }
        if (s >= 3.76 && !raised) { cue('chime'); raised = true; }
        eye.set(-.12, .54 + .018 * lift, -.94 + .045 * lift).add(origin);
        target.set(.013 - .044 * lift, .19 + .31 * lift, -.048 - .4 * lift).add(origin);
        return s >= 7.55;
      },
      stop() { pose(0, 0); },
    };
  };
}

function timedGardenExperience({ hint, duration = 6.4, eye = [0, 2.0, 4.2], target = [0, 1.25, 0], phases = [] }) {
  return () => {
    let start = Infinity;
    let lastPhase = -1;
    return {
      hint,
      update({ t, action, eye: outEye, target: outTarget, cue, left, right, up, down }) {
        if (action && t < start) { start = t; cue('start'); }
        const s = t - start;
        const p = Math.max(0, Math.min(1, s / duration));
        const phase = Math.min(phases.length - 1, Math.floor(p * phases.length));
        if (start < Infinity && phase !== lastPhase) {
          lastPhase = phase;
          if (phase > 0) cue(phases[phase].cue || 'step');
        }
        const steer = (Number(right) - Number(left)) * 0.18;
        const lift = (Number(up) - Number(down)) * 0.12;
        outEye.set(eye[0] + steer, eye[1] + lift + Math.sin(Math.PI * p) * 0.08, eye[2]);
        outTarget.set(target[0] + steer * 0.25, target[1] + lift * 0.2, target[2]);
        return s >= duration;
      },
      stop() {},
    };
  };
}

/** 留园水院：按 E 开始，沿曲桥寻找三处借景。 */
export function gardenViewExperience() {
  return timedGardenExperience({
    hint: '按 E 起步，左右环视三处花窗借景',
    duration: 6.6,
    eye: [-15.1, 1.9, -4.1], target: [-12.8, 1.35, -8.4],
    phases: [{ cue: 'water' }, { cue: 'chime' }, { cue: 'air' }],
  });
}

/** 太湖石叠景：微调视线和园石层次，完成一幅框景。 */
export function stoneGardenExperience() {
  return timedGardenExperience({
    hint: '按 E 开始，A/D 微调园石与花窗的框景',
    duration: 6.2,
    eye: [-23.5, 2.1, -5.9], target: [-21.4, 1.35, -8.5],
    phases: [{ cue: 'air' }, { cue: 'stone' }, { cue: 'chime' }],
  });
}

/** 苏作木版印花：推动木版，压出园林窗花。 */
export function printExperience() {
  return timedGardenExperience({
    hint: '按 E 开始，W/S 推动木版完成印花',
    duration: 5.8,
    eye: [-29.2, 1.85, 5.6], target: [-27.4, 1.25, 4.9],
    phases: [{ cue: 'start' }, { cue: 'wood' }, { cue: 'water' }],
  });
}

/** 水榭昆曲：跟随水袖节拍完成一折身段。 */
export function kunquExperience() {
  return timedGardenExperience({
    hint: '按 E 开始，左右跟随水袖节拍',
    duration: 7.0,
    eye: [8.5, 1.95, -17.6], target: [8.6, 1.4, -20.2],
    phases: [{ cue: 'start' }, { cue: 'chime' }, { cue: 'air' }, { cue: 'bell' }],
  });
}

export function bellExperience(tower, beam, wood, red) {
  const mount = new THREE.Group();
  mount.position.copy(beam.position); tower.add(mount);
  const origin = tower.position.clone().add(mount.position);
  const bronze = uniqueMat('#8a7442', { metalness: .55, roughness: .38, emissive: '#c48825' });
  const bell = new THREE.Group(), striker = new THREE.Group();
  mount.add(bell, striker);
  part(bell, new THREE.TorusGeometry(.15, .037, 8, 24), bronze, 0, -.191);
  vessel(bell, [[.424,-1.26],[.465,-1.25],[.466,-1.19],[.4,-1.08],[.36,-.57],[.315,-.44],[.225,-.356],[.09,-.33],[0,-.33]], bronze);
  for (const [y,r] of [[-1.21,.465],[-1.1,.413],[-.7,.372],[-.53,.349]]) band(bell, r, .011, y);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    part(bell, new THREE.SphereGeometry(.029, 8, 6), gold, .362 * Math.cos(a), -.612, .362 * Math.sin(a));
  }
  bakeStatic(bell);
  part(mount, new THREE.BoxGeometry(.14,.15,1.68), red, 0, 0, .79);
  striker.position.z = .98;
  for (const z of [-.32, .32]) {
    part(striker, new THREE.CylinderGeometry(.014,.014,.985,7), M('#775432'), 0, -.5, z);
    part(striker, new THREE.TorusGeometry(.102,.014,6,16), gold, 0, -1.035, z);
  }
  part(striker, new THREE.CylinderGeometry(.1,.1,1.05,16), wood, 0, -1.035).rotation.x = Math.PI / 2;
  part(striker, new THREE.CylinderGeometry(.026,.024,.52,8), red, 0, -1.34, .43);
  part(striker, new THREE.SphereGeometry(.054, 10, 8), gold, 0, -1.6, .43);
  bakeStatic(striker);
  const waves = [0,1,2].map(() => band(mount, 1, .006, -1.08, new THREE.MeshBasicMaterial({ color: '#ffe6a1', transparent: true, depthWrite: false })));
  function pose(s) {
    const age = Math.max(0, s - 1.35);
    const recoil = Math.sin(age * 6.5) * Math.exp(-age * 1.24);
    striker.rotation.x = -.64 * ease(s, 0, .95) + .69 * ease(s, .95, 1.35) - .14 * ease(age, 0, .18) - .19 * recoil;
    bell.rotation.x = .144 * Math.sin(7.8 * age) * Math.exp(-age * .92);
    bronze.emissiveIntensity = .095 + .75 * Math.exp(-age * 2.5) * Number(s >= 1.35);
    waves.forEach((wave, i) => {
      const u = ease(age - i * .48, 0, 2.14);
      wave.visible = u > 0 && u < 1;
      wave.scale.setScalar(.43 + u * 2.68);
      wave.material.opacity = .65 * (1 - u);
    });
  }
  pose(0);
  return () => {
    let start = Infinity, struck = false;
    return {
      hint: '拉起木槌，松绳撞钟',
      update({ action, t, eye, target, cue }) {
        if (action && t < start) { start = t; cue('air'); }
        const s = t - start, pull = ease(s, 0, .95) - ease(s, 1, 1.6), echo = ease(s, 1.35, 4.8);
        pose(s);
        if (!struck && s >= 1.35) { struck = true; cue('bell'); }
        eye.set(1.61 + .32 * echo, -.74 + .28 * echo, 1.89 + .2 * pull + .86 * echo).add(origin);
        target.set(0, -.91 + .14 * echo, .53 + .35 * pull - .33 * echo).add(origin);
        return s >= 5.45;
      },
      stop() { pose(0); },
    };
  };
}
