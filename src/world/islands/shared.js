import * as THREE from 'three';
import { islandHeightAt, islandRadiusAt, islandRadialT } from './fields.js';
import { getSharedNoise } from '../../core/noiseTexture.js';
import { buildRibbon, samplePath } from '../../world/pathBuilder.js';

/* ================================================================== */
/*  四岛共用的程序化造景工具：地形、主题海水、小径、发光体              */
/* ================================================================== */

const ISLAND_GLSL = {
  emerald: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 34.0 + 4.2*sin(3.0*th+0.5) + 2.1*cos(5.0*th-0.6) + 1.2*sin(2.0*th+2.0); }`,
  cloudveil: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 31.0 + 3.4*sin(3.0*th+1.4) + 2.0*cos(4.0*th-0.2) + 1.1*sin(5.0*th+0.3); }`,
  dream: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 28.0 + 3.2*sin(4.0*th+0.8) + 1.8*cos(3.0*th-1.0); }`,
  neon: `float coastEdge(vec2 p){ float th=atan(p.y,p.x); return 33.0 + 2.6*sin(4.0*th-0.3) + 1.5*cos(3.0*th+0.9) + 0.8*sin(6.0*th); }`,
};

export function coastGLSL(id) {
  return ISLAND_GLSL[id] || ISLAND_GLSL.emerald;
}

/** 给地形生成程序化地表贴图（主题配色） */
function paintTerrain(id, SIZE, TEX) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = TEX;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(TEX, TEX);
  const d = img.data;
  const hAt = (x, z) => islandHeightAt(id, x, z);
  const themes = {
    emerald: { sand: [236, 214, 166], grassA: [52, 118, 62], grassB: [28, 82, 48], rock: [104, 96, 88], deep: [16, 92, 110] },
    cloudveil: { sand: [226, 206, 168], grassA: [58, 120, 76], grassB: [32, 84, 58], rock: [128, 112, 96], deep: [28, 84, 96] },
    dream: { sand: [226, 204, 224], grassA: [108, 88, 168], grassB: [62, 46, 122], rock: [140, 122, 176], deep: [54, 42, 128] },
    neon: { sand: [196, 212, 224], grassA: [80, 104, 122], grassB: [42, 58, 78], rock: [96, 122, 148], deep: [8, 48, 78] },
  };
  const th = themes[id] || themes.emerald;
  for (let py = 0; py < TEX; py++) {
    for (let px = 0; px < TEX; px++) {
      const x = ((px + 0.5) / TEX - 0.5) * SIZE;
      const z = ((py + 0.5) / TEX - 0.5) * SIZE;
      const h = hAt(x, z);
      const rt = islandRadialT(id, x, z);
      const landK = Math.min(1, Math.max(0, (h - 0.75) / 0.5));
      const patch = 0.5 + 0.5 * Math.sin(x * 0.37 + Math.sin(z * 0.31) * 1.9) * Math.cos(z * 0.29 + x * 0.13);
      const grain = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      const g = (grain - Math.floor(grain) - 0.5);
      const sandMix = landK;
      const snowy = id === 'emerald' && h > 13 ? Math.min(1, (h - 13) / 4) : 0;
      let r = th.sand[0] + (th.grassA[0] + (th.grassB[0] - th.grassA[0]) * patch - th.sand[0]) * sandMix;
      let gg = th.sand[1] + (th.grassA[1] + (th.grassB[1] - th.grassA[1]) * patch - th.sand[1]) * sandMix;
      let b = th.sand[2] + (th.grassA[2] + (th.grassB[2] - th.grassA[2]) * patch - th.sand[2]) * sandMix;
      // 山顶裸岩
      const rockK = Math.min(1, Math.max(0, (h - (id === 'emerald' ? 7 : 6)) / 6));
      r = r + (th.rock[0] - r) * rockK; gg = gg + (th.rock[1] - gg) * rockK; b = b + (th.rock[2] - b) * rockK;
      r = r + (236 - r) * snowy; gg = gg + (238 - gg) * snowy; b = b + (242 - b) * snowy;
      // 荧光网格（霓虹环礁）
      if (id === 'neon') {
        const grid = Math.max(0, 1 - Math.min(Math.abs(((x + 1000) % 6) - 3) / 0.6, Math.abs(((z + 1000) % 6) - 3) / 0.6));
        r += grid * 16; gg += grid * 56; b += grid * 66;
      }
      // 沙滩颗粒 / 湿沙 / 海底
      const w = 1 - landK;
      const rip = 0.5 + 0.5 * Math.sin(x * 1.5 + z * 0.22);
      r += (-12 + 12 * rip) * w; gg += (-10 + 11 * rip) * w; b += (-8 + 10 * rip) * w;
      const wet = Math.min(1, Math.max(0, (0.35 - h) / 0.35)) * Math.min(1, Math.max(0, (h + 0.25) / 0.25));
      r += (th.rock[0] * 0.8 - r) * wet * 0.45; gg += (th.rock[1] * 0.8 - gg) * wet * 0.45; b += (th.rock[2] * 0.8 - b) * wet * 0.45;
      const deepT = Math.min(1, Math.max(0, (-h - 0.15) / 2.4));
      r += (th.deep[0] - r) * deepT; gg += (th.deep[1] - gg) * deepT; b += (th.deep[2] - b) * deepT;
      r += g * 8; gg += g * 8; b += g * 8;
      const i = (py * TEX + px) * 4;
      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, gg));
      d[i + 2] = Math.max(0, Math.min(255, b));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 主题地形网格 */
export function createThemeTerrain(id, { size = 132, seg = 220, texSize = 512 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, islandHeightAt(id, pos.getX(i), pos.getZ(i)));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const map = paintTerrain(id, size, texSize);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: id === 'neon' ? 0.25 : 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = `${id}-terrain`;
  return mesh;
}

/** 主题海水（与主题海岸线一致的浅滩/浪花） */
export function createThemeWater(id, {
  deep = '#0b4a80', shallow = '#1a9db0', lagoon = '#63dcc8', foam = '#fff7ea',
  size = 520, seg = 160,
} = {}) {
  const noise = getSharedNoise();
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color(deep) },
    uShallow: { value: new THREE.Color(shallow) },
    uLagoon: { value: new THREE.Color(lagoon) },
    uFoam: { value: new THREE.Color(foam) },
    uNoise: { value: noise },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW;
      varying float vCrest;
      float wh(vec2 p,float t){
        float h=0.0;
        h+=sin(p.x*0.16+t*0.9)*0.3;
        h+=sin(p.y*0.21-t*0.75+1.3)*0.24;
        h+=sin((p.x*0.31+p.y*0.26)+t*1.25)*0.14;
        return h;
      }
      void main(){
        vec3 p=position;
        vec4 wp=modelMatrix*vec4(p,1.0);
        float h=wh(wp.xz,uTime);
        vCrest=h;
        wp.y+=h;
        vW=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep, uShallow, uLagoon, uFoam;
      uniform sampler2D uNoise;
      varying vec3 vW;
      varying float vCrest;
      ${coastGLSL(id)}
      void main(){
        vec2 xz=vW.xz;
        float dist=length(xz);
        float edge=coastEdge(xz);
        vec4 nA=texture2D(uNoise,xz*0.05+vec2(uTime*0.02,-uTime*0.012));
        vec4 nB=texture2D(uNoise,xz*0.17+vec2(-uTime*0.03,uTime*0.02));
        float shallowT=1.0-smoothstep(edge*0.6,edge+30.0,dist);
        float lagoonT=1.0-smoothstep(edge-2.0,edge+12.0,dist);
        vec3 col=mix(uDeep,uShallow,pow(shallowT,1.3));
        col=mix(col,uLagoon,pow(lagoonT,2.0)*0.92);
        col*=0.72+0.42*nA.g;
        // 天空反光
        vec3 V=normalize(cameraPosition-vW);
        float fres=pow(1.0-max(V.y,0.0),3.0);
        col=mix(col,vec3(0.62,0.82,0.95),fres*0.22);
        // 岸线泡沫
        float shore=smoothstep(edge-2.2,edge+0.6,dist)*(1.0-smoothstep(edge+1.2,edge+8.0,dist));
        float breakWave=0.35+0.65*(0.5+0.5*sin(uTime*1.5-dist*0.85+nA.r*5.0));
        float foam=shore*breakWave*smoothstep(0.3,0.7,nB.g*0.7+nA.b*0.3);
        col=mix(col,uFoam,foam*0.8);
        float fog=1.0-exp(-pow(distance(cameraPosition,vW)*0.0035,2.0));
        col=mix(col,vec3(0.72,0.82,0.88),clamp(fog,0.0,1.0));
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.02;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, uniforms, update(t) { uniforms.uTime.value = t; } };
}

/** 主题天空球（与主天空同构但配色随主题） */
export function createThemeSky({
  top = '#3f7fd6', mid = '#8fc7ea', horizon = '#d9f1ff', sun = '#fff2d0', sunDir = [-0.45, 0.55, 0.5],
} = {}) {
  const noise = getSharedNoise();
  const uniforms = {
    uTop: { value: new THREE.Color(top) },
    uMid: { value: new THREE.Color(mid) },
    uHorizon: { value: new THREE.Color(horizon) },
    uSun: { value: new THREE.Color(sun) },
    uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    uTime: { value: 0 },
    uNoise: { value: noise },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop,uMid,uHorizon,uSun,uSunDir;
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        float h=d.y;
        vec3 col=mix(uHorizon,uMid,smoothstep(0.0,0.26,h));
        col=mix(col,uTop,smoothstep(0.20,0.78,h));
        float sd=max(dot(d,normalize(uSunDir)),0.0);
        col+=uSun*(pow(sd,12.0)*0.25+pow(sd,180.0)*0.9);
        if(h>0.01){
          vec2 uv=d.xz/(h+0.16)*0.7+vec2(uTime*0.004,uTime*0.002);
          float c=texture2D(uNoise,uv*0.6).r*0.6+texture2D(uNoise,uv*1.5).g*0.4;
          c=smoothstep(0.55,0.82,c)*0.7*smoothstep(0.01,0.2,h);
          col=mix(col,vec3(1.0,0.97,0.92),c);
        }
        col=mix(uHorizon*0.92,col,smoothstep(-0.03,0.015,h));
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(360, 40, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'theme-sky';
  return { mesh, uniforms, update(t) { uniforms.uTime.value = t; } };
}

/** 沿高度场铺设小径 */
export function createThemePaths(id, paths, { color = '#e6d3b0', edge = '#b88a56', halfWidth = 0.9 } = {}) {
  const group = new THREE.Group();
  group.name = `${id}-paths`;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: edge, roughness: 0.85 });
  const yAt = (x, z) => Math.max(islandHeightAt(id, x, z), 0.2);
  for (const raw of paths) {
    const pts = samplePath(raw, 20);
    group.add(buildRibbon(pts, { halfWidth, lift: 0.08, yAt, material: mat, edgeMaterial: edgeMat }));
  }
  return group;
}

/** 沿高度场的地标模型摆放辅助 */
export function themeY(id) {
  return (x, z) => islandHeightAt(id, x, z);
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts.rotY) m.rotation.y = opts.rotY;
  if (opts.rotX) m.rotation.x = opts.rotX;
  if (opts.rotZ) m.rotation.z = opts.rotZ;
  if (opts.scale) m.scale.setScalar(opts.scale);
  m.castShadow = opts.castShadow !== false;
  m.receiveShadow = opts.receiveShadow !== false;
  return m;
}

/** 发光材质（用于全息/水晶/灯笼等） */
export function glowMat(color, intensity = 1.4, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff', emissive: color, emissiveIntensity: intensity,
    roughness: 0.25, metalness: 0.1, ...opts,
  });
}

/** 一张可更新的 Canvas 圆牌/横幅贴图 */
export function makeLabelTexture(text, { bg = '#22303c', fg = '#fff3d6', sub = '', w = 512, h = 128, icon = '' } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = bg;
  const r = Math.min(h / 2, 26);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(4, 4, w - 8, h - 8, r); else ctx.rect(4, 4, w - 8, h - 8);
  ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,240,210,0.75)'; ctx.stroke();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `bold ${sub ? Math.round(h * 0.32) : Math.round(h * 0.42)}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
  ctx.fillText(`${icon}${icon ? ' ' : ''}${text}`, w / 2, sub ? h * 0.4 : h * 0.52);
  if (sub) {
    ctx.font = `bold ${Math.round(h * 0.2)}px "PingFang SC","Hiragino Sans GB",sans-serif`;
    ctx.fillStyle = 'rgba(255,244,220,0.82)';
    ctx.fillText(sub, w / 2, h * 0.68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
