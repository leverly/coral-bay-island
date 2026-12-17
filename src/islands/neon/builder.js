import * as THREE from 'three';
import { createMaglevWorld } from './extreme.js';
import { maglevCurve, maglevPoint, MAGLEV_SCALE } from './sport.js';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, glowMat, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { createRng } from '../../shared/core/rng.js';
import {
  M, uniqueMat, canvasTex, neonFacadeTexture, neonPanelTexture, plankTexture, groundPathTexture,
  bakeStatic, ropeBetween, ticker, cylBetween,
} from '../../shared/island-kit/kit.js';
import { buildRibbon, samplePath } from '../../shared/core/pathBuilder.js';
import { starportGuide, relayPulse, gravityPod } from './experiences.js';

/* ================================================================== */
/*  霓虹环礁 NEON ATOLL —— 科幻未来城市主题                              */
/*  星港大厅 / 全息中继站 / 反重力塔 / 磁浮环道                          */
/*  环形陆地（r 15..29）环绕中央泄湖，外环高架磁浮环道与未来城天际线      */
/* ================================================================== */

const h = (x, z) => islandHeightAt('neon', x, z);

export function buildNeon() {
  const root = new THREE.Group();
  root.name = 'island-neon';
  const updatables = [];
  const experiences = {};
  const rng = createRng(4404);

  const CYAN = '#18d6e8';
  const MAGENTA = '#ff4fd8';
  const AMBER = '#ffd166';
  const VIOLET = '#8f9cff';

  // ---------------- 地形 / 海 / 天 ----------------
  root.add(createThemeTerrain('neon'));
  const water = createThemeWater('neon', {
    deep: '#061a30', shallow: '#124568', lagoon: '#1e9ab8', foam: '#d6f8ff', size: 560,
    sunColor: '#a8ecff', skyTop: '#0a1436', skyMid: '#2a3c7a', horizon: '#ff6ab8',
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#0a1436', mid: '#2a3c7a', horizon: '#ff6ab8', sun: '#9fe8ff', sunDir: [0.4, 0.3, 0.5],
    clouds: 0.42, cloudColor: '#b8d8ff', stars: 0.85, aurora: 0.55, auroraColor: '#3fe0ff',
  });
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  // ---------------- 关键点 ----------------
  const P = {
    spawn: { x: 19.5, z: 4.5, yaw: 1.305 },
    station: { x: 23.2, z: 5.2, yaw: Math.PI * 0.62 },
    starport: { x: 23.0, z: 5.4 },
    relay: { x: 0, z: 19.0 },
    tower: { x: 0, z: -19.0 },
    maglev: { x: 21.5, z: 0 },
    R: 21.5,
    railY: 7.2, // 越过星港顶棚
  };
  const avoidSpots = [
    { x: P.starport.x, z: P.starport.z, r: 8.2 }, { x: P.relay.x, z: P.relay.z, r: 5.6 },
    { x: P.tower.x, z: P.tower.z, r: 6.6 }, { x: P.spawn.x, z: P.spawn.z, r: 4.0 },
  ];

  // ---------------- 发光步道（磁浮环道内外双环 + 四条射线） ----------------
  {
    const panelTexBase = neonPanelTexture('path', { base: '#10202f', line: '#1f4560', glow: '#2ce8ff', glow2: '#ff5ad8', grid: 6 });
    const mkMat = () => {
      const t = panelTexBase.clone();
      t.needsUpdate = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, 1);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.35, emissive: '#0e3a4a', emissiveIntensity: 0.4 });
    };
    const edgeCyan = new THREE.MeshStandardMaterial({ color: '#123246', roughness: 0.45, metalness: 0.4, emissive: CYAN, emissiveIntensity: 0.9 });
    const edgePink = new THREE.MeshStandardMaterial({ color: '#3a1436', roughness: 0.45, metalness: 0.4, emissive: MAGENTA, emissiveIntensity: 0.8 });
    const yAt = (x, z) => Math.max(h(x, z), 0.2);
    const pg = new THREE.Group();
    pg.name = 'neon-paths';
    const ringPts = (radius, n = 48) => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        out.push([Math.cos(a) * radius, Math.sin(a) * radius]);
      }
      return out;
    };
    const spokes = [
      [[15.6, 0.2 * 15.6], [25.6, 0.2 * 25.6]], // 东：星港 → 泄湖
      [[0, 15.4], [0, 26.0]],                    // 南：泄湖 → 中继站
      [[-15.6, 0], [-26.0, 0]],                  // 西
      [[0, -15.4], [0, -26.2]],                  // 北：泄湖 → 反重力塔
    ];
    for (const [pts, edge] of [[ringPts(18.9), edgeCyan], [ringPts(24.6), edgePink], ...spokes.map((s) => [s, edgeCyan])]) {
      const mat = mkMat();
      // 沿弧长设置贴图重复
      const rib = buildRibbon(pts.map((p) => [p[0], p[1]]), { halfWidth: 1.05, lift: 0.07, yAt, material: mat, edgeMaterial: edge, edgeWidth: 0.16, edgeHeight: 0.14, uScale: 0.2 });
      pg.add(rib);
    }
    root.add(pg);
  }

  // ---------------- 中央泄湖全息奇观 + 浮标 ----------------
  const lagoonBits = {};
  {
    const g = new THREE.Group();
    g.position.set(0, 0, 0);
    // 巨型悬浮全息核心：线框二十面体 + 三道倾斜光环 + 中央光柱
    const coreGeo = new THREE.IcosahedronGeometry(4.6, 1);
    const coreMat = new THREE.MeshBasicMaterial({ color: '#5ff0ff', wireframe: true, transparent: true, opacity: 0.55 });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.y = 5.2;
    g.add(core);
    const solidCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 0), uniqueMat('#bfeaff', { emissive: '#5fe6ff', emissiveIntensity: 1.8, roughness: 0.2, transparent: true, opacity: 0.85 }));
    solidCore.position.y = 5.2;
    g.add(solidCore);
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(6.2 + i * 1.2, 0.11, 6, 64),
        new THREE.MeshBasicMaterial({ color: [MAGENTA, CYAN, AMBER][i], transparent: true, opacity: 0.7 })
      );
      ring.position.y = 4.4 + i * 0.7;
      ring.rotation.x = Math.PI / 2 + (i - 1) * 0.4;
      ring.rotation.y = i * 0.7;
      g.add(ring);
      rings.push(ring);
    }
    // 光柱（两层透明圆柱）
    const beamMat = new THREE.MeshBasicMaterial({ color: '#7fefff', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 16, 12, 1, true), beamMat);
    beam.position.y = 8.4;
    g.add(beam);
    // 湖面浮标（一圈发光球 + 环）
    const buoys = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = 9.2 + (i % 2) * 1.2;
      const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff6ad8' : '#5ff0ff' }));
      buoy.position.set(Math.cos(a) * rr, 0.35, Math.sin(a) * rr);
      buoy.userData.ph = i * 0.8;
      g.add(buoy);
      buoys.push(buoy);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 20), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff6ad8' : '#5ff0ff', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(Math.cos(a) * rr, 0.06, Math.sin(a) * rr);
      g.add(ring);
    }
    // 湖面光点（星屑）
    const pts = [];
    for (let i = 0; i < 80; i++) {
      const a = rng() * Math.PI * 2, rr = 2 + rng() * 12;
      pts.push(Math.cos(a) * rr, 0.3 + rng() * 5, Math.sin(a) * rr);
    }
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const particles = new THREE.Points(ptGeo, new THREE.PointsMaterial({ color: '#8ff4ff', size: 0.35, transparent: true, opacity: 0.7, depthWrite: false }));
    g.add(particles);
    root.add(g);
    lagoonBits.core = core; lagoonBits.solid = solidCore; lagoonBits.rings = rings; lagoonBits.beam = beam; lagoonBits.buoys = buoys; lagoonBits.particles = particles; lagoonBits.coreMat = coreMat;
    updatables.push((t) => {
      core.rotation.y = t * 0.16;
      core.rotation.x = Math.sin(t * 0.2) * 0.15;
      solidCore.rotation.y = -t * 0.4;
      solidCore.position.y = 5.2 + Math.sin(t * 0.8) * 0.35;
      coreMat.opacity = 0.45 + 0.12 * Math.sin(t * 1.7);
      rings.forEach((r, i) => { r.rotation.z = t * (0.16 + i * 0.07) * (i % 2 ? -1 : 1); });
      beamMat.opacity = 0.1 + 0.05 * Math.sin(t * 1.2);
      for (const b of buoys) {
        b.position.y = 0.32 + Math.sin(t * 1.4 + b.userData.ph) * 0.12;
      }
      particles.rotation.y = t * 0.05;
    });
    void lagoonBits;
  }

  // ---------------- 磁浮环道（环形高架，420m 闭合，与模拟对齐） ----------------
  const maglev = { radius: P.R, railY: P.railY };
  const trackMats = {};
  {
    const R = maglev.radius, railY = maglev.railY;
    const sim = createMaglevWorld();
    const halfWidth = sim.LANE_HALF * MAGLEV_SCALE;
    const loopCurve = maglevCurve(R, railY);
    maglev.curve = loopCurve;
    // 主轨体（深色金属）
    const railMat = new THREE.MeshStandardMaterial({ color: '#263a52', roughness: 0.35, metalness: 0.7, emissive: '#0f4a66', emissiveIntensity: 0.35 });
    const rail = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 160, 0.46, 10, true), railMat);
    rail.castShadow = true;
    root.add(rail);
    // 双侧导轨（细管，沿法线偏移）
    const trackG = new THREE.Group();
    const frames = 96;
    const railPtsL = [], railPtsR = [], glowL = [], glowR = [];
    for (let i = 0; i < frames; i++) {
      const u = i / frames;
      const p = loopCurve.getPointAt(u);
      const t = loopCurve.getTangentAt(u);
      const side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
      const pl = p.clone().addScaledVector(side, -halfWidth).setY(railY + 0.46);
      const pr = p.clone().addScaledVector(side, halfWidth).setY(railY + 0.46);
      railPtsL.push(pl); railPtsR.push(pr);
      const gl = pl.clone().setY(railY + 0.59);
      const gr = pr.clone().setY(railY + 0.59);
      glowL.push(gl); glowR.push(gr);
    }
    for (const list of [railPtsL, railPtsR]) {
      const c = new THREE.CatmullRomCurve3(list, true);
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.09, 6, true), M('#9ad8f0', { roughness: 0.3, metalness: 0.7 }));
      trackG.add(m);
    }
    const glowMatL = uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.8, roughness: 0.3 });
    const glowMatR = uniqueMat('#ffffff', { emissive: MAGENTA, emissiveIntensity: 1.7, roughness: 0.3 });
    trackMats.glowL = glowMatL; trackMats.glowR = glowMatR;
    for (const [list, mat] of [[glowL, glowMatL], [glowR, glowMatR]]) {
      const c = new THREE.CatmullRomCurve3(list, true);
      trackG.add(new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.055, 5, true), mat));
    }
    // 铺满两根导轨之间的可驾驶区域，避免边线和加速带悬空。
    const deck = new THREE.BufferGeometry();
    const triangles = [];
    for (let i = 0; i < frames; i++) {
      const j = (i + 1) % frames;
      triangles.push(railPtsL[i], railPtsR[i], railPtsL[j], railPtsR[i], railPtsR[j], railPtsL[j]);
    }
    deck.setFromPoints(triangles);
    deck.computeVertexNormals();
    trackG.add(new THREE.Mesh(deck, railMat));
    // 枕木（沿轨道分布的横梁）
    for (let i = 0; i < 72; i++) {
      const u = i / 72 + 0.5 / 72;
      const p = loopCurve.getPointAt(u);
      const t = loopCurve.getTangentAt(u);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.12, 0.28), M('#31475e', { roughness: 0.4, metalness: 0.6 }));
      tie.position.copy(p).add(new THREE.Vector3(0, 0.44, 0));
      tie.rotation.y = Math.atan2(t.x, t.z);
      trackG.add(tie);
    }
    bakeStatic(trackG);
    root.add(trackG);
    // 支柱（16 根避开四条射线，加宽底座与顶部斜臂）
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      const gy = h(x, z);
      const pillar = new THREE.Group();
      pillar.position.set(x, gy, z);
      // 支柱以地面为原点，轨面是岛内绝对高；悬臂向外托住椭圆轨道。
      const armY = railY - gy - 0.54;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, armY, 10), M('#22364e', { roughness: 0.4, metalness: 0.65 }));
      shaft.position.y = armY / 2;
      shaft.castShadow = true;
      pillar.add(shaft);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.5, 12), M('#1a2c42', { roughness: 0.5, metalness: 0.5 }));
      base.position.y = 0.12;
      pillar.add(base);
      // 顶部横臂 + 灯环
      const offset = loopCurve.getPoint((i + 0.5) / 16).sub(pillar.position).setY(0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7 + offset.length(), 0.26, 0.5), M('#2a4058', { roughness: 0.4, metalness: 0.6 }));
      arm.position.copy(offset).multiplyScalar(0.5).setY(armY);
      arm.rotation.y = Math.atan2(-offset.z, offset.x);
      pillar.add(arm);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.06, 5, 16), glowMatL);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.5;
      pillar.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 5, 16), glowMatR);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = armY - 0.8;
      pillar.add(ring2);
      bakeStatic(pillar);
      root.add(pillar);
    }
    // 加速带（5 个，与模拟 boostPads 的 s 对齐：沿曲线放置）
    const padMat = uniqueMat('#ffffff', { emissive: MAGENTA, emissiveIntensity: 1.7, roughness: 0.3 });
    trackMats.pad = padMat;
    const padWidth = 2 * sim.PAD_HALF * MAGLEV_SCALE;
    const stripeMat = new THREE.MeshBasicMaterial({ color: AMBER });
    for (const { s, lane } of sim.boostPads) {
      const u = s / sim.LENGTH;
      const t = loopCurve.getTangentAt(u);
      const pad = new THREE.Group();
      maglevPoint(loopCurve, u, lane, pad.position);
      pad.position.y += 0.54;
      pad.rotation.y = Math.atan2(t.x, t.z);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(padWidth, 0.08, 1.6), padMat);
      pad.add(plate);
      for (const dz of [-0.48, 0, 0.48]) {
        const ch = new THREE.Mesh(new THREE.BoxGeometry(padWidth * 0.82, 0.04, 0.17), stripeMat);
        ch.position.set(0, 0.06, dz);
        pad.add(ch);
      }
      root.add(pad);
    }
    // 起终点门架（位于曲线 u=0 处）
    {
      const p0 = loopCurve.getPointAt(0);
      const t0 = loopCurve.getTangentAt(0);
      const gate = new THREE.Group();
      gate.position.copy(p0);
      gate.rotation.y = Math.atan2(t0.x, t0.z);
      for (const sx of [-2.0, 2.0]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.32), M('#2c425a', { roughness: 0.4, metalness: 0.6 }));
        post.position.set(sx, 2.3, 0);
        gate.add(post);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.2, 0.36), glowMatL);
        strip.position.set(sx * 0.86, 2.3, 0);
        gate.add(strip);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.7, 0.4), M('#20344c', { roughness: 0.4, metalness: 0.6 }));
      lintel.position.y = 4.75;
      gate.add(lintel);
      const signTex = makeLabelTexture('磁浮环道', { bg: '#0d1f33', fg: '#7ff4ff', sub: 'MAGLEV LOOP · 420 m', icon: '🏎', w: 640, h: 150, border: MAGENTA });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.82), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.35 }));
      sign.position.set(0, 4.78, 0.22);
      gate.add(sign);
      const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = -0.22; gate.add(sign2);
      bakeStatic(gate);
      root.add(gate);
    }
  }

  // ---------------- 城市天际线（外环 + 内环塔楼群 + 霓虹招牌） ----------------
  const towerBodies = [];
  {
    const facadeDefs = [
      { key: 'a', base: '#0c1a2c', line: '#1d3d5e', lit: ['#7ff4ff', '#5fd8ff', '#8fe0ff', '#ffe08a'], density: 0.55 },
      { key: 'b', base: '#121a30', line: '#2a2f66', lit: ['#ff6ad8', '#c88aff', '#ffb0e8', '#ffe08a'], density: 0.5 },
      { key: 'c', base: '#0e1c28', line: '#1d4a4e', lit: ['#69ffd8', '#7ff4ff', '#ffe08a', '#ff8ad8'], density: 0.58 },
    ];
    const facadeMats = facadeDefs.map((fd) => {
      const tex = neonFacadeTexture(fd.key, fd);
      return new THREE.MeshStandardMaterial({ map: tex, color: '#ffffff', roughness: 0.5, metalness: 0.35, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.72 });
    });
    const roofMat = M('#1a2b40', { roughness: 0.45, metalness: 0.6 });
    const trimMats = [uniqueMat('#2a4058', { roughness: 0.4, metalness: 0.65, emissive: CYAN, emissiveIntensity: 0.55 }),
      uniqueMat('#3a2a50', { roughness: 0.4, metalness: 0.6, emissive: MAGENTA, emissiveIntensity: 0.55 }),
      uniqueMat('#3a3a26', { roughness: 0.4, metalness: 0.6, emissive: AMBER, emissiveIntensity: 0.5 })];
    const beaconMats = [uniqueMat('#ffffff', { emissive: '#ff4a7a', emissiveIntensity: 1.9, roughness: 0.3 }),
      uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.9, roughness: 0.3 }),
      uniqueMat('#ffffff', { emissive: MAGENTA, emissiveIntensity: 1.7, roughness: 0.3 })];
    trackMats.beacons = beaconMats;

    const city = new THREE.Group();
    const colliders = [];
    const spokeAngles = [0.2, Math.PI / 2, Math.PI, -Math.PI / 2];
    const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    const addTower = (x, z, w, d, hgt, opts = {}) => {
      const gy = h(x, z);
      const yaw = opts.yaw ?? rng() * Math.PI * 2;
      const g = new THREE.Group();
      g.position.set(x, gy - 0.4, z);
      g.rotation.y = yaw;
      const z0 = 0.9;
      // 裙楼
      const podium = new THREE.Mesh(new THREE.BoxGeometry(w * 1.22, 1.4, d * 1.22), M('#16283c', { roughness: 0.5, metalness: 0.5, emissive: '#0a2a3a', emissiveIntensity: 0.3 }));
      podium.position.y = 0.7;
      podium.castShadow = true; podium.receiveShadow = true;
      g.add(podium);
      const bandM = trimMats[opts.trim ?? rng.int(0, 2)];
      const band = new THREE.Mesh(new THREE.BoxGeometry(w * 1.24, 0.14, d * 1.24), bandM);
      band.position.y = 1.42;
      g.add(band);
      // 主楼体（贴图立面）
      const facMat = facadeMats[opts.facade ?? rng.int(0, 2)];
      const mainH = hgt;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, mainH, d), facMat);
      body.position.y = 1.4 + mainH / 2;
      body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      // 退台（向上收分的小塔）
      let topY = 1.4 + mainH;
      if (hgt > 7 && rng() > 0.3) {
        const w2 = w * 0.62, d2 = d * 0.62, h2 = 1.6 + rng() * 2.6;
        const upper = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), facMat);
        upper.position.y = topY + h2 / 2;
        upper.castShadow = true;
        g.add(upper);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w2 + 0.1, 0.12, d2 + 0.1), bandM);
        cap.position.y = topY + h2 + 0.06;
        g.add(cap);
        topY += h2;
      }
      // 屋顶平台与设备
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.16, d * 0.95), roofMat);
      roof.position.y = topY + 0.08;
      g.add(roof);
      // 竖向导光条 / 天线 / 信号灯
      if (rng() > 0.25) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1.6 + rng() * 1.6, 6), roofMat);
        mast.position.y = topY + 1.0;
        g.add(mast);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), beaconMats[opts.beacon ?? rng.int(0, 2)]);
        beacon.position.y = mast.position.y + 0.95;
        g.add(beacon);
      }
      // 侧面霓虹竖条
      if (rng() > 0.45) {
        for (const sx of [-1, 1]) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, mainH * 0.78, 0.08), bandM);
          strip.position.set(sx * (w / 2 + 0.02), 1.4 + mainH * 0.5, d / 2 + 0.02);
          g.add(strip);
        }
      }
      // 屋面广告牌（部分楼）
      if (opts.billboard) {
        const tex = makeLabelTexture(opts.billboard, { bg: opts.bbBg || '#0a1a2e', fg: opts.bbFg || '#7ff4ff', icon: opts.bbIcon || '◈', w: 512, h: 128, border: opts.bbBorder || CYAN });
        const bb = new THREE.Group();
        bb.position.set(0, topY + 0.9, d * 0.3);
        for (const sx of [-0.85, 0.85]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.5, 0.09), roofMat);
          p.position.set(sx * (w / 2), 0, 0);
          bb.add(p);
        }
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.95, w * 0.3), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.6, emissiveMap: tex }));
        panel.position.y = 0.55;
        bb.add(panel);
        g.add(bb);
      }
      bakeStatic(g);
      city.add(g);
      colliders.push({ t: 'c', x, z, r: Math.max(w, d) * 0.62 + 0.35 });
      towerBodies.push({ x, z, top: gy - 0.4 + topY });
    };

    // 外环塔楼：以角向步进均匀分布，避开四条射线走廊与地标
    const outerAngles = [];
    for (let a = 0; a < Math.PI * 2; a += 0.115) {
      const ang = a + rng() * 0.04;
      let off = false;
      for (const s of spokeAngles) if (angDist(ang, s) < 0.17) off = true;
      for (const av of [P.starport, P.relay, P.tower]) {
        const ax = Math.cos(ang), az = Math.sin(ang);
        const r = 26.9;
        if (Math.hypot(ax * r - av.x, az * r - av.z) < (av === P.starport ? 8.4 : 6.2)) off = true;
      }
      // 避开 spawn 近处
      if (Math.hypot(Math.cos(ang) * 26.9 - P.spawn.x, Math.sin(ang) * 26.9 - P.spawn.z) < 5.6) off = true;
      if (!off) outerAngles.push(ang);
    }
    const billboards = [
      ['霓虹环礁', '#0a1a2e', '#7ff4ff', '◈', CYAN], ['星港', '#2a0a28', '#ffb0e8', '✦', MAGENTA],
      ['全息港', '#0a2230', '#8ff4ff', '❖', CYAN], ['2060', '#2a1a0a', '#ffe08a', '▣', AMBER],
      ['磁浮', '#2a0a28', '#ff9ae8', '➤', MAGENTA], ['未来城', '#0a1a2e', '#8ad8ff', '◈', CYAN],
    ];
    let bi = 0;
    outerAngles.forEach((ang) => {
      // 沿径向可放 1 栋（外环带较窄），偶尔前后错落
      const r = 26.6 + rng() * 0.9;
      const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
      const hgt = 4.6 + rng() * 9.5;
      const w = 1.9 + rng() * 1.1, d = 1.7 + rng() * 0.9;
      const useBB = rng() > 0.55 && bi < billboards.length;
      const bb = useBB ? billboards[bi++] : null;
      addTower(x, z, w, d, hgt, {
        yaw: -ang + Math.PI / 2 + (rng() - 0.5) * 0.2,
        billboard: bb ? bb[0] : null, bbBg: bb ? bb[1] : null, bbFg: bb ? bb[2] : null, bbIcon: bb ? bb[3] : null, bbBorder: bb ? bb[4] : null,
      });
    });
    // 内环小型塔楼/信息亭：在 r 16.3..17.4 的狭长带上，少量点缀
    for (let a = 0.14; a < Math.PI * 2; a += 0.42) {
      const ang = a + rng() * 0.08;
      let off = false;
      for (const s of spokeAngles) if (angDist(ang, s) < 0.24) off = true;
      for (const av of [P.starport, P.relay, P.tower]) {
        const ax = Math.cos(ang) * 16.7, az = Math.sin(ang) * 16.7;
        if (Math.hypot(ax - av.x, az - av.z) < 6.6) off = true;
      }
      if (Math.hypot(Math.cos(ang) * 16.7 - P.spawn.x, Math.sin(ang) * 16.7 - P.spawn.z) < 4.5) off = true;
      if (off) continue;
      const x = Math.cos(ang) * 16.7, z = Math.sin(ang) * 16.7;
      addTower(x, z, 1.35, 1.25, 2.2 + rng() * 2.6, { yaw: -ang + Math.PI / 2, trim: rng() > 0.5 ? 1 : 0 });
    }
    root.add(city);
    // 保存塔楼碰撞体（并入返回 colliders）
    maglev.towerColliders = colliders;
  }

  // ---------------- 星港大厅（东侧登岛点：环绕海底隧道穹顶的环形航站长廊） ----------------
  {
    const cx = P.starport.x, cz = P.starport.z;   // (23.2, 5.2)，与隧道站同心
    const baseY = Math.max(h(cx, cz), 1.2);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    const metal = new THREE.MeshStandardMaterial({ color: '#c9dbe8', roughness: 0.3, metalness: 0.65 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#1b2a3e', roughness: 0.42, metalness: 0.65 });
    const glass = new THREE.MeshStandardMaterial({ color: '#0e2a48', roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.66, emissive: '#18a0c0', emissiveIntensity: 0.26, side: THREE.DoubleSide });
    const floorTex = neonPanelTexture('starportFloor', { base: '#14273c', line: '#27506e', glow: '#2ce8ff', glow2: '#ff5ad8', grid: 8 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.4, metalness: 0.45 });
    const glowCyan = uniqueMat('#e0fbff', { emissive: CYAN, emissiveIntensity: 1.8, roughness: 0.3 });
    const glowPink = uniqueMat('#ffe6ff', { emissive: MAGENTA, emissiveIntensity: 1.7, roughness: 0.3 });

    // 环形甲板（内径 3.5 给隧道穹顶留位，外径 5.3）
    const deck = new THREE.Mesh(new THREE.RingGeometry(3.5, 5.3, 44, 1), floorMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 0.34;
    deck.receiveShadow = true;
    g.add(deck);
    const deckBase = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 5.45, 0.34, 44, 1, true), darkMetal);
    deckBase.position.y = 0.17;
    g.add(deckBase);
    const deckEdge = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.08, 5, 48), glowCyan);
    deckEdge.rotation.x = Math.PI / 2;
    deckEdge.position.y = 0.36;
    g.add(deckEdge);
    const deckInner = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.06, 5, 40), glowPink);
    deckInner.rotation.x = Math.PI / 2;
    deckInner.position.y = 0.36;
    g.add(deckInner);
    // 拼缝、沉头扣件与交错的泊位灯，随甲板合批。
    const seam = new THREE.BoxGeometry(1.57, 0.018, 0.042);
    const bolt = new THREE.CylinderGeometry(0.037, 0.046, 0.026, 6);
    const inset = new THREE.BoxGeometry(0.072, 0.025, 0.65);
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16, bay = new THREE.Group();
      bay.rotation.y = -a;
      const joint = new THREE.Mesh(seam, darkMetal);
      joint.position.set(4.4, 0.345, 0);
      bay.add(joint);
      for (const r of [3.76, 5.04]) {
        const pin = new THREE.Mesh(bolt, metal);
        pin.position.set(r, 0.353, 0.08);
        bay.add(pin);
      }
      const lamp = new THREE.Mesh(inset, i % 4 ? glowCyan : glowPink);
      lamp.position.set(5.13, 0.351, 0.48);
      lamp.rotation.y = -Math.PI / 32;
      bay.add(lamp);
      g.add(bay);
    }
    // 八根立柱 + 柱脚光晕
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * 4.45, pz = Math.sin(a) * 4.45;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.3, 10), metal);
      col.position.set(px, 2.5, pz);
      col.castShadow = true;
      g.add(col);
      const foot = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 5, 14), glowCyan);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(px, 0.42, pz);
      g.add(foot);
      // 柱间斜撑
      const a2 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const nx = Math.cos(a2) * 4.45, nz = Math.sin(a2) * 4.45;
      const chord = Math.hypot(nx - px, nz - pz);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(chord, 0.1, 0.14), metal);
      b1.position.set((px + nx) / 2, 4.2, (pz + nz) / 2);
      b1.rotation.y = -Math.atan2(nz - pz, nx - px);
      g.add(b1);
    }
    // 屋顶：环形遮阳穹架（内圈 3.9 / 外圈 5.35）+ 径向肋 + 半透明天窗
    const roofInner = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.14, 6, 44), metal);
    roofInner.rotation.x = Math.PI / 2;
    roofInner.position.y = 4.72;
    g.add(roofInner);
    const roofOuter = new THREE.Mesh(new THREE.TorusGeometry(5.35, 0.16, 6, 44), metal);
    roofOuter.rotation.x = Math.PI / 2;
    roofOuter.position.y = 4.2;
    g.add(roofOuter);
    // 天窗环面（略倾斜）
    const canopyGeo = new THREE.RingGeometry(3.9, 5.35, 44, 1);
    const canopy = new THREE.Mesh(canopyGeo, glass);
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.y = 4.46;
    g.add(canopy);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.12), metal);
      rib.position.set(Math.cos(a) * 4.6, 4.48, Math.sin(a) * 4.6);
      rib.rotation.y = -a + Math.PI / 2;
      rib.rotation.x = -0.04;
      g.add(rib);
    }
    // 顶部发光带
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.07, 5, 44), glowCyan);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 4.86;
    g.add(glowRing);
    // 拱形入口牌（朝西南：玩家来路方向）
    {
      const ent = new THREE.Group();
      ent.position.set(-3.6, 0.34, 3.2);
      ent.rotation.y = 0.75;
      for (const sx of [-1.55, 1.55]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 3.2, 8), metal);
        p.position.set(sx, 1.6, 0);
        p.castShadow = true;
        ent.add(p);
      }
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.12, 8, 20, Math.PI), metal);
      arch.position.y = 3.2;
      ent.add(arch);
      const signTex = makeLabelTexture('星港大厅', { bg: '#08182a', fg: '#7ff4ff', sub: 'STARPORT TERMINAL', icon: '🛸', w: 640, h: 150, border: MAGENTA });
      const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.45, emissiveMap: signTex });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.62), signMat);
      sign.position.set(0, 4.15, 0.05);
      ent.add(sign);
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.72, 0.09), darkMetal);
      signBack.position.set(0, 4.15, 0);
      ent.add(signBack);
      const archLight = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.04, 5, 20, Math.PI), glowPink);
      archLight.position.set(0, 3.2, 0.14);
      ent.add(archLight);
      g.add(ent);
    }
    // 全息广告机（3 台，在环外侧面向外）
    const adDefs = [
      [0.25, '星港航班', 'DEPARTURES 24H', MAGENTA, '#1c0718', '✈'],
      [1.15, '环礁导览', 'ATOLL GUIDE', CYAN, '#071626', '◈'],
      [2.0, '磁浮环道', 'MAGLEV · 420M', AMBER, '#1c1405', '🏎'],
    ];
    for (const [ang, txt, sub, col, bg, icon] of adDefs) {
      const px = Math.cos(ang) * 5.05, pz = Math.sin(ang) * 5.05;
      const adTex = makeLabelTexture(txt, { bg, fg: col, sub, w: 256, h: 440, border: col, icon });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.35, 0.1), new THREE.MeshStandardMaterial({ map: adTex, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.5, emissiveMap: adTex }));
      panel.position.set(px, 1.85, pz);
      panel.rotation.y = -ang + Math.PI / 2;
      panel.castShadow = true;
      g.add(panel);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 1.2, 6), darkMetal);
      leg.position.set(px, 0.6, pz);
      g.add(leg);
    }
    // 地面导览全息圆盘（位于环上偏西南）
    const discTex = canvasTex('starportDisc', 256, 256, (ctx, w, hh) => {
      ctx.clearRect(0, 0, w, hh);
      ctx.strokeStyle = '#5ff0ff'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(w / 2, hh / 2, 108, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#ff6ad8'; ctx.lineWidth = 3;
      for (let r = 90; r >= 14; r -= 26) { ctx.beginPath(); ctx.arc(w / 2, hh / 2, r, 0, 7); ctx.stroke(); }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(w / 2, hh / 2);
        ctx.lineTo(w / 2 + Math.cos(a) * 108, hh / 2 + Math.sin(a) * 108); ctx.stroke();
      }
      ctx.fillStyle = '#7ff4ff'; ctx.beginPath(); ctx.arc(w / 2, hh / 2, 10, 0, 7); ctx.fill();
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(-4.38, 0.41, 0.15);
    g.add(disc);
    bakeStatic(g, { except: [disc] });
    experiences.neon_starport = starportGuide(g, disc, P, updatables);
    root.add(g);
    // 导览机器人（在环廊上缓慢巡游）
    const bots = [];
    for (let i = 0; i < 3; i++) {
      const bot = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), uniqueMat('#dffaff', { emissive: '#7ff4ff', emissiveIntensity: 1.5, roughness: 0.25 }));
      bot.add(body);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 5, 18), uniqueMat('#ffffff', { emissive: MAGENTA, emissiveIntensity: 1.4, roughness: 0.3 }));
      ring.rotation.x = Math.PI / 2;
      bot.add(ring);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: '#0a1b2c' }));
      eye.position.z = 0.18;
      bot.add(eye);
      bot.userData = { phase: i * 2.1, r: 4.05, y: baseY + 1.85 };
      root.add(bot);
      bots.push(bot);
    }
    updatables.push((t) => {
      for (const b of bots) {
        const a = t * 0.32 + b.userData.phase;
        const pass = THREE.MathUtils.smoothstep(-Math.cos(a), 0.76, 0.94);
        b.position.set(cx + Math.cos(a) * b.userData.r, b.userData.y + Math.sin(t * 1.4 + b.userData.phase) * 0.2 + pass * 1.52, cz + Math.sin(a) * b.userData.r);
        b.rotation.y = -a + Math.PI / 2;
      }
      glowRing.material.emissiveIntensity = 1.5 + 0.4 * Math.sin(t * 1.8);
      deckEdge.material.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 1.6 + 0.7);
    });
  }

  // ---------------- 全息中继站（南侧：高塔 + 多重全息环 + 数据屏 + 环形广场） ----------------
  {
    const x = P.relay.x, z = P.relay.z;
    const baseY = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, baseY - 0.2, z);
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#1b2a3e', roughness: 0.42, metalness: 0.65 });
    const lightMetal = new THREE.MeshStandardMaterial({ color: '#c9dbe8', roughness: 0.32, metalness: 0.58 });
    const glass = new THREE.MeshStandardMaterial({ color: '#0e2a48', roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.7, emissive: '#18a0c0', emissiveIntensity: 0.26, side: THREE.DoubleSide });
    const floorTex = neonPanelTexture('relayFloor', { base: '#122436', line: '#234a68', glow: '#5ff0ff', glow2: '#ff6ad8', grid: 10 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.45 });
    // 广场地面（两层同心圆）
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.15, 0.34, 36), floorMat);
    plaza.position.y = 0.17;
    plaza.receiveShadow = true;
    g.add(plaza);
    const plazaRim = new THREE.Mesh(new THREE.TorusGeometry(4.9, 0.12, 6, 44), uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.4, roughness: 0.3 }));
    plazaRim.rotation.x = Math.PI / 2;
    plazaRim.position.y = 0.34;
    g.add(plazaRim);
    // 阶梯基座
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.3, 0.6, 24), darkMetal);
    plinth.position.y = 0.6;
    plinth.castShadow = true; plinth.receiveShadow = true;
    g.add(plinth);
    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, 0.32, 24), lightMetal);
    plinthTop.position.y = 1.06;
    g.add(plinthTop);
    // 发射塔身（三段收分 + 环带）
    const pylon1 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.25, 3.6, 12), darkMetal);
    pylon1.position.y = 3.0; pylon1.castShadow = true;
    g.add(pylon1);
    const pylon2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 3.2, 12), lightMetal);
    pylon2.position.y = 6.35; pylon2.castShadow = true;
    g.add(pylon2);
    const pylon3 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.4, 2.4, 10), darkMetal);
    pylon3.position.y = 9.1;
    g.add(pylon3);
    for (const yy of [2.4, 3.8, 5.2, 6.6, 8.0]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(yy < 4.2 ? 1.08 : 0.62, 0.06, 5, 20), uniqueMat('#ffffff', { emissive: yy % 2 ? CYAN : MAGENTA, emissiveIntensity: 1.5, roughness: 0.3 }));
      band.rotation.x = Math.PI / 2;
      band.position.y = yy;
      g.add(band);
    }
    // 环绕数据控制台（四座，外围石台 + 发光屏）
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(a) * 4.4, pz = Math.sin(a) * 4.4;
      const console = new THREE.Group();
      console.position.set(px, 0, pz);
      console.rotation.y = -a + Math.PI / 2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.86, 0.5), darkMetal);
      base.position.y = 0.43; base.castShadow = true;
      console.add(base);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.56), lightMetal);
      top.position.y = 0.9;
      console.add(top);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ color: '#0a2236', emissive: i % 2 ? CYAN : MAGENTA, emissiveIntensity: 0.7, roughness: 0.4, map: makeLabelTexture(['HOLO RELAY', 'DATA LINK', 'ORBIT MAP', 'ONLINE'][i], { bg: '#071626', fg: i % 2 ? '#7ff4ff' : '#ffb0f0', sub: 'SYS · 24H', w: 384, h: 180, icon: ['🌐', '📡', '🛰', '⚡'][i], border: i % 2 ? '#7ff4ff' : '#ff8ae8' }), side: THREE.DoubleSide }));
      screen.position.set(0, 1.24, -0.1);
      screen.rotation.x = -0.5;
      console.add(screen);
      g.add(console);
    }
    // 塔身四周的长条数据屏（三面）
    const screenTex = makeLabelTexture('全息中继站', { bg: '#071626', fg: '#7ff4ff', sub: 'HOLO RELAY · ONLINE', icon: '🌐', w: 640, h: 160, border: MAGENTA });
    for (const [dx, dz, rot] of [[0, 1.35, 0], [1.25, -0.6, 2.1], [-1.25, -0.6, -2.1]]) {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.5), new THREE.MeshStandardMaterial({ map: screenTex, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.45, emissiveMap: screenTex, roughness: 0.4 }));
      sc.position.set(dx, 2.4, dz);
      sc.rotation.y = rot;
      g.add(sc);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.58, 0.06), darkMetal);
      back.position.set(dx * 0.97, 2.4, dz * 0.97);
      back.rotation.y = rot;
      g.add(back);
    }
    // 天线
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), lightMetal);
    dish.position.set(0.9, 8.6, 0.2);
    dish.rotation.set(0.7, 0.4, 0.6);
    g.add(dish);
    bakeStatic(g);
    root.add(g);
    // 顶部能量核心 + 悬浮全息环（独立动画）
    const coreMat = uniqueMat('#ffe6ff', { emissive: MAGENTA, emissiveIntensity: 1.9, roughness: 0.2 });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), coreMat);
    core.position.set(x, baseY + 11.2, z);
    root.add(core);
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), new THREE.MeshBasicMaterial({ color: '#ff9ae8', wireframe: true, transparent: true, opacity: 0.6 }));
    shell.position.copy(core.position);
    root.add(shell);
    const holoRings = [];
    const ringCols = [CYAN, MAGENTA, AMBER, CYAN];
    for (let i = 0; i < 4; i++) {
      const r = 2.1 + i * 1.05;
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 5, 48), new THREE.MeshBasicMaterial({ color: ringCols[i], transparent: true, opacity: 0.78 }));
      torus.position.set(x, baseY + 8.8 + i * 0.62, z);
      torus.rotation.x = Math.PI / 2 + (i - 1.5) * 0.3;
      torus.rotation.y = i * 0.5;
      root.add(torus);
      holoRings.push(torus);
    }
    // 向上光柱（全息投影）
    const beamMat = new THREE.MeshBasicMaterial({ color: '#ff8ae8', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.25, 10.5, 14, 1, true), beamMat);
    beam.position.set(x, baseY + 16.0, z);
    root.add(beam);
    // 环绕光粒
    const orbBits = [];
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: i % 2 ? CYAN : '#ff9ae8' }));
      b.userData = { a: (i / 14) * Math.PI * 2, r: 2.2 + (i % 4) * 0.7, y: baseY + 9.0 + (i % 5) * 0.55 };
      root.add(b);
      orbBits.push(b);
    }
    const topLight = new THREE.PointLight('#ff7ae0', 1.5, 16, 2);
    topLight.position.set(x, baseY + 11, z);
    root.add(topLight);
    experiences.neon_holo = relayPulse(root, core, shell, holoRings, orbBits);
    updatables.push((t) => {
      core.rotation.y = t * 0.6; core.rotation.x = t * 0.3;
      core.position.y = baseY + 11.2 + Math.sin(t * 1.3) * 0.25;
      shell.rotation.y = -t * 0.35;
      shell.position.y = core.position.y;
      coreMat.emissiveIntensity = 1.5 + 0.55 * Math.sin(t * 2.1);
      holoRings.forEach((r, i) => { r.rotation.z = t * (0.4 + i * 0.15) * (i % 2 ? -1 : 1); });
      beamMat.opacity = 0.08 + 0.05 * Math.sin(t * 1.6);
      for (const b of orbBits) {
        const a = b.userData.a + t * 0.45;
        b.position.set(x + Math.cos(a) * b.userData.r, b.userData.y + Math.sin(t * 1.1 + b.userData.a) * 0.5, z + Math.sin(a) * b.userData.r);
      }
      topLight.intensity = 1.3 + 0.4 * Math.sin(t * 2.1);
    });
  }

  // ---------------- 反重力塔（北侧高台：基座裙墙 + 塔身 + 零重力光环） ----------------
  {
    const x = P.tower.x, z = P.tower.z;
    const ty = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, ty, z);
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#1b2a3e', roughness: 0.42, metalness: 0.65 });
    const lightMetal = new THREE.MeshStandardMaterial({ color: '#c9dbe8', roughness: 0.32, metalness: 0.58 });
    const glass = new THREE.MeshStandardMaterial({ color: '#0e2a48', roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.72, emissive: '#18a0c0', emissiveIntensity: 0.28, side: THREE.DoubleSide });
    const floorTex = neonPanelTexture('towerFloor', { base: '#122436', line: '#234a68', glow: '#5ff0ff', glow2: '#ff6ad8', grid: 10 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.45 });
    // 落地裙座（按四周最低点落地，避免悬空）
    let gmin = ty;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      gmin = Math.min(gmin, h(x + Math.cos(a) * 5.2, z + Math.sin(a) * 5.2));
    }
    const skirtH = (ty - gmin) + 1.0;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.35, skirtH, 20), darkMetal);
    skirt.position.y = -skirtH / 2 + 0.3;
    skirt.receiveShadow = true;
    g.add(skirt);
    // 塔基圆台 + 环形广场
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.95, 0.6, 24), floorMat);
    base.position.y = 0.3;
    base.receiveShadow = true; base.castShadow = true;
    g.add(base);
    const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.09, 6, 40), uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.5, roughness: 0.3 }));
    rimGlow.rotation.x = Math.PI / 2;
    rimGlow.position.y = 0.62;
    g.add(rimGlow);
    // 四组支撑脚（斜撑到塔基）
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 5.8, 8), darkMetal);
      strut.position.set(Math.cos(a) * 1.7, 2.8, Math.sin(a) * 1.7);
      strut.rotation.z = Math.cos(a) * 0.32;
      strut.rotation.x = -Math.sin(a) * 0.32;
      strut.castShadow = true;
      g.add(strut);
    }
    // 塔身（下粗上细，带平台环）
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 21, 16), lightMetal);
    shaft.position.y = 11.5; shaft.castShadow = true;
    g.add(shaft);
    // 底部收口
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.0, 1.2, 16), darkMetal);
    collar.position.y = 1.0;
    g.add(collar);
    // 塔身发光环（6 道）
    const ringMats = [];
    for (let i = 0; i < 6; i++) {
      const rr = 2.15 - i * 0.16;
      const col = i % 2 ? CYAN : MAGENTA;
      const mat = uniqueMat('#ffffff', { emissive: col, emissiveIntensity: 1.6, roughness: 0.3 });
      ringMats.push(mat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.1, 6, 28), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 3.8 + i * 3.2;
      g.add(ring);
    }
    // 塔身竖向装饰条
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 17, 0.5), darkMetal);
      fin.position.set(Math.cos(a) * 1.8, 11, Math.sin(a) * 1.8);
      fin.rotation.y = -a + Math.PI / 2;
      g.add(fin);
    }
    // 塔顶
    const capBase = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.3, 1.2, 16), darkMetal);
    capBase.position.y = 22.4;
    g.add(capBase);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.2, 12), lightMetal);
    top.position.y = 24.9; top.castShadow = true;
    g.add(top);
    // 顶端发射叉（三片）
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 0.5), darkMetal);
      prong.position.set(Math.cos(a) * 0.75, 26.9, Math.sin(a) * 0.75);
      prong.rotation.y = -a + Math.PI / 2;
      g.add(prong);
    }
    // 登塔台阶（南侧入口）
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.6), darkMetal);
      st.position.set(0, 0.08 + i * 0.18, 4.35 - i * 0.42);
      st.receiveShadow = true;
      g.add(st);
    }
    bakeStatic(g);
    root.add(g);
    experiences.neon_tower = gravityPod(g, floorMat, darkMetal, lightMetal, updatables);
    // 零重力观景环（悬浮摆动的玻璃环 + 发光边）
    const halo = new THREE.Group();
    halo.position.set(x, ty + 17.2, z);
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.34, 10, 56), glass);
    hRing.rotation.x = Math.PI / 2;
    halo.add(hRing);
    const hGlow = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.08, 6, 56), uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.7, roughness: 0.3 }));
    hGlow.rotation.x = Math.PI / 2;
    hGlow.position.y = 0.4;
    halo.add(hGlow);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), uniqueMat('#e0fbff', { emissive: i % 2 ? CYAN : '#ffb0f0', emissiveIntensity: 1.1, roughness: 0.3 }));
      pod.position.set(Math.cos(a) * 6.2, 0, Math.sin(a) * 6.2);
      halo.add(pod);
    }
    root.add(halo);
    // 顶部能量球 + 光柱
    const beaconMat = uniqueMat('#ffe6ff', { emissive: MAGENTA, emissiveIntensity: 2.0, roughness: 0.25 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 12), beaconMat);
    beacon.position.set(x, ty + 27.6, z);
    root.add(beacon);
    const haloBeacon = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.08, 6, 28), uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.8, roughness: 0.3 }));
    haloBeacon.position.set(x, ty + 27.6, z);
    root.add(haloBeacon);
    // 环绕光点（观景环上下漂浮的小灯）
    const floaters = [];
    for (let i = 0; i < 10; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), new THREE.MeshBasicMaterial({ color: i % 2 ? CYAN : '#ff8ae8' }));
      f.userData = { a: (i / 10) * Math.PI * 2, r: 6.2, y: ty + 17.2, ph: i * 1.1 };
      root.add(f);
      floaters.push(f);
    }
    const towerLight = new THREE.PointLight('#5fe6ff', 1.4, 22, 2);
    towerLight.position.set(x, ty + 18, z);
    root.add(towerLight);
    updatables.push((t) => {
      halo.rotation.y = t * 0.22;
      halo.position.y = ty + 17.2 + Math.sin(t * 0.7) * 0.4;
      beacon.material.emissiveIntensity = 1.5 + 0.6 * Math.sin(t * 2.4);
      haloBeacon.rotation.x = t * 0.5;
      haloBeacon.rotation.y = t * 0.3;
      ringMats.forEach((m, i) => { m.emissiveIntensity = 1.3 + 0.4 * Math.sin(t * 1.8 + i * 0.7); });
      for (const f of floaters) {
        const a = f.userData.a + t * 0.3;
        f.position.set(x + Math.cos(a) * f.userData.r, f.userData.y + Math.sin(t * 1.2 + f.userData.ph) * 0.9, z + Math.sin(a) * f.userData.r);
      }
      towerLight.intensity = 1.2 + 0.3 * Math.sin(t * 2.0);
    });
  }

  // ---------------- 磁浮站台（南侧环道旁）与街头设施 ----------------
  {
    // 两座磁浮乘车站台（环形轨外侧，南与西各一）
    for (const [ang, label] of [[Math.PI * 0.5, '南环站'], [Math.PI, '西环站']]) {
      const rr = 23.6;
      const cx = Math.cos(ang) * rr, cz = Math.sin(ang) * rr;
      const cy = h(cx, cz);
      const g = new THREE.Group();
      g.position.set(cx, cy, cz);
      g.rotation.y = -ang + Math.PI / 2;
      const floorTex = neonPanelTexture(`plat${label}`, { base: '#122436', line: '#234a68', glow: '#5ff0ff', glow2: '#ff6ad8', grid: 6 });
      const platMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.45 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 6.4), platMat);
      deck.position.y = 0.42;
      deck.castShadow = true; deck.receiveShadow = true;
      g.add(deck);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 5.8), new THREE.MeshStandardMaterial({ color: '#c9dbe8', roughness: 0.3, metalness: 0.6 }));
      canopy.position.set(0, 3.0, 0);
      canopy.castShadow = true;
      g.add(canopy);
      for (const sz of [-2.5, 0, 2.5]) {
        for (const sx of [-0.85, 0.85]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8), M('#1b2a3e', { roughness: 0.42, metalness: 0.65 }));
          post.position.set(sx, 1.7, sz);
          g.add(post);
        }
        const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.12), uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.6, roughness: 0.3 }));
        lightBar.position.set(0, 2.9, sz);
        g.add(lightBar);
      }
      // 屏蔽门
      const gateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.7, 5.9), new THREE.MeshStandardMaterial({ color: '#9fe8ff', roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.4, emissive: '#2a8aa8', emissiveIntensity: 0.4 }));
      gateMesh.position.set(0.98, 1.45, 0);
      g.add(gateMesh);
      const labelTex = makeLabelTexture(label, { bg: '#0a1a2e', fg: '#7ff4ff', w: 384, h: 110, icon: '🚉', border: MAGENTA });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.5), new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.4 }));
      sign.position.set(1.06, 2.4, 0);
      sign.rotation.y = Math.PI / 2;
      g.add(sign);
      bakeStatic(g);
      root.add(g);
    }

    // 路边霓虹灯柱（沿内外环步道分布）+ 发光花坛 + 数据屏
    const lampPoleMat = new THREE.MeshStandardMaterial({ color: '#1f344c', roughness: 0.4, metalness: 0.6 });
    const lampCyan = uniqueMat('#e0fbff', { emissive: CYAN, emissiveIntensity: 1.7, roughness: 0.3 });
    const lampPink = uniqueMat('#ffe6ff', { emissive: MAGENTA, emissiveIntensity: 1.6, roughness: 0.3 });
    const lampGeo = new THREE.CylinderGeometry(0.07, 0.1, 3.4, 7);
    const headGeo = new THREE.SphereGeometry(0.16, 8, 6);
    const dummy = new THREE.Object3D();
    const heads = [[], []];
    const poles = [];
    const spokeAngles = [0.2, Math.PI / 2, Math.PI, -Math.PI / 2];
    const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const addLamp = (x, z, colIdx) => {
      const gy = h(x, z);
      const pole = new THREE.Mesh(lampGeo, lampPoleMat);
      pole.position.set(x, gy + 1.7, z);
      pole.castShadow = true;
      poles.push(pole);
      heads[colIdx].push({ x, y: gy + 3.5, z });
    };
    // 内环步道（r=18.9）两侧交错
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      let near = false;
      for (const s of spokeAngles) if (angDist(a, s) < 0.1) near = true;
      for (const av of [P.starport, P.relay, P.tower]) {
        if (Math.hypot(Math.cos(a) * 18.9 - av.x, Math.sin(a) * 18.9 - av.z) < 5.4) near = true;
      }
      if (near) continue;
      const r = i % 2 ? 17.62 : 20.12;
      addLamp(Math.cos(a) * r, Math.sin(a) * r, i % 2);
    }
    // 外环步道（r=24.6）外侧
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + 0.02;
      let near = false;
      for (const s of spokeAngles) if (angDist(a, s) < 0.09) near = true;
      for (const av of [P.starport, P.relay, P.tower]) {
        if (Math.hypot(Math.cos(a) * 25.7 - av.x, Math.sin(a) * 25.7 - av.z) < 6.0) near = true;
      }
      if (Math.hypot(Math.cos(a) * 25.7 - P.spawn.x, Math.sin(a) * 25.7 - P.spawn.z) < 4.5) near = true;
      if (near) continue;
      addLamp(Math.cos(a) * 25.72, Math.sin(a) * 25.72, i % 2);
    }
    const poleIM = new THREE.InstancedMesh(lampGeo, lampPoleMat, poles.length);
    poles.forEach((p, i) => {
      dummy.position.copy(p.position);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleIM.setMatrixAt(i, dummy.matrix);
    });
    poleIM.castShadow = true;
    poleIM.frustumCulled = false;
    root.add(poleIM);
    heads.forEach((list, idx) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(headGeo, idx ? lampPink : lampCyan, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.frustumCulled = false;
      root.add(im);
    });

    // 发光花坛（沿内环步道内侧：低多边形发光植物）
    const planterMat = new THREE.MeshStandardMaterial({ color: '#1a2c42', roughness: 0.5, metalness: 0.5 });
    const plantCols = [CYAN, MAGENTA, '#8f9cff', AMBER];
    const plantSpots = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.16;
      let ok = true;
      for (const s of spokeAngles) if (angDist(a, s) < 0.16) ok = false;
      for (const av of [P.starport, P.relay, P.tower]) {
        const x = Math.cos(a) * 16.6, z = Math.sin(a) * 16.6;
        if (Math.hypot(x - av.x, z - av.z) < 6.4) ok = false;
      }
      if (!ok) continue;
      const x = Math.cos(a) * 16.55, z = Math.sin(a) * 16.55;
      plantSpots.push({ x, z, a });
    }
    for (const { x, z } of plantSpots) {
      const gy = h(x, z);
      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.42, 8), planterMat);
      box.position.set(x, gy + 0.21, z);
      box.castShadow = true; box.receiveShadow = true;
      root.add(box);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + x;
        const col = plantCols[THREE.MathUtils.euclideanModulo(k + Math.round(x), plantCols.length)];
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.62 + (k % 3) * 0.2, 4), uniqueMat(col, { emissive: col, emissiveIntensity: 1.15, roughness: 0.5 }));
        leaf.position.set(x + Math.cos(a) * 0.28, gy + 0.72, z + Math.sin(a) * 0.28);
        leaf.rotation.z = Math.cos(a) * 0.35;
        leaf.rotation.x = -Math.sin(a) * 0.35;
        root.add(leaf);
      }
    }

    // 街头全息广告牌（斜置立牌，位于外环步道旁）
    const boardDefs = [
      [0.62, 26.9, '欢迎莅临霓虹环礁', 'WELCOME TO NEON ATOLL', CYAN, '#071626'],
      [2.1, 25.9, '全息导览已上线', 'GUIDE BOT · ONLINE', MAGENTA, '#1c0718'],
      [3.6, 25.9, '磁浮环道 420m', 'MAGLEV LOOP CHALLENGE', AMBER, '#1c1405'],
      [5.0, 25.9, '反重力体验', 'ZERO-G OBSERVATORY', CYAN, '#071626'],
    ];
    for (const [ang, rr, txt, sub, col, bg] of boardDefs) {
      const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
      const gy = h(x, z);
      const g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = -ang + Math.PI / 2;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.0, 0.12), new THREE.MeshStandardMaterial({ color: '#16283c', roughness: 0.4, metalness: 0.6 }));
      frame.position.y = 2.1;
      frame.castShadow = true;
      g.add(frame);
      const tex = makeLabelTexture(txt, { bg, fg: col, sub, w: 768, h: 192, border: col });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 0.88), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.5, emissiveMap: tex }));
      face.position.set(0, 2.1, 0.07);
      g.add(face);
      const face2 = face.clone(); face2.position.z = -0.07; face2.rotation.y = Math.PI; g.add(face2);
      for (const sx of [-0.9, 0.9]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.7, 6), M('#1b2a3e', { roughness: 0.42, metalness: 0.65 }));
        leg.position.set(sx, 0.85, 0);
        g.add(leg);
      }
      bakeStatic(g);
      root.add(g);
    }

    // 悬浮飞行器（沿环道上方巡航的小型飞行车）
    const craft = [];
    const craftBody = new THREE.MeshStandardMaterial({ color: '#d6e6f4', roughness: 0.3, metalness: 0.6 });
    const craftCabin = new THREE.MeshStandardMaterial({ color: '#0e2a48', roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 8), craftBody);
      body.rotation.x = Math.PI / 2;
      g.add(body);
      const cab = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), craftCabin);
      cab.scale.set(0.9, 0.7, 1.3);
      cab.position.y = 0.16;
      g.add(cab);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.36), craftBody);
      tail.position.set(0, 0.28, -0.6);
      g.add(tail);
      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.2, 8), uniqueMat('#ffffff', { emissive: i % 2 ? CYAN : MAGENTA, emissiveIntensity: 1.8, roughness: 0.3 }));
      thruster.rotation.x = Math.PI / 2;
      thruster.position.set(0, 0, -0.78);
      g.add(thruster);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: '#fff6d0' }));
      light.position.set(0, 0, 0.66);
      g.add(light);
      const rr = 26.2 + (i % 2) * 1.6;
      const y = 11.5 + (i % 3) * 2.2;
      const dir = i % 2 ? 1 : -1;
      g.position.set(Math.cos(i) * rr, y, Math.sin(i) * rr);
      g.userData = { a: i * 1.2, rr, y, sp: 0.17 * dir, dir };
      root.add(g);
      craft.push(g);
    }
    updatables.push((t) => {
      for (const c of craft) {
        const u = c.userData;
        const a = u.a + t * u.sp;
        c.position.set(Math.cos(a) * u.rr, u.y + Math.sin(t * 0.6 + u.a) * 0.4, Math.sin(a) * u.rr);
        c.rotation.y = -a + (u.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
        c.rotation.z = -u.dir * 0.15;
      }
    });
  }

  // ---------------- 光束 / 城市烟火 ------------
  {
    // 一道横跨泄湖的空中光桥（从星港到中继站的高空激光线）
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(P.starport.x, 9.4, P.starport.z),
      new THREE.Vector3(10.5, 14.5, 11.5),
      new THREE.Vector3(0, 15.0, 19.0),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.06, 5, false), new THREE.MeshBasicMaterial({ color: '#7ff4ff', transparent: true, opacity: 0.5 }));
    root.add(tube);
    const tube2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(P.tower.x, 16.2, P.tower.z),
      new THREE.Vector3(-11.5, 16.8, -10.5),
      new THREE.Vector3(-21.5, 10.2, 0.6),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(tube2, 30, 0.06, 5, false), new THREE.MeshBasicMaterial({ color: '#ff6ad8', transparent: true, opacity: 0.45 })));
  }

  // 动画：轨道灯带/加速带/信号灯呼吸
  updatables.push((t) => {
    if (trackMats.glowL) trackMats.glowL.emissiveIntensity = 1.5 + 0.4 * Math.sin(t * 2.0);
    if (trackMats.glowR) trackMats.glowR.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 1.7 + 1);
    if (trackMats.pad) trackMats.pad.emissiveIntensity = 1.4 + 0.5 * Math.sin(t * 3.0);
    if (trackMats.beacons) {
      trackMats.beacons.forEach((m, i) => { m.emissiveIntensity = 1.5 + 0.6 * Math.sin(t * 2.2 + i * 1.1); });
    }
  });

  const projects = [
    {
      key: 'neon_starport', name: '全息导览', icon: '🛸', type: 'experience', reward: 20,
      desc: '唤醒星港 AI，查看环礁实时数据',
      x: 19.8, z: 8.3, radius: 2.8, bg: '#0a5a78', fg: '#dffaff', ring: '#7ff4ff',
    },
    {
      key: 'neon_holo', name: '光影共振', icon: '🌐', type: 'experience', reward: 25,
      desc: '站在中继站中央，让光环随你律动',
      x: 0, z: 24.7, radius: 2.8, bg: '#7a2a8a', fg: '#ffe6fb', ring: '#ff8ae8',
    },
    {
      key: 'neon_tower', name: '零重力舱', icon: '🛰', type: 'experience', reward: 25,
      desc: '进入反重力舱，漂浮着俯瞰未来城',
      x: 0, z: -14.1, radius: 2.8, bg: '#1a4a8a', fg: '#e0f4ff', ring: '#7ff4ff',
    },
    {
      key: 'maglev', name: '磁浮环道', icon: '🏎', type: 'sport', cost: 80,
      desc: '420 m 磁浮竞速：A/D 走线，W/Shift 推进，S 制动散热',
      x: 21.5, z: 0, radius: 3.0, bg: '#b020a0', fg: '#fff0fb', ring: '#ff8ae8',
    },
  ];

  return {
    id: 'neon',
    root,
    updatables,
    spawn: { x: P.spawn.x, z: P.spawn.z, yaw: P.spawn.yaw, pitch: 0.02 },
    station: { x: P.station.x, z: P.station.z, yaw: P.station.yaw },
    projects, experiences,
    obstacles: [
      [P.relay.x, P.relay.z, 5.2], [P.tower.x, P.tower.z, 4.6],
    ],
    colliders: [
      // 星港大厅环廊立柱（8 根，环上半径 4.45）
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        return { t: 'c', x: P.starport.x + Math.cos(a) * 4.45, z: P.starport.z + Math.sin(a) * 4.45, r: 0.32 };
      }),
      // 全息中继站广场
      { t: 'c', x: P.relay.x, z: P.relay.z, r: 5.05 },
      // 反重力塔基座
      { t: 'c', x: P.tower.x, z: P.tower.z, r: 4.25 },
      // 磁浮环道支柱（16 根，与 (i+0.5)/16 对齐）
      ...Array.from({ length: 16 }, (_, i) => {
        const a = ((i + 0.5) / 16) * Math.PI * 2;
        return { t: 'c', x: Math.cos(a) * maglev.radius, z: Math.sin(a) * maglev.radius, r: 0.62 };
      }),
      // 乘车站台
      { t: 'r', x: Math.cos(Math.PI * 0.5) * 23.6, z: Math.sin(Math.PI * 0.5) * 23.6, hx: 1.0, hz: 3.3, rot: 0 },
      { t: 'r', x: Math.cos(Math.PI) * 23.6, z: Math.sin(Math.PI) * 23.6, hx: 1.0, hz: 3.3, rot: Math.PI / 2 },
      // 城市塔楼
      ...(maglev.towerColliders || []),
    ],
    env: {
      sunColor: '#a8e8ff', sunIntensity: 2.0, sunDir: [0.4, 0.35, 0.5],
      hemiSky: '#8ad8f0', hemiGround: '#1a2a48', hemiIntensity: 0.9,
      fogColor: '#7a6aa8', fogDensity: 0.0036, exposure: 0.96,
    },
    sport: { kind: 'maglev', maglev },
    snapshots: () => ({}),
  };
}
