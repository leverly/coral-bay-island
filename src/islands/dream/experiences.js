import * as THREE from 'three';
import { bakeStatic, canvasTex, cylBetween, uniqueMat } from '../../shared/island-kit/kit.js';

const { clamp, damp, smoothstep } = THREE.MathUtils;
function add(group, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

// 三簇晶石嵌在树根朝东的岩面，避开南侧入口牌和外圈晶柱。
export function crystalChords(tree, crystalGeom, core, rings) {
  const stones = new THREE.Group();
  stones.rotation.y = 1.08;
  tree.add(stones);
  const gems = ['#72eaff', '#ff9dd3', '#ffda81'].map((color, i) => {
    const group = new THREE.Group();
    group.position.set((i - 1) * 1.38, 0.32, i === 1 ? 2.4 : 2.05);
    stones.add(group);
    const mat = uniqueMat(color, { emissive: color, emissiveIntensity: 0.18, metalness: 0.35, roughness: 0.14 });
    const height = [1.73, 2.16, 1.9][i];
    const gem = add(group, crystalGeom(0.44, height), mat, 0, 0, 0);
    const cuts = new THREE.LineSegments(new THREE.EdgesGeometry(gem.geometry), new THREE.LineBasicMaterial({ color: '#ffefea' }));
    group.add(cuts);
    for (const s of [-1, 1]) {
      add(group, crystalGeom(0.23, height * 0.63, 5), mat, s * 0.28, 0, 0.2).rotation.z = -s * 0.39;
    }
    bakeStatic(group);
    const halo = add(group, new THREE.TorusGeometry(0.38, 0.023, 6, 32), new THREE.MeshBasicMaterial({ color }), 0, height - 0.16, 0);
    halo.rotation.x = 1.32;
    halo.visible = false;
    return { mat, halo, height };
  });
  return () => {
    let step = 0, last = -1;
    return {
      hint: '依次轻触三簇发亮的水晶',
      update({ t, action, cue, eye, target }) {
        if (action && step < 3 && t - last > 0.55) {
          cue(['bell', 'chime', 'pulse'][step++]);
          last = t;
        }
        const rise = step === 3 ? smoothstep(t - last, 0.25, 2.12) : 0;
        for (const [i, { mat, halo, height }] of gems.entries()) {
          const burst = i === step - 1 ? Math.exp(-3 * (t - last)) : 0;
          mat.emissiveIntensity = i < step ? 1 + burst * 2 : i === step ? 0.64 + 0.34 * Math.sin(5 * t) : 0.12;
          halo.visible = i <= step;
          halo.position.y = height - 0.22 + 0.12 * Math.sin(t * 3 + i) + burst * 0.4;
          halo.scale.setScalar(i === step ? 1.18 : 0.7 + burst);
        }
        core.scale.setScalar(1 + rise * (0.22 + 0.06 * Math.sin(6 * t)));
        for (const ring of rings) ring.scale.setScalar(1 + rise * 0.4);
        eye.set(0, 2.72 + rise * 2.65, 6.9 + rise * 1.7).applyQuaternion(stones.quaternion).add(tree.position);
        target.set(0, 1.75, 2.15).applyQuaternion(stones.quaternion).lerp(core.position, rise).add(tree.position);
        return step === 3 && t - last > 4.4;
      },
      stop() {
        for (const { mat, halo } of gems) { mat.emissiveIntensity = 0.18; halo.visible = false; }
        for (const obj of [core, ...rings]) obj.scale.setScalar(1);
      },
    };
  };
}

export function makeBalloon(root, updatables, launch, castle) {
  const balloon = new THREE.Group();
  balloon.position.copy(launch);
  const heading = Math.atan2(launch.x - castle.x, launch.z - castle.z);
  balloon.rotation.y = heading;
  const fabrics = ['#f369a3', '#ffe3a4', '#9360cf', '#74dada'].map(c => uniqueMat(c, { emissive: c, emissiveIntensity: 0.22 }));
  for (let i = 0; i < 16; i++) {
    const panel = add(balloon, new THREE.SphereGeometry(2.6, 5, 20, i * Math.PI / 8, Math.PI / 8), fabrics[i % 4], 0, 0, 0);
    panel.scale.y = 1.22;
  }
  const weave = canvasTex('dream-weave', 256, 128, ctx => {
    ctx.fillStyle = '#5a3028'; ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 16; i++) for (let j = -1; j < 8; j++) {
      const x = 32 * j + (i % 2) * 16, y = i * 8;
      ctx.fillStyle = i % 3 ? '#c4804b' : '#ad6942'; ctx.fillRect(x, y, 31, 7);
      ctx.fillStyle = '#e6a769'; ctx.fillRect(x + 2, y + 1, 27, 2);
    }
  });
  const wicker = uniqueMat('#ffffff', { map: weave });
  const wood = uniqueMat('#643033'), brass = uniqueMat('#e9ae60', { metalness: 0.45, roughness: 0.3 });
  const rope = uniqueMat('#f5d298');
  add(balloon, new THREE.BoxGeometry(2, 0.14, 2), wood, 0, -6.35, 0);
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group(); side.rotation.y = i * Math.PI / 2; balloon.add(side);
    add(side, new THREE.BoxGeometry(1.94, 0.82, 0.09), wicker, 0, -5.88, -0.96);
    add(side, new THREE.BoxGeometry(2.03, 0.12, 0.16), wood, 0, -5.43, -0.96);
    for (const x of [-0.8, -0.4, 0.4, 0.8]) add(side, new THREE.BoxGeometry(0.055, 0.135, 0.18), brass, x, -5.43, -0.96);
    add(side, new THREE.CylinderGeometry(0.08, 0.08, 1.22, 8), brass, 0.96, -5.82, -0.96);
    side.add(cylBetween(new THREE.Vector3(0.96, -5.25, -0.96), new THREE.Vector3(1.26, -2.2, -1.26), 0.032, 0.04, rope));
    side.add(cylBetween(new THREE.Vector3(1.12, -3.53, -1.12), new THREE.Vector3(0, -3.95, 0), 0.035, 0.035, brass));
  }
  add(balloon, new THREE.CylinderGeometry(0.3, 0.2, 0.26, 16), brass, 0, -3.95, 0);
  bakeStatic(balloon);
  const flame = add(balloon, new THREE.ConeGeometry(0.16, 0.55, 10), uniqueMat('#ffe29c', { emissive: '#ff8428', emissiveIntensity: 2.2 }), 0, -3.56, 0);
  root.add(balloon);
  let lift = 0, heat = 0, bob = 0;
  updatables.push(t => {
    bob = 0.32 * Math.sin(t * 0.7);
    balloon.position.y = launch.y + bob + lift;
    balloon.rotation.y = heading + 0.07 * Math.sin(t * 0.31);
    flame.scale.y = 0.68 + 0.16 * Math.sin(12 * t) + heat * 0.68;
    flame.position.y = -3.83 + 0.275 * flame.scale.y;
  });
  return () => {
    let velocity = 0, auto = 0, reached = null, nextSound = 0;
    return {
      hint: '升至城堡塔尖，再俯瞰浮岛',
      update({ dt, t, up, down, action, eye, target, cue }) {
        if (action) auto = auto > 0 || lift > 16 ? -1 : 1;
        if (up || down) auto = 0;
        const drive = auto || Number(up) - Number(down);
        if (drive && t >= nextSound) { cue(drive > 0 ? 'fire' : 'air'); nextSound = t + 2.4; }
        velocity = damp(velocity, drive * 3.5, 2.2, dt);
        lift = clamp(lift + velocity * dt, 0, 18);
        if (lift === 0 || lift === 18) { velocity = 0; if (auto * drive > 0) auto = 0; }
        heat = Math.max(0, velocity / 3.5);
        balloon.position.y = launch.y + bob + lift;
        eye.set(0, -4.68, -0.69).applyQuaternion(balloon.quaternion).add(balloon.position);
        target.copy(castle);
        if (lift > 14 && reached === null) { reached = t; cue('bell'); }
        return reached !== null && t - reached > 6;
      },
      stop() { heat = lift = 0; balloon.position.y = launch.y + bob; },
    };
  };
}

