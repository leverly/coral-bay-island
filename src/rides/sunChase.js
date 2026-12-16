import * as THREE from 'three';
import { SUN, buildLayout, resetLayout, createRun } from './sunChaseSim.js';
import { coastEdge } from '../world/terrain.js';

/* ================================================================== */
/*  逐晖航线 · 3D 呈现层                                                */
/*  - 航线样条：沿岛外海 15–21m、海面上空 4–6.5m 绕岛一周                */
/*  - 青色光环 × 36（每圈 12，含 3 枚金环日核）                           */
/*  - 红色珊瑚礁 × 若干（每局随机位置）                                  */
/*  - 逻辑模拟在 sunChaseSim.js 中，与渲染解耦                           */
/* ================================================================== */

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;

function buildCourseControls() {
  const N = 28;
  const START = 0.325; // 起点正对东侧海滩（逐晖航线起飞点）
  const pts = [];
  for (let i = 0; i < N; i++) {
    const th = START + (i / N) * TAU;
    // 沿岛海岸线外海 ~18m 环行（迭代让半径追击海岸线偏移）
    let r = 50;
    for (let k = 0; k < 5; k++) {
      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      r = coastEdge(x, z) + 18 + 2.4 * Math.sin(2 * th + 0.6) + 1.1 * Math.sin(3 * th - 0.4);
    }
    // 高度：贴海起伏 5–7m，北岬略低、东侧略高
    const y = 5.1 + 0.9 * Math.sin(2 * th + 0.6) + 0.5 * Math.sin(3 * th - 0.4);
    pts.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
  }
  return pts;
}

function buildRingMesh(gold) {
  const R = gold ? SUN.goldRadius : SUN.ringRadius;
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: gold ? '#ffdd7a' : '#bdfcff',
    emissive: gold ? '#ffab1f' : '#2fd8ff',
    emissiveIntensity: 1.25,
    roughness: 0.35,
    metalness: 0.25,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 10, 44), mat);
  ring.renderOrder = 3;
  group.add(ring);

  const innerMat = new THREE.MeshBasicMaterial({
    color: gold ? '#fff1bd' : '#d6feff',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const inner = new THREE.Mesh(new THREE.TorusGeometry(R - 0.13, 0.045, 6, 40), innerMat);
  group.add(inner);

  // 四个方向的小灯点（旋转可见）
  const dotMat = new THREE.MeshBasicMaterial({ color: gold ? '#fff7d6' : '#ffffff' });
  const dots = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), dotMat);
    d.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    dots.add(d);
  }
  group.add(dots);

  const rec = { group, mat, innerMat, dots, ring, gold, core: null, rays: null, coreMat: null };
  if (gold) {
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#fff3c4',
      emissive: '#ffc02e',
      emissiveIntensity: 2.2,
      roughness: 0.25,
      metalness: 0.45,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), coreMat);
    core.renderOrder = 4;
    group.add(core);
    const rays = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.05, 6, 28),
      new THREE.MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: 0.85, depthWrite: false })
    );
    group.add(rays);
    rec.core = core; rec.rays = rays; rec.coreMat = coreMat;
  }
  return rec;
}

function buildReefMesh() {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ff5348',
    emissive: '#a11410',
    emissiveIntensity: 0.5,
    roughness: 0.62,
    metalness: 0.08,
    flatShading: true,
  });
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 0), mat);
  body.castShadow = true;
  group.add(body);
  // 顶部尖刺（明显的危险轮廓）
  const spikes = [[0.42, 0.62, 0.1, 0.34], [-0.36, 0.56, 0.2, 0.28], [0.05, 0.5, -0.5, 0.26]];
  for (const [sx, sy, sz, sr] of spikes) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(sr, sr * 2.2, 6), mat);
    sp.position.set(sx, sy, sz);
    sp.rotation.z = -sx * 0.9;
    sp.rotation.x = sz * 0.8;
    sp.castShadow = true;
    group.add(sp);
  }
  // 底部漂浮基座
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.82, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: '#b8241d', roughness: 0.7, flatShading: true })
  );
  base.position.y = -0.74;
  group.add(base);
  // 小旗
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ffe1a8', side: THREE.DoubleSide })
  );
  flag.position.set(0.26, 1.08, 0);
  group.add(flag);
  return { group, mat, flag, base };
}

function buildStartArch() {
  const g = new THREE.Group();
  g.name = 'sunChaseStart';
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#fff1b8',
    emissive: '#ff9f2e',
    emissiveIntensity: 1.1,
    roughness: 0.35,
    metalness: 0.3,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 10, 52), ringMat);
  g.add(ring);
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(2.86, 0.05, 6, 52),
    new THREE.MeshBasicMaterial({ color: '#fffbdf', transparent: true, opacity: 0.75, depthWrite: false })
  );
  g.add(inner);
  // 两侧灯塔式浮标
  for (const sx of [-3.5, 3.5]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 3.4, 8),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.5, metalness: 0.2 })
    );
    post.position.set(sx, -1.1, 0);
    g.add(post);
  }
  return { group: g, ringMat, ring, inner };
}

