import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlow;
  uniform float uSunSize;
  uniform float uTime;
  varying vec3 vDir;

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
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + 11.7;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;

    // 三段式天空渐变
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
    col = mix(col, uTop, smoothstep(0.16, 0.72, h));
    // 海平面以下延续地平线颜色
    col = mix(uHorizon * 0.92, col, smoothstep(-0.02, 0.015, h));

    // 太阳光晕 + 日轮
    float sd = max(dot(dir, normalize(uSunDir)), 0.0);
    float glow = pow(sd, 8.0) * 0.42 + pow(sd, 90.0) * 0.55;
    col += uSunGlow * glow;
    float disc = smoothstep(0.9991, 0.99965, sd);
    col = mix(col, vec3(1.0, 0.975, 0.88) * 1.35, disc);

    // 云：把方向投影到一个虚拟云层上
    if (h > 0.015) {
      vec2 uv = dir.xz / (h + 0.12);
      uv *= 0.85;
      uv += vec2(uTime * 0.006, uTime * 0.0032);
      float base = fbm(uv * 1.15);
      float detail = fbm(uv * 3.1 + base * 1.6);
      float cloud = smoothstep(0.50, 0.78, base * 0.72 + detail * 0.4);
      // 云体受光面与底部阴影
      float lit = smoothstep(0.35, 0.9, detail + (1.0 - base) * 0.35);
      vec3 cloudShade = mix(vec3(0.78, 0.84, 0.93), vec3(1.0, 0.99, 0.97), lit);
      cloudShade = mix(cloudShade, uSunGlow * 1.15, pow(sd, 4.0) * 0.55);
      float fade = smoothstep(0.015, 0.16, h);
      col = mix(col, cloudShade, cloud * fade * 0.92);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSky() {
  const uniforms = {
    uTop: { value: new THREE.Color('#1673d9') },
    uMid: { value: new THREE.Color('#4fb4f2') },
    uHorizon: { value: new THREE.Color('#d8f4ff') },
    uSunDir: { value: new THREE.Vector3(-0.46, 0.6, 0.52).normalize() },
    uSunGlow: { value: new THREE.Color('#fff0c2') },
    uTime: { value: 0 },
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
