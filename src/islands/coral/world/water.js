import * as THREE from 'three';
import { getSharedNoise } from '../../../shared/core/noiseTexture.js';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vCrest;

  // 多组方向波叠加：返回高度
  float waveHeight(vec2 p, float t) {
    float h = 0.0;
    h += sin(p.x * 0.16 + t * 0.9) * 0.42;
    h += sin(p.y * 0.21 - t * 0.75 + 1.3) * 0.34;
    h += sin((p.x * 0.31 + p.y * 0.26) + t * 1.25) * 0.22;
    h += sin((p.x * 0.55 - p.y * 0.48) + t * 1.9) * 0.10;
    return h;
  }

  void main() {
    vec3 p = position;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    float t = uTime;
    float dist = length(wp.xz);

    // 靠近岛屿的浅水区收敛波幅，远海更汹涌
    float openSea = smoothstep(56.0, 126.0, dist);
    float amp = uWaveAmp * mix(0.5, 1.12, openSea);

    float h = waveHeight(wp.xz, t) * amp;
    float e = 0.6;
    float hx = waveHeight(wp.xz + vec2(e, 0.0), t) * amp;
    float hz = waveHeight(wp.xz + vec2(0.0, e), t) * amp;
    vCrest = h;

    wp.y += h;
    vWorldPos = wp.xyz;
    vNormalW = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uLagoon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform vec3 uSkyTint;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uHorizon;
  uniform sampler2D uNoise;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vCrest;

  // 与 terrain.js 的 coastEdge 完全一致
  float coastEdge(vec2 p) {
    float theta = atan(p.y, p.x);
    float dN = atan(sin(theta + 1.75), cos(theta + 1.75));
    float northCape = 13.0 * exp(-(dN * dN) / (0.55 * 0.55));
    // 外扩大草坪（与 terrain.js 的 EXPAND_LOBES 一致）
    float dA = atan(sin(theta - 2.85), cos(theta - 2.85));
    float dB = atan(sin(theta - 3.55), cos(theta - 3.55));
    float dC = atan(sin(theta + 0.85), cos(theta + 0.85));
    float expand = 20.0 * exp(-(dA * dA) / (0.70 * 0.70))
                 + 18.0 * exp(-(dB * dB) / (0.60 * 0.60))
                 + 20.0 * exp(-(dC * dC) / (0.62 * 0.62));
    return 40.0 + 4.6 * sin(3.0 * theta + 0.4) + 2.8 * cos(5.0 * theta - 0.8)
         + 1.8 * sin(7.0 * theta + 1.2) + 0.9 * cos(2.0 * theta - 0.3) + northCape + expand
         + 0.8 * sin(p.x * 0.55 + p.y * 0.35);
  }

  // 天空渐变（与 sky.js 近似，用于海面反射）
  vec3 skyForReflect(vec3 d) {
    // 反射天空用更收敛的蓝金混合，避免整片海面被中层粉色染成镜面
    vec3 mid = mix(uSkyMid, uHorizon, 0.45);
    vec3 c = mix(uHorizon, mid, smoothstep(0.0, 0.22, d.y));
    c = mix(c, uSkyTop, smoothstep(0.16, 0.62, d.y));
    c += uSunColor * pow(max(dot(d, uSunDir), 0.0), 12.0) * 0.9;
    return c;
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float dist = length(xz);
    float edge = coastEdge(xz);
    float t = uTime;

    // 多尺度细波法线（噪声贴图 + 双滚动，避免网格感）
    vec2 wp1 = xz * 0.055 + vec2(t * 0.021, -t * 0.013);
    vec2 wp2 = xz * 0.17 + vec2(-t * 0.031, t * 0.022);
    vec2 wp3 = xz * 0.52 + vec2(t * 0.062, t * 0.047);
    vec4 nA = texture2D(uNoise, wp1);
    vec4 nB = texture2D(uNoise, wp2);
    vec4 nC = texture2D(uNoise, wp3);
    vec2 g = (nA.rg - 0.5) * 0.72 + (nB.rg - 0.5) * 0.55 + (nC.rg - 0.5) * 0.34;
    float farT = smoothstep(60.0, 260.0, dist);
    g *= mix(1.0, 0.35, farT);

    vec3 N = normalize(vNormalW);
    N = normalize(N + vec3(g.x, 0.0, g.y) * (0.55 + 0.4 * farT));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y) + 0.02;

    // 深度渐变：深海蓝 → 浅海青 → 泄湖薄荷绿
    float shallowT = 1.0 - smoothstep(edge * 0.62, edge + 46.0, dist);
    float lagoonT = 1.0 - smoothstep(edge - 1.5, edge + 15.0, dist);
    vec3 col = mix(uDeep, uShallow, pow(shallowT, 1.3));
    col = mix(col, uLagoon, pow(lagoonT, 2.0) * 0.92);

    // 浅水焦散光斑（只用近处）
    float caustic = texture2D(uNoise, xz * 0.11 + vec2(t * 0.021, -t * 0.017)).g;
    caustic = smoothstep(0.58, 0.82, caustic);
    col += uLagoon * caustic * 0.18 * (0.35 + lagoonT) * (1.0 - farT);

    // 浪面受光
    float diff = max(dot(N, L), 0.0);
    col *= 0.68 + 0.46 * diff;

    // 菲涅尔：掠射角映出天空
    float ndv = max(dot(N, V), 0.0);
    float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    vec3 reflSky = skyForReflect(normalize(R));
    col = mix(col, reflSky, clamp(fres * 0.72 + 0.05, 0.0, 0.84));

    // 朝太阳方位的长条波光带（Low Sun 的核心水面特征）
    vec2 R2 = normalize(R.xz + 1e-5);
    vec2 sunH = normalize(uSunDir.xz + 1e-5);
    float heading = max(dot(R2, sunH), 0.0);
    float shimmer = 0.55 * nB.g + 0.45 * nC.a;
    float streak = pow(heading, 48.0) * (0.25 + 0.85 * smoothstep(0.48, 0.86, shimmer));
    float band = pow(heading, 480.0) * 2.2;
    // 闪烁碎光：只在高光带附近
    float sparkle = smoothstep(0.86, 0.98, nC.a * 0.6 + nB.a * 0.4) * smoothstep(0.62, 0.96, heading);
    float spec = pow(max(dot(N, normalize(V + L)), 0.0), 280.0);
    float sunScale = clamp(uSunIntensity / 2.2, 0.45, 1.3);
    float nearK = 1.0 - smoothstep(60.0, 220.0, dist) * 0.8;
    col += uSunColor * sunScale * nearK * (streak * 0.40 + band + spec * 1.2 + sparkle * 1.1);

    // 浪峰泡沫
    float micro = nC.b - 0.5;
    float crest = smoothstep(0.64, 1.30, vCrest + micro * 0.4);
    // 岸线浪花带（贴岸薄沫 + 外侧碎浪线，收窄并加噪声打散）
    float shore = smoothstep(edge - 2.4, edge + 1.0, dist) * (1.0 - smoothstep(edge + 1.4, edge + 9.0, dist));
    float shoreBreak = shore * (0.26 + 0.74 * (0.5 + 0.5 * sin(t * 1.55 - dist * 0.85 + nA.r * 5.0)));
    float foamNoise = smoothstep(0.32, 0.70, nB.g * 0.6 + nC.b * 0.4 + micro * 0.5);
    float foam = clamp(crest * 0.38 + shoreBreak * 0.86, 0.0, 1.0) * foamNoise;
    // 泡沫被夕阳染色
    vec3 foamCol = mix(uFoamColor, uSunColor * 1.05, 0.30);
    col = mix(col, foamCol, foam * 0.80);

    // 距离雾（与场景 FogExp2 近似一致）
    float dCam = distance(cameraPosition, vWorldPos);
    float fog = 1.0 - exp(-pow(dCam * 0.0042, 2.0));
    col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWater() {
  const noise = getSharedNoise();
  // 近处高细分 + 远处平面：320×320 覆盖 720m 已足够，保留原尺寸
  const geo = new THREE.PlaneGeometry(720, 720, 256, 256);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: 1.0 },
    uDeep: { value: new THREE.Color('#0b4a80') },
    uShallow: { value: new THREE.Color('#1a9db0') },
    uLagoon: { value: new THREE.Color('#63dcc8') },
    uSunDir: { value: new THREE.Vector3(-0.76, 0.255, 0.48).normalize() },
    uSunColor: { value: new THREE.Color('#ffd08a') },
    uSunIntensity: { value: 2.15 },
    uFoamColor: { value: new THREE.Color('#fff7ea') },
    uFogColor: { value: new THREE.Color('#eeb48c') },
    uSkyTint: { value: new THREE.Color('#ffc9a2') },
    uSkyTop: { value: new THREE.Color('#2a5cbc') },
    uSkyMid: { value: new THREE.Color('#e9a98c') },
    uHorizon: { value: new THREE.Color('#ffc07a') },
    uNoise: { value: noise },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ocean';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, uniforms };
}
