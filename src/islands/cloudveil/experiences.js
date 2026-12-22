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
  function pose(s, t, closed=-Infinity, fill=0, good=false) {
    const pour = ease(s, 0, 1.18) - ease(closed, .22, 1.23);
    const tilt = ease(s, .68, 1.3) - ease(closed, 0, .54);
    const lift = good ? ease(closed, 1.25, 2.45) - ease(closed, 3.54, 4.65) : 0;
    pot.position.set(-.12 + (cupX + .12) * pour, .209 + .13 * pour + .07 * Math.sin(Math.PI * pour), .055 + (cupZ - .055) * pour);
    pot.rotation.z = .79 * tilt;
    cup.position.set(cupX + .076 * lift, baseY + .345 * lift, cupZ - .39 * lift);
    tea.visible = fill > 0; tea.position.y = .019 + .05 * fill;
    tea.scale.setScalar(.67 + .33 * fill);
    const length = (pot.position.y - baseY - tea.position.y) * ease(s, 1.16, 1.3);
    stream.visible = length > 0 && closed < .29;
    stream.scale.setScalar(1 - ease(closed, 0, .29)); stream.scale.y = length;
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
    let start=Infinity, stop=Infinity, volume=0, level=0, raised=false;
    const good=()=>volume>=.63 && volume<=.83;
    return {
      get gauge() {
        const action = stop < Infinity ? '已收壶' : volume < .56 ? '目标七分' : '收壶';
        return `茶盏 ${Math.round(volume * 100)}%   ·   ${action}`;
      },
      hint: '斟到七分满 · 起壶后再按一次收水，壶嘴还会滴几滴',
      get result() {
        return {success:good(),message:'茶盏 '+Math.round(volume*100)+'% · '+(good()?'恰到好处':volume<.63?'水量不足，稍晚收壶':'斟得太满，提前收壶')};
      },
      update({ t, dt, action, eye, target, cue, hint }) {
        if (action && t < start) start = t;
        const s = t - start;
        if ((action && s>=1.2 || volume>=1) && stop===Infinity) stop=t;
        const closed=t-stop;
        volume=Math.min(1,volume+dt*.47*ease(s,1.16,1.3)*(1-ease(closed,0,.29)));
        const lift=pose(s,t,closed,volume,good());
        if (Math.floor(volume*10)>level && closed<0) {
          level=Math.floor(volume*10);
          if(level===1) cue('water');
          hint(level+' 分满'+(level===6 || level===7?' · 现在收壶':' · 目标七分'));
        }
        if (closed >= .4 && !raised) { cue(good()?'chime':'clay'); raised = true; }
        eye.set(-.12, .54 + .018 * lift, -.94 + .045 * lift).add(origin);
        target.set(.013 - .044 * lift, .19 + .31 * lift, -.048 - .4 * lift).add(origin);
        return closed >= (good()?5:1.38);
      },
      stop() { pose(0, 0); },
    };
  };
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
