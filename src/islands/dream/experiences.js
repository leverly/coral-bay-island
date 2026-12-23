import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { getSharedNoise } from '../../shared/core/noiseTexture.js';
import { bakeStatic, canvasTex, cylBetween, uniqueMat } from '../../shared/island-kit/kit.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { crystalGeom, crystalMaterial } from './minerals.js';

const { clamp, damp, smoothstep } = THREE.MathUtils;
function add(group, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

// 三簇晶石嵌在树根朝东的岩面，避开南侧入口牌和外圈晶柱。
export function crystalChords(tree, core, rings) {
  const stones = new THREE.Group();
  stones.rotation.y = 1.08;
  tree.add(stones);
  const gems = ['#72eaff', '#ff9dd3', '#ffda81'].map((color, i) => {
    const group = new THREE.Group();
    group.position.set((i - 1) * 1.38, 0.32, i === 1 ? 2.4 : 2.05);
    stones.add(group);
    const mat = crystalMaterial(color);
    const height = [1.73, 2.16, 1.9][i];
    add(group, crystalGeom(0.44, height), mat, 0, 0, 0);
    for (const s of [-1, 1]) {
      add(group, crystalGeom(0.23, height * 0.63), mat, s * 0.28, 0, 0.2).rotation.z = -s * 0.39;
    }
    bakeStatic(group);
    const halo = add(
      group,
      new THREE.TorusGeometry(0.38, 0.023, 6, 32),
      new THREE.MeshBasicMaterial({ color }),
      0,
      height - 0.16,
      0,
    );
    halo.rotation.x = 1.32;
    halo.visible = false;
    return { mat, halo, height };
  });
  return () => {
    let step = 0,
      last = -1;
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
          mat.emissiveIntensity =
            i < step ? 0.28 + burst * 0.62 : i === step ? 0.23 + 0.13 * Math.sin(5 * t) : 0.035;
          halo.visible = i <= step;
          halo.position.y = height - 0.22 + 0.12 * Math.sin(t * 3 + i) + burst * 0.4;
          halo.scale.setScalar(i === step ? 1.18 : 0.7 + burst);
        }
        core.scale.setScalar(1 + rise * (0.22 + 0.06 * Math.sin(6 * t)));
        for (const ring of rings) ring.scale.setScalar(1 + rise * 0.4);
        eye
          .set(0, 2.72 + rise * 2.65, 6.9 + rise * 1.7)
          .applyQuaternion(stones.quaternion)
          .add(tree.position);
        target.set(0, 1.75, 2.15).applyQuaternion(stones.quaternion).lerp(core.position, rise).add(tree.position);
        return step === 3 && t - last > 4.4;
      },
      stop() {
        for (const { mat, halo } of gems) {
          mat.emissiveIntensity = 0.035;
          halo.visible = false;
        }
        for (const obj of [core, ...rings]) obj.scale.setScalar(1);
      },
    };
  };
}

// 共用一片纵裁布及包边，沿经线缝合；下端开口，裙口接承力绳。
function addEnvelope(balloon, brass) {
  const cloth = ['#cd526c', '#ffe4b3', '#826194', '#58989e'].map((c) =>
    applySurface(uniqueMat(c, { roughness: 0.83, side: THREE.DoubleSide }), 'fabric', {
      repeat: [1, 6],
      strength: 0.8,
    }),
  );
  const tape = uniqueMat('#713d47', { roughness: 0.86 });
  const profile = new THREE.CatmullRomCurve3(
    [
      [0.55, -2.94],
      [0.67, -2.48],
      [1.62, -1.55],
      [2.31, -0.55],
      [2.57, 0.51],
      [2.4, 1.54],
      [1.93, 2.28],
      [1.23, 2.8],
      [0.42, 3.02],
    ].map(([r, y]) => new THREE.Vector3(r, y, 0)),
  );
  const positions = [],
    uv = [],
    indices = [],
    seam = [];
  const rows = 24,
    cols = 6,
    span = Math.PI / 8;
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const { x: radius, y } = profile.getPointAt(v);
    seam.push(new THREE.Vector3(0, y, radius));
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const r = radius * (1 + 0.036 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI));
      positions.push(r * Math.sin(u * span), y, r * Math.cos(u * span));
      uv.push(u, v);
      if (i && j) {
        const b = j * (cols + 1) + i,
          a = b - cols - 2;
        indices.push(a, a + 1, b, a, b, b - 1);
      }
    }
  }
  const panel = new THREE.BufferGeometry();
  panel.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  panel.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  panel.setIndex(indices);
  panel.computeVertexNormals();
  const binding = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam), rows, 0.017, 4);
  for (let i = 0; i < 16; i++) {
    add(balloon, panel, cloth[i % 4], 0, 0, 0).rotation.y = span * i;
    add(balloon, binding, tape, 0, 0, 0).rotation.y = span * i;
  }
  add(balloon, new THREE.CylinderGeometry(0.42, 0.45, 0.055, 32), cloth[1], 0, 3.02, 0);
  for (const [r, y, material] of [
    [0.42, 3.03, tape],
    [0.55, -2.94, brass],
    [0.67, -2.48, tape],
  ]) {
    add(balloon, new THREE.TorusGeometry(r, 0.038, 6, 32), material, 0, y, 0).rotation.x = Math.PI / 2;
  }
}

