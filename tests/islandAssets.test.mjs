import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { batchModels, model, registerModels } from '../src/shared/island-kit/library.js';
import { bakeStatic } from '../src/shared/island-kit/kit.js';
import { inlay } from '../src/shared/island-kit/loft.js';
import { stand, visitorModel } from '../src/shared/island-kit/visitorModel.js';
import { finishModels, profile } from '../src/shared/core/profiles.js';
import { FACILITY_SPOTS, createServiceFacilities } from '../src/shared/world/facilities.js';
import { LAYOUT } from '../src/islands/coral/layout.js';
import { height as neonHeight } from '../src/islands/neon/terrain.js';

const names = {
  coral: ['MarinaPost', 'ShellArch', 'PierLight'],
  emerald: ['TrailLantern', 'Crag0', 'Crag1', 'Crag2'],
  cloudveil: ['RiverSeal', 'LotusPost', 'LanternFrame'],
  dream: ['RoseWindow', 'FlyingRib', 'AetherRock0', 'AetherRock1'],
  neon: ['Reactor', 'GuidePier', 'Crown'],
};
async function parseIsland(id) {
  const data = await readFile(new URL('../public/models/' + id + '.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  registerModels(scene);
  return scene;
}

for (const [id, expected] of Object.entries(names)) {
  test(id + ' 模型均可解析，保留顶点色、UV、法线和有效索引', async () => {
    const scene = await parseIsland(id);
    assert.deepEqual(scene.children.map(o => o.name).sort(), [...expected].sort());
    for (const key of expected) {
      const root = model(key);
      assert.equal(root.userData.prefab, key);
      assert.notEqual(root, model(key));
      assert.ok(!new T.Box3().setFromObject(root).isEmpty());
      root.traverse(o => {
        if (!o.isMesh) return;
        assert.ok(o.material.vertexColors && o.material.isMeshStandardMaterial);
        const g = o.geometry, n = g.attributes.position.count;
        for (const kind of ['position','normal','color','uv']) {
          const attr = g.attributes[kind];
          assert.equal(attr.count, n);
          assert.ok(attr.array.every(Number.isFinite));
        }
        assert.ok(g.index.count > 0 && g.index.count % 3 === 0);
        assert.ok(g.index.array.every(i => i < n));
      });
    }
    if (id === 'emerald') {
      assert.notDeepEqual(model('Crag0').geometry.attributes.position.array, model('Crag1').geometry.attributes.position.array);
    }
  });
}

test('批处理保留父级坐标、材质和活动节点', async () => {
  await parseIsland('coral');
  const root = new T.Group(), fixed = new T.Group(), hinge = new T.Group();
  root.position.set(81,15,-60);
  root.rotation.y = .7;
  fixed.rotation.z = -.73;
  root.add(fixed,hinge);
  const copies = Array.from({length:3}, () => model('MarinaPost'));
  copies.forEach((o,i) => {
    o.position.set(i*6, 2, -4);
    o.scale.setScalar(i+1);
    (i === 2 ? hinge : fixed).add(o);
  });
  root.updateMatrixWorld(true);
  const before = copies.map(o => o.children[0].matrixWorld.clone());
  batchModels(root, new Set([hinge]));
  assert.equal(hinge.children[0], copies[2]);
  const batches = root.children.filter(o => o.isInstancedMesh);
  assert.equal(batches.length, 2);
  const batch = batches.find(o => o.geometry === copies[0].children[0].geometry);
  assert.equal(batch.count, 2);
  assert.equal(batch.material, copies[0].children[0].material);
  for (let i=0; i<2; i++) {
    const world = new T.Matrix4();
    batch.getMatrixAt(i, world);
    world.premultiply(root.matrixWorld);
    assert.ok(world.elements.every((v,k) => Math.abs(v-before[i].elements[k]) < 1e-5));
  }
});

test('倒角保持甲板宽高和深度，所有面朝外且每条边闭合', () => {
  const g = new T.BoxGeometry(4.5,.21,2);
  const deck = new T.Mesh(g,new T.MeshStandardMaterial());
  finishModels(deck);
  const {attributes,index,parameters} = deck.geometry;
  assert.deepEqual(parameters, g.parameters);
  assert.equal(index.count,44*3);
  assert.equal(g.index.count,36);
  const edges = new Map();
  const at = i => new T.Vector3().fromBufferAttribute(attributes.position, i);
  for (let i=0; i<index.count; i+=3) {
    const tri = Array.from(index.array.slice(i,i+3));
    const [a,b,c] = tri.map(at);
    assert.ok(b.sub(a).cross(c.sub(a)).dot(a) > 0);
    tri.forEach((j,k) => {
      const key = [j,tri[(k+1)%3]].sort().join('-');
      edges.set(key,(edges.get(key)||0)+1);
    });
  }
  assert.ok([...edges.values()].every(n => n === 2));
  assert.equal(profile(deck),deck.geometry);
});

test('圆柱避开变形和自定义 UV，混合几何合并后保留索引', () => {
  const mat = new T.MeshStandardMaterial();
  const cyl = () => new T.Mesh(new T.CylinderGeometry(.21,.29,1.5,12),mat);
  const bent = cyl(), tile = cyl(), shaft = cyl();
  bent.geometry.attributes.position.setY(6,.69);
  tile.geometry.attributes.uv.setX(3,.61);
  assert.equal(profile(bent),bent.geometry);
  assert.equal(profile(tile),tile.geometry);
  assert.notEqual(profile(shaft),shaft.geometry);
  const root = new T.Group();
  root.add(shaft,new T.Mesh(new T.IcosahedronGeometry(), mat));
  const [merged] = bakeStatic(root);
  assert.equal(root.children.length,1);
  assert.ok(merged.geometry.index.count > merged.geometry.attributes.position.count);
});

test('车船嵌线与两侧曲面平行，跨越所有截面', () => {
  for (const side of [-1,1]) {
    const { position, normal } = inlay([[-3,1,.42,.23],[0,1,.71,.35],[3,1,.39,.49]],.71,
      [[-2,-.3,.15],[1,-.41,.32],[2,-.33,.11]],side).attributes;
    assert.equal(position.count,20);
    for (let i=0;i<position.count;i++) {
      assert.ok(normal.getX(i)*side > 0);
      assert.ok(position.getX(i)*side > 0);
    }
  }
});

test('远景人物保留身高与落脚点，三角形数低于近景的一半', () => {
  for(let i=0;i<5;i++) {
    const specs = [i,'#313254','#dfb09e','#1a255c','#f4ac23',false];
    const [near,far] = [false,true].map(distant => {
      const v = visitorModel(...specs,distant);
      const {group} = stand(v,new T.MeshStandardMaterial());
      const box = new T.Box3().setFromObject(group);
      const count = v.body.index.count + 2 * (v.leg.index.count + v.arm.index.count);
      return { box, count };
    });
    assert.ok(far.count < .5*near.count);
    assert.ok(Math.abs(far.box.min.y) < .001);
    assert.ok(Math.abs(far.box.max.y-near.box.max.y)<.03);
  }
});

test('珊瑚湾帐篷避让酒店，霓虹服务建筑和交互点全部位于陆地上', () => {
  const h = FACILITY_SPOTS.coral.hotel;
  for (const [x,z] of LAYOUT.paths.west) {
    assert.ok(Math.hypot(Math.max(0,Math.abs(x-h.x)-2.25),Math.max(0,Math.abs(z-h.z)-1.85)) > 1.4);
  }
  for (const s of LAYOUT.stalls.filter(o => o.type === 'tent')) {
    assert.ok(Math.hypot(Math.max(0,Math.abs(s.x-h.x)-2.25),Math.max(0,Math.abs(s.z-h.z)-1.85)) > 2.45);
  }
  const {colliders,services} = createServiceFacilities({islandId:'neon',heightAt:neonHeight});
  for (const {x,z,hx,hz} of colliders)
    for (const i of [-1,1]) for (const j of [-1,1]) assert.ok(neonHeight(x+hx*i,z+hz*j) > .7);
  for (const {x,z} of services) assert.ok(neonHeight(x,z) > .7);
});
