import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { addGroundDetail, addPavingDetail } from '../src/shared/core/surfaceDetail.js';

const root = new URL('../public/surfaces/', import.meta.url);

test('实拍色图与法线粗糙度图成对打包，天空和来源说明齐全', () => {
  const credits = readFileSync(new URL('CREDITS.txt', root), 'utf8');
  function check(name) {
    const data = readFileSync(new URL(`${name}.webp`, root));
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', name);
    assert.equal(data.readUInt32LE(4) + 8, data.length, name);
  }
  for (const name of ['sand', 'grass', 'rock', 'stone', 'wood', 'bark', 'paving', 'metal', 'fabric']) {
    check(name);
    check(`${name}-nr`);
    assert.match(credits, new RegExp(`^${name} +— .+https://polyhaven.com/a/`, 'm'));
  }
  check('clouds');
});

test('无浏览器环境时保留程序地表、法线和湿沙粗糙度', () => {
  const geo = new THREE.PlaneGeometry(10, 10, 2, 2);
  geo.attributes.position.setY(0, 0);
  geo.attributes.position.setY(1, 1);
  const original = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({ map: original });
  addGroundDetail(mat, geo);
  assert.equal(mat.map, original);
  assert.ok(mat.normalMap.isDataTexture);
  const roughness = mat.roughnessMap.image.data;
  assert.ok(roughness[1] < roughness[5]);
  const paving = new THREE.MeshStandardMaterial();
  addPavingDetail(paving);
  assert.ok(paving.normalMap.isDataTexture);
});
