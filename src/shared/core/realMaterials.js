import * as THREE from 'three';

// 同一张图在各岛只解码一次。加载失败或在 Node 做几何测试时保留原始材质。
const maps = new Map();
const assigned = new WeakSet();
const canLoad = typeof window !== 'undefined' && typeof Image !== 'undefined';
function load(name) {
  if (!maps.has(name)) {
    const url = `${import.meta.env.BASE_URL}surfaces/${name}.webp`;
    const request = new THREE.TextureLoader().loadAsync(url).then(tex => {
      tex.name = name;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = name === 'clouds' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      tex.anisotropy = name.endsWith('-nr') || name === 'clouds' ? 1 : 2;
      if (!name.endsWith('-nr')) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }).catch(() => { console.warn(`保留程序材质：${name} 加载失败`); return null; });
    maps.set(name, request);
  }
  return maps.get(name);
}

// 蓝通道保存粗糙度，切线空间的法线 Z 用 XY 重建。保留标准材质的光照和阴影。
function relief(material, normalMap, shaderKey, uniforms, declarations, sample) {
  material.normalMap = normalMap;
  material.customProgramCacheKey = () => shaderKey;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = declarations + '\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n${sample}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.52 + scanSample.b * 0.62), 0.08, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
        vec2 xy = (scanSample.rg * 2.0 - 1.0) * reliefGain;
        normal = normalize(tbn * vec3(xy, sqrt(max(0.05, 1.0 - dot(xy, xy)))));`);
  };
  material.needsUpdate = true;
}

const midtones = {
  bark: 0.15, wood: 0.24, rock: 0.225, paving: 0.32, stone: 0.22, metal: 0.29, fabric: 0.43,
};
export function applySurface(material, name, { repeat = [1, 1], strength = 0.8 } = {}) {
  if (!canLoad || !material?.isMeshStandardMaterial || assigned.has(material)) return material;
  assigned.add(material);
  Promise.all([load(name), load(`${name}-nr`)]).then(([color, nr]) => {
    if (!color || !nr) return;
    // 织物和涂装金属只取纤维与磨损明暗，不改变原有染料颜色。
    const tint = name === 'fabric' || name === 'metal' ? 0 : 0.34;
    relief(material, nr, 'scan-detail-v1', {
      uScan: { value: color }, uTile: { value: new THREE.Vector2(...repeat) },
      uFinish: { value: new THREE.Vector3(strength, midtones[name], tint) },
    }, `uniform sampler2D uScan; uniform vec2 uTile; uniform vec3 uFinish;`, `
      vec2 scanUV = vNormalMapUv * uTile;
      vec3 pigment = texture2D(uScan, scanUV).rgb;
      vec3 scanSample = texture2D(normalMap, scanUV).rgb;
      float reliefGain = uFinish.x * .93;
      // A second frequency breaks up large walls while retaining their painted hue.
      vec3 detail = texture2D(uScan, scanUV * 3.17 + vec2(.49,.13)).rgb;
      float micro = clamp(dot(detail,vec3(.24,.58,.18)) / uFinish.y,.38,1.75);
      pigment *= mix(1.,micro,.27);
      vec3 grain = clamp(pigment / uFinish.y, vec3(0.16), vec3(2.35));
      vec3 observed = mix(diffuseColor.rgb * grain, pigment, uFinish.z);
      diffuseColor.rgb = mix(diffuseColor.rgb, observed, uFinish.x);`);
  });
  return material;
}

export function applyLandscape(material, geo, id) {
  if (!canLoad) return;
  const city = id === 'neon';
  const names = ['sand', city ? 'metal' : 'grass', 'rock'];
  Promise.all(names.flatMap(n => [load(n), load(`${n}-nr`)])).then(textures => {
    if (textures.some(t => !t)) return;
    const [sand, sandNr, cover, coverNr, rock, rockNr] = textures;
    relief(material, sandNr, 'coastal-ground-v1', {
      uBeach: { value: sand }, uCover: { value: cover }, uCoverNr: { value: coverNr },
      uRock: { value: rock }, uRockNr: { value: rockNr },
      uLandscape: { value: new THREE.Vector3(geo.parameters.width, city ? 1 : 0, id === 'emerald' ? 30 : id === 'cloudveil' ? 19 : id === 'dream' ? 16 : 9) },
    }, `uniform sampler2D uBeach, uCover, uCoverNr, uRock, uRockNr;
      uniform vec3 uLandscape; varying vec2 vLand;`, `
      vec2 meters = (vNormalMapUv - 0.5) * uLandscape.x;
      vec2 drift = sin(meters.yx * 0.78 + sin(meters.xy * 0.49)) * 0.077;
      vec2 soilUV = (meters + drift) * 0.5;
      vec2 cliffUV = (meters + drift + vLand.x * vec2(0.16, 0.39)) / 2.7;
      vec3 beach = texture2D(uBeach, soilUV).rgb;
      vec3 turf = texture2D(uCover, soilUV).rgb;
      vec3 cliff = texture2D(uRock, cliffUV).rgb;
      float h = vLand.x + (beach.g - 0.44) * 0.38 + drift.y;
      float inland = smoothstep(0.44, 1.09, h);
      float exposed = max(smoothstep(0.12, 0.47, 1.0-vLand.y), smoothstep(uLandscape.z-3., uLandscape.z+2., h));
      float wet = 1.0-smoothstep(0.16, 0.63, h);
      vec3 natural = mix(beach * (1.0 - wet * 0.32), turf, inland);
      natural = mix(natural, cliff, exposed);
      float structure = mix(0.48, 0.23, uLandscape.y);
      vec3 base = diffuseColor.rgb;
      vec3 mid = mix(vec3(0.16,0.21,0.095), vec3(0.30), uLandscape.y);
      mid = mix(mix(vec3(0.57,0.46,0.30), mid, inland), vec3(0.255,0.22,0.17), exposed);
      vec3 shaded = mix(base, natural, structure) * clamp(natural / mid, 0.5, 1.48);
      diffuseColor.rgb = mix(base, shaded, smoothstep(-0.38, 0.01, h) * (1.0-smoothstep(36., 98., length(vViewPosition))));
      vec3 scanSample = mix(texture2D(normalMap,soilUV).rgb, texture2D(uCoverNr,soilUV).rgb, inland);
      scanSample = mix(scanSample, texture2D(uRockNr,cliffUV).rgb, exposed);
      float reliefGain = mix(0.52, 0.78, exposed) * (1.0 - 0.4 * wet);`);
    const patch = material.onBeforeCompile;
    material.onBeforeCompile = shader => {
      patch(shader);
      // Wet sand absorbs more light and the shallow film reflects the sky at
      // grazing angles. Keep grass and higher rock ledges dry.
      shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
        roughnessFactor = mix(roughnessFactor, .175 + scanSample.b*.11, wet);
        #include <metalnessmap_fragment>`);
      shader.vertexShader = 'varying vec2 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>\n vLand = vec2(position.y, normal.y);`);
    };
  });
}

