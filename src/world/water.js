import * as THREE from 'three';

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
    float openSea = smoothstep(40.0, 105.0, dist);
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
  uniform vec3 uFoamColor;
  uniform vec3 uFogColor;
  uniform vec3 uSkyTint;

  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vCrest;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  // 与 terrain.js 的 coastEdge 完全一致
  float coastEdge(vec2 p) {
    float theta = atan(p.y, p.x);
    // 北侧岬角（与 terrain.js 的 coastRadius 一致）
    float dN = atan(sin(theta + 1.75), cos(theta + 1.75));
    float northCape = 13.0 * exp(-(dN * dN) / (0.55 * 0.55));
    return 40.0 + 4.6 * sin(3.0 * theta + 0.4) + 2.8 * cos(5.0 * theta - 0.8)
         + 1.8 * sin(7.0 * theta + 1.2) + 0.9 * cos(2.0 * theta - 0.3) + northCape
         + 0.8 * sin(p.x * 0.55 + p.y * 0.35);
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    vec2 p2 = vec2(xz.x, xz.y);
    float dist = length(xz);
    float edge = coastEdge(p2);

    vec3 N = normalize(vNormalW);

    // 细碎波光：在水面法线上叠加高频噪声
    float t = uTime;
    vec2 q = xz * 0.55;
    float n1 = noise(q + vec2(t * 0.32, t * 0.21));
    float n2 = noise(q * 2.3 - vec2(t * 0.45, -t * 0.3));
    float n3 = noise(q * 5.1 + vec2(-t * 0.6, t * 0.5));
    float micro = n1 * 0.55 + n2 * 0.3 + n3 * 0.15 - 0.5;

    N = normalize(N + vec3(n2 - 0.5, 0.0, n1 - 0.5) * 0.24);

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // 深度渐变：深海蓝 → 浅海青 → 泄湖薄荷绿
    float shallowT = 1.0 - smoothstep(edge * 0.62, edge + 46.0, dist);
    float lagoonT = 1.0 - smoothstep(edge - 1.5, edge + 15.0, dist);
    vec3 col = mix(uDeep, uShallow, pow(shallowT, 1.3));
    col = mix(col, uLagoon, pow(lagoonT, 2.0) * 0.92);

    // 浅水区光斑
    float caustic = noise(xz * 0.85 + vec2(t * 0.12, -t * 0.09));
    col += uLagoon * pow(caustic, 3.0) * 0.2 * (0.35 + lagoonT);

    // 浪面受光
    float diff = max(dot(N, L), 0.0);
    col *= 0.72 + 0.42 * diff;

    // 阳光波光：宽高光 + 闪烁尖峰
    vec3 H = normalize(V + L);
    float ndh = max(dot(N, H), 0.0);
    float spec = pow(ndh, 150.0) * 1.8;
    float broad = pow(ndh, 16.0) * 0.22;
    float glitter = smoothstep(0.86, 0.94, n3 * 0.6 + n2 * 0.4) * pow(ndh, 30.0) * 2.4;
    col += uSunColor * (spec + broad + glitter);

    // 浪峰泡沫
    float crest = smoothstep(0.55, 1.2, vCrest + micro * 0.9);
    float shore = smoothstep(edge - 3.4, edge + 1.0, dist) * (1.0 - smoothstep(edge + 1.0, edge + 13.0, dist));
    float shoreBreak = shore * (0.35 + 0.65 * (0.5 + 0.5 * sin(t * 1.7 - dist * 0.95 + n1 * 4.0)));
    float foam = clamp(crest * 0.5 + shoreBreak * 0.95, 0.0, 1.0);
    foam *= smoothstep(0.18, 0.62, micro + 0.52);
    col = mix(col, uFoamColor, foam * 0.85);

    // 菲涅尔：掠射角映出天色
    float fres = pow(1.0 - max(dot(N, V), 0.0), 4.5);
    col = mix(col, uSkyTint, fres * 0.5);

    // 距离雾
    float dCam = distance(cameraPosition, vWorldPos);
    float fog = 1.0 - exp(-pow(dCam * 0.0046, 2.0));
    col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWater() {
  // 网格集中在相机常用区域，远处的海面由 520m 的大平面保证
  const geo = new THREE.PlaneGeometry(720, 720, 320, 320);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: 1.0 },
    uDeep: { value: new THREE.Color('#07539b') },
    uShallow: { value: new THREE.Color('#0ba7bd') },
    uLagoon: { value: new THREE.Color('#4fe8cf') },
    uSunDir: { value: new THREE.Vector3(-0.46, 0.6, 0.52).normalize() },
    uSunColor: { value: new THREE.Color('#fff2cc') },
    uFoamColor: { value: new THREE.Color('#ffffff') },
    uFogColor: { value: new THREE.Color('#cdeeff') },
    uSkyTint: { value: new THREE.Color('#bfe9ff') },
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
