import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ISLAND_ORIGIN } from '../src/shared/world/origins.js';
import { createEquipment } from '../src/extreme/equipment.js';
import { createExperience } from '../src/shared/player/experience.js';
import { PROJECT_BY_KEY, projectBearing } from '../src/shared/world/registry.js';
import { readFileSync } from 'node:fs';

const fieldTrips = JSON.parse(readFileSync(new URL('./fieldTrips.json', import.meta.url), 'utf8'));
import { buildEmerald } from '../src/islands/emerald/builder.js';
import { buildCloudveil } from '../src/islands/cloudveil/builder.js';
import { buildDream } from '../src/islands/dream/builder.js';
import { buildNeon } from '../src/islands/neon/builder.js';
import { createZiplineRide, ZIP_EYE_Y, ZIP_LANE_SCALE } from '../src/islands/emerald/sport.js';
import { createHighlineRide, highlinePoint } from '../src/islands/cloudveil/sport.js';
import { createSkygliderRide, glidePoint } from '../src/islands/dream/sport.js';
import { createMaglevRide, maglevPoint } from '../src/islands/neon/sport.js';

// 仅跳过纹理绘制：使用真实地形、模型、赛道、相机和模拟，不需要 WebGL。
function scene(build) {
  const ctx = new Proxy({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }, { get: (obj, key) => obj[key] ?? (() => ctx) });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try { return build(); } finally { delete globalThis.document; }
}

