import * as THREE from 'three';
import { applySurface } from '../../shared/core/realMaterials.js';
import { M, bakeStatic, canvasTex, cylBetween } from '../../shared/island-kit/kit.js';
import { rockMaterial, weatheredRock } from '../../shared/island-kit/nature.js';

const TAU = Math.PI * 2, ease = THREE.MathUtils.smoothstep;
const LOW = 1.65, HIGH = 2.35, MAX = 3;
const angle = p => (p / MAX - .5) * 4.6;
const poolZ = -4.1, waterY = -.32;

function gaugeFace() {
  return canvasTex('emerald-vent-gauge', 384, 384, ctx => {
    ctx.fillStyle = '#fff3d2'; ctx.fillRect(0, 0, 384, 384);
    ctx.translate(192, 192);
    function arc(from, to, color) {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 32;
      ctx.arc(0, 0, 146, angle(from) - Math.PI / 2, angle(to) - Math.PI / 2);
      ctx.stroke();
    }
    arc(0, LOW, '#96b4bf'); arc(LOW, HIGH, '#0ab664'); arc(HIGH, MAX, '#db5638');
    ctx.fillStyle = '#1b3033'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 30; i++) {
      const a = angle(i / 10);
      ctx.save(); ctx.rotate(a);
      ctx.fillRect(-2, -176, 4, i % 5 ? 10 : 23); ctx.restore();
      if (i % 5) continue;
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(String(i / 10), 106 * Math.sin(a), -106 * Math.cos(a));
    }
    ctx.font = 'bold 30px sans-serif'; ctx.fillText('bar', 0, 70);
    ctx.font = 'bold 20px sans-serif'; ctx.fillText('1.65 – 2.35', 0, 126);
  });
}

function buildValve({ rod, mesh }) {
  const metal = (color, roughness) => applySurface(new THREE.MeshStandardMaterial({ color, metalness: .59, roughness }), 'metal', { strength: .56 });
  const brass = metal('#e4ae55', .38), steel = metal('#435855', .53), red = metal('#ca361c', .4);
  rod([0, -.2, -1.08], [0, 1.43, -1.08], .071, steel);
  for (const y of [.32, .78, 1.12]) rod([0, y, -1.08], [0, y + .07, -1.08], .093, brass);
  rod([0, .98, -1.1], [0, .98, -.77], .046, brass);
  const dial = mesh(new THREE.CylinderGeometry(.224, .224, .136, 48), steel, 0, 1.43, -1.08);
  dial.rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(.211, .018, 8, 48), brass, 0, 1.43, -1.005);
  mesh(new THREE.CircleGeometry(.208, 48), new THREE.MeshBasicMaterial({ map: gaugeFace() }), 0, 1.43, -1.01);
  rod([0, 1.43, -.995], [0, 1.43, -.975], .019, steel);
  const needle = new THREE.Mesh(new THREE.ConeGeometry(.014, .205, 5).translate(0, .077, 0), M('#921800'));
  needle.position.set(0, 1.43, -.994);
  const wheel = new THREE.Group();
  wheel.position.set(0, .98, -.81);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(.163, .022, 8, 36), red));
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5;
    wheel.add(cylBetween(new THREE.Vector3(), new THREE.Vector3(.16 * Math.sin(a), .16 * Math.cos(a), 0), .012, .019, red));
  }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.018, .023, .072, 9), brass);
  grip.position.set(0, .163, .034); grip.rotation.x = Math.PI / 2;
  wheel.add(grip);
  bakeStatic(wheel);
  return { wheel, needle };
}

function buildPool({ mesh, point }, colliders) {
  const p = point(0, poolZ);
  colliders.push({ t: 'c', x: p.x, z: p.z, r: 2.22 });
  const basalt = rockMaterial('#534d46', [1, 1], .65), sulfur = rockMaterial('#e8c454', [1, 1], .78);
  const sinter = rockMaterial('#ccb58a', [1, 1], .75);
  mesh(new THREE.CylinderGeometry(1.93, 2.16, .95, 36), basalt, 0, waterY - .51, poolZ);
  const rocks = [weatheredRock(614, 1), weatheredRock(156, 1), weatheredRock(763, 1)];
  for (let i = 0; i < 29; i++) {
    const a = i * TAU / 29, r = 1.91 + .072 * Math.cos(i * 17);
    const tall = .32 - .14 * Math.sin(a) + .075 * Math.cos(i * 13);
    const rock = mesh(rocks[i % 3], i % 4 ? basalt : sinter, r * Math.cos(a), waterY, poolZ + r * Math.sin(a));
    rock.rotation.set(.19 * Math.sin(i), -a, -.12);
    rock.scale.set(.32 + .07 * Math.sin(i * 7), tall, .34);
    const crust = mesh(rocks[(i + 1) % 3], i % 4 === 1 ? sinter : sulfur,
      (r - .26) * Math.cos(a), waterY + tall * .23, poolZ + (r - .26) * Math.sin(a));
    crust.rotation.y = -a + .4 * Math.cos(i);
    crust.scale.set(.19, .07 + .087 * Math.sin(i * 2) ** 2, .29);
  }
  const map = canvasTex('emerald-thermal-water', 256, 256, ctx => {
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [u, color] of [[0, '#15545a'], [.3, '#228e90'], [.68, '#56d5c2'], [.84, '#b1e5b2'], [1, '#e8cd79']]) {
      gradient.addColorStop(u, color);
    }
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(223,255,250,.29)';
    for (let i = 0; i < 160; i++) {
      const a = i * 2.4;
      ctx.beginPath(); ctx.arc(128, 128, 14 + i * 37 % 102, a, a + .18); ctx.stroke();
    }
  });
  mesh(new THREE.CircleGeometry(1.94, 48), M('#ffffff', { map, roughness: .16, emissiveMap: map, emissive: '#404949' }),
    0, waterY, poolZ).rotation.x = -Math.PI / 2;
}

