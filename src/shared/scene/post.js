import * as THREE from 'three';
import { SunScatterPass } from './sunScatter.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/* ================================================================== */
/*  HDR 后处理链：                                                */
/*   RenderPass → SunScatter → GTAO → UnrealBloom(半分辨率, 阈值随时段) → 自写调色/眩光/ */
/*   暗角/颗粒及显示输出（GradeShader 内一次性做 ACES + sRGB）        */
/*  所有场景材质在渲染到 render target 时自动按线性 HDR 输出。         */
/* ================================================================== */

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uDepth: { value: null },
    uScatter: { value: null },
    uAir: { value: false },
    uPlanes: { value: new THREE.Vector2() },
    uIrradiance: { value: 1 },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uSunUv: { value: new THREE.Vector2(0.5, 0.5) },
    uSunVis: { value: 1 },        // 太阳是否在视野内 / 可见度
    uWb: { value: new THREE.Vector3(1.06, 1.0, 0.94) },
    uSat: { value: 1.08 },
    uContrast: { value: 0.2 },
    uLift: { value: 0.012 },
    uVig: { value: 0.2 },
    uVeil: { value: 0.25 },
    uStreak: { value: 0.15 },
    uMistColor: { value: new THREE.Vector3(0.6, 0.42, 0.3) },
    uSunColor: { value: new THREE.Color('#ffd08a') },
    uNight: { value: 0 },
    uExposure: { value: 1.0 },
    uSpeedBlur: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAspect;
    uniform sampler2D uDepth, uScatter;
    uniform bool uAir;
    uniform vec2 uPlanes;
    uniform float uIrradiance;
    uniform float uTime;
    uniform vec2 uSunUv;
    uniform float uSunVis;
    uniform vec3 uWb;
    uniform float uSat;
    uniform float uContrast;
    uniform float uLift;
    uniform float uVig;
    uniform float uVeil;
    uniform float uStreak;
    uniform vec3 uMistColor;
    uniform vec3 uSunColor;
    uniform float uNight;
    uniform float uExposure;
    uniform float uSpeedBlur;
    varying vec2 vUv;

    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // HDR 边缘先压缩亮度再判断方向。只沿轮廓做双线性混合，避免灯带向暗面渗色。
    float luma(vec3 c) {
      float y = dot(c,vec3(.2126,.7152,.0722));
      return y / (.28 + y);
    }
    vec3 smoothEdge(vec2 uv) {
      vec2 d = 1. / vec2(textureSize(tDiffuse,0));
      vec3 c = texture2D(tDiffuse,uv).rgb;
      float center = luma(c);
      float a=luma(texture2D(tDiffuse,uv+vec2(d.x,0.)).rgb);
      float b=luma(texture2D(tDiffuse,uv-vec2(d.x,0.)).rgb);
      float e=luma(texture2D(tDiffuse,uv+vec2(0.,d.y)).rgb);
      float f=luma(texture2D(tDiffuse,uv-vec2(0.,d.y)).rgb);
      float span=max(center,max(max(a,b),max(e,f)))-min(center,min(min(a,b),min(e,f)));
      if (span < .115) return c;
      vec2 tangent=vec2(e-f,b-a);
      vec2 offset=d*.68*tangent/max(.075,length(tangent));
      vec3 aa=.5*(texture2D(tDiffuse,uv+offset).rgb+texture2D(tDiffuse,uv-offset).rgb);
      float weight=smoothstep(.115,.37,span) * .74;
      return mix(c,aa,weight);
    }
    // Bilateral reconstruction keeps bright shafts on the far side of a railing.
    vec2 atmosphereAt(vec2 uv) {
      float z = texture2D(uDepth, uv).r;
      float eye = min(120., uPlanes.x * uPlanes.y / mix(uPlanes.y, uPlanes.x, z));
      ivec2 dims = textureSize(uScatter, 0);
      vec2 pixel = uv * vec2(dims) - .5;
      vec2 f = fract(pixel);
      vec3 sum = vec3(0.);
      for (int i = 0; i < 4; ++i) {
        ivec2 corner = ivec2(i % 2, i / 2);
        vec2 blend = mix(1.-f, f, vec2(corner));
        vec4 sampleAir = texelFetch(uScatter, clamp(ivec2(floor(pixel))+corner, ivec2(0), dims-1), 0);
        float diff = (sampleAir.a - eye) / (.42 + .07*eye);
        float w = (.035 + blend.x * blend.y) / (1. + diff * diff);
        sum += vec3(sampleAir.rg, 1.) * w;
      }
      return sum.rg / max(sum.z, .006);
    }
    float sunVisibility() {
      vec2 radius = vec2(.006 / uAspect, .006);
      float openSky = 0.;
      for(int i=-1; i<=1; ++i) for(int j=-1; j<=1; ++j) {
        vec2 p = uSunUv + vec2(float(i),float(j)) * radius;
        openSky += step(.999999, texture2D(uDepth, p).r);
      }
      return openSky / 9.;
    }
    void main() {
      vec2 centered = vUv - 0.5;
      // 高速径向速度模糊（仅屏幕边缘，中心保持锐利）
      vec3 col;
      if (uSpeedBlur > 0.004) {
        float edge = smoothstep(0.18, 0.52, length(centered * vec2(uAspect, 1.0)));
        float amt = uSpeedBlur * edge;
        col = vec3(0.0);
        float wsum = 0.0;
        for (int i = 0; i < 6; i++) {
          float f = float(i) / 5.0;
          float sc = 1.0 - amt * 0.075 * f;
          float w = 1.0 - 0.55 * f;
          col += texture2D(tDiffuse, 0.5 + centered * sc).rgb * w;
          wsum += w;
        }
        col /= wsum;
      } else {
        col = smoothEdge(vUv);
      }

      if (uAir) {
        vec2 air = atmosphereAt(vUv);
        col *= 1. - air.x;
        col += uMistColor * air.x + uSunColor * air.y * uIrradiance;
      }

      vec2 toSun = (uSunUv - vUv) * vec2(uAspect, 1.0);
      float sunDist = length(toSun);
      // 屏幕空间面纱眩光（太阳在画面中或附近时）
      if (uSunVis > 0.001) {
        float visibility = uSunVis * sunVisibility();
        float veil = (exp(-sunDist * 2.4) * 0.5 + exp(-sunDist * 7.0) * 0.5) * uVeil * visibility;
        col += uSunColor.rgb * veil * 0.28;
        // 横向镜头拉丝（anamorphic streak）
        float streakMask = exp(-abs(toSun.y) * 42.0) * exp(-abs(toSun.x) * 1.4);
        col += uSunColor.rgb * streakMask * uStreak * 1.1 * visibility;
      }

      // ---- 曝光 ----
      col *= uExposure;
      // ---- 白平衡 ----
      col *= uWb;

      // ---- 曝光后轻度分区调色（线性域）----
      // 暗部偏冷、高光偏暖的电影感分离色调
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float lumT = lum / (lum + 0.18);
      vec3 cool = vec3(0.982, 0.994, 1.026);
      vec3 warm = mix(vec3(1.015, 1.0, 0.987), vec3(1.03, 0.98, 0.95), uNight);
      col *= mix(cool, warm, smoothstep(0.30, 0.90, lumT));

      // ---- 输出到显示空间前，这里按 linear→sRGB 手动做一次以支持饱和度/对比/抬黑 ----
      col = max(col, vec3(0.0));
      // ACES filmic tone mapping（与 scene 材质渲染到 RT 时 NoToneMapping 对应）
      // Ease highly saturated lights toward white gradually while keeping the hue
      // of painted surfaces and preserving detail above diffuse white.
      float peak = max(max(col.r,col.g),col.b);
      vec3 mapped = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
      float shoulder = (2.51 * peak + .03) / (peak * (2.43 * peak + .59) + .14);
      col = mix(mapped, col * shoulder, .25 * smoothstep(.35,1.8,peak) * (1.-smoothstep(4.,12.,peak)));
      col = clamp(col, 0.0, 1.0);
      col = sRGBTransferOETF(vec4(col,1.)).rgb;

      // 饱和度 / 对比 / 抬黑
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSat);
      col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
      col = col * (1.0 - uLift) + uLift * vec3(0.92, 0.95, 1.06);
      col = clamp(col, 0.0, 1.0);

      // 暗角
      vec2 vc = centered * vec2(uAspect, 1.0);
      col *= 1.0 - uVig * smoothstep(0.28, 1.15, dot(vc, vc));

      // 细微胶片颗粒（低对比、静态 4×4 块状抖动避免高光闪烁）
      float g = hash(floor(vUv * vec2(960.0, 540.0)) + floor(uTime * 12.0) * 7.0) - 0.5;
      col += g * 0.003;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createPost(renderer, scene, camera) {
  // 注意：渲染到 RT 时 three 自动使用 NoToneMapping + linear 输出，
  // 色调映射与 sRGB 转换统一由下方 GradeShader 完成（仅一次）。
  const size = new THREE.Vector2(window.innerWidth, window.innerHeight);
  // composer 会应用 DPR；初始化传入逻辑尺寸，避免高分屏瞬时分配 DPR² 的缓冲。
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType),
    stencilBuffer: false,
  });
  rt.texture.name = 'HDRScene';
  const composer = new EffectComposer(renderer, rt);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const grade = new ShaderPass(GradeShader);
  const scatter = new SunScatterPass(camera, grade.uniforms);
  if (hdr) composer.addPass(scatter);

  // 屏幕空间地面遮蔽（GTAO）：只处理近景，半分辨率；输出写回 HDR 缓冲
  const gtao = new GTAOPass(scene, camera, size.x * 0.5, size.y * 0.5, {
    depthTexture: composer.readBuffer.depthTexture,
  });
  gtao.updateGtaoMaterial({ radius: 1.45, distanceExponent: 1.8, thickness: 1.1, scale: 1.24, samples: 12, distanceFallOff: 1.0, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 8, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
  gtao.blendIntensity = 0.83;
  gtao.output = GTAOPass.OUTPUT.Default;
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x * 0.5, size.y * 0.5), 0.7, 0.72, 0.8);
  // 两个 pass 内部固定申请半浮点 RT；不支持时只保留基础渲染和调色。
  if (hdr) {
    composer.addPass(gtao);
    composer.addPass(bloom);
  }

  // 注意：GradeShader 自带 ACES+sRGB 输出，因此不再挂 OutputPass（否则会二次色调映射）
  grade.renderToScreen = true;
  composer.addPass(grade);

  let night = 0; // 0=golden/day, 1=dusk
  let pixelRatio = renderer.getPixelRatio();

  function setSize(w, h) {
    const ratio = renderer.getPixelRatio();
    if (pixelRatio !== ratio) {
      composer.setPixelRatio(ratio);
      pixelRatio = ratio;
    }
    composer.setSize(w, h);
    gtao.setSize(Math.max(2, Math.round(w * ratio * 0.5)), Math.max(2, Math.round(h * ratio * 0.5)));
    bloom.setSize(w * ratio * 0.5, h * ratio * 0.5);
    grade.uniforms.uAspect.value = w / h;
  }
  setSize(window.innerWidth, window.innerHeight);

  const _ndc = new THREE.Vector3();

  function render(dt, elapsed, atmos, speedBlur = 0) {
    grade.uniforms.uSpeedBlur.value = speedBlur;
    grade.uniforms.uDepth.value = composer.readBuffer.depthTexture;
    grade.uniforms.uPlanes.value.set(camera.near,camera.far);
    grade.uniforms.uAir.value = false;
    scene.userData.reflectOcean = hdr && bloom.enabled && (gtao.enabled || pixelRatio > .76);
    scatter.atmosphere = atmos;
    scatter.enabled = hdr && bloom.enabled && !!atmos;
    if (atmos) {
      const p = atmos.params;
      const g = p.grade;
      const u = grade.uniforms;
      u.uTime.value = elapsed;
      // atmosphere 已同步主题曝光，保留其后节庆效果对 renderer 的瞬时增益。
      u.uExposure.value = renderer.toneMappingExposure ?? p.exposure;
      u.uWb.value.copy(g.wb);
      u.uSat.value = g.sat;
      u.uContrast.value = g.contrast;
      u.uLift.value = g.lift;
      u.uVig.value = g.vig;
      u.uVeil.value = g.veil;
      u.uStreak.value = g.streak;
      u.uMistColor.value.set(p.fog.r,p.fog.g,p.fog.b).multiplyScalar(.125);
      u.uIrradiance.value = .046 * p.sunIntensity;
      u.uSunColor.value.copy(p.sunGlow);
      // golden→dusk 的过渡程度（来自 atmosphere 的插值结果）
      const nightK = atmos.getNight ? atmos.getNight() : 0;
      night += (nightK - night) * Math.min(1, dt * 1.5);
      u.uNight.value = night;

      // bloom 随时段调节
      bloom.strength = g.bloom;
      bloom.threshold = g.bloomThreshold;
      bloom.radius = 0.78;

      // 在 RenderPass 前更新视图矩阵；投影无穷远方向，不受岛心平移或上一帧相机影响。
      camera.updateWorldMatrix(true, false);
      _ndc.copy(p.sunDir).transformDirection(camera.matrixWorldInverse);
      u.uSunVis.value = 0;
      if (_ndc.z < -0.001 && p.sunIntensity > 0) {
        _ndc.applyMatrix4(camera.projectionMatrix);
        u.uSunUv.value.set(_ndc.x * 0.5 + 0.5, _ndc.y * 0.5 + 0.5);
        const edge = Math.max(Math.abs(_ndc.x), Math.abs(_ndc.y));
        const fade = 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.45);
        u.uSunVis.value = fade * Math.min(1, p.sunIntensity / 2.2);
      }
    }
    // RenderPass writes to readBuffer, which can swap when GTAO is skipped on a slow GPU.
    // Reconstruct normals from that same depth instead of redrawing the entire island.
    if (gtao.enabled && gtao.depthTexture !== composer.readBuffer.depthTexture) {
      const depth = composer.readBuffer.depthTexture;
      gtao.depthTexture = depth;
      for (const mat of [gtao.gtaoMaterial, gtao.pdMaterial, gtao.depthRenderMaterial]) mat.uniforms.tDepth.value = depth;
    }
    composer.render();
  }

  return { composer, bloom, gtao, scatter, grade, setSize, render, setGtaoEnabled: (v) => { gtao.enabled = hdr && !!v; } };
}
