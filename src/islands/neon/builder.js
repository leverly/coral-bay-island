import { model } from '../../shared/island-kit/library.js';
import { expressCar, guideway } from './express.js';
import { karstRange } from '../../shared/island-kit/horizon.js';
import { buildSpaceport } from './spaceport.js';
import { reflectCoast } from '../../shared/core/coastalLight.js';
import * as THREE from 'three';
import { createMaglevWorld } from './extreme.js';
import { maglevCurve, maglevPoint, MAGLEV_SCALE } from './sport.js';
import { islandHeightAt } from '../../shared/world/fields.js';
import {
  createThemeTerrain, createThemeWater, createThemeSky, makeLabelTexture,
} from '../../shared/island-kit/index.js';
import { SPAWN } from './terrain.js';
import { buildCity } from './city.js';
import {
  M, uniqueMat, canvasTex, neonPanelTexture, bakeStatic, cylBetween,
} from '../../shared/island-kit/kit.js';
import { applySurface } from '../../shared/core/realMaterials.js';
import { starportGuide, relayPulse, gravityPod } from './experiences.js';
import { META } from './meta.js';
import { buildHarbor } from './harbor.js';

/* ================================================================== */
/*  霓虹环礁 NEON ATOLL —— 科幻未来城市主题                              */
/*  子午桥 / 四街区 / 环湖旧港 / 外海磁轨                          */
/*  环形陆地（r 15..58）环绕中央泄湖，外环高架磁浮环道与未来城天际线      */
/* ================================================================== */

const h = (x, z) => islandHeightAt('neon', x, z);

