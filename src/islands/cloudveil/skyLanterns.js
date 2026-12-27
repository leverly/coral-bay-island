import * as THREE from 'three';
import { createRng } from '../../shared/core/rng.js';
import { bakeStatic, canvasTex } from '../../shared/island-kit/kit.js';
import { MIRROR_LAYER } from './canal.js';
import { height } from './terrain.js';

const { smoothstep } = THREE.MathUtils;

// 四幅纸拼成上宽下窄的灯囊。收圆四角，底下留口，从低处也能看到灯芯。
function envelope(segments, distant = false) {
  const profile = [[.22, 0], [.23, .024], [.322, .48], [.33, .77], [.298, .86], [.24, .89], [0, .92]];
  // 灯群简化灯芯，用同一张纸面贴图的亮部表现底口透出的火光。
  if (distant) profile.unshift([0, .095], [.196, .068]);
  const geo = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), segments, -Math.PI / 4);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i), y = position.getY(i);
    const k = x || z ? Math.hypot(x, z) / (x ** 6 + z ** 6) ** (1 / 6) : 1;
    position.setXYZ(i, x * k, y, z * k);
    uv.setXY(i, uv.getX(i) * 4, y / .92);
  }
  return geo;
}

function paperTexture() {
  return canvasTex('cv-sky-lantern', 384, 512, (c, w, h) => {
    const rng = createRng(816);
    const paper = c.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of [[0,'#92231d'], [.15,'#ee4425'], [.54,'#ff7c29'], [.9,'#ffce6b'], [1,'#ff9133']])
      paper.addColorStop(at, color);
    c.fillStyle = paper;
    c.fillRect(0, 0, w, h);
    const flame = c.createRadialGradient(192, 456, 4, 192, 456, 280);
    flame.addColorStop(0, '#fff8c7');
    flame.addColorStop(1, '#ffad4600');
    c.fillStyle = flame;
    c.fillRect(0, 0, w, h);
    // 折痕、搭接的纸边和纤维
    for (let x = 0; x <= w; x += 48) {
      c.fillStyle = '#7b211423'; c.fillRect(x, 0, 2, h);
      c.fillStyle = '#fff4ba25'; c.fillRect(x + 2, 0, 2, h);
    }
    for (let i = 0; i < 9600; i++) {
      c.fillStyle = i % 2 ? '#fffbc31b' : '#83271513';
      c.fillRect(rng() * w, rng() * h, rng.range(.5, 3), rng.range(.6, 5));
    }
    c.fillStyle = '#811d17a6';
    for (const x of [0, w - 7]) c.fillRect(x, 0, 7, h);
    for (const y of [44, 53, 472, 481]) c.fillRect(0, y, w, 3);
    c.fillRect(0, h - 11, w, 11);
    c.translate(192, 238);
    c.strokeStyle = '#a72a1d'; c.lineWidth = 4;
    c.rotate(Math.PI / 4);
    c.strokeRect(-78, -78, 156, 156);
    c.strokeRect(-86, -86, 172, 172);
    c.rotate(-Math.PI / 4);
    c.fillStyle = '#831e18';
    c.font = 'bold 115px STKaiti, KaiTi, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('福', 0, 3);
  }, { repeat: [1, 1] });
}

function glowTexture() {
  return canvasTex('cv-lantern-glow', 128, 128, c => {
    const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, '#ffffffff');
    glow.addColorStop(.2, '#ffffff73');
    glow.addColorStop(.5, '#ffffff19');
    glow.addColorStop(1, '#ffffff00');
    c.fillStyle = glow;
    c.fillRect(0, 0, 128, 128);
  });
}

// 近处从水面起飞，远处从屋脊后接力升起。灯身和柔光各用一次实例绘制。
function lanternFleet(root, origin, map, glow) {
  const rng = createRng(2209);
  const lamps = Array.from({ length: 460 }, (_, i) => {
    const near = i < 32;
    const distance = near ? rng.range(6, 12) : rng.range(16, 85);
    const azimuth = i < 390 ? rng.range(-1.24, 1.24) : rng.range(-Math.PI, Math.PI);
    const dx = Math.sin(azimuth) * distance, dz = -Math.cos(azimuth) * distance;
    return {
      // 近景沿两侧错开放灯，留出玩家这盏灯的上升路线。
      x: origin.x + dx + (near ? Math.sign(dx) * 1.9 : 0), z: origin.z + dz,
      y: near ? 1.8 : 3 + distance * rng.range(.14, i % 5 === 0 ? 3.5 : 1.58),
      delay: near ? rng.range(.15, 6.4) : rng.range(.2, 3.9),
      speed: rng.range(1.12, 2.1), phase: rng() * Math.PI * 2,
      size: rng.range(.75, near ? 1.16 : 1.43), drift: rng.range(.13, .66),
      color: new THREE.Color(rng.pick(['#ffae78', '#ffdfad', '#fffbd8', '#ff8954'])),
    };
  });
  const body = new THREE.InstancedMesh(envelope(12, true), new THREE.MeshBasicMaterial({
    map, fog: false,
  }), lamps.length);
  const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.7, 3.7), new THREE.MeshBasicMaterial({
    map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    color: '#ff872a', opacity: .45,
  }), lamps.length);
  body.name = 'cloudveil-sky-lanterns';
  for (const mesh of [body, halo]) {
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.layers.enable(MIRROR_LAYER);
    root.add(mesh);
  }
  const pose = new THREE.Object3D(), color = new THREE.Color(), facing = new THREE.Matrix4();
  return (s, eye) => {
    if (s <= 0) {
      body.visible = halo.visible = false;
      return;
    }
    let count = 0;
    for (const lamp of lamps) {
      const age = s - lamp.delay;
      if (age <= 0) continue;
      const phase = lamp.phase + age * .86;
      const size = lamp.size * smoothstep(age, 0, 1.12);
      pose.position.set(lamp.x + age * lamp.drift + .44 * Math.sin(phase),
        lamp.y + age * lamp.speed, lamp.z - .23 * age + .27 * Math.cos(phase));
      pose.rotation.set(.09 * Math.sin(phase), phase * .24, -.11 * Math.cos(phase) - .065);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      body.setMatrixAt(count, pose.matrix);
      body.setColorAt(count, color.copy(lamp.color).multiplyScalar(3.2 + .36 * Math.sin(phase * 5)));
      pose.position.y += size * .34;
      pose.quaternion.setFromRotationMatrix(facing.lookAt(eye, pose.position, pose.up));
      pose.updateMatrix();
      halo.setMatrixAt(count++, pose.matrix);
    }
    body.count = halo.count = count;
    body.visible = halo.visible = count > 0;
    body.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
    if (count) body.instanceColor.needsUpdate = true;
  };
}

