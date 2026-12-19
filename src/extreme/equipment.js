import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bakeStatic } from '../shared/island-kit/kit.js';

// 器械固定在运动方向上，而不是屏幕上。转头时能看到侧边结构，正前方给轨迹留空。
export function createEquipment(key) {
  const rig = new THREE.Group();
  rig.name = `${key}-equipment`;
  rig.visible = false;
  const alloy = new THREE.MeshStandardMaterial({ color: 0xaab9c3, metalness: 0.74, roughness: 0.29 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x192533, roughness: 0.74 });
  const shell = new THREE.MeshStandardMaterial({ color: 0x263955, roughness: 0.31, metalness: 0.42 });
  const trim = new THREE.MeshStandardMaterial({ color: key === 'skyglider' ? 0x9984f7 : 0xff9d35, roughness: 0.47 });
  const light = new THREE.MeshBasicMaterial({ color: 0x5fffee });
  function part(geometry, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    rig.add(m);
    return m;
  }
  function box(x, y, z, w, h, d, mat, radius = 0.006) {
    return part(new RoundedBoxGeometry(w, h, d, 2, radius), mat, x, y, z);
  }
  function tube(radius, points, mat) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return part(new THREE.TubeGeometry(path, 16, radius, 10), mat);
  }
  let move;
  if (key === 'highline') {
    const wood = new THREE.MeshStandardMaterial({ color: 0xb37a42, roughness: 0.48 });
    tube(0.022, [[-2.6,-0.44,-0.62],[0,-0.33,-0.62],[2.6,-0.44,-0.62]], wood);
    for (const s of [-1, 1]) {
      tube(0.027, [[s*0.18,-0.333,-0.62],[s*0.46,-0.339,-0.62]], rubber);
      for (const x of [0.18, 0.21, 0.43, 0.46, 0.68, 0.72]) {
        part(new THREE.CylinderGeometry(0.028,0.028,0.012,16), trim, s*x, -0.33 - 0.02*x, -0.62).rotation.z = Math.PI / 2;
      }
    }
    move = run => { rig.rotateZ(run.tilt * 0.75); rig.position.y += 0.012 * Math.sin(run.s * 3); };
  } else if (key === 'zipline') {
    for (const s of [-1, 1]) {
      box(s*0.37, 0.29, -0.36, 0.046, 1.5, 0.011, rubber).rotation.z = s*0.3;
      box(s*0.37, 0.29, -0.352, 0.014, 1.5, 0.004, trim).rotation.z = s*0.3;
      const x = s * 0.415;
      tube(0.012, [[x,0.21,-0.37],[x-s*0.05,0.10,-0.39],[x,0.04,-0.40],[x+s*0.035,0.12,-0.38],[x,0.21,-0.37]], alloy);
      box(x,0.05,-0.405,0.08,0.04,0.036,trim);
      tube(0.024, [[x,0.05,-0.4],[x,-0.13,-0.48],[x*0.83,-0.24,-0.5]], rubber);
      const wing = new THREE.BufferGeometry();
      wing.setAttribute('position', new THREE.Float32BufferAttribute([
        s*.18,-.18,-.34, s*.38,-.12,-.72, s*.94,.02,-.84, s*.72,-.10,-.28,
      ], 3));
      wing.setIndex([0,1,2,0,2,3]); wing.computeVertexNormals();
      trim.side = THREE.DoubleSide; part(wing, trim);
    }
    move = (run, state, keys) => { rig.rotateZ(-state.bank * 0.45); trim.color.set(keys.down ? 0xff4936 : 0xff9d35); };
  } else if (key === 'skyglider') {
    for (const s of [-1, 1]) {
      // 双层翼膜与前缘包边，沿外侧向后收窄。
      const wing = new THREE.BufferGeometry();
      wing.setAttribute('position', new THREE.Float32BufferAttribute([
        s*0.19,-0.31,-0.09, s*0.33,-0.29,-0.51, s*0.82,-0.13,-0.63, s*0.77,-0.26,-0.05,
      ], 3));
      wing.setIndex([0,1,2,0,2,3]);
      wing.computeVertexNormals();
      trim.side = THREE.DoubleSide;
      part(wing, trim);
      tube(0.032, [[s*0.23,-0.35,-0.35],[s*0.33,-0.29,-0.51],[s*0.82,-0.13,-0.63]], shell);
      tube(0.006, [[s*0.32,-0.29,-0.5],[s*0.48,-0.235,-0.52],[s*0.81,-0.133,-0.585]], light);
    }
    move = run => { light.color.set(run.boosting ? 0xffcc5e : 0x70efff); rig.rotateX(run.y * 0.06); };
  } else {
    box(0,-0.49,-0.65,1.55,0.21,0.38,shell,0.07);
    box(0,-0.399,-0.68,0.48,0.11,0.16,rubber,0.04);
    for (let i = -5; i <= 5; i++) box(i*0.035,-0.348,-0.67,0.028,0.012,0.065,light);
    for (const s of [-1, 1]) {
      box(s*0.55,-0.345,-0.7,0.23,0.18,0.85,shell,0.06).rotation.x = -0.16;
      box(s*0.55,-0.251,-0.72,0.046,0.012,0.72,light).rotation.x = -0.16;
      tube(0.022, [[s*0.62,-0.32,-0.78],[s*0.7,0.07,-0.52],[s*0.57,0.55,-0.3]], alloy);
    }
    move = run => { light.color.set(run.heat > 0.8 ? 0xff4c38 : run.boostActive > 0 ? 0xffb42f : 0x5fffee); };
  }
  for (const m of bakeStatic(rig)) m.castShadow = false;
  return { rig, move };
}
