import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loft } from '../src/shared/island-kit/loft.js';
import { stand, visitorModel } from '../src/shared/island-kit/visitorModel.js';
import { createJetSkiRace, waveHeightAt } from '../src/islands/coral/races/jetSkiRace.js';
import { heightAt } from '../src/islands/coral/terrain.js';
import { expressCar } from '../src/islands/neon/express.js';

function validate(geometry) {
  const { position, normal, uv } = geometry.attributes;
  for (const attr of [position, normal, uv]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  if (geometry.index) assert.ok(geometry.index.array.every(i => i < position.count));
}

test('放样外壁朝外，两个独立端盖的法线方向相反', () => {
  const geo = loft([[-1, 0, 1, 0.7], [1, 0, 1, 0.7]], 0.6, 16);
  validate(geo);
  const { position, normal } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(normal.getZ(i)) < 0.1) {
      assert.ok(normal.getX(i) * position.getX(i) + normal.getY(i) * position.getY(i) > 0);
    } else {
      assert.ok(normal.getZ(i) * position.getZ(i) > 0.99);
    }
  }
  // 正面射线应先撞到前端盖，背面射线应先撞到后端盖。
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
  for (const s of [-1, 1]) {
    const ray = new T.Raycaster(new T.Vector3(0.1, 0.1, 3 * s), new T.Vector3(0, 0, -s));
    assert.equal(ray.intersectObject(mesh)[0].distance, 2);
  }
});

test('游客鞋底贴地，帽檐和头发不遮眼睛，双臂能独立挥动', () => {
  const material = new T.MeshBasicMaterial({ vertexColors: true });
  for (let style = 0; style < 6; style++) {
    const model = visitorModel(style, '#aa7f62', '#efbc87', '#32384a', '#628fd4', style === 5);
    Object.values(model).forEach(validate);
    const { group, arms } = stand(model, material);
    const bounds = new T.Box3().setFromObject(group);
    assert.ok(Math.abs(bounds.min.y) < 1e-6 && bounds.max.y > 1.55 && bounds.max.y < 1.7);
    for (const s of [-1, 1]) {
      const ray = new T.Raycaster(new T.Vector3(s * 0.046, 1.436, 0.5), new T.Vector3(0, 0, -1));
      const [hit] = ray.intersectObject(group);
      assert.ok(hit.point.z > 0.125 && hit.point.z < 0.13);
      assert.ok(hit.object.geometry.attributes.color.getX(hit.face.a) < 0.03);
    }
    const left = arms[0].matrixWorld.clone();
    arms[1].rotation.z = 2.3;
    group.updateMatrixWorld();
    assert.ok(arms[0].matrixWorld.equals(left));
  }
});

// Node 下仅模拟画布绘图接口，所有几何、相机和动画均使用游戏实现。
function mockCanvas(t) {
  const noop = () => {};
  const ctx = { createLinearGradient: () => ({ addColorStop: noop }) };
  for (const name of 'beginPath arc arcTo clearRect closePath fill fillRect fillText lineTo moveTo stroke strokeRect'.split(' ')) {
    ctx[name] = noop;
  }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.document; });
}

test('六艘艇的发车位互不相交，格旗各处跟随当地波高', t => {
  mockCanvas(t);
  const race = createJetSkiRace();
  // 艇在弯道上斜向停放。沿两艇中心连线投影实际顶点，避免世界轴包围盒在斜角上误报。
  race.group.updateMatrixWorld(true);
  const boats = race.racers.map(({ model }) => model);
  assert.equal(boats.length, 6);
  const v = new T.Vector3();
  function maxProjection(boat, axis) {
    let max = -Infinity;
    boat.traverse(part => {
      if (!part.isMesh) return;
      const pos = part.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const d = v.fromBufferAttribute(pos, i).applyMatrix4(part.matrixWorld).dot(axis);
        max = Math.max(max, d);
      }
    });
    return max;
  }
  for (let i = 0; i < boats.length; i++) {
    for (const other of boats.slice(i + 1)) {
      const axis = other.position.clone().sub(boats[i].position).normalize();
      const end = maxProjection(boats[i], axis);
      const start = -maxProjection(other, axis.negate());
      assert.ok(start - end > 0.1, '艇间净距 ' + (start - end));
    }
  }
  const pos = race.group.getObjectByName('race-start-line').geometry.attributes.position;
  for (const time of [0.5, 2, 5, 8]) {
    race.update(time, 1 / 60, null);
    for (let j = 0; j < pos.count; j++) {
      const lift = pos.getY(j) - waveHeightAt(pos.getX(j), pos.getZ(j), time);
      assert.ok(lift > 0 && lift < 0.08);
    }
  }
});

test('环岛航线上玩家可驾驶的两条边界和中心线在浪谷时均有净水深', t => {
  mockCanvas(t);
  const { curve } = createJetSkiRace();
  const up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < 1500; i++) {
    const u = i / 1500;
    const mid = curve.getPointAt(u);
    const across = curve.getTangentAt(u).cross(up).normalize();
    for (const lane of [-2.5, 0, 2.25]) {
      const p = mid.clone().addScaledVector(across, lane);
      const amp = 0.45 + 0.67 * T.MathUtils.smoothstep(p.length(), 56, 126);
      // 四个分量都在最低点时，仍给船底留出 20 厘米。
      assert.ok(heightAt(p.x, p.z) < -1.08 * amp - 0.20, '赛道位置 ' + u + ' 车道 ' + lane);
    }
  }
});

test('磁浮首尾两车朝向相反，三节车厢各有自己的转弯原点', t => {
  mockCanvas(t);
  const materials = [0xfdfdfd, 0x111118, 0x11ccff].map(color => new T.MeshStandardMaterial({ color }));
  const cars = [0, 1, 2].map(i => expressCar(i, ...materials));
  const extents = cars.map(car => {
    car.traverse(child => { if (child.isMesh) validate(child.geometry); });
    return new T.Box3().setFromObject(car, true);
  });
  assert.ok(extents[0].max.z > 4.9 && extents[2].min.z < -4.9);
  assert.ok(extents[1].max.z < 4.5 && extents[1].min.z > -4.99);
  const mid = extents[1].clone();
  cars[0].rotation.y = Math.PI / 3;
  assert.ok(new T.Box3().setFromObject(cars[1], true).equals(mid));
});
