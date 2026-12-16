/* 2D 碰撞核心测试（Node 直接运行，无浏览器依赖） */
import assert from 'node:assert/strict';
import {
  makeCircle, makeRect, penetrateCircle, resolveCircle, collides, moveWithCollision, findFreeSpot,
} from '../src/shared/core/collision.js';

// 1) 圆-圆穿透与解除
{
  const c = makeCircle(0, 0, 1);
  assert.equal(penetrateCircle(2, 0, 0.5, c), null);
  const p = penetrateCircle(1.2, 0, 0.5, c);
  assert.ok(p && Math.abs(p.depth - 0.3) < 1e-9, '圆重叠深度应正确');
  const r = resolveCircle(1.2, 0, 0.5, [c]);
  assert.ok(!collides(r.x, r.z, 0.5, [c]), '解除后不应再重叠');
}

// 2) 旋转矩形穿透与解除
{
  const rect = makeRect(0, 0, 2, 0.5, Math.PI / 2); // 旋转 90° 后是纵向 1×4 矩形
  assert.equal(penetrateCircle(0, 5, 0.5, rect), null);
  const p = penetrateCircle(0, 2.2, 0.5, rect);
  assert.ok(p && p.nz > 0.9 && Math.abs(p.depth - 0.3) < 1e-6, '矩形边界穿透应正确');
  const r = resolveCircle(0, 2.2, 0.5, [rect]);
  assert.ok(!collides(r.x, r.z, 0.5, [rect]), '旋转矩形解除后不应重叠');
}

// 3) 高速步进不穿透细柱，且能沿障碍滑动
{
  const post = makeCircle(0, 0, 0.5);
  const res = moveWithCollision(-3, 0, 3, 0, 0.3, [post]);
  assert.ok(res.x <= -0.79, `不应穿过细柱（实际 x=${res.x.toFixed(2)}）`);
  assert.ok(res.hit, '应报告发生碰撞');
  // 斜向撞柱：应沿柱面滑动绕开，而不是停在原地
  const slide = moveWithCollision(-2, -1.5, 2, 1.5, 0.3, [post]);
  assert.ok(Math.hypot(slide.x + 2, slide.z + 1.5) > 1, '斜向移动应有滑动位移');
  assert.ok(!collides(slide.x, slide.z, 0.3, [post]), '滑动终点不应嵌入柱体');
}

// 4) allowed 区域规则：碰到水域/围栏时不应穿过
{
  const allowed = (x, z) => x <= 1.0;
  const res = moveWithCollision(0, 0, 5, 0, 0.3, [], { allowed });
  assert.ok(res.x <= 1.01, `不应越过允许区域（实际 x=${res.x}）`);
  assert.ok(res.x <= 1.01, '应被规则挡在边界内');
}

// 5) findFreeSpot：被障碍占据时能找附近合法点
{
  const big = makeCircle(0, 0, 3);
  const allowed = () => true;
  const spot = findFreeSpot(0, 0, 0.3, [big], allowed);
  assert.ok(spot && Math.hypot(spot.x, spot.z) >= 3.29, '应找到障碍外的最近可站点');
  assert.ok(!collides(spot.x, spot.z, 0.3, [big]));
  assert.deepEqual(findFreeSpot(9, 0, 0.3, [big], allowed), { x: 9, z: 0 }, '已合法时原地返回');
}

console.log('collision tests passed');
