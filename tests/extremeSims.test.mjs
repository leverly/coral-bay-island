/* 四岛极限运动 + 五岛世界数据自动化测试（Node 直接运行） */
import assert from 'node:assert/strict';
import { EXTREME_WORLDS } from '../src/extreme/sims.js';
import { ISLANDS, ISLAND_BY_ID, PROJECT_BY_KEY, SPORT_BY_KEY, islandProgress } from '../src/shared/world/registry.js';
import { TUNNEL_ROUTES, getTunnelRoute, tunnelPose } from '../src/tunnel/routes.js';
import { islandHeightAt, islandRadiusAt, islandRadialT } from '../src/shared/world/fields.js';
import { EXTREME_COSTS, projectCost, RIDE_COSTS } from '../src/shared/game/economy.js';
import { RAIN_FOREST_SPECIES } from '../src/islands/emerald/rainforestLife.js';

// 1) 五岛注册表
{
  assert.equal(ISLANDS.length, 5, '应有 5 座海岛');
  assert.equal(new Set(ISLANDS.map((i) => i.theme)).size, 5, '五岛主题不重复');
  assert.ok(ISLAND_BY_ID.coral && ISLAND_BY_ID.emerald && ISLAND_BY_ID.cloudveil && ISLAND_BY_ID.dream && ISLAND_BY_ID.neon);
  const newIslands = ISLANDS.filter((i) => !i.legacy);
  assert.equal(newIslands.length, 4);
  for (const isl of newIslands) {
    assert.ok(isl.zones.length >= 4, `${isl.id} 应至少有 4 个独立区域`);
    assert.ok(isl.sport && isl.zones.some((z) => z.projects.some((p) => p.key === isl.sport.key)), `${isl.id} 的极限运动应位于主题区域`);
    const projects = isl.zones.flatMap((z) => z.projects);
    assert.equal(new Set(projects.map((p) => p.key)).size, projects.length, `${isl.id} 项目 key 不重复`);
  }
  assert.equal(Object.keys(SPORT_BY_KEY).length, 4, '4 项主题极限运动');
  for (const key of Object.keys(SPORT_BY_KEY)) {
    assert.equal(projectCost(key), EXTREME_COSTS[key]);
    assert.ok(projectCost(key) > 0);
  }
  assert.equal(projectCost('coaster'), RIDE_COSTS.coaster, '珊瑚湾项目价格保持不变');
  for (const key of Object.keys(EXTREME_COSTS)) assert.ok(PROJECT_BY_KEY[key], `${key} 应在项目索引中`);
  // 进度：未完成 0
  const G0 = { rides: {}, records: {}, world: { projects: {} } };
  assert.deepEqual(islandProgress('emerald', G0).done, 0);
  for (const isl of newIslands) {
    const projects = isl.zones.flatMap(z => z.projects);
    const total = projects.length;
    assert.equal(islandProgress(isl.id, G0).total, total);
    const sample = projects.slice(0, Math.min(4, total));
    const saved = { world: { projects: Object.fromEntries(sample.map(p => [p.key, true])) } };
    assert.deepEqual(islandProgress(isl.id, saved), { done: sample.length, total });
  }
  const totalProjects = ISLANDS.reduce((sum, isl) => sum + islandProgress(isl.id, G0).total, 0);
  assert.equal(totalProjects, Object.keys(PROJECT_BY_KEY).length + 6);
  assert.equal(islandProgress('neon', G0).total, 8);
  assert.equal(islandProgress('coral', G0).total, 6);
}

// 2) 海底隧道：10 条双向直达航线
{
  const keys = Object.keys(TUNNEL_ROUTES);
  assert.equal(keys.length, 10, '5 座岛两两直达应有 10 条航线');
  const r = getTunnelRoute('coral', 'neon');
  assert.ok(r && r.distanceM > 0 && r.depthM > 0);
  assert.equal(getTunnelRoute('coral', 'coral'), null);
  assert.equal(getTunnelRoute('coral', 'neon').distanceM, getTunnelRoute('neon', 'coral').distanceM);
  const p0 = tunnelPose(0), pm = tunnelPose(0.5, 24), p1 = tunnelPose(1);
  assert.ok(p0.y === 0 && p1.y === 0 && pm.y < -20, '隧道应下潜再上浮');
  assert.ok(pm.depth > 20);
}