const cases = [
  ['emerald', buildEmerald, createZiplineRide],
  ['cloudveil', buildCloudveil, createHighlineRide],
  ['dream', buildDream, createSkygliderRide],
  ['neon', buildNeon, createMaglevRide],
];
for (const [id, build, create] of cases) test(`${id}: 起点、赛道目标、事件与重试`, () => {
  const { sport, root, experiences, projects: points, crowd, updatables } = scene(build);
  if (id === 'cloudveil') assert.ok(crowd?.userData?.count >= 24, '云阙应有游客人群');
  const ride = create({ sport });
  const gear = createEquipment(sport.kind);
  ride.attachEquipment(gear);
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.12, 900);
  const origin = ISLAND_ORIGIN[id];
  const localEye = () => camera.position.clone().sub(origin);
  const update = dt => ride.update(dt, 2, camera);
  const close = (a, b) => assert.ok(a.distanceTo(b) < 1e-5, `${a.toArray()} ≠ ${b.toArray()}`);
  const inFrame = p => {
    camera.updateMatrixWorld();
    for (const aspect of [9 / 16, 16 / 9]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      const ndc = p.clone().add(origin).project(camera);
      assert.ok(ndc.toArray().every(v => Math.abs(v) < 1), `目标不在视野内：${ndc.toArray()}`);
    }
  };
  if (id === 'neon') {
    // 各车厢朝向要沿本地轨迹，挂到平移过的世界根节点后也不变。
    root.position.copy(origin);
    const { curve, express } = sport.maglev;
    for (const tick of updatables) tick(1, 1 / 60);
    const head = express.children[0];
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(head.quaternion);
    assert.ok(forward.dot(curve.getTangentAt(0.135)) > 0.999);
    root.position.set(0, 0, 0);
  }
  let entered = 0;
  ride.start(({ mode, sim }) => {
    assert.equal(mode, sport.kind);
    assert.equal(sim, ride.sim());
    entered++;
  });
  update(0.1);
  const start = localEye(), facing = camera.quaternion.clone(), fov = camera.fov;
  assert.ok(start.length() < ({ emerald: 49, cloudveil: 50, dream: 70, neon: 61 }[id]) && start.y > 5);
  assert.equal(ride.state.phase, 'entering');
  assert.equal(entered, 0);
  update(0.91);
  assert.equal(entered, 1);
  const run = ride.sim(), world = ride.world;
  assert.equal(run.s, 0);
  assert.equal(run.time, 0);
  close(localEye(), start);
  const tick = 1 / 60;
  const event = type => {
    update(tick);
    assert.ok(run.events.some(e => e.type === type), `缺失 ${type}`);
    update(tick);
    assert.ok(!run.events.some(e => e.type === type), `重复 ${type}`);
  };

  if (id === 'emerald') {
    const { curve, startPos, endPos } = sport.zipline;
    assert.ok(startPos.y > endPos.y);
    close(start, startPos.clone().setY(startPos.y + ZIP_EYE_Y));
    for (const [i, r] of run.rings.entries()) {
      const u = r.s / world.LENGTH;
      const expected = curve.getPointAt(u).addScaledVector(curve.getTangentAt(u).cross(camera.up).normalize(), r.lane * ZIP_LANE_SCALE);
      expected.y += ZIP_EYE_Y;
      assert.ok(root.children.some(o => o.geometry?.type === 'TorusGeometry' && o.position.distanceTo(expected) < 1e-5));
      if (i === 0) inFrame(expected);
    }
    run.s = run.rings[0].s - 0.01;
    run.lane = run.rings[0].lane;
    event('ring');
    run.s = world.LENGTH - 0.01;
    event('finish');
    assert.ok(run.result);
  } else if (id === 'cloudveil') {
    close(start, sport.highline.startPos.clone().add(new THREE.Vector3(0, 1.58, 0)));
    inFrame(highlinePoint(sport.highline, 0.25));
    const direction = camera.getWorldDirection(new THREE.Vector3());
    assert.ok(direction.x > 0.8 && direction.y < 0 && direction.z < 0);
    run.s = run.checkpoints[0].s - 0.01;
    event('checkpoint');
    run.tilt = world.MAX_TILT + 0.01;
    event('fall');
    assert.equal(run.result.reason, 'fall');
  } else if (id === 'dream') {
    close(start, glidePoint(0));
    assert.equal(run.rings.length, 12);
    const first = run.rings[0];
    inFrame(glidePoint(first.s, first.x, first.y));
    assert.equal(sport.glide.obstacles.length, run.rocks.length);
    for (const r of run.rocks) close(sport.glide.obstacles[r.id].position, glidePoint(r.s, r.x, r.y));
    for (const r of run.rings) {
      assert.ok(r.s < world.LENGTH && Math.abs(r.x) <= world.LANE_X && Math.abs(r.y) <= world.LANE_Y);
      run.s = r.s - 0.01;
      run.x = r.x / world.LANE_X; run.y = r.y / world.LANE_Y;
      event('ring');
      close(localEye(), glidePoint(run.s, r.x, r.y));
    }
    assert.equal(run.ringsHit, 12);
    const rock = run.rocks[0];
    run.s = rock.s - 0.2;
    run.x = rock.x / world.LANE_X; run.y = rock.y / world.LANE_Y;
    event('hit');
    assert.equal(sport.glide.obstacles[0].visible, false);
  } else {
    const { curve } = sport.maglev;
    assert.ok(Math.abs(curve.getLength() - world.LENGTH) < .01);
    assert.ok(curve.points.every(p => Math.hypot(p.x,p.z)>55 && p.y>3));
    assert.ok(curve.points.some(p => p.y>12));
    close(start, curve.getPointAt(0).add(new THREE.Vector3(0, 1.52, 0)));
    for (const pad of run.pads) {
      const p = maglevPoint(curve, pad.s / world.LENGTH, pad.lane);
      p.y += 0.54;
      assert.ok(root.children.some(o => o.isGroup && o.position.distanceTo(p) < 1e-5));
      if (!pad.id) inFrame(p);
      run.s = pad.s - 0.01; run.lane = pad.lane;
      event('pad');
    }
    run.s = world.LENGTH - 0.01;
    event('lap');
    run.heat = 0.959; ride.setKey('ShiftLeft', true);
    event('overheat');
  }

  for (const restart of [ride.retry, ride.start]) {
    ride.state.finishedShown = true;
    ride.setKey('KeyD', true); ride.setKey('ShiftLeft', true);
    ride.addLook(150, 180);
    restart();
    update(0.1);
    assert.equal(ride.state.finishedShown, false);
    assert.ok(!Object.values(ride.keys).some(Boolean));
    assert.deepEqual(ride.sim().events, []);
    assert.equal(ride.sim().time, 0);
    assert.equal(camera.fov, fov);
    close(localEye(), start);
    assert.ok(camera.quaternion.angleTo(facing) < 1e-6);
    if (id === 'dream') assert.ok(sport.glide.obstacles.every(o => o.visible));
  }
  assert.ok(gear.rig.visible);
  gear.rig.updateMatrixWorld();
  const ray = new THREE.Raycaster(camera.position, camera.getWorldDirection(new THREE.Vector3()), 0, 2);
  assert.equal(ray.intersectObject(gear.rig).length, 0, '器械不可遮挡中心视线');
  ride.stop();
  assert.equal(ride.sim(), null);
  assert.equal(gear.rig.visible, false);

  const projects = Object.values(PROJECT_BY_KEY).filter(p => p.islandId === id && p.type === 'experience');
  assert.equal(projects.length, { emerald: 8, cloudveil: 13, dream: 12, neon: 12 }[id]);
  assert.deepEqual(points.map(p => p.key).sort(), [...projects.map(p => p.key), sport.kind].sort());
  assert.equal(projects.filter(p => fieldTrips[p.key]).length, { emerald: 5, cloudveil: 11, dream: 10, neon: 9 }[id]);
  for (const project of projects) {
    const range = id === 'cloudveil' ? 72 : id === 'dream' ? 106 : { neon_taxi: 95, neon_launch: 86, emerald_rappel: 79, emerald_paraglide: 119, emerald_rafting: 56 }[project.key] || 50;
    const startExperience = () => createExperience(id, project, experiences[project.key], () => {});
    const stick = { x: 0, y: 0 };
    // 触发后立即中断，下一局未输入时不能继承进度或自动领奖。
    const first = startExperience();
    first.act();
    first.update(1 / 30, camera, stick);
    first.stop();
    const replay = startExperience();
    for (let i = 0; i < 400; i++) {
      assert.equal(replay.update(1 / 30, camera, stick), false, project.key);
      assert.ok(localEye().length() < range, project.key);
      assert.ok(camera.quaternion.toArray().every(Number.isFinite), project.key);
    }
    replay.stop();
    // 只按一次出发可以到站，但没有满足技巧要求，不能当作通关。
    if (['emerald_rafting', 'emerald_rappel', 'emerald_paraglide', 'cloudveil_tea',
      'cloudveil_skiff', 'dream_balloon', 'dream_whale', 'neon_arena', 'neon_taxi'].includes(project.key)) {
      const idle = startExperience();
      idle.act();
      let arrived = false;
      for (let i = 0; i < 1200 && !arrived; i++) arrived = idle.update(1 / 30, camera, stick);
      assert.ok(arrived, project.key + ' 未安全返回');
      assert.equal(idle.result.success, false, project.key + ' 未操作却获得奖励');
      assert.ok(idle.result.message);
      idle.stop();
    }
    const route = fieldTrips[project.key];
    if (!route) continue;
    const point = points.find(p => p.key === project.key);
    assert.equal(point.x, project.x);
    assert.equal(point.z, project.z);
    assert.equal(point.reward, project.reward);
    assert.ok(project.landmark && project.controls && point.radius > 0);
    // 走同一套动作，分别验证键盘与触屏摇杆，不直接修改项目进度。
    for (const touch of [false, true]) {
      const cues = [];
      const session = createExperience(id, project, experiences[project.key], kind => cues.push(kind));
      let done = false;
      const fps = touch ? 30 : 60;
      for (const [input, seconds] of [...route.start, ...route.finish, ['wait', 10]]) {
        if (input === 'E') session.act();
        else if (touch) {
          stick.x = Number(input === 'D') - Number(input === 'A');
          stick.y = Number(input === 'W') - Number(input === 'S');
        } else if (input !== 'wait') session.setKey(`Key${input}`, true);
        for (let i = 0; i < Math.round(seconds * fps) && !done; i++) {
          done = session.update(1 / fps, camera, stick);
          assert.ok(localEye().length() < range && camera.quaternion.toArray().every(Number.isFinite), project.key);
        }
        session.clearKeys();
        stick.x = stick.y = 0;
        if (done) break;
      }
      assert.ok(done, `${project.key} ${touch ? '触屏' : '键盘'}未完成`);
      assert.notEqual(session.result?.success,false,project.key+' '+session.result?.message);
      assert.ok(cues.length, `${project.key} 缺少音效反馈`);
      session.stop();
    }
  }
});

test('星图根据玩家朝向显示方位，贴近时不再显示方向', () => {
  const player = { x: 1, z: -5, yaw: 0 };
  const point = { x: 4, z: -5, radius: 2 };
  assert.equal(projectBearing(player, point), '→ 右侧 3 m');
  assert.equal(projectBearing({ ...player, yaw: -Math.PI / 2 }, point), '↑ 前方 3 m');
  assert.equal(projectBearing({ ...player, x: 3 }, point), '就在附近');
});
