import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { COAST_LAYER, reflectCoast, bindWaterShadow, shadowUniforms } from '../src/shared/core/coastalLight.js';
import { createAtmosphere } from '../src/shared/scene/atmosphere.js';
import { SunScatterPass } from '../src/shared/scene/sunScatter.js';
import { rosetteGeometry } from '../src/shared/island-kit/epiphytes.js';
import { transmitLeaf } from '../src/shared/island-kit/foliage.js';

test('镜像相机只绘制选定的不透明物体，保留主相机图层', () => {
  const g = new T.Group();
  const solid = new T.Mesh(), glass = new T.Mesh(), mirror = new T.Mesh();
  glass.material.transparent = true;
  mirror.isReflector = true;
  g.add(solid, glass, mirror);
  reflectCoast(g);
  assert.ok(solid.layers.isEnabled(0));
  assert.ok(solid.layers.isEnabled(COAST_LAYER));
  for (const other of [glass, mirror]) assert.equal(other.layers.isEnabled(COAST_LAYER), false);
});

test('海面和雾光只采样启用深度比较的太阳阴影图', () => {
  const sun = new T.DirectionalLight();
  const u = shadowUniforms();
  const grade = { uAir:{value:false}, uScatter:{value:null} };
  const fog = new SunScatterPass(new T.PerspectiveCamera(), grade);
  fog.setSize(390,844);
  assert.equal(fog.target.width,130);
  assert.equal(fog.target.height,282);
  assert.equal(fog.needsSwap,false);
  fog.atmosphere = {sun, params:{aerosol:.008,scaleHeight:18,sunDir:new T.Vector3(0,1,0)}};
  const renderer = {shadowMap:{enabled:true},setRenderTarget(target){assert.equal(target,fog.target);}};
  let draws=0;
  fog.quad.render=()=>{draws++;};
  for (const compare of [undefined,null,T.LessEqualCompare]) {
    const texture = new T.DepthTexture(32,32);
    if (compare !== undefined) {
      texture.compareFunction=compare;
      sun.shadow.map={depthTexture:texture};
    }
    const read = { depthTexture:new T.DepthTexture(390,844) };
    bindWaterShadow(u,renderer,sun);
    fog.render(renderer,null,read);
    assert.equal(u.hasShade.value,!!compare);
    assert.equal(grade.uAir.value,!!compare);
    if (compare) {
      assert.equal(fog.uniforms.depth.value,read.depthTexture);
      assert.equal(fog.uniforms.occluders.value,texture);
      assert.equal(u.seaShadow.value,texture);
      assert.equal(grade.uScatter.value,fog.target.texture);
    }
  }
  renderer.shadowMap.enabled=false;
  bindWaterShadow(u,renderer,sun);
  fog.render(renderer,null,{});
  assert.equal(u.hasShade.value,false);
  assert.equal(draws,1);
  fog.dispose();
});

test('叶片透光在方向光阴影之后计算，几何和法线不随重新入岛变化', () => {
  const shader=transmitLeaf(T.ShaderLib.standard.fragmentShader);
  const start=shader.indexOf('getDirectionalLightInfo(');
  const shadow=shader.indexOf('getShadow(',start);
  const transmission=shader.indexOf('float forward =',start);
  assert.ok(start>=0 && shadow>start && transmission>shadow && transmission<shader.indexOf('RE_Direct(',start));
  for(const bloom of [false,true]) {
    const a=rosetteGeometry(7,bloom), b=rosetteGeometry(7,bloom);
    assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
    const {normal,position,uv}=a.attributes;
    assert.equal(normal.count,position.count);
    assert.equal(uv.count,position.count);
    assert.ok(Math.max(...a.index.array)<position.count);
    for(let i=0;i<normal.count;i++) {
      assert.ok(new T.Vector3().fromBufferAttribute(normal,i).length()>.99);
    }
  }
});

test('五岛能见度规范同时约束距离雾和体积光，切岛后水面与场景使用相同浓度', () => {
  const scene = new T.Scene();
  const uniforms = new Proxy({ uFogDensity: { value: 0 } }, {
    get: (obj, name) => obj[name] ??= { value: new T.Vector3() },
  });
  const atmosphere = createAtmosphere(scene, { uniforms }, { uniforms });
  const island = new T.Group();
  island.position.set(90, 0, 30);
  const water = new T.Mesh();
  water.name = 'theme-water';
  water.material.uniforms = T.UniformsUtils.clone({
    uSunDir:{value:new T.Vector3()},uFogDensity:{value:0},uDeep:{value:new T.Color()},
    uShallow:{value:new T.Color()},uLagoon:{value:new T.Color()},
  });
  island.add(water);
  scene.add(island);
  const air = atmosphere.params;
  for (const time of atmosphere.times) {
    atmosphere.setTime(time,true);
    atmosphere.setEnvironmentOverride(null);
    atmosphere.setNight(false,true);
    atmosphere.update(0,0);
    const density=air.fogDensity;
    assert.ok(density > 0 && density <= .0028);
    assert.ok(air.aerosol > 0 && air.aerosol <= .0032);
    atmosphere.setEnvironmentOverride({center:island.position.toArray(), fogDensity:.009, aerosol:.029});
    atmosphere.setNight(true,true);
    atmosphere.update(0,0);
    assert.equal(scene.fog.density,.0028);
    assert.equal(uniforms.uFogDensity.value,scene.fog.density);
    assert.equal(water.material.uniforms.uFogDensity.value,scene.fog.density);
    assert.equal(air.aerosol,.0032);
    assert.ok(Math.exp(-((60*air.fogDensity)**2)-60*air.aerosol) > .8);
    const exposure = air.exposure;
    for (const blend of [1, 1, .5, 0]) {
      atmosphere.update(0,0,blend);
      assert.equal(scene.fog.density,.0028 * (1 - .75 * blend));
      assert.equal(air.aerosol,.0032 * (1 - .75 * blend));
      assert.equal(uniforms.uFogDensity.value,scene.fog.density);
      assert.equal(water.material.uniforms.uFogDensity.value,scene.fog.density);
      assert.equal(air.exposure,exposure);
      if (blend === 1) assert.ok(1 - Math.exp(-((300*air.fogDensity)**2)) < .05);
    }
    atmosphere.setEnvironmentOverride(null);
    atmosphere.setNight(false,true);
    atmosphere.update(0,0);
    assert.equal(scene.fog.density,density);
    assert.equal(air.aerosol,.0012);
  }
});