// 3) 四岛地形场：各岛有独立的陆地/海岸半径
{
  const ids = ['emerald', 'cloudveil', 'dream', 'neon'];
  for (const id of ids) {
    assert.ok(islandRadiusAt(id, 0) > 20);
    if (id === 'neon') {
      for (let i = 0; i < 96; i++) {
        const angle = i * Math.PI / 48;
        assert.ok(islandHeightAt(id, 36 * Math.cos(angle), 36 * Math.sin(angle)) > 1, '外环步道须全程高于海面');
      }
      for (const x of [-46, 46]) assert.ok(islandHeightAt(id, x, 0) > 1, '航天港两处机坪应落在陆地上');
      assert.ok(islandHeightAt(id, 16, 0) > 0.4, '霓虹环礁的环形陆地应高于海面');
      assert.ok(islandHeightAt(id, 0, 0) < 0, '霓虹环礁中心应为泄湖');
    } else {
      assert.ok(islandHeightAt(id, 0, 0) > 0.5, `${id} 中心应为陆地`);
    }
    assert.ok(islandHeightAt(id, 90, 90) < -1, `${id} 远海应为海底`);
    assert.ok(islandRadialT(id, 0, 0) < 0.1);
  }
  // 主题地貌差异：翡翠有扩建海岸与峡谷河床、云阙有山、星梦有湖、霓虹是环礁
  assert.ok(islandRadiusAt('emerald', 0) > 100, '翡翠峡谷雨林应明显扩建海岸线');
  assert.ok(islandHeightAt('emerald', -18, 0) > islandHeightAt('emerald', 0, 0) + 6, '峡谷西侧应有抬升岩壁');
  assert.ok(islandHeightAt('emerald', 0, 20) < islandHeightAt('emerald', -18, 20) - 3, '主河谷应低于两侧台地');
  let emMax = -99, clMax = -99;
  for (let x = -25; x <= 25; x += 2) for (let z = -25; z <= 25; z += 2) {
    emMax = Math.max(emMax, islandHeightAt('emerald', x, z));
    clMax = Math.max(clMax, islandHeightAt('cloudveil', x, z));
  }
  assert.ok(emMax > 14, `翡翠原屿应有火山高地（实际 ${emMax.toFixed(1)}）`);
  assert.ok(clMax > 8, `云阙古洲应有山地（实际 ${clMax.toFixed(1)}）`);
  assert.ok(islandHeightAt('dream', 9, 11) < islandHeightAt('dream', 0, 0), '幻月湖应为低洼');
  assert.ok(islandHeightAt('neon', 0, 0) < 0, '霓虹环礁中心应为泄湖');
}

// 4) 翡翠热带雨林生态：至少 30 个有名字的物种，分布在多种生态位。
{
  assert.ok(RAIN_FOREST_SPECIES.length >= 30);
  assert.equal(new Set(RAIN_FOREST_SPECIES.map(s => s.id)).size, RAIN_FOREST_SPECIES.length);
  assert.ok(new Set(RAIN_FOREST_SPECIES.map(s => s.habitat)).size >= 5);
  assert.ok(RAIN_FOREST_SPECIES.every(s => s.name && s.archetype && s.color));
}

// 5) 峡谷上空飞行：跟随靶环能穿更多环，终点制动可成功落地
{
  const w = EXTREME_WORLDS.zipline();
  const r = w.createRun();
  let guard = 0;
  while (r.phase === 'flying' && guard++ < 5000) {
    const next = r.rings.find((x) => !x.taken);
    const steer = next ? Math.max(-1, Math.min(1, (next.lane - r.lane) * 1.6 - r.laneVel * 0.35)) : 0;
    const brake = r.s > w.LENGTH - 28 && r.speed > w.safeLandingSpeed ? 1 : 0;
    w.step(r, 1 / 60, { steer, brake });
  }
  assert.equal(r.phase, 'finished');
  assert.ok(r.result, '应产生结算');
  assert.ok(r.result.ringsHit >= 6, `应穿过至少 6 个靶环（实际 ${r.result.ringsHit}）`);
  assert.equal(r.result.success, true, `终点制动应成功落地：${r.result.reason} v=${r.result.landingSpeed}`);
  // 不制动冲过终点应失败
  const r2 = w.createRun();
  let g2 = 0;
  while (r2.phase === 'flying' && g2++ < 5000) w.step(r2, 1 / 60, { steer: 0, brake: 0 });
  assert.equal(r2.result.success, false, '不制动应因落地过快失败');
  assert.equal(r2.result.reason, 'landing-too-fast');
}

