import * as THREE from 'three';
import { cloudGLSL, skyUniforms } from '../../../shared/core/realMaterials.js';
import { getSharedNoise } from '../../../shared/core/noiseTexture.js';

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uHorizonWarm;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlow;
  uniform float uTime;
  uniform float uNight;
  uniform sampler2D uNoise;
  ${cloudGLSL}
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    float night = uNight;

    // 三段式天空渐变：地平线暖带 → 中层 → 天顶
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.26, h));
    col = mix(col, uTop, smoothstep(0.20, 0.78, h));

    // 太阳方位决定地平线暖带的分布（低太阳时更明显）
    float sd = max(dot(dir, normalize(uSunDir)), 0.0);
    vec2 sunH = normalize(uSunDir.xz + 1e-5);
    vec2 dirH = normalize(dir.xz + 1e-5);
    float az = max(dot(dirH, sunH), 0.0);
    float horizonMask = exp(-abs(h) * 9.0);
    float warm = smoothstep(0.15, 0.95, az) * horizonMask;
    col = mix(col, uHorizonWarm, warm * 0.55);
    col += uSunGlow * pow(az, 6.0) * horizonMask * 0.22;

    // 海平面以下延续地平线色
    col = mix(uHorizon * 0.94, col, smoothstep(-0.03, 0.012, h));

    col = realSky(col, dir, uSunDir, mix(0.83, 0.41, night));
    // 太阳光晕 + 日轮（低太阳：更克制，把亮度留给后期 bloom）
    float glow = pow(sd, 8.0) * 0.16 + pow(sd, 42.0) * 0.34 + pow(sd, 260.0) * 0.9;
    col += uSunGlow * glow;
    float disc = smoothstep(0.99986, 0.99996, sd);
    col = mix(col, vec3(1.0, 0.96, 0.84) * 1.9, disc * (1.0 - 0.35 * night));

    // 夜空中稀疏的星点（黄昏时段淡入）
    if (night > 0.01 && h > 0.18) {
      vec3 n = floor(dir * 190.0);
      float st = fract(sin(dot(n, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float tw = step(0.9965, st) * smoothstep(0.18, 0.5, h);
      col += vec3(0.85, 0.9, 1.0) * tw * night * (0.5 + 0.5 * sin(uTime * 2.0 + st * 60.0));
    }

    // 卷云层：噪声贴图驱动，朝太阳方向受光
    if (h > 0.01) {
      vec2 uv = dir.xz / (h + 0.16);
      vec2 wind = vec2(uTime * 0.0038, uTime * 0.0019);
      vec2 p = uv * 0.78 + wind;
      vec4 n1 = texture2D(uNoise, p * 0.55);
      vec4 n2 = texture2D(uNoise, p * 1.45 + vec2(0.37, 0.11) + wind * 0.6);
      vec4 n3 = texture2D(uNoise, p * 3.3 + vec2(-0.2, 0.4) + wind * 0.35);
      // 云量：大尺度形状 + 中尺度细节，边缘用五层叠加自然过渡
      float base = n1.r * 0.50 + n2.g * 0.32 + n3.r * 0.18;
      float detail = n2.r * 0.55 + n3.g * 0.45;
      float shape = base * 0.74 + detail * 0.26;
      float cloud = smoothstep(0.58, 0.82, shape) * 0.9;
      // 云体受光：朝太阳一侧边缘亮，背光一侧偏冷紫；云底压暗增加体积
      float lit = smoothstep(0.30, 0.92, detail + (1.0 - base) * 0.45);
      vec3 shade = mix(vec3(0.50, 0.53, 0.70), vec3(0.92, 0.90, 0.88), lit);
      shade *= 0.86 + 0.14 * smoothstep(0.04, 0.22, h);
      shade = mix(shade, uSunGlow * 1.08, pow(sd, 3.5) * 0.46);
      shade = mix(shade, shade * vec3(0.68, 0.64, 0.86), night * 0.65);
      float fade = smoothstep(0.012, 0.20, h);
      col = mix(col, shade, cloud * fade * mix(0.78, 0.10, uCloudMix));
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSky() {
  const noise = getSharedNoise();
  const uniforms = {
    ...skyUniforms(),
    uTop: { value: new THREE.Color('#2a5cbc') },
    uMid: { value: new THREE.Color('#e9a98c') },
    uHorizon: { value: new THREE.Color('#ffc07a') },
    uHorizonWarm: { value: new THREE.Color('#ffd9a0') },
    uSunDir: { value: new THREE.Vector3(-0.76, 0.255, 0.48).normalize() },
    uSunGlow: { value: new THREE.Color('#ffd08a') },
    uTime: { value: 0 },
    uNight: { value: 0 },
    uNoise: { value: noise },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'sky';
  return { mesh, uniforms };
}
