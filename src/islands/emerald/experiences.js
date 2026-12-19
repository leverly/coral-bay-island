import * as THREE from 'three';
import { M, bakeStatic } from '../../shared/island-kit/kit.js';

const ease = THREE.MathUtils.smoothstep;
const TAU = Math.PI * 2;

function mesh(parent, geometry, material, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// 折面长叶，叶脊与叶缘分开受光；随池沿和板根一起烘焙。
export function plantUnderstory(group, clumps) {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, -.13, .38, .34, 0, .45, .34, .13, .38, .34,
    -.10, .46, .68, 0, .52, .68, .10, .46, .68, 0, .27, 1,
  ], 3));
  blade.setIndex([0,1,2, 0,2,3, 1,4,2, 2,4,5, 2,5,3, 3,5,6, 4,7,5, 5,7,6]);
  blade.computeVertexNormals();
  const colors = ['#256a43', '#4a963f', '#8abd51'].map(c => M(c, { side: THREE.DoubleSide, flatShading: true }));
  clumps.forEach(([x, y, z], k) => {
    for (let i = 0; i < 11; i++) {
      const leaf = mesh(group, blade, colors[i % 3], x, y, z);
      leaf.rotation.set(-.04 * i, k + i * 2.4, 0, 'YXZ');
      leaf.scale.setScalar(.95 - i * .042);
    }
  });
}

// 所有活动部件由岛持有，退出只需复位；重进不再分配几何或材质。
export function springExperience(pool, waterY) {
  const touch = new THREE.Group();
  touch.position.set(0, waterY, .48);
  touch.visible = false;
  pool.add(touch);
  const hand = new THREE.Group();
  touch.add(hand);
  const skin = M('#d99a6f');
  const palm = mesh(hand, new THREE.SphereGeometry(.09, 12, 8), skin, .04, .07, .18);
  palm.scale.set(1, .48, 1.35);
  for (let i = 0; i < 4; i++) {
    const finger = mesh(hand, new THREE.CapsuleGeometry(.021, .11 - i * .014, 3, 7), skin, i * .043, .037 + i * .014, .068 + .018 * i);
    finger.rotation.x = 1.18;
  }
  mesh(hand, new THREE.CapsuleGeometry(.026, .098, 3, 7), skin, -.05, .063, .15).rotation.set(1.23, 0, -.56);
  const cuff = mesh(hand, new THREE.CylinderGeometry(.082, .145, .85, 14), M('#126d68'), .04, .146, .68);
  cuff.rotation.x = -1.75;
  mesh(hand, new THREE.TorusGeometry(.084, .011, 6, 18), M('#f5c879'), .04, .079, .28).rotation.x = -.18;
  hand.rotation.y = .68;
  bakeStatic(hand);
  const waves = Array.from({ length: 4 }, (_, i) => {
    const wave = mesh(touch, new THREE.RingGeometry(.967, 1, 72), new THREE.MeshBasicMaterial({
      color: i % 2 ? '#95ffec' : '#f6ffff', transparent: true, depthWrite: false,
    }), 0, .013, 0);
    wave.rotation.x = -Math.PI / 2;
    wave.renderOrder = 3;
    return wave;
  });
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(.014, 6, 4), M('#c8ffff', { roughness: .12 }), 18);
  touch.add(drops);
  const droplet = new THREE.Object3D();
  return () => {
    let start = Infinity, sounded = false;
    return {
      hint: '俯身轻触泉水',
      update({ action, t, eye, target, cue }) {
        if (action && t < start) start = t;
        const s = t - start, lean = ease(s, 0, .8) - ease(s, 2.1, 3.4);
        eye.set(.12, 1.12 - .38 * lean, 1.88 - .36 * lean).add(pool.position);
        target.set(.09, waterY + .46 - .42 * lean, -.56 + .97 * lean).add(pool.position);
        touch.visible = s >= 0;
        if (!touch.visible) return false;
        const reach = ease(s, .15, .88) - ease(s, 1.24, 2.02);
        hand.position.set(.58 * (1 - reach), .22 * (1 - reach), 1.16 * (1 - reach));
        hand.visible = reach > 0;
        const age = s - .82;
        if (age >= 0 && !sounded) { sounded = true; cue('water'); }
        waves.forEach((wave, i) => {
          const u = ease(age - i * .21, 0, 2.05);
          wave.scale.setScalar(.025 + u * 1.36);
          wave.material.opacity = u > 0 ? .92 * (1 - u) : 0;
        });
        drops.visible = age >= 0 && age < .64;
        if (drops.visible) {
          for (let i = 0; i < drops.count; i++) {
            const u = Math.min(1, age / (.36 + i % 5 * .07)), r = (.28 + i % 4 * .09) * u;
            droplet.position.set(Math.sin(i * 2.4) * r, (.36 + i % 5 * .17) * u * (1 - u), Math.cos(i * 2.4) * r);
            droplet.scale.set(1, 1.65, 1).multiplyScalar(1 - u);
            droplet.updateMatrix(); drops.setMatrixAt(i, droplet.matrix);
          }
          drops.instanceMatrix.needsUpdate = true;
          drops.boundingSphere = null;
        }
        return s >= 3.65;
      },
      stop() { touch.visible = false; },
    };
  };
}