// 全景图只保留天顶到海平线，中心经度对准主光，天空与水面使用同一采样。
const cloudMap = { value: null };
const cloudMix = { value: 0 };
export function skyUniforms() {
  if (canLoad && !maps.has('clouds')) load('clouds').then(tex => {
    if (tex) { cloudMap.value = tex; cloudMix.value = 1; }
  });
  return { uCloudMap: cloudMap, uCloudMix: cloudMix };
}
export const cloudGLSL = /* glsl */ `
  uniform sampler2D uCloudMap;
  uniform float uCloudMix;
  vec3 realSky(vec3 base, vec3 dir, vec3 sun, float strength) {
    float h = clamp(dir.y, 0.0, 1.0);
    float elevation = asin(h) * 0.63662;
    float lightHeight = asin(clamp(sun.y,0.02,0.98)) * 0.63662;
    float v = elevation < lightHeight ? elevation * 0.533 / lightHeight
        : 0.533 + (elevation - lightHeight) * 0.467 / (1.0-lightHeight);
    float u = 0.5 + (atan(dir.z,dir.x) - atan(sun.z,sun.x)) * 0.159155;
    vec3 photo = texture2D(uCloudMap, vec2(u, v)).rgb;
    float luminance = dot(base, vec3(0.21,0.72,0.07));
    vec3 tinted = photo * mix(vec3(0.65 + luminance), sqrt(max(base,vec3(0.01))) * 1.95, 0.48);
    return mix(base, tinted, uCloudMix * strength * smoothstep(0.006,0.12,h));
  }
`;

// Secondary finishes on opaque, unpainted meshes. Custom shaders, cloth animations,
// emissive signs and the terrain all own their shader hooks and are left intact.
export function finishPlainMaterial(m) {
  if (!m?.isMeshStandardMaterial || m.transparent || m.map || m.normalMap || m.alphaMap ||
      m.emissive.getHex() || assigned.has(m) || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return;
  if (m.metalness >= .14 || m.roughness <= .53) {
    if (m.roughness > .145) applySurface(m, 'metal', { strength: .24, repeat: [1.3, 1.3] });
  } else if (!m.vertexColors && m.roughness >= .74) {
    const { r, g, b } = m.color;
    if (r > g * 1.32 && g > b * 1.27) applySurface(m, 'wood', { strength: .34 });
    else if (Math.max(r, g, b) - Math.min(r, g, b) < .11) applySurface(m, 'rock', { strength: .34 });
  }
}