/* ------------------------------------------------------------------ */

export function createSunChase() {
  const group = new THREE.Group();
  group.name = 'sunChase';

  const curve = new THREE.CatmullRomCurve3(buildCourseControls(), true, 'catmullrom', 0.5);
  const LEN = curve.getLength();

  // 采样工具
  const _p = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _r = new THREE.Vector3();
  function pointAt(dist, lane, out) {
    const u = ((dist / LEN) % 1 + 1) % 1;
    curve.getPointAt(u, _p);
    curve.getTangentAt(u, _t).normalize();
    _r.crossVectors(_t, UP).normalize();
    out.copy(_p).addScaledVector(_r, lane);
    return out;
  }
  function frameAt(dist, outPos, outTan) {
    const u = ((dist / LEN) % 1 + 1) % 1;
    curve.getPointAt(u, outPos);
    curve.getTangentAt(u, outTan).normalize();
    return u;
  }
  /** 航线某距离处、横向 lane 米处的世界坐标（含切线/右方向） */
  function poseAt(dist, lane, outPos, outTan, outRight) {
    const u = ((dist / LEN) % 1 + 1) % 1;
    curve.getPointAt(u, outPos);
    if (outTan) curve.getTangentAt(u, outTan).normalize();
    const tan = outTan || _t;
    if (!outTan) curve.getTangentAt(u, tan).normalize();
    if (outRight) outRight.crossVectors(tan, UP).normalize();
    else { _r.crossVectors(tan, UP).normalize(); }
    if (lane) outPos.addScaledVector(outRight || _r, lane);
    return outPos;
  }

  // ---- 起终点拱门 ----
  const arch = buildStartArch();
  {
    const p = new THREE.Vector3();
    const tan = new THREE.Vector3();
    frameAt(0, p, tan);
    arch.group.position.copy(p);
    arch.group.lookAt(p.clone().add(tan));
  }
  group.add(arch.group);

  // ---- 对象池：36 环、最多 72 红礁 ----
  const TOTAL_GATES = SUN.gatesPerLap * SUN.laps;
  const MAX_REEFS = 96;
  const gateVis = [];
  for (let i = 0; i < TOTAL_GATES; i++) {
    const gold = (i % SUN.gatesPerLap) === SUN.goldIndex;
    const vis = buildRingMesh(gold);
    vis.group.visible = false;
    group.add(vis.group);
    gateVis.push({ ...vis, pos: new THREE.Vector3(), phase: i * 1.37, pop: 0 });
  }
  const reefVis = [];
  for (let i = 0; i < MAX_REEFS; i++) {
    const vis = buildReefMesh();
    vis.group.visible = false;
    group.add(vis.group);
    reefVis.push({ ...vis, pos: new THREE.Vector3(), phase: i * 2.11, pop: 0 });
  }

  // ---- 当前布局 / 运行态 ----
  let seed = readSeed();
  let layout = buildLayout(LEN, seed);
  let state = null;
  let running = false;
  // 非游玩状态下隐藏航线环/礁，避免俯瞰与日常漫步时外海出现散落彩点
  let display = false;

  function readSeed() {
    try {
      const v = localStorage.getItem(SUN.seedKey);
      if (v) return (parseInt(v, 10) >>> 0) || 1;
    } catch { /* ignore */ }
    return 20260616;
  }
  function nextSeed() {
    seed = ((seed * 1664525 + 1013904223) >>> 0) || 1;
    try { localStorage.setItem(SUN.seedKey, String(seed)); } catch { /* ignore */ }
    return seed;
  }

  /** 把 layout 的各元素摆到对应 3D 位置 */
  function applyLayout() {
    const p = new THREE.Vector3();
    const tan = new THREE.Vector3();
    for (let i = 0; i < TOTAL_GATES; i++) {
      const g = layout.gates[i];
      const vis = gateVis[i];
      if (!g) { vis.group.visible = false; continue; }
      const u = ((g.at / LEN) % 1 + 1) % 1;
      curve.getPointAt(u, p);
      curve.getTangentAt(u, tan).normalize();
      const right = new THREE.Vector3().crossVectors(tan, UP).normalize();
      vis.pos.copy(p).addScaledVector(right, g.lane);
      vis.group.visible = display;
      vis.group.position.copy(vis.pos);
      vis.group.lookAt(vis.pos.clone().add(tan));
      vis.group.scale.setScalar(1);
      vis.group.rotation.z = 0;
      vis.pop = 0;
      // 根据实际 gold 标记换色（对象池按索引预判，这里以 layout 为准）
      const isGold = !!g.gold;
      if (isGold !== vis.gold) {
        // 极少数索引不一致时仍按 layout 颜色显示
        vis.mat.color.set(isGold ? '#ffdd7a' : '#bdfcff');
        vis.mat.emissive.set(isGold ? '#ffab1f' : '#2fd8ff');
      }
    }
    for (let i = 0; i < MAX_REEFS; i++) {
      const h = layout.hazards[i];
      const vis = reefVis[i];
      if (!h) { vis.group.visible = false; continue; }
      pointAt(h.at, h.lane, vis.pos);
      vis.group.visible = display;
      vis.group.position.copy(vis.pos);
      vis.group.position.y = vis.pos.y + 0.1;
      vis.group.scale.setScalar(1);
      vis.group.rotation.set(0, vis.phase, 0);
      vis.pop = 0;
    }
  }

  function setDisplay(v) {
    display = !!v;
    arch.group.visible = display;
    applyLayout();
  }

  function beginRun() {
    display = true;
    layout = buildLayout(LEN, nextSeed());
    applyLayout();
    state = createRun(layout);
    running = true;
    return state;
  }

  function endRun() {
    running = false;
    display = false;
    resetLayout(layout);
    applyLayout();
  }

  const _vp = new THREE.Vector3();
  /** 每帧视觉更新（buildWorld updatables 调用） */
  function update(t, dt) {
    // 起终点环呼吸
    arch.ringMat.emissiveIntensity = 0.95 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2));
    arch.ring.rotation.z = t * 0.25;
    if (!display) return;

    for (let i = 0; i < gateVis.length; i++) {
      const vis = gateVis[i];
      if (!vis.group.visible) continue;
      const g = layout.gates[i];
      const taken = !!(running && g && g.taken);

      // 旋转的灯点
      vis.dots.rotation.z = t * (vis.gold ? 0.9 : 0.55) + vis.phase;
      // 呼吸缩放
      const breathe = 1 + 0.035 * Math.sin(t * 2.6 + vis.phase);
      // 未命中：缩成小点后隐藏；命中/穿越：放大后淡出
      let scale = breathe;
      let opacity = 0.95;
      if (taken) {
        // 穿越后由 sim 标记：做一次“被穿过”的放大淡出
        vis.pop = Math.min(1, vis.pop + dt * 2.2);
        scale = breathe * (1 + vis.pop * 0.5);
        opacity = 0.95 * (1 - vis.pop);
        vis.mat.opacity = Math.max(0.05, opacity);
        vis.innerMat.opacity = 0.55 * (1 - vis.pop);
        if (vis.pop >= 1) vis.group.visible = false;
      } else {
        vis.pop = 0;
        vis.mat.opacity = 0.95;
        vis.innerMat.opacity = 0.55;
      }
      vis.group.scale.setScalar(scale);
      vis.mat.emissiveIntensity = (vis.gold ? 1.3 : 1.0) + 0.35 * Math.sin(t * 3.0 + vis.phase);

      if (vis.gold && vis.core) {
        vis.core.rotation.y += dt * 1.7;
        vis.core.rotation.x += dt * 0.8;
        const cs = 1 + 0.12 * Math.sin(t * 4.2 + vis.phase);
        vis.core.scale.setScalar(cs);
        vis.coreMat.emissiveIntensity = 1.9 + 0.75 * Math.sin(t * 4.2 + vis.phase);
        vis.rays.rotation.z += dt * 0.9;
      }
      void g;
    }

    for (let i = 0; i < reefVis.length; i++) {
      const vis = reefVis[i];
      if (!vis.group.visible) continue;
      const h = layout.hazards[i];
      const dead = !!(running && h && h.dead);
      if (dead) {
        vis.pop = Math.min(1, vis.pop + dt * 2.8);
        const sc = 1 + vis.pop * 1.6;
        vis.group.scale.setScalar(sc);
        vis.mat.opacity = Math.max(0, 1 - vis.pop);
        vis.mat.transparent = vis.mat.opacity < 1;
        vis.group.visible = vis.pop < 1;
        continue;
      }
      vis.mat.opacity = 1;
      vis.mat.transparent = false;
      vis.group.scale.setScalar(1);
      vis.group.position.y = vis.pos.y + 0.1 + Math.sin(t * 1.7 + vis.phase) * 0.2;
      vis.group.rotation.z = Math.sin(t * 1.1 + vis.phase) * 0.14;
      vis.group.rotation.x = Math.cos(t * 0.9 + vis.phase * 1.3) * 0.1;
      vis.flag.rotation.y = Math.sin(t * 2.6 + vis.phase) * 0.5;
    }
  }

  // 初始静态展示
  applyLayout();

  return {
    group,
    curve,
    length: LEN,
    get gates() { return layout.gates; },
    get hazards() { return layout.hazards; },
    get layout() { return layout; },
    get state() { return state; },
    get running() { return running; },
    beginRun,
    endRun,
    setDisplay,
    update,
    pointAt,
    poseAt,
    frameAt,
    // 供测试/调试
    _applyLayout: applyLayout,
  };
}
