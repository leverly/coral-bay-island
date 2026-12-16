/* 区域地图 / 分区判定 / 分区完成度 纯逻辑测试（Node 直接运行，无浏览器依赖） */
import assert from 'node:assert/strict';
import {
  ZONES, ZONE_BY_ID, ZONE_IDS, zoneIdAt, zoneAt, zoneOfProject,
  isProjectDone, isZoneDone, zoneSummary,
} from '../src/islands/coral/zoneMap.js';
import { LAYOUT } from '../src/islands/coral/layout.js';
import { ADMISSION, entranceToWorld } from '../src/islands/coral/entrance.js';
import { RIDE_COSTS } from '../src/shared/game/economy.js';
import { STARFISH_SPOTS } from '../src/islands/coral/collectibles.js';

// 1) 区域表自洽：唯一 id、合法配色与字段、覆盖全部收费设施
{
  assert.ok(ZONES.length >= 10, `应划分出多个主题区域（当前 ${ZONES.length}）`);
  assert.equal(new Set(ZONE_IDS).size, ZONES.length, '区域 id 应唯一');
  for (const z of ZONES) {
    assert.ok(z.name && z.short && z.kicker && z.icon, `${z.id} 应包含展示字段`);
    assert.ok(/^#[0-9a-f]{6}$/i.test(z.accent), `${z.id}.accent 应为十六进制色`);
    assert.ok(z.center && Number.isFinite(z.center.x) && Number.isFinite(z.center.z), `${z.id}.center 坐标有效`);
    assert.ok(z.anchor && Number.isFinite(z.anchor.x), `${z.id}.anchor 坐标有效`);
    assert.ok(Array.isArray(z.projects), `${z.id}.projects 为数组`);
  }
  const allProjects = ZONES.flatMap((z) => z.projects.map((p) => p.key));
  for (const key of Object.keys(RIDE_COSTS)) {
    assert.ok(allProjects.includes(key), `收费设施 ${key} 应归属某个区域`);
    assert.equal(zoneOfProject(key)?.projects.some((p) => p.key === key), true);
  }
  // 导览/售票等基础项目也在表内
  assert.ok(ZONE_BY_ID.arrival.projects.some((p) => p.key === 'ticket'));
  assert.ok(ZONE_BY_ID.plaza.projects.some((p) => p.key === 'fountain'));
}

// 2) 分区判定：全部关键地标落在预期的区域内
{
  const last = (k) => LAYOUT.paths[k][LAYOUT.paths[k].length - 1];
  const checks = [
    ['入口拱门', LAYOUT.entrance.x, LAYOUT.entrance.z, 'arrival'],
    ['出生点', ...entranceToWorld(ADMISSION.spawn.lx, ADMISSION.spawn.lz), 'arrival'],
    ['售票亭', ...entranceToWorld(ADMISSION.booth.lx, ADMISSION.booth.lz), 'arrival'],
    ['导览板', ...entranceToWorld(-5.0, -3.6), 'arrival'],
    ['喷泉广场', LAYOUT.plaza.x, LAYOUT.plaza.z, 'plaza'],
    ['摩天轮', LAYOUT.wheel.x, LAYOUT.wheel.z, 'wheel'],
    ['过山车站台', LAYOUT.coaster.station.x, LAYOUT.coaster.station.z, 'coaster'],
    ['旋转木马', LAYOUT.carousel.x, LAYOUT.carousel.z, 'carousel'],
    ['大摆锤', LAYOUT.pendulum.x, LAYOUT.pendulum.z, 'pendulum'],
    ['海盗船', LAYOUT.ship.x, LAYOUT.ship.z, 'ship'],
    ['灯塔', LAYOUT.lighthouse.x, LAYOUT.lighthouse.z, 'lighthouse'],
    ['摩托艇码头', 8.9, 30.6, 'harbor'],
    ['栈桥尽头', LAYOUT.pier[LAYOUT.pier.length - 1][0], LAYOUT.pier[LAYOUT.pier.length - 1][1], 'harbor'],
    ['逐晖航线', 38.6, 13.0, 'east'],
    ['西侧市集', -11.0, -2.2, 'west'],
  ];
  for (const [label, x, z, want] of checks) {
    assert.equal(zoneIdAt(x, z), want, `${label} (${x}, ${z}) 应属于 ${want}`);
    assert.equal(zoneAt(x, z).id, want);
  }
  // 岛外/任意点也返回合法区域，不返回 undefined
  for (const [x, z] of [[0, 0], [60, 60], [-45, -20], [20, -50]]) {
    assert.ok(ZONE_BY_ID[zoneIdAt(x, z)], `(${x},${z}) 应判定到某个区域`);
  }
  // 小径终点与对应区域一致（小径通向该区域）
  assert.equal(zoneIdAt(...last('eastBeach')), 'east');
  assert.equal(zoneIdAt(...last('toCarousel')), 'carousel');
  assert.equal(zoneIdAt(...last('toPendulum')), 'pendulum');
  assert.equal(zoneIdAt(...last('toShip')), 'ship');
  assert.equal(zoneIdAt(...last('toLighthouse')), 'lighthouse');
  assert.equal(zoneIdAt(...last('wheel')), 'wheel');
  assert.equal(zoneIdAt(...last('coaster')), 'coaster');
  // 项目锚点应落在项目所属区域
  for (const zn of ZONES) {
    for (const p of zn.projects) {
      if (p.key === 'fountain') continue; // 广场中心喷泉池由广场区承载
      assert.equal(zoneIdAt(p.at.x, p.at.z), zn.id, `项目 ${p.key} 锚点应位于 ${zn.id}`);
    }
  }
}

// 3) 海星分布：12 颗均有合法归属，且覆盖多个区域
{
  const zonesWithStars = new Set();
  for (const [x, z] of STARFISH_SPOTS) {
    const id = zoneIdAt(x, z);
    assert.ok(ZONE_BY_ID[id], `海星 (${x},${z}) 应落入合法区域`);
    zonesWithStars.add(id);
  }
  assert.ok(zonesWithStars.size >= 6, `海星应分布在多个区域（当前 ${zonesWithStars.size}）`);
  assert.equal(STARFISH_SPOTS.length, 12, '海星总数应为 12');
}

// 4) 完成度逻辑：项目/区域完成判定与汇总
{
  const empty = { ticket: false, visits: {}, records: {}, rides: {}, collected: [] };
  assert.equal(isProjectDone('ticket', empty), false);
  assert.equal(isProjectDone('wheel', empty), false);
  assert.equal(isZoneDone(ZONE_BY_ID.wheel, empty), false);
  // 自由探索区（无项目）不应计入“已完成区域”
  assert.equal(isZoneDone(ZONE_BY_ID.west, empty), false);
  assert.equal(zoneSummary(empty).zonesDone, 0);
  assert.equal(zoneSummary(empty).totalZones, ZONES.filter((z) => z.projects.length > 0).length);

  const data = {
    ticket: true,
    visits: { fountain: true, lighthouse: true },
    rides: {},
    collected: [0, 1],
    records: {
      wheel: { rides: 1 },
      coaster: { rides: 2 },
      sunwake: { runs: 1, best: 4000 },
      carousel: { rides: 0 },
      pendulum: { rides: 1 },
      ship: { rides: 1 },
      jetski: { rides: 1 },
    },
  };
  assert.equal(isProjectDone('ticket', data), true);
  assert.equal(isProjectDone('fountain', data), true);
  assert.equal(isProjectDone('lighthouse', data), true);
  assert.equal(isProjectDone('sunwake', data), true, 'sunwake 有 runs/best 即完成');
  assert.equal(isZoneDone(ZONE_BY_ID.wheel, data), true);
  assert.equal(isZoneDone(ZONE_BY_ID.carousel, data), false, 'rides=0 视为未完成');
  const sum = zoneSummary(data);
  assert.equal(sum.zonesDone, 9, '入口/广场/摩天轮/过山车/摆锤/海盗船/灯塔/码头/逐晖 共 9 区完成');
  assert.equal(sum.ridesDone, 6, '收费设施完成 6 项（旋转木马未完成）');
  assert.equal(sum.totalRides, Object.keys(RIDE_COSTS).length);
}

console.log('zoneMap tests passed');