export function buildNeon() {
  const root = new THREE.Group();
  root.name = 'island-neon';
  const updatables = [];
  const experiences = {};
  const harborProjects = META.zones.flatMap(zone => zone.projects)
    .filter(p => p.key === 'neon_crane' || p.key === 'neon_probe');

  const CYAN = '#18d6e8';
  const MAGENTA = '#ff4fd8';
  const AMBER = '#ffd166';
  const alloy = (color, repeat = [1, 1]) => applySurface(uniqueMat(color, { roughness: 0.39, metalness: 0.56 }), 'metal', { repeat, strength: 0.59 });
  const darkMetal = alloy('#33455a'), lightMetal = alloy('#c5d2db');
  const glass = uniqueMat('#7599ae', { roughness: 0.13, metalness: 0.23, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });

  // ---------------- 地形 / 海 / 天 ----------------
  root.add(createThemeTerrain('neon', { size: 154, seg: 304, texSize: 1024 }));
  const water = createThemeWater('neon', {
    deep: '#041630', shallow: '#103968', lagoon: '#12658f', foam: '#8dc6de', size: 560,
    sunColor: '#a8ecff', skyTop: '#081836', skyMid: '#23376a', horizon: '#e88b7e',
  });
  root.add(water.mesh);
  updatables.push((t) => water.update(t));
  const sky = createThemeSky({
    top: '#081836', mid: '#28538c', horizon: '#e88b7e', sun: '#9fe8ff', sunDir: [0.4, 0.3, 0.5],
    clouds: 0.22, cloudColor: '#b8d8ff', stars: 0.85, aurora: 0.105, auroraColor: '#3fe0ff',
  });
  reflectCoast(sky.mesh);
  reflectCoast(root.getObjectByName('neon-terrain'));
  root.add(sky.mesh);
  updatables.push((t) => sky.update(t));

  const reefs = karstRange([
    [-185,105,29,22],[-199,10,47,34],[-123,-85,23,29],[-154,-103,44,57],
    [60,-166,40,32],[105,-120,26,18],[90,152,29,27],[-52,166,30,37],
  ], 1361,{rock:'#203450',canopy:'#1f3554',haze:'#664979'});
  reflectCoast(reefs);
  root.add(reefs);

  // ---------------- 关键点 ----------------
  const P = {
    starport: { x: 24, z: 9.1 },
    relay: { x: 0, z: 19.0 },
    tower: { x: 0, z: -19.0 },
  };

  const city = buildCity(root, experiences, updatables, darkMetal, lightMetal);

  // ---------------- 磁浮环道（环形高架，420m 闭合，与模拟对齐） ----------------
  const maglev = { supports: [] };
  const trackMats = {};
  {
    const sim = createMaglevWorld();
    const halfWidth = sim.LANE_HALF * MAGLEV_SCALE;
    const loopCurve = maglevCurve();
    maglev.curve = loopCurve;
    // 主轨体（深色金属）
    const railMat = alloy('#425671', [28, 2]);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 160, 0.46, 10, true), railMat);
    rail.castShadow = true;
    root.add(rail);
    // 双侧导轨（细管，沿法线偏移）
    const trackG = new THREE.Group();
    const frames = 336;
    const railPtsL = [], railPtsR = [], glowL = [], glowR = [];
    for (let i = 0; i < frames; i++) {
      const u = i / frames;
      const p = loopCurve.getPointAt(u);
      const t = loopCurve.getTangentAt(u);
      const side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
      const pl = p.clone().addScaledVector(side, -halfWidth).setY(p.y + 0.46);
      const pr = p.clone().addScaledVector(side, halfWidth).setY(p.y + 0.46);
      railPtsL.push(pl); railPtsR.push(pr);
      const gl = pl.clone().setY(p.y + 0.59);
      const gr = pr.clone().setY(p.y + 0.59);
      glowL.push(gl); glowR.push(gr);
    }
    for (const list of [railPtsL, railPtsR]) {
      const c = new THREE.CatmullRomCurve3(list, true);
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, frames, 0.09, 6, true), M('#9ad8f0', { roughness: 0.3, metalness: 0.7 }));
      trackG.add(m);
    }
    const glowMatL = uniqueMat('#ffffff', { emissive: CYAN, emissiveIntensity: 1.8, roughness: 0.3 });
    const glowMatR = uniqueMat('#ffffff', { emissive: MAGENTA, emissiveIntensity: 1.7, roughness: 0.3 });
    trackMats.glowL = glowMatL; trackMats.glowR = glowMatR;
    for (const [list, mat] of [[glowL, glowMatL], [glowR, glowMatR]]) {
      const c = new THREE.CatmullRomCurve3(list, true);
      trackG.add(new THREE.Mesh(new THREE.TubeGeometry(c, frames, 0.122, 6, true), mat));
    }
    // 铺满两根导轨之间的可驾驶区域，避免边线和加速带悬空。
    const deck = new THREE.BufferGeometry();
    const triangles = [], deckUV = [];
    for (let i = 0; i < frames; i++) {
      const j = (i + 1) % frames;
      const a = i / frames, b = (i + 1) / frames;
      deckUV.push(0,a, 1,a, 0,b, 1,a, 1,b, 0,b);
      triangles.push(railPtsL[i], railPtsR[i], railPtsL[j], railPtsR[i], railPtsR[j], railPtsL[j]);
    }
    deck.setFromPoints(triangles);
    deck.setAttribute('uv', new THREE.Float32BufferAttribute(deckUV, 2));
    deck.computeVertexNormals();
    trackG.add(new THREE.Mesh(deck, guideway()));
    // 枕木（沿轨道分布的横梁）
    for (let i = 0; i < 72; i++) {
      const u = i / 72 + 0.5 / 72;
      const p = loopCurve.getPointAt(u);
      const t = loopCurve.getTangentAt(u);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(6.36, 0.24, 0.42), M('#31475e', { roughness: 0.4, metalness: 0.6 }));
      tie.position.copy(p).add(new THREE.Vector3(0, 0.18, 0));
      tie.rotation.y = Math.atan2(t.x, t.z);
      trackG.add(tie);
    }
    bakeStatic(trackG);
    reflectCoast(trackG);
    root.add(trackG);
    // All 28 piers are sampled on the same varying-height curve as the deck.
    const piers = new THREE.Group();
    for (let i = 0; i < 28; i++) {
      const u=(i+.5)/28;
      const p=loopCurve.getPointAt(u), t=loopCurve.getTangentAt(u);
      const baseY=h(p.x,p.z)-.45, height=p.y-baseY-.27;
      const pillar=new THREE.Group();
      pillar.position.set(p.x,baseY,p.z);
      pillar.rotation.y=Math.atan2(t.x,t.z);
      const pier = model('GuidePier');
      if (pier) {
        pier.scale.y = height / 8;
        pillar.add(pier);
      } else {
        const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.59,.89,height,10),darkMetal);
        shaft.position.y=height/2;
        pillar.add(shaft);
        for(const side of [-1,1]){
          pillar.add(cylBetween(new THREE.Vector3(0,height-2.7,0),
            new THREE.Vector3(side*2.84,height+.57,0),.18,.36,darkMetal));
        }
        const lamp = i % 2 ? glowMatL : glowMatR;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(.79,.81,.24,10), lamp);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(.16, height * .64, .23), lamp);
        strip.position.set(-.73, height * .49, 0);
        pillar.add(strip);
        band.position.y=height-1.26;
        pillar.add(band);
      }
      piers.add(pillar);
      maglev.supports.push({t:'c',x:p.x,z:p.z,r:.9});
    }
    bakeStatic(piers);
    reflectCoast(piers);
    root.add(piers);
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
      pad.rotation.set(-Math.asin(t.y), Math.atan2(t.x,t.z), 0, 'YXZ');
      const plate = new THREE.Mesh(new THREE.BoxGeometry(padWidth, 0.08, 4.2), padMat);
      pad.add(plate);
      for (const dz of [-1.24, 0, 1.24]) {
        const ch = new THREE.Mesh(new THREE.BoxGeometry(padWidth * 0.82, 0.04, 0.17), stripeMat);
        ch.position.set(0, 0.06, dz);
        pad.add(ch);
      }
      root.add(pad);
    }
    // Glass transfer gallery from the east shore to the start gantry.
    const link = new THREE.Group();
    const from = new THREE.Vector3(51,1.38,8), to = loopCurve.getPointAt(0);
    for (const dx of [-1,1]) {
      const a=from.clone(), b=to.clone(); a.x+=dx; b.x+=dx;
      link.add(cylBetween(a,b,.15,.15,lightMetal));
      a.y+=1.15; b.y+=1.15;
      link.add(cylBetween(a,b,.055,.055,glowMatL));
    }
    for(let j=0;j<22;j++){
      const tread=new THREE.Mesh(new THREE.BoxGeometry(2.28,.33,.62),darkMetal);
      tread.position.copy(from).lerp(to,j/22); link.add(tread);
    }
    bakeStatic(link); root.add(link);
    // Three-car express. Each vehicle follows its own point on the viaduct.
    const express = new THREE.Group();
    express.name = 'neon-express';
    const front = new THREE.Vector3();
    for (let i = 0; i < 3; i++) {
      express.add(expressCar(i, lightMetal, darkMetal, i === 2 ? glowMatR : glowMatL));
    }
    const headlights = new THREE.PointLight('#8fe5ff', 11, 7, 2);
    headlights.position.set(0,1.33,4.73);
    express.children[0].add(headlights);
    maglev.express=express;
    reflectCoast(express);
    root.add(express);
    let startTime;
    updatables.push(t=>{
      startTime ??= t;
      if (!express.visible) return;
      for(const [i,car] of express.children.entries()){
        const u = (((t-startTime)*19-i*9.3)/sim.LENGTH+1.135)%1;
        loopCurve.getPointAt(u,car.position);
        // Track coordinates are local to the island, even after the world shifts.
        loopCurve.getTangentAt(u, front);
        car.rotation.set(-Math.asin(front.y), Math.atan2(front.x, front.z), 0, 'YXZ');
      }
    });
    // 起终点门架（位于曲线 u=0 处）
    {
      const p0 = loopCurve.getPointAt(0);
      const t0 = loopCurve.getTangentAt(0);
      const gate = new THREE.Group();
      gate.position.copy(p0);
      gate.rotation.y = Math.atan2(t0.x, t0.z);
      for (const sx of [-3.55, 3.55]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.32), M('#2c425a', { roughness: 0.4, metalness: 0.6 }));
        post.position.set(sx, 2.3, 0);
        gate.add(post);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.2, 0.36), glowMatL);
        strip.position.set(sx * 0.86, 2.3, 0);
        gate.add(strip);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.7, 0.4), M('#20344c', { roughness: 0.4, metalness: 0.6 }));
      lintel.position.y = 4.75;
      gate.add(lintel);
      const signTex = makeLabelTexture('磁浮环道', { bg: '#0d1f33', fg: '#7ff4ff', sub: 'MAGLEV LOOP · 420 m', icon: '🏎', w: 640, h: 150, border: MAGENTA });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.82), new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, roughness: 0.4, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.35 }));
      sign.position.set(0, 4.78, 0.22);
      gate.add(sign);
      const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.z = -0.22; gate.add(sign2);
      bakeStatic(gate);
      root.add(gate);
    }
  }

  let starportDeck;
  // ---------------- 星港大厅与全息导览 ----------------
  {
    const cx = P.starport.x, cz = P.starport.z;
    const baseY = Math.max(h(cx, cz), 1.2);
    const g = new THREE.Group();
    g.position.set(cx, baseY, cz);
    const metal = lightMetal;
    const floorTex = neonPanelTexture('starportFloor', { base: '#14273c', line: '#27506e', glow: '#2ce8ff', glow2: '#ff5ad8', grid: 8 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.4, metalness: 0.45 });
    const glowCyan = uniqueMat('#7fcbd9', { emissive: CYAN, emissiveIntensity: 0.62, roughness: 0.3 });
    const glowPink = uniqueMat('#ffb8db', { emissive: MAGENTA, emissiveIntensity: 0.56, roughness: 0.3 });

    // 星港甲板覆盖整个大厅，内圈灯带标出中央广场
    const deck = new THREE.Mesh(new THREE.CircleGeometry(5.3, 44), floorMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 0.34;
    deck.receiveShadow = true;
    g.add(deck);
    starportDeck = { group: g, mesh: deck, material: 'metal' };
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
    // 同一坡度的夹胶天窗和径向压条，两端都落在内外圈梁上。
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 5.35, 0.52, 48, 1, true), glass);
    canopy.position.y = 4.46;
    g.add(canopy);
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12 + Math.PI / 8;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(1.45, 0.52), 0.088, i % 3 ? 0.055 : 0.15), i % 3 ? darkMetal : metal);
      rib.position.set(Math.cos(a) * 4.625, 4.46, Math.sin(a) * 4.625);
      rib.rotation.set(0, -a, -Math.atan2(0.52, 1.45), 'YXZ');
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
    experiences.neon_starport = starportGuide(g, disc, updatables);
    root.add(g);
    // 导览机器人（在环廊上缓慢巡游）
    const bots = [];
    for (let i = 0; i < 3; i++) {
      const bot = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lightMetal);
      bot.add(body);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 5, 18), glowPink);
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
      glowCyan.emissiveIntensity = 0.58 + 0.12 * Math.sin(t * 1.6 + 0.7);
    });
  }

  // ---------------- 全息中继站（南侧：高塔 + 多重全息环 + 数据屏 + 环形广场） ----------------
  {
    const x = P.relay.x, z = P.relay.z;
    const baseY = h(x, z);
    const g = new THREE.Group();
    g.position.set(x, baseY - 0.2, z);
    const floorTex = neonPanelTexture('relayFloor', { base: '#122436', line: '#234a68', glow: '#5ff0ff', glow2: '#ff6ad8', grid: 10 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.45 });
    // 广场地面（两层同心圆）
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.15, 0.34, 36), floorMat);
    plaza.position.y = 0.17;
    plaza.receiveShadow = true;
    g.add(plaza);
    const plazaRim = new THREE.Mesh(new THREE.TorusGeometry(4.9, 0.12, 6, 44), uniqueMat('#95cbd6', { emissive: CYAN, emissiveIntensity: 0.68, roughness: 0.3 }));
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
    // 塔筒接缝随各段直径收分；发射平台由四根外撑承托。
    for (const [y, radius] of [[2.4, 1.1], [3.8, 0.915], [4.8, 0.78], [6.6, 0.58], [7.95, 0.46]]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.02, 0.11, 16), y < 4.8 ? lightMetal : darkMetal);
      band.position.y = y;
      g.add(band);
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (i / 2 + 0.25), u = Math.cos(a), v = Math.sin(a);
      g.add(cylBetween(new THREE.Vector3(u * 1.97, 1.2, v * 1.97), new THREE.Vector3(u * 0.73, 4.79, v * 0.73), 0.089, 0.17, lightMetal));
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
      const display = makeLabelTexture(['HOLO RELAY', 'DATA LINK', 'ORBIT MAP', 'ONLINE'][i], { bg: '#071626', fg: i % 2 ? '#7ff4ff' : '#ffb0f0', sub: 'SYS · 24H', w: 384, h: 180, icon: ['🌐', '📡', '🛰', '⚡'][i], border: i % 2 ? '#7ff4ff' : '#ff8ae8' });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), uniqueMat('#ffffff', { map: display, emissiveMap: display,
        emissive: '#ffffff', emissiveIntensity: 0.56, roughness: 0.4, side: THREE.DoubleSide }));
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
    g.add(cylBetween(new THREE.Vector3(0, 8.17, 0), dish.position, 0.075, 0.1, darkMetal));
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
    const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.09, 6, 40), uniqueMat('#95cbd6', { emissive: CYAN, emissiveIntensity: 0.68, roughness: 0.3 }));
    rimGlow.rotation.x = Math.PI / 2;
    rimGlow.position.y = 0.62;
    g.add(rimGlow);
    // 斜撑从独立柱脚接到筒体加强环，南侧留给观景舱。
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const u = Math.cos(a), v = Math.sin(a);
      const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.42, 8), lightMetal);
      shoe.position.set(u * 3.14, 0.8, v * 3.14);
      g.add(shoe);
      g.add(cylBetween(shoe.position, new THREE.Vector3(u * 1.9, 7, v * 1.9), 0.16, 0.26, darkMetal));
    }
    // 塔身（下粗上细，带平台环）
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 21, 16), alloy('#acbac8', [8, 14]));
    shaft.position.y = 11.5; shaft.castShadow = true;
    g.add(shaft);
    // 底部收口
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.0, 1.2, 16), darkMetal);
    collar.position.y = 1.0;
    g.add(collar);
    // 筒身分段法兰和竖缝均随变截面收分。
    const radiusAt = y => 2.2 - (y - 1) / 21;
    const ringMats = [];
    for (let i = 0; i < 6; i++) {
      const y = 3.8 + i * 3.2, r = radiusAt(y);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.098, r + 0.13, 0.25, 32), darkMetal);
      collar.position.y = y;
      g.add(collar);
      const col = i % 2 ? CYAN : MAGENTA;
      const mat = uniqueMat(col, { emissive: col, emissiveIntensity: 0.56, roughness: 0.3 });
      ringMats.push(mat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.121, 0.03, 5, 32), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      g.add(ring);
    }
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const at = y => new THREE.Vector3(Math.cos(a) * radiusAt(y), y, Math.sin(a) * radiusAt(y));
      const width = i % 2 ? 0.025 : 0.066;
      g.add(cylBetween(at(1.5), at(21.9), width, width, darkMetal, 5));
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
      ringMats.forEach((m, i) => { m.emissiveIntensity = 0.54 + 0.17 * Math.sin(t * 1.8 + i * 0.7); });
      for (const f of floaters) {
        const a = f.userData.a + t * 0.3;
        f.position.set(x + Math.cos(a) * f.userData.r, f.userData.y + Math.sin(t * 1.2 + f.userData.ph) * 0.9, z + Math.sin(a) * f.userData.r);
      }
      towerLight.intensity = 1.2 + 0.3 * Math.sin(t * 2.0);
    });
  }

  {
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
      const rr = 30.2 + (i % 2) * 1.6;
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

  // 动画：轨道灯带/加速带/信号灯呼吸
  updatables.push((t) => {
    if (trackMats.glowL) trackMats.glowL.emissiveIntensity = 1.5 + 0.4 * Math.sin(t * 2.0);
    if (trackMats.glowR) trackMats.glowR.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 1.7 + 1);
    if (trackMats.pad) trackMats.pad.emissiveIntensity = 1.4 + 0.5 * Math.sin(t * 3.0);
  });

  const harbor = buildHarbor(root, harborProjects, experiences, updatables, darkMetal, lightMetal);
  const outer = buildSpaceport(root, experiences, updatables, darkMetal, lightMetal);
  const projects = META.zones.flatMap(zone => zone.projects.map(p => {
    const district = city.entrances.find(entry => entry.key === p.key);
    const signAt = district?.signAt ?? p.signAt ?? harbor.signAt[p.key] ??
      (zone.id === 'aerospace' ? {x:p.x,z:1.6} : undefined);
    return {...p, signAt, bg:'#102c4a', fg:'#ffffff', ring:p.color ??
      (p.key === 'maglev' || p.key === 'neon_holo' ? MAGENTA : p.key === 'neon_crane' ? AMBER : CYAN)};
  }));

  return {
    id: 'neon', root, updatables, spawn: SPAWN,
    projects, experiences, markerHeight: city.markerHeight, syncProgress: city.syncProgress, firstClear: city.firstClear,
    walkDecks: [city.deck, city.promenade, starportDeck, ...harbor.walkDecks],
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
      ...maglev.supports,
      ...city.colliders,
      ...harbor.colliders, ...outer,
    ],
    env: {
      sunColor: '#ffd1ac', sunIntensity: 3.2, sunDir: [0.52, 0.55, -0.35], bloom: .16, aerosol: .00115,
      hemiSky: '#b8ddff', hemiGround: '#6273a8', hemiIntensity: .74,
      fogColor: '#575995', fogDensity: .00195, exposure: .94,
    },
    sport: { kind: 'maglev', maglev },
    snapshots: () => ({}),
  };
}
