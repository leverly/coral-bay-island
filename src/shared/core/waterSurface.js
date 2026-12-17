import * as THREE from 'three';

// 将同一张连续网格的顶点预算集中在岸边，外圈渐疏，不拼接环带、也不增加 draw call。
export function createOceanGrid(size, segments, nearSpan, power) {
  const geo = new THREE.PlaneGeometry(2, 2, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const inner = Math.min(nearSpan, size) * 0.5;
  const outer = size * 0.5 - inner;
  const stretch = (s) => s * inner + Math.sign(s) * outer * Math.pow(Math.abs(s), power);
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, stretch(pos.getX(i)), 0, stretch(pos.getZ(i)));
  }
  return geo;
}

// 四组波的高度和解析斜率，省去每个顶点另外两次偏移采样。
export const waveGLSL = /* glsl */ `
  vec3 oceanWave(vec2 p, float t, vec4 amplitude) {
    const vec4 kx = vec4(0.16, 0.0, 0.31, 0.55);
    const vec4 kz = vec4(0.0, 0.21, 0.26, -0.48);
    vec4 phase = p.x * kx + p.y * kz + t * vec4(0.9, -0.75, 1.25, 1.9) + vec4(0.0, 1.3, 0.0, 0.0);
    vec4 slope = cos(phase) * amplitude;
    return vec3(dot(sin(phase), amplitude), dot(slope, kx), dot(slope, kz));
  }
`;