export function canopyExperience(tree, deckY, radius, wood, heightAt) {
  // 沿护栏缺口外侧垂直提升，过甲板后再向内迈步。
  const axis = new THREE.Group();
  axis.rotation.y = Math.PI / 2 - 2.3;
  tree.add(axis);
  const r = radius + .76;
  const origin = new THREE.Vector3(0, 0, r).applyQuaternion(axis.quaternion).add(tree.position);
  const floor = heightAt(origin.x, origin.z) - origin.y + .18;
  const basket = new THREE.Group();
  axis.add(basket);
  basket.position.set(0, floor, r);
  mesh(basket, new THREE.BoxGeometry(1.86, .16, 1.5), wood, 0, -.08, 0);
  const rope = M('#a88149');
  for (const x of [-.86, .86]) {
    mesh(axis, new THREE.CylinderGeometry(.042, .042, 8.2, 8), rope, x, 4.1, r);
    for (const z of [-.58, .58]) mesh(basket, new THREE.CylinderGeometry(.05, .06, .84, 8), wood, x, .42, z);
    mesh(basket, new THREE.BoxGeometry(.11, .1, 1.35), wood, x, .85, 0);
  }
  mesh(axis, new THREE.BoxGeometry(2.2, .16, .22), wood, 0, 8.1, r);
  bakeStatic(basket);
  return () => {
    let start = Infinity, docked = false;
    return {
      hint: '拉绳升至树冠，远眺海岸',
      update({ t, action, eye, target, cue }) {
        if (action && t < start) { start = t; cue('air'); }
        const s = t - start, lift = ease(s, 0, 3.35), step = ease(s, 3.4, 4.55);
        basket.position.y = THREE.MathUtils.lerp(floor, deckY, lift);
        eye.set(0, basket.position.y + 1.48 + .055 * Math.sin(step * TAU), r - step * 1.64)
          .applyQuaternion(axis.quaternion).add(tree.position);
        const sweep = ease(s, 1.25, 5.05);
        target.set(5 - sweep * 1.2, 1.15 - sweep * 2.35, .52 + 6.4 * sweep).add(eye);
        if (!docked && s >= 3.35) { docked = true; cue('chime'); }
        return s >= 8.1;
      },
      stop() { basket.position.y = floor; },
    };
  };
}

