import * as THREE from 'three';

const HAZE = 0, LIGHT = 1, STREAK = 2, RING = 3, ORB = 4, GHOST = 5;
const cyan = 0x00eaff, ice = 0xcaffff, gold = 0xffb326, white = 0xfff8cf;
const red = 0xff142e, orange = 0xff590e, smoke = 0x353443;
const SEA_Z = 455;
const WORLD_HEIGHT = 900;
const WORLD_WIDTH = 1900;
const STATIC_FLAGSHIP_PARTS = new Set(['hangar', 'cannon', 'engine', 'core']);
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// XZ 平面实例；局部 +V 指向飞行方向。用世界尺寸而非 gl_PointSize，适配正交镜头与高 DPR。
function batch(scene, capacity, order, under = false) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
  geo.setIndex([0,1,2, 0,2,3]);
  const buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 12), 12);
  buffer.setUsage(THREE.DynamicDrawUsage);
  for (const [i, key] of ['pose', 'style', 'tint'].entries()) {
    geo.setAttribute(key, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4));
  }
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: under, toneMapped: false,
    vertexShader: `
      attribute vec4 pose, style, tint;
      varying vec2 point, shape;
      varying vec4 colorFX;
      void main() {
        point = position.xy;
        shape = style.zw;
        colorFX = tint;
        vec2 forward = pose.zw;
        vec2 p = pose.xy + vec2(-forward.y, forward.x)*point.x*style.x + forward*point.y*style.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x, 0., p.y, 1.);
      }`,
    fragmentShader: `
      varying vec2 point, shape;
      varying vec4 colorFX;
      void main() {
        float d = length(point);
        vec4 c = colorFX;
        if (shape.x < .5) {
          // Smoke with a soft, uneven edge.
          d += .07 * sin(6.*point.x + 3.*point.y) * sin(7.*point.y);
          c.a *= 1.-smoothstep(.18, 1., d);
        } else if (shape.x < 1.5) {
          c.a *= pow(max(0., 1.-d), 2.);
          c.rgb = mix(c.rgb, vec3(1.), .85*(1.-smoothstep(.0, .23, d)));
        } else if (shape.x < 2.5) {
          float t = point.y*.5+.5;
          float w = abs(point.x)/(.32+.68*t);
          float core = 1.-smoothstep(.12,.42,w);
          c.rgb = mix(c.rgb, vec3(1.), shape.y*(1.-smoothstep(.02,.18,w)));
          c.a *= (.35*(1.-smoothstep(.15,1.,w))+.65*core)
               * smoothstep(0.,.65,t) * (1.-smoothstep(.82,1.,t));
        } else if (shape.x < 3.5) {
          float edge = abs(d-.93);
          float aa = max(.0001, fwidth(d));
          float line = 1.-smoothstep(shape.y,shape.y+aa,edge);
          c.a *= max(line, .4*(1.-smoothstep(0.,.065,edge)));
          c.rgb = mix(c.rgb,vec3(1.),.45*line);
        } else if (shape.x < 4.5) {
          // 弹幕与炸弹的暗红外沿在白沙、浪花上也保留轮廓。
          float aa = max(.015, fwidth(d)*.55);
          float body = 1.-smoothstep(.57-aa,.57+aa,d);
          vec3 shell = mix(c.rgb, vec3(.23,.002,.022), smoothstep(.43,.55,d));
          c.rgb = mix(c.rgb, shell, body);
          c.rgb = mix(c.rgb, vec3(1.,.91,.62), 1.-smoothstep(.19,.32,d));
          c.a *= max(body, .68*(1.-smoothstep(.52,1.,d)));
        } else {
          // 翻滚残影：宽松的机身轮廓，边缘淡出，不制造硬卡片。
          float body = 1.-smoothstep(.47,.78,d);
          float edge = 1.-smoothstep(.18,.95,abs(point.x));
          c.a *= body * (.32 + .68*edge);
          c.rgb = mix(c.rgb, vec3(1.), .28*edge);
        }
        gl_FragColor = c;
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  // 所有战斗特效都落在 Y=0 的 XZ 战斗平面；海面层仅用深度测试保持在机体之后。
  mesh.position.y = 0;
  mesh.renderOrder = order;
  scene.add(mesh);
  const color = new THREE.Color();
  geo.instanceCount = 0;
  return {
    reset() { geo.instanceCount = 0; },
    add(type, x, z, w, h, rgb, alpha, dx = 0, dz = -1, detail = 0) {
      if (geo.instanceCount >= capacity || alpha <= 0) return;
      const i = geo.instanceCount++ * 12;
      const a = buffer.array;
      a[i] = finite(x); a[i + 1] = finite(z); a[i + 2] = finite(dx); a[i + 3] = finite(dz);
      a[i + 4] = Math.max(.01, finite(w)); a[i + 5] = Math.max(.01, finite(h));
      a[i + 6] = type; a[i + 7] = detail;
      color.setHex(rgb);
      a[i + 8] = color.r; a[i + 9] = color.g; a[i + 10] = color.b; a[i + 11] = alpha;
    },
    flush() {
      if (!geo.instanceCount) return;
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, geo.instanceCount * 12);
      buffer.needsUpdate = true;
    },
  };
}

export function createEffects(scene) {
  const wakes = batch(scene, 1900, 4, true);
  const sparks = batch(scene, 1900, 8);
  const shots = batch(scene, 2600, 10);
  const ghosts = batch(scene, 420, 7);
  const particles = Array.from({ length: 2100 }, () => ({}));
  const tracks = new Map();
  let count = 0, replace = 0, frame = 0, seed = 17;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function emit(type, x, z, color, life, size, growth, opacity, angle = 0, speed = 0, width = 0) {
    const p = particles[count < particles.length ? count++ : replace++ % particles.length];
    p.type = type; p.x = finite(x); p.z = finite(z); p.color = color; p.age = 0; p.life = Math.max(.01, life);
    p.size = Math.max(.1, size); p.growth = growth; p.opacity = opacity; p.width = width;
    p.dx = Math.sin(angle); p.dz = -Math.cos(angle); p.speed = speed;
  }

  function scatter(x, z, n, scale, color, life, reduced = false) {
    const amount = Math.max(1, Math.round(n * (reduced ? .52 : 1)));
    for (let i = 0; i < amount; i++) {
      const a = (i + random()) * Math.PI * 2 / amount;
      const speed = (110 + random()*290) * scale;
      emit(STREAK, x, z, i%3 ? color : white, life*(.55+random()*.7),
        speed*.04, -speed*.032, 1, a, speed, 4+random()*4);
    }
  }

  function burst(event = {}) {
    const { kind = '', x = 0, z = 0, angle = 0, r = 24 } = event;
    const px = finite(x), pz = finite(z), radius = Math.max(4, finite(r, 24));
    const dx = Math.sin(angle), dz = -Math.cos(angle), reduced = !!event.reduced;
    if (kind === 'hit' || kind === 'intercept') {
      const intercept = kind === 'intercept';
      emit(LIGHT, px, pz, intercept ? cyan : gold, intercept ? .12 : .14, intercept ? 46 : 38, -18, 1);
      scatter(px, pz, intercept ? 11 : 7, intercept ? 1.1 : .85, intercept ? cyan : gold, .23, reduced);
      if (!intercept) emit(RING, px, pz, gold, .26, 13, 49, .86, 0, 0, 2.5);
    } else if (kind === 'damage') {
      emit(LIGHT, px, pz, red, .19, 70, -18, 1);
      scatter(px, pz, 15, 1.2, red, .25, reduced);
      emit(RING, px, pz, red, .31, 20, 51, .95, 0, 0, 2.5);
    } else if (kind === 'perfect') {
      // 精准擦弹只使用金色薄环，避免和真正命中的红色爆闪混淆。
      emit(RING, px, pz, gold, .34, Math.max(18, radius*.52), radius*2.65, .98, 0, 0, 2.2);
      emit(LIGHT, px, pz, white, .13, radius*.9, -radius*2.1, .8);
      scatter(px, pz, 8, .66, gold, .2, reduced);
    } else if (kind === 'explosion') {
      const k = Math.max(.8, radius/24), n = Math.ceil(10 + 4*k);
      emit(RING, px, pz, orange, .48, radius*.6, radius*3.3, 1, 0, 0, 3);
      emit(LIGHT, px, pz, orange, .44, radius*3.6, radius*1.4, 1);
      for (let i = 0; i < n; i++) {
        const a = random()*Math.PI*2;
        const ox = px + Math.sin(a)*radius*.45, oz = pz - Math.cos(a)*radius*.45;
        emit(HAZE, ox, oz, i%3 ? smoke : 0x756456, .68+random()*.73, radius*.45, radius*.96, .77, a, radius*(.8+random()*1.6));
        emit(LIGHT, ox, oz, i%3 ? orange : gold, .28+random()*.42, radius*1.15, -radius*.92, 1, a, radius*(2+random()*4));
      }
      emit(LIGHT, px, pz, white, .2, radius*2.1, -radius, 1);
      scatter(px, pz, n*2, 1+Math.sqrt(k), orange, .58, reduced);
    } else if (kind === 'engage') {
      emit(RING, px, pz, cyan, .42, 22, 125, .65, 0, 0, 2);
      emit(LIGHT, px, pz, ice, .12, 42, -30, .72);
    } else if (kind === 'roll') {
      emit(RING, px, pz, ice, .22, Math.max(12, radius*.35), radius*1.8, .82, angle, 0, 1.8);
      scatter(px, pz, 7, .5, cyan, .18, reduced);
    } else if (kind === 'boost' || kind === 'dash') {
      emit(RING, px, pz, cyan, .26, 12, 47, .85, 0, 0, 2);
      emit(LIGHT, px, pz, ice, .1, 34, -28, .75);
      scatter(px, pz, 9, .75, cyan, .25, reduced);
    } else if (kind === 'lock') {
      emit(RING, px, pz, cyan, .31, Math.max(16, radius*.7), 31, .92, 0, 0, 2.5);
      for (const side of [-1, 1]) emit(STREAK, px + dx*radius*.8 - dz*side*radius*.55, pz + dz*radius*.8 + dx*side*radius*.55,
        cyan, .24, 3, radius*.8, .78, angle + side*.14, 0, 2.4);
    } else if (kind === 'missile') {
      emit(LIGHT, px, pz, gold, .16, 38, -26, .95, angle, 160);
    } else if (kind === 'rocket') {
      emit(LIGHT, px, pz, red, .16, 42, -25, .92, angle, 190);
      emit(RING, px, pz, orange, .2, radius*.75, radius*1.2, .72, 0, 0, 1.2);
    } else if (kind === 'bomb') {
      emit(LIGHT, px, pz, red, .18, radius*1.55, -radius*.9, .86, angle, 70);
      scatter(px, pz, 4, .35, orange, .22, reduced);
    } else if (kind === 'enemyFire') {
      emit(STREAK, px, pz, red, .17, 6, 26, .66, angle, 0, 8);
    } else if (kind === 'rage') {
      emit(RING, px, pz, red, .46, radius*.7, radius*2.2, .88, 0, 0, 3);
      emit(LIGHT, px, pz, orange, .24, radius*1.8, -radius*.3, .78);
    } else if (kind === 'splash') {
      emit(RING, px, SEA_Z, ice, .48, Math.max(12, radius*.5), radius*1.8, .84, 0, 0, 2);
      scatter(px, SEA_Z, 12, .75, ice, .34, reduced);
      for (let i = 0; i < 5; i++) emit(STREAK, px+(random()-.5)*radius, SEA_Z, cyan, .24+random()*.2, 3, 12, .6, (random()-.5)*1.2, 35+random()*70, 3);
    } else if (kind === 'win') {
      emit(RING, px, pz, gold, .65, 16, 170, .86, 0, 0, 2);
      scatter(px, pz, 20, 1.1, gold, .58, reduced);
    } else if (kind === 'pickup') {
      emit(RING, px, pz, 0x54ffc2, .26, 12, 47, .85, 0, 0, 2);
      scatter(px, pz, 9, .75, 0x54ffc2, .25, reduced);
    } else if (kind === 'emp') {
      emit(RING, px, pz, cyan, .55, 12, 428, 1, 0, 0, 5);
      emit(RING, px, pz, ice, .69, 5, 435, .8, 0, 0, 1.6);
      emit(LIGHT, px, pz, cyan, .4, 110, 230, .65);
      scatter(px, pz, 42, 3.4, cyan, .43, reduced);
    }
  }

  // 按实际航迹等距采样。保留未满一个间距的路程，避免高刷新率产生过密烟迹。
  function trail(id, x, z, angle, mode, intensity = 1) {
    let last = tracks.get(id);
    if (!last) {
      last = { x, z };
      tracks.set(id, last);
    }
    last.frame = frame;
    const vx = x-last.x, vz = z-last.z, dist = Math.hypot(vx,vz);
    const afterburner = mode === 'boost';
    const missile = mode === 'missile' || mode === 'rocket';
    const bomb = mode === 'bomb';
    const spacing = afterburner ? 11 : missile ? 7 : bomb ? 13 : 9;
    if (dist > 260) { last.x = x; last.z = z; return; }
    if (dist < spacing) return;
    const step = spacing/dist;
    for (let i = 0; i < Math.floor(dist/spacing); i++) {
      last.x += vx*step; last.z += vz*step;
      if (missile) {
        emit(HAZE, last.x, last.z, mode === 'rocket' ? red : 0xfff4da, .34, mode === 'rocket' ? 9 : 7, 8, .63*intensity, random()*6.28, 12);
      } else if (bomb) {
        emit(HAZE, last.x, last.z, smoke, .48, 8, 4, .4*intensity, random()*6.28, 12);
      } else if (afterburner) {
        const dx = Math.sin(angle), dz = -Math.cos(angle);
        for (let side = -1; side <= 1; side += 2) {
          emit(STREAK, last.x-dz*side*13, last.z+dx*side*13, cyan, .24, 25, -8, .82*intensity, angle-side*.72, 0, 12);
        }
        emit(STREAK, last.x, last.z, ice, .18, 38, -18, .72*intensity, angle, 0, 11);
      } else {
        const enemy = mode === 'enemy';
        emit(HAZE, last.x, last.z, enemy ? 0xffd4b4 : cyan, enemy ? .29 : .18,
          enemy ? 6 : 8, -3, (enemy ? .28 : .42)*intensity);
      }
    }
  }

  function drawShot(p, time) {
    const speed = Math.hypot(finite(p.vx), finite(p.vz));
    const dx = speed ? p.vx/speed : Math.sin(finite(p.angle));
    const dz = speed ? p.vz/speed : -Math.cos(finite(p.angle));
    const x = finite(p.x), z = finite(p.z), r = Math.max(3, finite(p.r, 8));
    const kind = p.kind;
    if (kind === 'gun') {
      shots.add(STREAK, x-dx*22, z-dz*22, 11, 30, cyan, 1, dx, dz, .95);
      shots.add(LIGHT, x, z, 13, 13, cyan, 1);
    } else if (kind === 'missile') {
      const tx = x-dx*11, tz = z-dz*11;
      trail(p.id, tx, tz, p.angle || 0, 'missile');
      const flame = 19 + 3*Math.sin(71*time);
      shots.add(STREAK, tx-dx*13, tz-dz*13, 14, flame, gold, 1, dx, dz, 1);
      shots.add(LIGHT, tx, tz, 23, 23, gold, 1);
      shots.add(STREAK, x, z, 15, 15, white, 1, dx, dz, 1);
    } else if (kind === 'rocket') {
      trail(p.id, x-dx*12, z-dz*12, p.angle || 0, 'rocket');
      shots.add(STREAK, x-dx*r, z-dz*r, r*1.45, r*2.6, red, .94, dx, dz);
      shots.add(ORB, x, z, r*2.2, r*2.2, red, 1);
      shots.add(LIGHT, x-dx*r*.55, z-dz*r*.55, r*.9, r*.9, orange, .82);
    } else if (kind === 'bomb') {
      trail(p.id, x, z, p.angle || 0, 'bomb');
      shots.add(ORB, x, z, r*2.35, r*2.35, red, .96);
      shots.add(RING, x, z, r*1.6, r*1.6, orange, .9, 0, -1, .07);
      shots.add(LIGHT, x-dx*r*.5, z-dz*r*.5, r*.65, r*.65, gold, .85);
    } else if (kind === 'bullet' || kind === 'heavy') {
      shots.add(STREAK, x-dx*r, z-dz*r, r*1.32, r*1.75, red, .88, dx, dz);
      shots.add(ORB, x, z, r*2, r*2, red, 1);
      if (kind === 'heavy') {
        const radius = r*(1.43+.07*Math.sin(time*15));
        shots.add(RING, x, z, radius, radius, red, .96, 0, -1, .06);
      }
    }
  }

  function drawPlayerTrail(p, reduced) {
    const angle = finite(p.angle), dx = Math.sin(angle), dz = -Math.cos(angle);
    const roll = clamp(Math.abs(finite(p.roll)) / .48, 0, 1);
    // burning 是唯一的加力状态；boost 仅是能量值，不能直接拉长尾焰。
    const burning = p.burning === true || finite(p.dash) > 0;
    const intensity = reduced ? .52 : 1;
    for (let side = -1; side <= 1; side += 2) {
      const x = p.x-dx*25-dz*side*8, z = p.z-dz*25+dx*side*8;
      trail(side < 0 ? 'left' : 'right', x, z, angle, burning ? 'boost' : 'wake', intensity);
      wakes.add(STREAK, x-dx*10, z-dz*10, 9, burning ? 31 : 17, burning ? ice : cyan, .8*intensity, dx, dz, 1);
      const skimDistance = WORLD_HEIGHT * .08;
      if (z > SEA_Z-skimDistance && Math.abs(x) < WORLD_WIDTH * .5) {
        const skim = clamp((z-(SEA_Z-skimDistance))/skimDistance, 0, 1);
        for (let i = 0; i < (reduced ? 1 : 2); i++) {
          emit(STREAK, x+(random()-.5)*14, SEA_Z+(random()-.5)*7, ice, .2+.12*skim, 3+skim*4, 15, (.44+.3*skim)*intensity, angle+(random()-.5)*.7, 50+random()*90, 3);
        }
      }
    }
    if (!reduced && (roll > .08 || burning)) {
      const side = roll > .55 ? -1 : 1;
      const gx = p.x - dx*(38 + roll*28) - dz*side*(15 + roll*18);
      const gz = p.z - dz*(38 + roll*28) + dx*side*(15 + roll*18);
      emit(GHOST, gx, gz, roll > .55 ? ice : cyan, .24 + roll*.14, 28 + roll*12, -16, .48 + roll*.3, angle + side*roll*.65, 0, 1);
      if (roll > .7) emit(GHOST, p.x - dx*21 + dz*side*24, p.z - dz*21 - dx*side*24, cyan, .15, 23, -12, .3, angle-side*.8, 0, 1);
    }
  }

  function update(dt = 0, s = {}) {
    const reduced = !!s.reduced;
    wakes.reset(); sparks.reset(); shots.reset(); ghosts.reset();
    frame++;
    const p = s.player;
    if (p && finite(p.hp, 1) > 0) drawPlayerTrail(p, reduced);
    for (const e of s.enemies || []) {
      if (!e || finite(e.hp, 1) <= 0 || STATIC_FLAGSHIP_PARTS.has(e.kind)) continue;
      const angle = finite(e.angle), ex = finite(e.x), ez = finite(e.z), er = Math.max(8, finite(e.r, 20));
      trail(e.id ?? e, ex-Math.sin(angle)*er, ez+Math.cos(angle)*er, angle, 'enemy', reduced ? .55 : 1);
      if (ez > SEA_Z-45 && !reduced) trail(`spray:${e.id ?? e}`, ex, SEA_Z, angle, 'wake', .48);
    }
    const time = finite(s.time);
    for (const shot of s.shots || []) drawShot(shot, time);
    for (const [id, last] of tracks) if (last.frame !== frame) tracks.delete(id);

    const step = Math.max(0, finite(dt));
    for (let i = 0; i < count;) {
      const f = particles[i];
      if (f.age >= f.life) {
        particles[i] = particles[--count]; particles[count] = f;
        continue;
      }
      const t = f.age/f.life, fade = 1-t;
      const distance = f.speed*f.age*(1-.46*t);
      const x = f.x+f.dx*distance, z = f.z+f.dz*distance;
      const size = f.size+f.growth*(f.type === RING ? 1-fade*fade : t);
      const alpha = f.opacity*fade*(reduced && f.type !== STREAK ? .7 : 1);
      if (f.type === RING) {
        sparks.add(RING, x, z, size/.93, size/.93, f.color, f.opacity*(1-t**3), 0, -1, Math.min(.05, f.width/Math.max(1,size)));
      } else if (f.type === STREAK) {
        sparks.add(STREAK, x, z, f.width, size, f.color, alpha, f.dx, f.dz, .82);
      } else if (f.type === GHOST) {
        ghosts.add(GHOST, x, z, size, size*.66, f.color, alpha, f.dx, f.dz, .35);
      } else {
        (f.type === HAZE ? wakes : sparks).add(f.type, x, z, size, size, f.color, alpha, f.dx, f.dz);
      }
      f.age += step;
      i++;
    }
    wakes.flush(); sparks.flush(); shots.flush(); ghosts.flush();
  }

  function clear() {
    count = replace = frame = 0;
    tracks.clear();
    wakes.reset(); sparks.reset(); shots.reset(); ghosts.reset();
  }
  return { update, burst, clear };
}