// 5) 云峡走钢丝：反倾稳重心可走到终点；不操作会失衡坠落
{
  const w = EXTREME_WORLDS.highline();
  // 玩家策略：朝反侧修正（模拟 PD 控制）
  const r = w.createRun();
  let guard = 0;
  while (r.phase === 'walking' && guard++ < 6000) {
    const steer = Math.max(-1, Math.min(1, r.tilt * 2.4 + r.tiltVel * 0.8));
    w.step(r, 1 / 60, { steer });
  }
  assert.equal(r.phase, 'finished');
  assert.equal(r.result.success, true, `稳住重心应成功（tilt=${r.tilt.toFixed(2)}）`);
  assert.ok(r.result.checkpoints === 3, '应经过全部 3 个检查点');
  assert.ok(r.result.score > 0);
  // 不管控 → 坠落
  const r2 = w.createRun();
  let g2 = 0;
  while (r2.phase === 'walking' && g2++ < 6000) w.step(r2, 1 / 60, { steer: 0 });
  assert.equal(r2.phase, 'finished');
  assert.equal(r2.result.success, false, '不操作应坠落');
  assert.equal(r2.result.reason, 'fall');
}

// 6) 星穹翼行：双轴控制能穿环并抵达终点；直接乱撞会伤机体
{
  const w = EXTREME_WORLDS.skyglider();
  const r = w.createRun();
  let guard = 0;
  while (r.phase === 'flying' && guard++ < 8000) {
    const next = r.rings.find((x) => !x.taken && x.s > r.s - 1);
    let sx = 0, sy = 0;
    if (next) {
      const tx = next.x / w.LANE_X, ty = next.y / w.LANE_Y;
      sx = Math.max(-1, Math.min(1, (tx - r.x) * 3.2 - r.vx * 0.35));
      sy = Math.max(-1, Math.min(1, (ty - r.y) * 3.2 - r.vy * 0.35));
    }
    w.step(r, 1 / 60, { steer: sx, lift: sy, boost: false });
  }
  assert.equal(r.phase, 'finished');
  assert.equal(r.result.success, true, `跟随环应能完赛（hull=${r.hull}）`);
  assert.ok(r.result.ringsHit >= 8, `应穿过至少 8 个环（实际 ${r.result.ringsHit}）`);
  assert.ok(r.result.maxCombo >= 3);
  // 固定贴着 1,1 边缘飞会撞岩石或漏环
  const r2 = w.createRun();
  let g2 = 0;
  while (r2.phase === 'flying' && g2++ < 8000) w.step(r2, 1 / 60, { steer: 1, lift: 1, boost: true });
  assert.equal(r2.phase, 'finished');
  assert.ok(r2.result.ringsHit < 4, '乱飞不应拿到大量环');
}

// 7) 磁浮环道：稳健走线完赛两圈；持续冲刺会过热锁
{
  const w = EXTREME_WORLDS.maglev();
  const r = w.createRun();
  let guard = 0;
  while (r.phase === 'racing' && guard++ < 20000) {
    // 弯道内线：给一个反向转向抵消离心力
    const curve = w.curveAt(r.s);
    const steer = Math.max(-1, Math.min(1, -curve * 0.62 - r.laneVel * 0.25 - r.lane * 0.08));
    w.step(r, 1 / 60, { steer, throttle: 1, brake: 0, boost: false });
  }
  assert.equal(r.phase, 'finished');
  assert.equal(r.result.success, true);
  assert.equal(r.result.laps, 2, '应完成 2 圈');
  assert.ok(r.result.time > 0 && r.result.bestLap > 0);
  // 持续冲刺 → 过热
  const r2 = w.createRun();
  let oversaw = false;
  for (let i = 0; i < 600 && r2.phase === 'racing'; i++) {
    w.step(r2, 1 / 60, { steer: 0, throttle: 1, brake: 0, boost: true });
    if (r2.overheating) { oversaw = true; break; }
  }
  assert.ok(oversaw, '持续冲刺应过热');
  assert.ok(r2.heat >= 0.95);
}

// 8) 结算幂等与数据完整
{
  const w = EXTREME_WORLDS.maglev();
  const r = w.createRun();
  r.lap = 2; r.time = 50; r.score = 100;
  const a = w.finish(r, true, '', 180), b = w.finish(r, true, '', 180);
  assert.equal(a, b, '重复结算应返回同一结果');
  assert.ok(a.score > 100);
  assert.equal(a.laps, 2);
  for (const key of Object.keys(EXTREME_WORLDS)) {
    const ww = EXTREME_WORLDS[key]();
    const rr = ww.createRun();
    assert.equal(ww.key, key);
    assert.ok(Array.isArray(rr.events));
  }
}

console.log('extremeSims tests passed');