export function craterExperience(board, deckY, lava) {
  const jet = new THREE.Group();
  jet.position.copy(lava.position);
  jet.visible = false;
  lava.parent.add(jet);
  const sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial(), 108);
  const glow = new THREE.PointLight('#ff7223', 0, 9);
  jet.add(glow, sparks);
  const rock = new THREE.Object3D();
  const colors = [0xff4b14, 0xffb534, 0xffed99].map(c => new THREE.Color(c));
  for (let i = 0; i < sparks.count; i++) sparks.setColorAt(i, colors[i % 3]);
  return () => {
    let start = Infinity, burst = false;
    return {
      hint: '探身观察岩浆喷发',
      update({ t, action, eye, target, cue }) {
        if (action && t < start) { start = t; cue('rumble'); }
        const s = t - start, rise = ease(s, .58, 1.74) - ease(s, 3.18, 4.98);
        eye.set(-.07, deckY + 1.72, .09 - .4 * ease(s, 0, .8)).applyQuaternion(board.quaternion).add(board.position);
        target.copy(lava.position);
        target.y += .31 + rise * 2.55;
        jet.visible = s >= 0;
        if (!jet.visible) return false;
        if (s >= .76 && !burst) { burst = true; cue('fire'); }
        glow.position.y = .4 + rise * 1.3;
        glow.intensity = (ease(s, 0, .82) - ease(s, 3, 4.55)) * (22 + 4 * Math.sin(s * 21));
        for (let i = 0; i < sparks.count; i++) {
          const u = THREE.MathUtils.clamp((s - .76 - (i % 27) * .073) / (1.36 + (i % 7) * .114), 0, 1);
          const radius = (.1 + u) * (1 + i % 8 * .24), a = i * 2.4;
          rock.position.set(Math.cos(a) * radius, (9 + i % 7 * 1.9) * u * (1 - u), Math.sin(a) * radius);
          rock.rotation.set(u * 4, a, u * 3);
          rock.scale.set(1, 1.68, 1).multiplyScalar((.034 + i % 5 * .02) * Math.min(1, 12 * u, 12 * (1 - u)));
          rock.updateMatrix(); sparks.setMatrixAt(i, rock.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
        sparks.boundingSphere = null;
        return s >= 5.65;
      },
      stop() { jet.visible = false; glow.intensity = 0; },
    };
  };
}

/** 峡谷激流漂流：沿共享河流采样路径推进，急弯、落差和白沫由同一条曲线驱动。 */
export function raftingExperience({ raft, path, yAt, origin }) {
  const wake = new THREE.Group();
  const wakeMat = new THREE.MeshBasicMaterial({ color: '#d9fff7', transparent: true, opacity: .7, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const ring = mesh(wake, new THREE.RingGeometry(.24, .29, 24), wakeMat, 0, .02, .35 + i * .26);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(.8 + i * .18);
  }
  raft.add(wake);
  const startPos = raft.position.clone();
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  return () => {
    let start = Infinity;
    let lastCue = -1;
    return {
      hint: '按 E 下水，A/D 修正航向，W/S 感受激流节奏',
      update({ t, action, eye, target, cue, left, right, up, down }) {
        if (action && t < start) { start = t; cue('water'); }
        const s = t - start;
        const p = THREE.MathUtils.clamp(s / 10.2, 0, 1);
        const eased = p * p * (3 - 2 * p);
        const f = eased * (path.length - 1);
        const i = Math.min(path.length - 2, Math.floor(f));
        const u = f - i;
        const a = path[i], b = path[i + 1];
        const x = THREE.MathUtils.lerp(a[0], b[0], u);
        const z = THREE.MathUtils.lerp(a[1], b[1], u);
        const bob = s >= 0 ? Math.sin(s * 7.4) * .07 : 0;
        const y = yAt(x, z) + .36 + bob;
        point.set(x - origin.x, y - origin.y, z - origin.z);
        raft.position.copy(point);
        tangent.set(b[0] - a[0], 0, b[1] - a[1]).normalize();
        const steer = Number(right) - Number(left);
        raft.rotation.set(-.08 * Math.sin(s * 4.2) - .05 * (Number(up) - Number(down)), Math.atan2(tangent.x, tangent.z) + steer * .16, .1 * Math.sin(s * 5.6) + steer * .08);
        wake.position.z = .35 + Math.sin(s * 4.2) * .06;
        wake.scale.setScalar(.8 + p * .9);
        if (s > 0 && Math.floor(s / 2.3) !== lastCue) {
          lastCue = Math.floor(s / 2.3);
          cue(lastCue % 2 ? 'air' : 'water');
        }
        eye.set(x - tangent.x * 1.05, y + .88, z - tangent.z * 1.05);
        target.set(x + tangent.x * 3.1, y + .08, z + tangent.z * 3.1);
        return s >= 10.2;
      },
      stop() { raft.position.copy(startPos); raft.rotation.set(0, 0, 0); wake.scale.setScalar(.8); },
    };
  };
}
