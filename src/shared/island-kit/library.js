import * as T from 'three';
import { applySurface } from '../core/realMaterials.js';

// One file per destination. A failed fetch leaves the procedural safety models usable.
const prototypes = new Map();
const loading = new Map();

export function registerModels(scene) {
  for (const root of scene.children) {
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const m = mesh.material;
      mesh.receiveShadow = true;
      // The paper shell casts the silhouette. Its thin brass ribs are below one shadow texel.
      mesh.castShadow = m.name !== 'lamp' && root.name !== 'LanternFrame';
      m.vertexColors = true;
      if (m.name === 'lamp' || m.name === 'gem') {
        // Emission uses the same vertex pigment as the base, including the baked recesses.
        m.emissive.setScalar(m.name === 'gem' ? .57 : 2.1);
        m.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;');
        };
      } else {
        const finishes = { stone: ['rock', .42], basalt: ['rock', .76], timber: ['wood', .72],
          alloy: ['metal', .32], enamel: ['metal', .14] };
        const [name, strength] = finishes[m.name];
        applySurface(m, name, { strength, repeat: m.name === 'basalt' ? [2, 2] : [1, 1] });
      }
    });
    root.userData.noBake = true;
    root.userData.prefab = root.name;
    prototypes.set(root.name, root);
  }
}

export function loadModels(id) {
  if (!loading.has(id)) {
    const task = import('three/addons/loaders/GLTFLoader.js')
      .then(({ GLTFLoader }) => new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/${id}.glb`))
      .then(asset => registerModels(asset.scene))
      .catch(error => {
        console.warn(`无法载入 ${id}.glb，使用基础模型`, error);
        loading.delete(id);
      });
    loading.set(id, task);
  }
  return loading.get(id);
}

export function hasModel(name) { return prototypes.has(name); }

export function model(name) {
  return prototypes.get(name)?.clone() ?? null;
}

// Only batch within a static parent. Never freeze a hinge, moving island or carriage to the world.
export function batchModels(root, except = new Set()) {
  const groups = new Map();
  function collect(o) {
    if (except.has(o)) return;
    const name = o.userData.prefab;
    if (name) {
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(o);
    } else if (!o.userData.noBake) {
      for (const child of o.children) collect(child);
    }
  }
  for (const child of root.children) collect(child);
  if (!groups.size) return;
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const local = new T.Matrix4();
  for (const [name, copies] of groups) {
    if (copies.length < 2) continue;
    const batches = new Map();
    copies.forEach((copy, i) => {
      copy.traverse(mesh => {
        if (!mesh.isMesh) return;
        if (!batches.has(mesh.geometry)) {
          const im = new T.InstancedMesh(mesh.geometry, mesh.material, copies.length);
          im.name = name + '-' + mesh.material.name;
          im.receiveShadow = true;
          im.castShadow = mesh.castShadow;
          batches.set(mesh.geometry, im);
        }
        batches.get(mesh.geometry).setMatrixAt(i, local.multiplyMatrices(inverse, mesh.matrixWorld));
      });
      copy.removeFromParent();
    });
    root.add(...batches.values());
  }
}
