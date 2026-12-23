import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Keep the mirror camera out of the canal, lake and ocean layers. Only the
// shoreline silhouette and selected moving objects are drawn in the mirror.
export const COAST_LAYER = 17;
export function reflectCoast(group) {
  group.traverse(o => {
    if (o.isMesh && !o.isReflector && !o.material.transparent) o.layers.enable(COAST_LAYER);
  });
}

export function shadowUniforms() {
  return {
    hasShade: { value: false }, shadowProjection: { value: new THREE.Matrix4() }, seaShadow: { value: null },
  };
}

export function bindWaterShadow(u, renderer, sun) {
  const shadow = sun?.shadow;
  u.hasShade.value = renderer.shadowMap.enabled && !!shadow?.map?.depthTexture?.compareFunction;
  if (u.hasShade.value) {
    u.shadowProjection.value.copy(shadow.matrix);
    u.seaShadow.value = shadow.map.depthTexture;
  }
}

export function coastalUniforms() {
  return {
    oceanProjection: { value: new THREE.Matrix4() }, oceanImage: { value: null },
    oceanAmount: { value: 0 }, ...shadowUniforms(),
  };
}

export function lightOcean(mesh, mirror) {
  const u = mesh.material.uniforms;
  const plane = mirror && new Reflector(new THREE.PlaneGeometry(1, 1), {
    textureWidth: 576, textureHeight: 352, multisample: 0, clipBias: .0002,
  });
  if (plane) {
    plane.rotation.x = -Math.PI / 2;
    mesh.material.addEventListener('dispose', () => {
      plane.dispose();
      plane.geometry.dispose();
    });
  }
  const worldToPlane = new THREE.Matrix4();
  let sun;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (scene.overrideMaterial || !camera.isPerspectiveCamera) return;
    sun ??= scene.children.find(o => o.isDirectionalLight && o.castShadow);
    bindWaterShadow(u, renderer, sun);
    u.oceanAmount.value = 0;
    if (!plane || !scene.userData.reflectOcean) return;
    const m = mesh.matrixWorld.elements;
    const h = camera.position.y - m[13];
    const r = Math.hypot(camera.position.x - m[12], camera.position.z - m[14]);
    if (h <= 0 || h >= 56 || r > 148) return;
    plane.position.set(m[12], m[13], m[14]);
    plane.updateMatrixWorld();
    plane.getReflectionCamera(camera).layers.set(COAST_LAYER);
    plane.onBeforeRender(renderer, scene, camera);
    worldToPlane.copy(plane.matrixWorld).invert();
    u.oceanProjection.value.multiplyMatrices(plane.material.uniforms.textureMatrix.value, worldToPlane);
    u.oceanImage.value = plane.getRenderTarget().texture;
    u.oceanAmount.value = (1 - THREE.MathUtils.smoothstep(h, 30, 56)) * (1 - THREE.MathUtils.smoothstep(r, 100, 148));
  };
}

export const waterShadowGLSL = /* glsl */ `
  uniform mat4 shadowProjection;
  uniform highp sampler2DShadow seaShadow;
  uniform bool hasShade;


  float sunAtWater(vec3 pos) {
    if (!hasShade) return 1.;
    vec3 q = (shadowProjection * vec4(pos, 1.)).xyz;
    vec3 margins = min(q, 1. - q);
    float inMap = smoothstep(0., .026, min(min(margins.x,margins.y),margins.z));
    q.z -= .00025;
    vec2 px = .85 / vec2(textureSize(seaShadow,0));
    float shade = texture(seaShadow, q + vec3(px, 0.)) + texture(seaShadow, q - vec3(px, 0.))
      + texture(seaShadow, q + vec3(px.x,-px.y,0.)) + texture(seaShadow, q - vec3(px.x,-px.y,0.));
    return mix(1., .25*shade, inMap);
  }
`;
export const coastalLightGLSL = /* glsl */ `
  ${waterShadowGLSL}
  uniform mat4 oceanProjection;
  uniform sampler2D oceanImage;
  uniform float oceanAmount;
  vec3 coastReflection(vec3 sky, vec3 pos, vec3 normal, float dist) {
    if (oceanAmount <= 0.) return sky;
    vec4 p = oceanProjection * vec4(pos,1.);
    vec2 uv = p.xy / max(p.w,.001);
    vec3 slope = mat3(viewMatrix) * vec3(normal.x, 0., normal.z);
    vec2 warp = vec2(slope.x, slope.z) * vec2(.065, .19) * (1.-.62*smoothstep(15.,83.,dist));
    vec2 q = uv + warp;
    vec2 margin = min(q,1.-q);
    float w = oceanAmount * smoothstep(.002,.034,min(margin.x,margin.y)) * (1.-smoothstep(66.,128.,dist));
    vec3 reflected = texture2D(oceanImage, q).rgb;
    return mix(sky, reflected, w);
  }

  // Intersections of two refracted wave fields concentrate light on the seabed.
  float causticLace(sampler2D waves, vec2 p, float t) {
    vec2 drift = vec2(.012,-.008)*t;
    vec2 a = texture2D(waves,p*.047+drift).rg;
    vec2 b = texture2D(waves,p.yx*.064-drift+a*.074).gr;
    vec2 slope = abs(a+b-1.);
    return exp(-10.*min(slope.x,slope.y)) + .9*exp(-6.*length(slope));
  }
`;
