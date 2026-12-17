import * as THREE from 'three';
import { bakeStatic, canvasTex, uniqueMat } from '../../shared/island-kit/kit.js';
import { makePuppetStage } from './puppet.js';

const ease = THREE.MathUtils.smoothstep;

// 两个手艺都需要依次完成两次反向运杆和一次确认。只计正确方向的操作时间，
// 松手保持当前造型，切换步骤时才更新提示；退场时复位场景，下次从头开始。
function performance(venue, directions, hints, sound, pose) {
  pose(0, 0, 0, 0);
  return () => {
    let step = 0, progress = 0, finale = 0;
    return {
      hint: hints[0],
      update(frame) {
        const { dt, eye, target } = frame;
        const previous = step;
        if (step < 2) {
          if (frame[directions[step]] && !frame[directions[1 - step]]) {
            progress += dt;
            if (progress >= 1.2 - 1e-6) { step++; progress = 0; }
          }
        } else if (step === 2 && frame.action) step++;
        if (previous !== step) {
          frame.hint?.(hints[step]);
          frame.cue(sound);
        }
        if (step === 3) finale = Math.min(1.2, finale + dt);
        const run = Math.min(2, step + progress / 1.2);
        pose(Math.min(run, 1), Math.max(0, run - 1), finale, frame.t, eye, target);
        // 共享相机会再加岛原点，不能使用包含世界偏移的 localToWorld。
        eye.applyQuaternion(venue.quaternion).add(venue.position);
        target.applyQuaternion(venue.quaternion).add(venue.position);
        return finale >= 1.2 - 1e-6;
      },
      stop() { pose(0, 0, 0, 0); },
    };
  };
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

// 三条剖线的点一一对应，连同内壁、口沿和法线一起插值，不在帧循环重建网格。
function throwingClay() {
  const lathe = points => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const raw = lathe([[0,0],[.122,0],[.134,.009],[.155,.022],[.19,.052],[.2,.083],[.19,.111],[.159,.138],[.125,.15],[.104,.154],[.084,.157],[.06,.155],[.043,.15],[.037,.144],[.033,.14],[.03,.136],[.023,.133],[0,.13]]);
  const raised = lathe([[0,0],[.112,0],[.117,.012],[.113,.03],[.124,.09],[.138,.175],[.148,.255],[.149,.302],[.15,.333],[.153,.357],[.156,.371],[.151,.38],[.135,.38],[.13,.367],[.128,.31],[.124,.19],[.098,.04],[0,.036]]);
  const vase = lathe([[0,0],[.098,0],[.104,.014],[.094,.03],[.102,.091],[.139,.188],[.163,.258],[.156,.305],[.131,.337],[.073,.365],[.058,.39],[.07,.422],[.05,.422],[.044,.382],[.137,.301],[.121,.193],[.078,.04],[0,.036]]);
  for (const attr of ['position', 'normal']) raw.morphAttributes[attr] = [raised.attributes[attr], vase.attributes[attr]];
  const slip = canvasTex('cv-throwing-slip', 256, 256, (c, w, h) => {
    c.fillStyle = '#cb815a'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      c.fillStyle = `rgba(105,44,18,${.08 + .06 * Math.sin(y * .43)})`;
      c.fillRect(0, y, w, 1.2);
    }
    for (let i = 0; i < 500; i++) {
      c.fillStyle = i % 2 ? '#ffcda230' : '#5c271532';
      c.fillRect((i * 73) % w, (i * i * 7.39) % h, 1 + i % 5, 1);
    }
  });
  return new THREE.Mesh(raw, uniqueMat('#fff3e2', { map: slip, bumpMap: slip, bumpScale: .0018, roughness: .34 }));
}

export function potteryWheel(venue, m) {
  const wheel = new THREE.Group();
  wheel.position.set(0, .846, .52);
  venue.add(wheel);
  mesh(wheel, new THREE.CylinderGeometry(.17, .22, .07, 24), m.dark, 0, -.091);
  mesh(wheel, new THREE.CylinderGeometry(.379, .365, .061, 48), m.timber, 0, -.031);
  for (const r of [.236, .33, .369]) {
    mesh(wheel, new THREE.TorusGeometry(r, .0038, 5, 48), m.bronze).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    mesh(wheel, new THREE.BoxGeometry(.012, .004, i % 3 ? .018 : .044), m.bronze,
      .305 * Math.sin(a), 0, .305 * Math.cos(a)).rotation.y = a;
  }
  bakeStatic(wheel);
  const clay = throwingClay();
  clay.name = 'cloudveil-wet-clay';
  wheel.add(clay);

  // 木篦从右手边沿坯壁上行；割泥线的两只木柄收在转盘外侧。
  const rib = new THREE.Group();
  venue.add(rib);
  mesh(rib, new THREE.BoxGeometry(.025, .09, .27), m.timber, 0, 0, -.045);
  mesh(rib, new THREE.CylinderGeometry(.023, .016, .62, 10), m.timber, 0, 0, .39).rotation.x = Math.PI / 2;
  bakeStatic(rib);
  rib.rotation.set(-.17, .53, -.16);
  const wire = new THREE.Group();
  venue.add(wire);
  mesh(wire, new THREE.CylinderGeometry(.002, .002, .57, 6), m.bronze).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) mesh(wire, new THREE.CylinderGeometry(.016, .016, .17, 10), m.timber, .285 * s, .074);
  bakeStatic(wire);

  return performance(venue, ['up', 'down'], ['向上推，转轮提坯', '向下推，收出瓶颈', '按互动键，拉线切坯', '梅瓶成形'], 'clay',
    (lift, neck, finish, t, eye, target) => {
      const a = ease(lift, 0, 1), b = ease(neck, 0, 1);
      clay.morphTargetInfluences[0] = a - b;
      clay.morphTargetInfluences[1] = b;
      const cut = ease(finish, .09, .79), show = ease(finish, .68, 1.18);
      wheel.rotation.y = (lift + neck) * Math.PI * 3.5 + .85 * ease(finish, 0, .24);
      clay.position.y = .005 * Math.sin(Math.PI * cut);
      const withdraw = ease(finish, 0, .25);
      rib.visible = !!eye && withdraw < 1;
      rib.position.set(.28 - .036 * a - .089 * b + .68 * withdraw, .965 + .244 * a + .058 * b, .684 + .4 * withdraw);
      wire.visible = finish > 0 && finish < .93;
      wire.position.set(0, .85, .3 + .52 * cut);
      eye?.set(.018, 1.38 - .046 * a, 1.39 + .09 * show);
      target?.set(0, .958 + .091 * a + .046 * show, .52);
    });
}

export function shadowPlay(venue) {
  const perform = makePuppetStage(venue);
  return performance(venue, ['right', 'left'], ['向右推，舞扇出场', '向左推，回身亮相', '按互动键，躬身谢幕', '一曲终了'], 'gong',
    (out, back, finish, t, eye, target) => {
      const x = -.83 + 1.66 * ease(out, 0, 1) - .83 * ease(back, 0, 1);
      const stride = Math.sin((out + back) * Math.PI * 4);
      const bow = Math.sin(Math.PI * ease(finish, 0, 1.16));
      perform(x, stride, ease(back, 0, .36), bow, t);
      eye?.set(x * .48, 1.46, 3.24);
      target?.set(x * .88, 1.42 - bow * .06, .66);
    });
}