export function makeBalloon(root, updatables, launch, castle) {
  const balloon = new THREE.Group();
  balloon.position.copy(launch);
  const heading = Math.atan2(launch.x - castle.x, launch.z - castle.z);
  balloon.rotation.y = heading;
  const brass = uniqueMat('#cd995e', { metalness: 0.66, roughness: 0.35 });
  const wood = applySurface(uniqueMat('#915534', { roughness: 0.61 }), 'wood', { repeat: [2, 1], strength: 0.8 });
  const rope = uniqueMat('#d1ac7c', { roughness: 0.92 });
  addEnvelope(balloon, brass);
  // 交错压住竖篾的藤条，以同一织纹产生近景凹凸。
  const weave = canvasTex('dream-wicker', 512, 256, (ctx) => {
    ctx.fillStyle = '#45261e';
    ctx.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = '#965633';
      ctx.fillRect(x + 1, 0, 8, 256);
      ctx.fillStyle = '#dfac6a';
      ctx.fillRect(x + 3, 0, 2, 256);
    }
    for (let i = 0; i < 32; i++) {
      const y = i * 8;
      const fiber = ctx.createLinearGradient(0, y, 0, y + 8);
      fiber.addColorStop(0, '#a26339');
      fiber.addColorStop(0.32, i % 3 ? '#ebbc7d' : '#dca66a');
      fiber.addColorStop(1, '#693820');
      ctx.fillStyle = fiber;
      for (let j = -1; j < 8; j++) ctx.fillRect(64 * j + (i % 2) * 32 + 9, y, 56, 7.7);
    }
  });
  const wicker = uniqueMat('#f3dfc9', { map: weave, bumpMap: weave, bumpScale: 0.008, roughness: 0.86 });
  add(balloon, new THREE.BoxGeometry(1.95, 0.14, 1.95), wood, 0, -6.35, 0);
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group();
    side.rotation.y = (i * Math.PI) / 2;
    balloon.add(side);
    add(side, new THREE.BoxGeometry(1.85, 0.83, 0.095), wicker, 0, -5.88, -0.94);
    for (const y of [-5.44, -6.29]) {
      add(side, new THREE.CylinderGeometry(0.077, 0.077, 1.88, 10), wood, 0, y, -0.94).rotation.z = Math.PI / 2;
      for (const x of [-0.74, -0.35, 0.35, 0.74]) {
        add(side, new THREE.CylinderGeometry(0.084, 0.084, 0.054, 10), brass, x, y, -0.94).rotation.z = Math.PI / 2;
      }
    }
    add(side, new THREE.CylinderGeometry(0.092, 0.092, 1.08, 10), wood, 0.94, -5.86, -0.94);
    add(side, new THREE.CylinderGeometry(0.098, 0.098, 0.13, 10), brass, 0.94, -5.32, -0.94);
    const joint = new THREE.Vector3(0.76, -3.96, -0.76);
    side.add(cylBetween(new THREE.Vector3(0.94, -5.32, -0.94), joint, 0.036, 0.044, brass));
    side.add(cylBetween(joint, new THREE.Vector3(0.39, -2.94, -0.39), 0.029, 0.029, rope));
    side.add(cylBetween(joint, new THREE.Vector3(0, -3.96, 0), 0.031, 0.031, brass));
    add(side, new THREE.BoxGeometry(1.55, 0.054, 0.061), brass, 0, -3.96, -0.76);
  }
  add(balloon, new THREE.CylinderGeometry(0.29, 0.2, 0.26, 16), brass, 0, -3.95, 0);
  bakeStatic(balloon);
  const flame = add(
    balloon,
    new THREE.ConeGeometry(0.16, 0.55, 10),
    uniqueMat('#ffe29c', { emissive: '#ff8428', emissiveIntensity: 2.2 }),
    0,
    -3.56,
    0,
  );
  root.add(balloon);
  let lift = 0,
    heat = 0,
    bob = 0,
    turn = 0;
  const radius = Math.hypot(launch.x - castle.x, launch.z - castle.z);
  const pose = () => {
    balloon.position.set(
      castle.x + Math.sin(heading + turn) * radius,
      launch.y + bob + lift,
      castle.z + Math.cos(heading + turn) * radius,
    );
    balloon.rotation.y = heading + turn;
  };
  updatables.push((t) => {
    bob = 0.32 * Math.sin(t * 0.7);
    pose();
    flame.scale.y = 0.68 + 0.16 * Math.sin(12 * t) + heat * 0.68;
    flame.position.y = -3.83 + 0.275 * flame.scale.y;
  });
  return () => {
    let velocity = 0,
      auto = 0,
      orbit = null,
      heatInput = 0, scans = 0, nextBand = 0, countdown = 4,
      nextSound = 0;
    return {
      hint: '加热升空 · 绕城时依次进入高、低、高三层风带',
      get result() {
        return { success: scans===3, message:'风带 '+scans+'/3'+(scans<3?' · 三层都要进入，留意升降惯性':' · 绕城观测完成') };
      },
      get gauge() {
        const goal = nextBand===1 ? '↓ 21 m 以下' : '↑ 24 m 以上';
        return '升高 '+lift.toFixed(1)+' m   ·   '+(orbit===null?'巡航起点 19 m':nextBand===3?'返航':goal+'   ·   '+countdown.toFixed(1)+' s');
      },
      update({ dt, t, up, down, action, eye, target, cue, hint }) {
        if (action) auto = auto > 0 || lift > 19 ? -1 : 1;
        if (up || down) auto = 0;
        const drive = auto || Number(up) - Number(down);
        if (drive && t >= nextSound) {
          cue(drive > 0 ? 'fire' : 'air');
          nextSound = t + 2.4;
        }
        heatInput = damp(heatInput,drive,drive>0?2.15:2.9,dt);
        velocity = damp(velocity, heatInput*3.85, 2.3, dt);
        lift = clamp(lift + velocity * dt, orbit === null ? 0 : 19, 26);
        if (lift >= 19 && orbit === null) {
          orbit = t;
          cue('bell');
          hint('第一层 · 升到 24 米以上，三层都要命中');
        }
        if (orbit !== null) {
          const elapsed=t-orbit;
          countdown=Math.max(0,4+nextBand*6-elapsed);
          turn = Math.PI * 2 * smoothstep(elapsed, 0, 19);
          if (nextBand<3 && elapsed>=4+nextBand*6) {
            const hit = nextBand===1 ? lift<=21 : lift>=24;
            if (hit) scans++;
            cue(hit?'chime':'air');
            nextBand++;
            hint((hit?'命中':'错过')+' · '+scans+'/3'+['',' · 降至 21 米以下',' · 升至 24 米以上',' · 返航'][nextBand]);
          }
        }
        pose();
        if (lift === 0 || lift === 26) {
          velocity = 0;
          if (auto * drive > 0) auto = 0;
        }
        heat = Math.max(0, heatInput);

        eye.set(0, -4.68, -0.69).applyQuaternion(balloon.quaternion).add(balloon.position);
        target.copy(castle);
        return turn >= 2 * Math.PI;
      },
      stop() {
        heat = lift = turn = 0;
        pose();
      },
    };
  };
}