// 蒸汽和喷流各用一次实例绘制；常态只更新少量柔边雾片。喷发时增加密度和水滴弹道。
function buildPlume(group, updatables) {
  const fog = canvasTex('emerald-steam', 96, 96, ctx => {
    const fade = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    fade.addColorStop(0, '#ffffff'); fade.addColorStop(.48, '#edfffd96'); fade.addColorStop(1, '#d9fffc00');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, 96, 96);
  });
  const steam = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: fog, transparent: true, opacity: .38, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  }), 56);
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), M('#b7f5f8', {
    emissive: '#5c8c9c', roughness: .18,
  }), 136);
  for (const obj of [steam, drops]) {
    obj.position.set(0, waterY + .02, poolZ);
    obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    obj.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.6, 0), 4.5);
    group.add(obj);
  }
  const puff = new THREE.Object3D();
  let power = 0;
  function animate(t) {
    steam.count = power > 0 ? 56 : 12;
    for (let i = 0; i < steam.count; i++) {
      const idle = i < 12, a = i * 2.4;
      const u = (t * (idle ? .33 : 1.41) + i * .387) % 1;
      const size = (idle ? 1.25 : 1.6 * power) * (.45 + u) * Math.sin(Math.PI * u);
      const r = idle ? .34 : .34 * u;
      puff.position.set(r * Math.sin(a) + u * u * .44, u * (idle ? 2.98 : power * 5.72), r * Math.cos(a));
      puff.rotation.set(0, a, u * .32);
      puff.scale.set(size, size * 1.7, 1);
      puff.updateMatrix(); steam.setMatrixAt(i, puff.matrix);
    }
    steam.instanceMatrix.needsUpdate = true;
    drops.visible = power > 0;
    if (!drops.visible) return;
    for (let i = 0; i < drops.count; i++) {
      const u = (t * (.53 + i % 9 * .022) + i * .618) % 1;
      const a = i * 2.4, radius = .09 + u * (i % 7 + 2) * .18;
      const peak = power * (3.2 + .21 * (i % 10));
      puff.position.set(radius * Math.sin(a), peak * 4 * u * (1 - u), radius * Math.cos(a));
      puff.rotation.set(.08 * Math.cos(a), 0, -.08 * Math.sin(a));
      const size = power * (.018 + .034 * (1 - u));
      puff.scale.set(size, size * (1.3 + 6 * Math.abs(2 * u - 1)), size);
      puff.updateMatrix(); drops.setMatrixAt(i, puff.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }
  animate(0);
  updatables.push(animate);
  return value => { power = value; if (!power) { drops.visible = false; steam.count = 12; } };
}

export function geyserExperience(site, updatables, colliders) {
  const { group } = site;
  const { wheel, needle } = buildValve(site);
  buildPool(site, colliders);
  site.finish();
  group.add(wheel, needle);
  const plume = buildPlume(group, updatables);
  function setPressure(value) {
    needle.rotation.z = -angle(value);
    wheel.rotation.z = -value * 2.4;
  }
  setPressure(0);
  return () => {
    let pressure = 0, stable = 0, zone = 'low', burst = Infinity;
    return {
      hint: '向右加压，向左减压，指针停在绿区 1 秒',
      update({ t, dt, left, right, eye, target, cue, hint }) {
        if (burst === Infinity) {
          const delta = (right ? 1 : 0) - (left ? 1 : 0);
          pressure = THREE.MathUtils.clamp(pressure + delta * dt, 0, MAX);
          setPressure(pressure);
          const next = pressure < LOW ? 'low' : pressure > HIGH ? 'high' : 'green';
          if (next !== zone) {
            zone = next;
            hint?.(zone === 'low' ? '向右加压，让指针回到绿区' : zone === 'high' ? '压力过高，向左减压' : '松开阀门，在绿区稳住 1 秒');
          }
          stable = zone === 'green' && !delta ? stable + dt : 0;
          if (stable >= 1) {
            burst = t;
            cue('steam');
            hint?.('压力达标，抬头看间歇泉喷发');
          }
        }
        // 若输入释放事件在低帧率/焦点切换中丢失，只在玩家确实加过压后安全收束。
        if (burst === Infinity && pressure > LOW && t > 4.2) {
          pressure = THREE.MathUtils.clamp(pressure, LOW, HIGH);
          burst = t;
          cue('steam');
          hint?.('压力达标，抬头看间歇泉喷发');
        }
        const s = t - burst;
        const rise = ease(s, .34, 1.32) - ease(s, 3.26, 4.65);
        if (s >= 0) {
          plume(rise * (.97 + .03 * Math.sin(s * 17)));
          setPressure(pressure * (1 - ease(s, .3, 3.74)));
        }
        const lean = ease(s, 0, .95);
        eye.set(.76 * lean, 1.61 + .17 * lean, .31).applyQuaternion(group.quaternion).add(group.position);
        target.set(0, 1.29 - .69 * lean + 1.72 * rise, -1 + (poolZ + 1) * lean)
          .applyQuaternion(group.quaternion).add(group.position);
        return s >= 5;
      },
      stop() { setPressure(0); plume(0); },
    };
  };
}