export function buildSkyLanterns({ root, m, projects, experiences, part, block, colliders, rect }, night) {
  const project = projects.find(p => p.key === 'cloudveil_skylantern');
  const x = project.x, z = project.z - 1.36;
  const desk = new THREE.Group();
  desk.position.set(x, height(x, z), z);
  block(desk, m.timber, 0, .89, 0, 1.68, .115, .8);
  block(desk, m.red, 0, .78, 0, 1.46, .116, .66);
  block(desk, m.bronze, 0, .848, 0, 1.7, .025, .81);
  for (const side of [-1, 1]) {
    for (const dz of [-.27, .27]) block(desk, m.dark, side * .66, .43, dz, .1, .86, .1);
    block(desk, m.timber, side * .66, .22, 0, .082, .08, .6);
  }
  part(desk, new THREE.CylinderGeometry(.342, .285, .07, 32), m.bronze, 0, .982, 0);
  bakeStatic(desk);
  root.add(desk);
  colliders.push(rect(x, z, .84, .4));

  const origin = desk.position.clone();
  origin.y += 1.018;
  const lantern = new THREE.Group();
  lantern.name = 'cloudveil-wish';
  root.add(lantern);
  const map = paperTexture(), glow = glowTexture();
  const paper = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
  part(lantern, envelope(32), paper, 0, 0, 0);
  part(lantern, new THREE.TorusGeometry(.221, .009, 6, 32), m.timber, 0, .009, 0).rotation.x = Math.PI / 2;
  for (const a of [0, Math.PI / 2]) block(lantern, m.dark, 0, .01, 0, .45, .008, .008).rotation.y = a;
  const ember = new THREE.MeshBasicMaterial({ color: '#5e3219' });
  block(lantern, ember, 0, .02, 0, .096, .035, .096);
  const wick = part(lantern, new THREE.SphereGeometry(.05, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3, .61) }), 0, .103, 0);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow, color: '#ff8c32', depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.position.y = .25;
  halo.scale.setScalar(2.4);
  lantern.add(halo);
  const fly = lanternFleet(root, origin, map, glow);
  function reset() {
    night.value = 0;
    fly(0);
    lantern.position.copy(origin);
    lantern.rotation.set(0, 0, 0);
    paper.color.setScalar(.53);
    ember.color.set('#5e3219');
    wick.visible = halo.visible = false;
  }
  reset();
  experiences[project.key] = () => {
    let lit = Infinity, released = Infinity, chimed = false;
    return {
      hint: '点亮孔明灯，再按一次松手放飞',
      get gauge() { return lit === Infinity ? '点亮灯芯' : released === Infinity ? '再按一次 · 放飞孔明灯' : ''; },
      result: { success: true, message: '孔明灯升空 · 愿万家平安' },
      update({ t, action, eye, target, cue, aspect }) {
        if (action && lit === Infinity) { lit = t; cue('fire'); }
        else if (action && released === Infinity) { released = Math.max(t, lit + .85); cue('air'); }
        const s = Math.max(0, t - released);
        const heat = smoothstep(t - lit, 0, .85);
        night.value = smoothstep(t, 0, 1.45);
        const flicker = .09 * Math.sin(t * 13) + .05 * Math.sin(t * 23);
        paper.color.setScalar(.53 + heat * (1.82 + flicker));
        ember.color.setRGB(.11 + heat * 3, .032 + heat * .8, .01 + heat * .09);
        wick.visible = halo.visible = heat > 0;
        wick.scale.y = 1.46 + flicker * 2;
        halo.material.opacity = heat * (.57 + flicker);
        // 热气积蓄后逐渐达到匀速，风把灯送过灯河。
        const lift = s - 1 + Math.exp(-s);
        lantern.position.set(.38 * lift + .24 * Math.sin(lift), 1.52 * lift, -1.26 * lift).add(origin);
        lantern.rotation.set(.055 * Math.sin(lift * 2), .27 * lift, -.128 * Math.sin(lift * 1.45));
        const rise = smoothstep(s, 0, 6);
        const back = aspect < .8 ? 1.92 : 1.45;
        eye.set(-.08, .51 + 1.65 * rise, back - .78 * rise).add(origin);
        target.copy(lantern.position);
        target.y += .44;
        fly(s, eye);
        if (s >= 3.6 && !chimed) { cue('chime'); chimed = true; }
        return s >= 12;
      },
      stop: reset,
    };
  };
}