export function moonLake(root, updatables, center, lookout, reflections) {
  const moons = [new THREE.Vector2(-13.65, 18.76), new THREE.Vector2(-10.59, 19.16)];
  const surface = new Reflector(new THREE.CircleGeometry(25.32, 112), {
    textureWidth: 640,
    textureHeight: 384,
    clipBias: 0.001,
    multisample: 0,
  });
  const mat = surface.material,
    uniforms = mat.uniforms;
  Object.assign(uniforms, {
    time: { value: 0 },
    moons: { value: moons },
    focus: { value: new THREE.Vector2() },
    noiseMap: { value: getSharedNoise() },
    strength: { value: 0 },
  });
  mat.vertexShader = mat.vertexShader
    .replace('void main()', 'varying vec2 p; void main()')
    .replace('vUv = textureMatrix', 'p=position.xy*vec2(1.,-1.); vUv = textureMatrix');
  mat.fragmentShader = `
    varying vec4 vUv; varying vec2 p;
    uniform float time,strength; uniform vec2 moons[2], focus;
    uniform sampler2D tDiffuse,noiseMap;
    #include <logdepthbuf_pars_fragment>
    vec3 moon(vec2 d, float r, vec3 tint, float power, float wave){
      float dist = length(d + vec2(0.039,0.026) * wave);
      float disc = 1. - smoothstep(r-.03, r+.03, dist);
      float line = 1. - smoothstep(.012,.05,abs(dist-r*(1.24 + .07*sin(time*3.))));
      float wake = exp(-abs(d.x)*3. - abs(d.y)*.9)*smoothstep(.2,1.6,wave);
      return tint * (disc*(1.15+.18*wave) + 0.28*exp(-dist) + wake + power*(line+disc));
    }
    void main(){
      #include <logdepthbuf_fragment>
      vec2 n=texture2D(noiseMap,p*vec2(.038,.1)+vec2(.016,.018)*time).gb+
        .55*texture2D(noiseMap,p*vec2(.12,.19)-time*.031).gb-.775;
      float ripple=sin(p.y*27.+time*1.8+sin(3.*p.x+time))+sin(p.y*42.-2.*time+p.x*4.);
      float edge=smoothstep(18.,25.,length(p)+n.y);
      vec3 color=mix(vec3(.011,.024,.104),vec3(.057,.317,.47),edge);
      vec2 q=clamp(vUv.xy/max(.001,vUv.w)+n*vec2(.008,.018),.002,.998);
      color=mix(color,texture2D(tDiffuse,q).rgb*vec3(.73,.82,1.),strength*(.71-.21*edge))+.018*n.y;
      color+=moon(p-moons[0],.64,vec3(1.,.43,.75),focus.x,ripple);
      color+=moon(p-moons[1],.51,vec3(.4,.83,1.),focus.y,ripple);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const reflect = surface.onBeforeRender;
  const layer = 18;
  for (const g of reflections) g.traverse((o) => o.layers.enable(layer));
  const fill = new THREE.HemisphereLight('#ffe9ff', '#968cdd', 1.86);
  fill.layers.set(layer);
  root.add(fill);
  surface.onBeforeRender = function (renderer, scene, camera, ...args) {
    if (scene.overrideMaterial || !camera.isPerspectiveCamera) return;
    const m = surface.matrixWorld.elements;
    const dist = Math.hypot(camera.position.x - m[12], camera.position.y - m[13], camera.position.z - m[14]);
    uniforms.strength.value = 1 - smoothstep(dist, 43, 68);
    if (dist >= 68) return;
    surface.getReflectionCamera(camera).layers.set(layer);
    reflect.call(surface, renderer, scene, camera, ...args);
  };
  surface.position.copy(center);
  surface.rotation.x = -Math.PI / 2;
  root.add(surface);
  updatables.push((t) => {
    uniforms.time.value = t;
  });
  const aim = new THREE.Vector3(-12, center.y + 0.6, 18.38);
  const angles = (point) => {
    const { x, y, z } = point.clone().sub(lookout);
    return new THREE.Vector2(Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z)));
  };
  const base = angles(aim);
  const offsets = moons.map((p) => angles(center.clone().add(new THREE.Vector3(p.x, 0, p.y))).sub(base));
  return () => {
    let step = 0,
      hold = 0,
      done = null;
    const focus = uniforms.focus.value;
    return {
      hint: '将粉月、蓝月依次移到视野中央',
      update({ t, dt, eye, target, yaw, pitch, cue, action }) {
        eye.copy(lookout);
        target.copy(aim);
        if (step < 2) {
          const offset = offsets[step];
          const dx = THREE.MathUtils.euclideanModulo(yaw - offset.x + Math.PI, 2 * Math.PI) - Math.PI;
          const aligned = Math.hypot(dx, pitch - offset.y) < 0.143;
          hold = aligned ? hold + dt : 0;
          focus.setComponent(step, 0.45 + hold + 0.15 * Math.sin(4 * t));
          if (aligned && (action || hold > 0.55)) {
            focus.setComponent(step++, 1.35);
            hold = 0;
            cue(step === 1 ? 'water' : 'chime');
            if (step === 2) done = t;
          }
        } else focus.setScalar(1.5 + 0.6 * Math.sin((t - done) * 5));
        return done !== null && t - done > 3.4;
      },
      stop() {
        focus.set(0, 0);
      },
    };
  };
}