export function moonLake(root, updatables, center, lookout) {
  const moons = [new THREE.Vector2(-1.55, 0.55), new THREE.Vector2(1.26, 1.02)];
  const uniforms = { time: { value: 0 }, moons: { value: moons }, focus: { value: new THREE.Vector2() } };
  const surface = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 p;
      void main(){ p = position.xy * vec2(1., -1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 p;
      uniform float time; uniform vec2 moons[2], focus;
      vec3 moon(vec2 d, float r, vec3 tint, float power, float wave){
        float dist = length(d + vec2(0.06,0.026) * wave);
        float disc = 1. - smoothstep(r-.03, r+.03, dist);
        float line = 1. - smoothstep(.012,.05,abs(dist-r*(1.24 + .07*sin(time*3.))));
        float wake = exp(-abs(d.x)*3. - abs(d.y)*.9)*smoothstep(.2,1.6,wave);
        return tint * (disc*(1.15+.18*wave) + 0.28*exp(-dist) + wake + power*(line+disc));
      }
      void main(){
        float ripple = sin(p.y*27.+time*1.8+sin(3.*p.x+time)) + sin(p.y*42.-2.*time+p.x*4.);
        float edge = smoothstep(2.7,4.65,length(p)+.055*ripple);
        vec3 color = mix(vec3(.046,.032,.21),vec3(.16,.41,.63),edge) + .017*ripple;
        color += moon(p-moons[0],.76,vec3(1.,.58,.87),focus.x,ripple);
        color += moon(p-moons[1],.57,vec3(.4,.83,1.),focus.y,ripple);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  add(root, new THREE.CircleGeometry(4.6, 64), surface, center.x, center.y, center.z).rotation.x = -Math.PI / 2;
  updatables.push(t => { uniforms.time.value = t; });
  const aim = center.clone(); aim.y += 0.6;
  const angles = point => {
    const { x, y, z } = point.clone().sub(lookout);
    return new THREE.Vector2(Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z)));
  };
  const base = angles(aim);
  const offsets = moons.map(p => angles(center.clone().add(new THREE.Vector3(p.x, 0, p.y))).sub(base));
  return () => {
    let step = 0, hold = 0, done = null;
    const focus = uniforms.focus.value;
    return {
      hint: '将粉月、蓝月依次移到视野中央',
      update({ t, dt, eye, target, yaw, pitch, cue, action }) {
        eye.copy(lookout); target.copy(aim);
        if (step < 2) {
          const offset = offsets[step];
          const dx = THREE.MathUtils.euclideanModulo(yaw - offset.x + Math.PI, 2 * Math.PI) - Math.PI;
          const aligned = Math.hypot(dx, pitch - offset.y) < 0.143;
          hold = aligned ? hold + dt : 0;
          focus.setComponent(step, 0.45 + hold + 0.15 * Math.sin(4 * t));
          if (aligned && (action || hold > 0.55)) {
            focus.setComponent(step++, 1.35); hold = 0;
            cue(step === 1 ? 'water' : 'chime');
            if (step === 2) done = t;
          }
        } else focus.setScalar(1.5 + 0.6 * Math.sin((t - done) * 5));
        return done !== null && t - done > 3.4;
      },
      stop() { focus.set(0, 0); },
    };
  };
}
