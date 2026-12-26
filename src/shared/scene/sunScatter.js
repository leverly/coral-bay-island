import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// RenderPass has populated both depth buffers by the time this runs. Do not
// swap the composer's buffers. GTAO still needs the original camera depth.
export class SunScatterPass extends Pass {
  constructor(camera, grade) {
    super();
    this.needsSwap = false;
    this.grade = grade;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.target.texture.name = 'Sunlight through mist';
    this.uniforms = {
      depth: { value: null }, occluders: { value: null }, lightMatrix: { value: null },
      viewWorld: { value: camera.matrixWorld }, projectionInv: { value: camera.projectionMatrixInverse },
      lightDirection: { value: null }, density: { value: 0 }, scaleHeight: { value: 0 },
    };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthWrite: false, depthTest: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy,0.,1.); }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D depth;
        uniform highp sampler2DShadow occluders;
        uniform mat4 lightMatrix, viewWorld, projectionInv;
        uniform vec3 lightDirection;
        uniform float density, scaleHeight;

        float lightAt(vec3 q) {
          vec3 margin = min(q, 1. - q);
          float valid = smoothstep(.0, .048, min(min(margin.x, margin.y), margin.z));
          return mix(1., texture(occluders, q - vec3(0., 0., .00016)), valid);
        }
        void main() {
          float z = texture2D(depth, vUv).r;
          vec4 view = projectionInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.);
          vec3 start = viewWorld[3].xyz;
          vec3 ray = mat3(viewWorld) * (view.xyz / view.w);
          float dist = length(ray);
          vec3 dir = ray / dist;
          // Interleaved gradient noise stays fixed between frames. The sun
          // camera is orthographic, so shadow coordinates advance linearly.
          float seed = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          const int STEPS = 20;
          vec3 delta = dir * (min(dist, 86.) / float(STEPS));
          vec3 dq = mat3(lightMatrix) * delta;
          vec3 q = (lightMatrix * vec4(start, 1.)).xyz + dq * seed;
          float h = start.y + delta.y * seed;
          float optical = 0., lit = 0.;
          for (int i = 0; i < STEPS; ++i) {
            float amount = exp2(-max(h,0.) / scaleHeight);
            optical += amount;
            lit += lightAt(q) * amount;
            q += dq;
            h += delta.y;
          }
          // The first few metres stay clear even with sunlight behind a dark subject.
          float a = (1. - exp(-optical * length(delta) * density)) * smoothstep(3., 32., dist);
          float mu = dot(dir, lightDirection);
          // Single scattering, g = .54. Limit the forward lobe around the solar disk.
          float phase = .7084 * pow(max(.43, 1.2916 - 1.08 * mu), -1.5);
          gl_FragColor = vec4(a, a * lit / max(.001,optical) * phase, 0., min(-view.z / view.w, 120.));
        }
      `,
    }));
  }

  setSize(w, h) {
    this.target.setSize(Math.max(1, Math.ceil(w / 3)), Math.max(1, Math.ceil(h / 3)));
  }

  render(renderer, writeBuffer, readBuffer) {
    const shadow = this.atmosphere?.sun.shadow;
    const depth = shadow?.map?.depthTexture;
    if (!renderer.shadowMap.enabled || !depth?.compareFunction) return;
    const p = this.atmosphere.params;
    const u = this.uniforms;
    u.depth.value = readBuffer.depthTexture;
    u.occluders.value = depth;
    u.lightMatrix.value = shadow.matrix;
    u.lightDirection.value = p.sunDir;
    u.density.value = p.aerosol;
    u.scaleHeight.value = p.scaleHeight;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
    this.grade.uScatter.value = this.target.texture;
    this.grade.uAir.value = true;
  }

  dispose() {
    this.target.dispose();
    this.quad.material.dispose();
    this.quad.dispose();
  }
}
